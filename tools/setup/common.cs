// What the installer (setup.cs) and the uninstaller (uninstall.cs) share.
using Microsoft.Win32;
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.IO.Pipes;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyProduct("Asmora")]
[assembly: AssemblyCompany("BarisTheDeveloper")]
[assembly: AssemblyCopyright("Apache License 2.0 with LLVM Exceptions")]
[assembly: AssemblyVersion("0.0.0.0")]
[assembly: AssemblyInformationalVersion("@VERSION@")]

// something that the user has to know or to change; nothing was changed when it is thrown
class Refused : Exception { public Refused(string text) : base(text) { } }

class Manifest {
    public string Version;
    public List<string> Paths = new List<string>();
    public Dictionary<string, string> Sums = new Dictionary<string, string>();

    // null: that is no manifest of Asmora. It says which files are deleted, so every path in it
    // has to stay inside the folder.
    public static Manifest Read(string text) {
        try {
            var top = new JavaScriptSerializer { MaxJsonLength = 1 << 24 }.DeserializeObject(text) as Dictionary<string, object>;
            if (top == null || (string)top["name"] != "asmora") { return null; }
            var m = new Manifest { Version = (string)top["version"] };
            foreach (Dictionary<string, object> f in (IEnumerable)top["files"]) {
                string p = (string)f["path"];
                if (p == "" || Regex.IsMatch(p, @"(^|/)\.\.?(/|$)|[:\\]|^/")) { return null; }
                m.Paths.Add(p);
                m.Sums[p] = (string)f["sha256"];
            }
            return m.Paths.Count > 0 ? m : null;
        } catch (Exception e) {
            if (e is KeyNotFoundException || e is InvalidCastException || e is ArgumentException || e is InvalidOperationException || e is NullReferenceException) { return null; }
            throw;
        }
    }
    public static Manifest In(string folder) {
        string file = Path.Combine(folder, "manifest.json");
        return File.Exists(file) ? Read(File.ReadAllText(file)) : null;
    }
}

// Where Asmora is, and where Windows knows it from: for all users (Program Files, the PATH of the
// computer, needs an administrator) or for one.
class Place {
    public string To, PathKey, AppKey;
    public bool ForMe;                  // only this user
    public bool Test;                   // registry keys of a test, below HKEY_CURRENT_USER
    public bool Split;                  // a test: the second process, but without asking for rights
    public Action<string> Say = delegate { };
    public Action<int> Percent = delegate { };

