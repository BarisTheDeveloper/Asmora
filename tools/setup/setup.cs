// The installer: one program with the whole ZIP file of a release in it (docs/RELEASING.md).
// tools/make_dist.ps1 compiles it, with common.cs, with the C# compiler that is part of Windows.
//   asmora-VERSION-setup.exe [OPTIONS]            a window; Windows asks for permission
//   asmora-VERSION-setup.exe --quiet [OPTIONS]    without; from a terminal of an administrator
//       --to FOLDER  --user (only for this user, no administrator)  --no-path  --no-vscode
//   asmora-VERSION-setup.exe --verify             only check the files that are in it
// For tests: --path-key and --app-key, registry keys below HKEY_CURRENT_USER, and --split, the second
// process that otherwise has the rights of an administrator, without them.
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

[assembly: AssemblyTitle("Asmora Setup")]
[assembly: AssemblyDescription("Installs the Asmora programming language")]

class Installer : Place {
    public bool AddPath = true, Editor = true;
    public Manifest New;
    public long Size;
    readonly Dictionary<string, byte[]> files = new Dictionary<string, byte[]>();
    byte[] list;

    // everything out of this program into memory, and every file is compared with its checksum
    public void Load() {
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("asmora.zip"))
        using (var zip = new ZipArchive(s, ZipArchiveMode.Read)) {
            foreach (var e in zip.Entries) {
                var m = new MemoryStream();
                using (var r = e.Open()) { r.CopyTo(m); }
                string name = e.FullName.Substring("Asmora/".Length);
                if (name == "manifest.json") { list = m.ToArray(); } else { files[name] = m.ToArray(); }
                Size += m.Length;
            }
        }
        New = list == null ? null : Manifest.Read(Encoding.UTF8.GetString(list));
        if (New == null || New.Paths.Count != files.Count) { throw new Refused("This installer is damaged. Download it again."); }
        using (var sha = SHA256.Create()) {
            foreach (string p in New.Paths) {
                if (!files.ContainsKey(p) || BitConverter.ToString(sha.ComputeHash(files[p])).Replace("-", "").ToLowerInvariant() != New.Sums[p]) {
                    throw new Refused("This installer is damaged (" + p + "). Download it again.");
                }
            }
        }
    }

    // the folder as a whole path, or an error
    void Settle() {
        try { To = Path.GetFullPath(Environment.ExpandEnvironmentVariables(To.Trim().Trim('"'))).TrimEnd('\\'); }
        catch (Exception e) { throw new Refused("That is no folder: " + To + " (" + e.Message + ")"); }
        if (To.Length < 4) { throw new Refused("Choose a folder, not a whole drive: " + To); }
        if (To.Contains(";")) { throw new Refused("A folder with ; in its name cannot be in PATH: " + To); }
        if (File.Exists(To)) { throw new Refused("That is a file: " + To); }
    }
    // everything; asks for permission if it takes an administrator. VS Code is set up by the user's
    // own process: extensions belong to a user.
    public void Install() {
        Settle();
        if (NeedsAdmin) { Admin.Run("--to \"" + To + "\"" + (AddPath ? "" : " --no-path"), this); } else { Files(); }
        if (Editor) { VsCode(); }
        Percent(100);
    }
    // files, PATH and the entry in Settings
    public void Files() {
        Settle();
        Manifest old = null;
        if (Directory.Exists(To) && Directory.GetFileSystemEntries(To).Length > 0) {
            old = Manifest.In(To);
            if (old == null) { throw new Refused("This folder has other files in it, and no Asmora: " + To); }
            var mine = new HashSet<string>(old.Paths, StringComparer.OrdinalIgnoreCase);
            foreach (string p in New.Paths) {
                if (!mine.Contains(p) && (File.Exists(At(p)) || Directory.Exists(At(p)))) { throw new Refused("This file is not from Asmora and would be overwritten: " + At(p)); }
            }
            CheckNotRunning(old, null);
            Say("Replacing Asmora " + old.Version + " in " + To);
            foreach (string p in old.Paths) { if (File.Exists(At(p))) { File.Delete(At(p)); } }
        } else { Say("Installing Asmora " + New.Version + " to " + To); }
        int done = 0;
        foreach (string p in New.Paths) {
            Directory.CreateDirectory(Path.GetDirectoryName(At(p)));
            using (var f = new FileStream(At(p), FileMode.CreateNew, FileAccess.Write)) { f.Write(files[p], 0, files[p].Length); }
            Percent(++done * 80 / New.Paths.Count);
        }
        File.WriteAllBytes(At("manifest.json"), list);
        if (old != null) { RemoveEmptyFolders(old.Paths); }
        if (AddPath) { ChangePath(true); } else { Say("PATH was not changed. The programs are in " + To + @"\bin"); }
        AddApp(New.Version, Size);
        Percent(90);
    }
    void VsCode() {
        string pack = New.Paths.Find(p => p.EndsWith(".vsix"));
        if (Code.Find() == null || pack == null) { Say("VS Code was not found, so its extension was not installed."); return; }
        Say(Code.Run("--install-extension \"" + At(pack) + "\" --force") ? "The VS Code extension was installed. Restart VS Code if it is open." : "VS Code did not take the extension. Install " + At(pack) + " by hand.");
    }
}