    const string Apps = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Asmora";
    public static string FolderFor(bool me) {
        return me ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\Asmora")
                  : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Asmora");
    }
    RegistryKey Hive { get { return ForMe || Test ? Registry.CurrentUser : Registry.LocalMachine; } }
    string PathAt { get { return PathKey ?? (ForMe ? "Environment" : @"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"); } }
    string AppAt { get { return AppKey ?? Apps; } }
    public bool NeedsAdmin { get { return Split || (!ForMe && !Test && !IsAdmin); } }
    public static bool IsAdmin {
        get { using (var id = WindowsIdentity.GetCurrent()) { return new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator); } }
    }
    public string At(string path) { return Path.Combine(To, path.Replace('/', '\\')); }

    static bool Same(string entry, string folder) {
        return string.Equals(Environment.ExpandEnvironmentVariables(entry.Trim().Trim('"')).TrimEnd('\\'), folder, StringComparison.OrdinalIgnoreCase);
    }
    // Puts bin into PATH or takes it out. The value is read as it is written, with %NAMES% in it, and
    // written back as the same kind of value.
    public void ChangePath(bool add) {
        string bin = To + @"\bin", of = ForMe ? "PATH of this user" : "PATH of this computer";
        using (var key = add ? Hive.CreateSubKey(PathAt) : Hive.OpenSubKey(PathAt, true)) {
            if (key == null) { return; }
            bool there = key.GetValueNames().Contains("Path", StringComparer.OrdinalIgnoreCase);
            string path = Convert.ToString(key.GetValue("Path", "", RegistryValueOptions.DoNotExpandEnvironmentNames));
            var kind = there ? key.GetValueKind("Path") : RegistryValueKind.ExpandString;
            bool has = path.Split(';').Any(e => Same(e, bin));
            if (add == has) { if (add) { Say("The " + of + " already has " + bin); } return; }
            if (add) { path += (path != "" && !path.EndsWith(";") ? ";" : "") + bin; }
            else { path = string.Join(";", path.Split(';').Where(e => !Same(e, bin))); }
            key.SetValue("Path", path, kind);
        }
        Say((add ? "Added to the " : "Taken out of the ") + of + ": " + bin);
        IntPtr result;                  // tells the programs that are running, Explorer above all
        SendMessageTimeout((IntPtr)0xffff, 0x1A, IntPtr.Zero, "Environment", 2, 2000, out result);
    }
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr w, string l, uint flags, uint time, out IntPtr result);

    // Settings, Apps
    public void AddApp(string version, long size) {
        using (var key = Hive.CreateSubKey(AppAt)) {
            string remove = "\"" + To + "\\uninstall.exe\"";
            key.SetValue("DisplayName", "Asmora");
            key.SetValue("DisplayVersion", version);
            key.SetValue("Publisher", "BarisTheDeveloper");
            key.SetValue("InstallLocation", To);
            key.SetValue("DisplayIcon", To + @"\asmora.ico");
            key.SetValue("URLInfoAbout", "https://baristhedeveloper.github.io/Asmora/");
            key.SetValue("UninstallString", remove);
            key.SetValue("QuietUninstallString", remove + " --quiet");
            key.SetValue("EstimatedSize", (int)(size / 1024), RegistryValueKind.DWord);
            key.SetValue("NoModify", 1, RegistryValueKind.DWord);
            key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }
    }
    public bool IsApp() {
        using (var key = Hive.OpenSubKey(AppAt)) { return key != null && Same(Convert.ToString(key.GetValue("InstallLocation", "")), To); }
    }
    public void RemoveApp() { if (IsApp()) { Hive.DeleteSubKeyTree(AppAt); } }

    // before anything is changed: is a program of it running?
    public void CheckNotRunning(Manifest m, string but) {
        foreach (string p in m.Paths) {
            if (!p.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) || p == but || !File.Exists(At(p))) { continue; }
            try { using (File.Open(At(p), FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { } }
            catch (UnauthorizedAccessException) { throw new Refused("There is no permission to change " + At(p)); }
            catch (IOException) { throw new Refused("This program is running. Close VS Code and terminals that use Asmora, then try again: " + At(p)); }
        }
    }
    // folders of these files that are empty now
    public void RemoveEmptyFolders(IEnumerable<string> paths) {
        var folders = new SortedSet<string>(StringComparer.Ordinal);
        foreach (string p in paths) { for (string d = Path.GetDirectoryName(At(p)); d.Length > To.Length; d = Path.GetDirectoryName(d)) { folders.Add(d); } }
        foreach (string d in folders.Reverse()) { if (Directory.Exists(d) && Directory.GetFileSystemEntries(d).Length == 0) { Directory.Delete(d); } }
    }

    // --to and the options for tests; false: it is another option
    public bool Option(string[] args, ref int i) {
        string a = args[i].ToLowerInvariant();
        if (a == "--user") { ForMe = true; return true; }
        if (a == "--split") { Split = Test = true; return true; }
        if (i + 1 >= args.Length) { return false; }
        if (a == "--path-key") { PathKey = args[++i]; Test = true; return true; }
        if (a == "--app-key") { AppKey = args[++i]; Test = true; return true; }
        return false;
    }
}

// VS Code
static class Code {
    // code.cmd, null: VS Code is not here
    public static string Find() {
        var folders = new List<string>((Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'));
        foreach (var f in new[] { Environment.SpecialFolder.LocalApplicationData, Environment.SpecialFolder.ProgramFiles }) {
            folders.Add(Environment.GetFolderPath(f) + (f == Environment.SpecialFolder.LocalApplicationData ? @"\Programs" : "") + @"\Microsoft VS Code\bin");
        }
        foreach (string d in folders) {
            string dir = d.Trim().Trim('"');
            if (dir.Length < 3 || dir.IndexOfAny(Path.GetInvalidPathChars()) >= 0 || !Path.IsPathRooted(dir)) { continue; }
            if (File.Exists(Path.Combine(dir, "code.cmd"))) { return Path.Combine(dir, "code.cmd"); }
        }
        return null;
    }
    public static bool Run(string arguments) {
        string code = Find();
        if (code == null) { return false; }
        var start = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/d /s /c \"\"" + code + "\" " + arguments + "\"") { UseShellExecute = false, CreateNoWindow = true };
        try { using (var p = Process.Start(start)) { return p.WaitForExit(120000) && p.ExitCode == 0; } }
        catch (System.ComponentModel.Win32Exception) { return false; }
    }
}

// The part that needs an administrator runs in a second process of the same program, without a
// window; Windows asks for permission when it starts. It reports through a pipe: a letter, a text.
static class Admin {
    public static void Run(string arguments, Place place) {
        string name = "asmora-" + Guid.NewGuid().ToString("N");
        using (var pipe = new NamedPipeServerStream(name, PipeDirection.In, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous)) {
            Process p;
            if (place.Split) { arguments += " --path-key \"" + place.PathKey + "\" --app-key \"" + place.AppKey + "\""; }
            try { p = Process.Start(new ProcessStartInfo(Application.ExecutablePath, "--report " + name + " " + arguments) { Verb = place.Split ? "" : "runas", UseShellExecute = true }); }
            catch (System.ComponentModel.Win32Exception e) {
                if (e.NativeErrorCode == 1223) { throw new Refused("Windows did not get your permission, so nothing was changed."); }
                throw;
            }
            string error = "It ended without an answer.";
            var wait = pipe.BeginWaitForConnection(null, null);
            while (!wait.AsyncWaitHandle.WaitOne(200)) { if (p.HasExited) { throw new Refused(error); } }
            pipe.EndWaitForConnection(wait);
            using (var r = new StreamReader(pipe, Encoding.UTF8)) {
                for (string line = r.ReadLine(); line != null; line = r.ReadLine()) {
                    if (line == "") { continue; }
                    string rest = line.Substring(1);
                    int n;
                    if (line[0] == 'S') { place.Say(rest); }
                    else if (line[0] == 'P' && int.TryParse(rest, out n)) { place.Percent(Math.Max(0, Math.Min(100, n))); }
                    else if (line[0] == 'E') { error = rest; }
                    else if (line[0] == 'D') { error = null; }
                }
            }
            if (error != null) { throw new Refused(error); }
        }
    }
    // in the second process
    public static int Report(string name, Place place, Action work) {
        using (var pipe = new NamedPipeClientStream(".", name, PipeDirection.Out)) {
            pipe.Connect(20000);
            using (var w = new StreamWriter(pipe, new UTF8Encoding(false)) { AutoFlush = true }) {
                Action<char, string> tell = (c, s) => w.WriteLine(c + s.Replace("\r", "").Replace("\n", " "));
                place.Say = s => tell('S', s);
                place.Percent = n => tell('P', n.ToString());
                try { work(); tell('D', ""); return 0; }
                catch (Exception e) { tell('E', Text(e)); return 1; }
            }
        }
    }
    public static string Text(Exception e) { return e is Refused ? e.Message : "It did not work: " + e.Message; }
}

// a window with the logo, a text, and two buttons
class BaseWindow : Form {
    protected static readonly Color Ink = Color.FromArgb(18, 20, 22), Soft = Color.FromArgb(80, 87, 92), Table = Color.FromArgb(223, 226, 228), Red = Color.FromArgb(216, 30, 12);
    protected readonly Label title = new Label(), text = new Label();
    protected readonly Button go = new Button(), close = new Button();
    protected readonly ProgressBar bar = new ProgressBar();
    protected bool busy;

    protected BaseWindow(string caption, string head, int height) {
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        Text = caption;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Font = new Font("Segoe UI", 9.75f);
        BackColor = Color.White;
        ForeColor = Ink;
        ClientSize = new Size(560, height);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        var top = new Panel { Dock = DockStyle.Top, Height = 104, BackColor = Table };
        top.Paint += Logo;
        title.SetBounds(104, 22, 440, 34); title.Font = new Font("Segoe UI Semibold", 16f); title.Text = head;
        var line = new Label { Text = "A small compiled language for Windows", ForeColor = Soft };
        line.SetBounds(106, 58, 440, 24);
        top.Controls.Add(title); top.Controls.Add(line);
        text.SetBounds(28, 122, 504, 44);
        bar.SetBounds(28, height - 78, 504, 10); bar.Visible = false;
        go.SetBounds(302, height - 52, 132, 34); close.SetBounds(442, height - 52, 90, 34); close.Text = "Cancel";
        go.BackColor = Ink; go.ForeColor = Color.White; go.FlatStyle = FlatStyle.Flat; go.FlatAppearance.BorderSize = 0;
        Controls.AddRange(new Control[] { top, text, bar, go, close });
        AcceptButton = go; CancelButton = close;
        close.Click += delegate { Close(); };
        FormClosing += delegate(object s, FormClosingEventArgs e) { e.Cancel = busy; };
    }
    void Logo(object sender, PaintEventArgs e) {
        float k = 62f / 64 * e.Graphics.DpiX / 96;
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        e.Graphics.TranslateTransform(26 * e.Graphics.DpiX / 96, 20 * e.Graphics.DpiX / 96);
        e.Graphics.ScaleTransform(k, k);
        using (var ink = new SolidBrush(Ink)) { e.Graphics.FillPolygon(ink, new[] { new PointF(32, 6), new PointF(58, 58), new PointF(43, 58), new PointF(32, 34), new PointF(21, 58), new PointF(6, 58) }); }
        using (var red = new SolidBrush(Red)) { e.Graphics.FillRectangle(red, 26, 46, 12, 12); }
    }
    protected void Ui(Action a) { if (IsHandleCreated) { BeginInvoke(a); } }
    // the work in a thread of its own; `ended` gets the error or null
    protected void Start(Place place, Action work, Action<string> said, Action<string> ended) {
        busy = true;
        go.Enabled = close.Enabled = false;
        bar.Visible = true; bar.Value = 0;
        text.ForeColor = Ink;
        place.Say = s => Ui(delegate { text.Text = s; if (said != null) { said(s); } });
        place.Percent = n => Ui(delegate { bar.Value = n; });
        var t = new Thread(delegate() {
            string error = null;
            try { work(); } catch (Exception e) { error = Admin.Text(e); }
            Ui(delegate {
                busy = false;
                go.Enabled = close.Enabled = true;
                bar.Visible = false;
                if (error != null) { text.ForeColor = Red; text.Text = error; }
                ended(error);
            });
        });
        t.SetApartmentState(ApartmentState.STA);
        t.Start();
    }
}