class SetupWindow : BaseWindow {
    readonly Installer work;
    readonly Label where = new Label();
    readonly TextBox folder = new TextBox();
    readonly Button browse = new Button();
    readonly CheckBox path = new CheckBox(), editor = new CheckBox(), me = new CheckBox();
    readonly List<string> said = new List<string>();
    bool done;

    public SetupWindow(Installer w) : base("Asmora Setup", "Asmora " + w.New.Version, 396) {
        work = w;
        SuspendLayout();
        where.SetBounds(28, 164, 504, 20); where.Text = "&Folder";
        folder.SetBounds(28, 186, 404, 26); folder.Text = work.To;
        browse.SetBounds(440, 185, 92, 28); browse.Text = "&Change...";
        path.SetBounds(28, 226, 504, 24); path.Text = "&Add to PATH, so that \"asmora\" works in every terminal"; path.Checked = work.AddPath;
        bool code = Code.Find() != null;
        editor.SetBounds(28, 252, 504, 24); editor.Enabled = code; editor.Checked = code && work.Editor;
        editor.Text = code ? "Set up &VS Code: suggestions, errors and a Run button" : "Set up VS Code (it is not installed on this computer)";
        me.SetBounds(28, 278, 504, 24); me.Text = "Only for &me, without administrator rights"; me.Checked = work.ForMe;
        go.FlatAppearance.BorderColor = Ink;
        Controls.AddRange(new Control[] { where, folder, browse, path, editor, me });
        folder.TextChanged += delegate { Look(); };
        me.CheckedChanged += delegate {
            if (string.Equals(folder.Text, Place.FolderFor(!me.Checked), StringComparison.OrdinalIgnoreCase)) { folder.Text = Place.FolderFor(me.Checked); }
            Look();
        };
        browse.Click += delegate {
            using (var d = new FolderBrowserDialog { Description = "Asmora goes into a folder \"Asmora\" in the one that you choose." }) {
                if (d.ShowDialog(this) == DialogResult.OK) { folder.Text = Path.GetFileName(d.SelectedPath).Equals("Asmora", StringComparison.OrdinalIgnoreCase) ? d.SelectedPath : Path.Combine(d.SelectedPath, "Asmora"); }
            }
        };
        go.Click += delegate { if (done) { Terminal(); } else { Run(); } };
        Look();
        ResumeLayout(false);
        PerformLayout();
        ActiveControl = go;
    }
    // is there an Asmora already?
    void Look() {
        Manifest old = null;
        try { old = Manifest.In(folder.Text); } catch (Exception) { }     // half a path while it is typed
        go.Text = old == null ? "&Install" : "&Update";
        where.Text = old == null ? "&Folder" : "&Folder (Asmora " + old.Version + " is there and will be replaced)";
        text.ForeColor = Ink;
        text.Text = string.Format("{0:0.0} MB. ", work.Size / 1048576.0) + (me.Checked ? "For your user only." : "For everybody on this computer. Windows will ask for permission.");
    }
    void Fields(bool on) {
        foreach (Control c in new Control[] { folder, browse, path, me }) { c.Enabled = on; }
        editor.Enabled = on && Code.Find() != null;
    }
    void Run() {
        Fields(false);
        said.Clear();
        work.To = folder.Text; work.AddPath = path.Checked; work.Editor = editor.Checked; work.ForMe = me.Checked;
        Start(work, work.Install, said.Add, Ended);
    }
    void Ended(string error) {
        if (error != null) { Fields(true); return; }
        done = true;
        title.Text = "Asmora " + work.New.Version + " is installed";
        foreach (Control c in new Control[] { where, folder, browse, path, editor, me }) { c.Visible = false; }
        text.SetBounds(text.Left, text.Top, text.Width, go.Top - text.Top - 8);
        string vs = said.Find(s => s.Contains("VS Code")), other = "";
        if (!work.ForMe && Manifest.In(Place.FolderFor(true)) != null) { other = "An older Asmora is still in " + Place.FolderFor(true) + ". You can remove it.\r\n\r\n"; }
        text.Text = "Try it in a new terminal:\r\n\r\n    asmora new hello\r\n    asmora run hello\r\n\r\n" + (vs == null ? "" : vs + "\r\n\r\n") + other + "To remove it: Settings, Apps, Asmora.";
        go.Text = "Open a &terminal"; close.Text = "Close";
        var guide = new LinkLabel { Text = "Beginner guide", AutoSize = true, LinkColor = Red, Location = new Point(text.Left, go.Top + (go.Height - 20) / 2) };
        guide.LinkClicked += delegate { Open("https://github.com/BarisTheDeveloper/Asmora/blob/HEAD/docs/BEGINNER_GUIDE.md", null, null); };
        Controls.Add(guide);
        guide.BringToFront();
        go.Focus();
    }
    void Terminal() {
        // this program has the old PATH, and so has what it starts
        Environment.SetEnvironmentVariable("PATH", work.To + @"\bin;" + Environment.GetEnvironmentVariable("PATH"));
        Open(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/k asmora --version", Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));
    }
    void Open(string what, string args, string dir) {
        try { Process.Start(new ProcessStartInfo(what, args ?? "") { WorkingDirectory = dir ?? "", UseShellExecute = true }); }
        catch (Exception e) { MessageBox.Show(this, e.Message, Text); }
    }
}

static class Program {
    [STAThread]
    static int Main(string[] args) {
        var w = new Installer();
        bool quiet = args.Contains("--quiet"), verify = false;
        string report = null;
        try {
            for (int i = 0; i < args.Length; i++) {
                string a = args[i].ToLowerInvariant();
                if (a == "--quiet") { quiet = true; }
                else if (a == "--verify") { quiet = verify = true; }
                else if (a == "--no-path") { w.AddPath = false; }
                else if (a == "--no-vscode") { w.Editor = false; }
                else if (a == "--to" && i + 1 < args.Length) { w.To = args[++i]; }
                else if (a == "--report" && i + 1 < args.Length) { report = args[++i]; }
                else if (!w.Option(args, ref i)) { throw new Refused("unknown option: " + args[i] + "\noptions: --quiet --to FOLDER --user --no-path --no-vscode --verify"); }
            }
            if (w.To == null) { w.To = Place.FolderFor(w.ForMe); }
            if (report != null) { return Admin.Report(report, w, delegate { w.Load(); w.Files(); }); }
            w.Load();
            if (verify) { Console.WriteLine("Asmora {0}: all {1} files are as released", w.New.Version, w.New.Paths.Count); return 0; }
            if (quiet) {
                if (w.NeedsAdmin && !w.Split) { throw new Refused("this needs a terminal that was started as administrator; or add --user to install only for you"); }
                w.Say = Console.WriteLine;
                w.Install();
                return 0;
            }
        } catch (Exception e) {
            if (quiet) { Console.Error.WriteLine("error: " + e.Message); }
            else { MessageBox.Show(e.Message, "Asmora Setup", MessageBoxButtons.OK, MessageBoxIcon.Error); }
            return 1;
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new SetupWindow(w));
        return 0;
    }
}
