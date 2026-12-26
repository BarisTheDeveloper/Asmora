// uninstall.exe in the folder of Asmora: removes its files, its entry in PATH and the one in
// Settings, Apps. Files that the user changed or added stay. tools/make_dist.ps1 compiles it.
//   uninstall.exe                              a window; Windows asks for permission if it is needed
//   uninstall.exe --quiet [--keep-path]        without
// --user, and for tests --path-key, --app-key and --split, as in setup.cs.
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

[assembly: AssemblyTitle("Asmora Uninstall")]
[assembly: AssemblyDescription("Removes the Asmora programming language")]

class Remover : Place {
    public bool KeepPath, Editor;
    public Action Removed = delegate { };
    public Manifest Old;
    const string Self = "uninstall.exe";

    public void Load() {
        To = Path.GetDirectoryName(Application.ExecutablePath).TrimEnd('\\');
        Old = Manifest.In(To);
        if (Old == null || To.Length < 4) { throw new Refused("There is no Asmora here, or its manifest.json is damaged: " + To); }
        if (!Test && !ForMe) { ForMe = !IsApp(); }      // not known as one for all users: install.ps1, or --user
    }
    public void Remove() {
        if (NeedsAdmin) { Admin.Run(KeepPath ? "--keep-path" : "", this); } else { Files(); }
        Removed();
        if (Editor) { Say(Code.Run("--uninstall-extension asmora-lang.asmora-language") ? "The VS Code extension was removed." : "The VS Code extension was not removed."); }
        Percent(100);
    }
    public void Files() {
        CheckNotRunning(Old, Self);
        Say("Removing Asmora " + Old.Version + " from " + To);
        Directory.SetCurrentDirectory(Environment.SystemDirectory);
        var kept = new List<string>();
        using (var sha = SHA256.Create()) {
            foreach (string p in Old.Paths) {
                if (p == Self || !File.Exists(At(p))) { continue; }
                if (BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(At(p)))).Replace("-", "").ToLowerInvariant() != Old.Sums[p]) { kept.Add(At(p)); continue; }
                File.SetAttributes(At(p), FileAttributes.Normal);
                File.Delete(At(p));
            }
        }
        Percent(70);
        RemoveEmptyFolders(Old.Paths);
        if (!KeepPath) { ChangePath(false); }
        RemoveApp();
        File.Delete(At("manifest.json"));
        foreach (string k in kept) { Say("You changed this file, so it stays: " + k); }
        Say("Asmora " + Old.Version + " was removed.");
        Percent(90);
    }
    // A program that runs cannot be deleted. The command processor of Windows does it when this one
    // has ended, and the folder if it is empty then. It is started by the process that had the
    // rights to remove the rest; the folder is in a variable because a path can have % and & in it.
    public void Vanish() {
        const string file = "\"%ASMORA_GONE%\\" + Self + "\"";
        var start = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "cmd.exe"),
            "/d /v:off /s /c \"(for /l %i in (1,1,60) do @if exist " + file + " (del /f /q " + file + " >nul 2>&1 & if exist " + file + " ping -n 2 127.0.0.1 >nul)) & rd \"%ASMORA_GONE%\"\"") {
            UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Environment.SystemDirectory };
        start.EnvironmentVariables["ASMORA_GONE"] = To;
        Process.Start(start).Dispose();
    }
}

class RemoveWindow : BaseWindow {
    readonly CheckBox editor = new CheckBox();
    public RemoveWindow(Remover w) : base("Asmora Uninstall", "Remove Asmora " + w.Old.Version, 290) {
        SuspendLayout();
        text.Text = "From " + w.To + "\r\nFiles that you added or changed stay, and so do your programs." + (w.NeedsAdmin ? " Windows will ask for permission." : "");
        editor.SetBounds(28, 172, 504, 24); editor.Text = "Remove the &VS Code extension, too";
        editor.Visible = editor.Checked = Code.Find() != null;
        go.Text = "&Remove";
        Controls.Add(editor);
        go.Click += delegate {
            w.Editor = editor.Checked;
            editor.Enabled = false;
            bool kept = false;
            Start(w, w.Remove, s => kept = kept || s.StartsWith("You changed"), delegate(string error) {
                editor.Enabled = true;
                if (error != null) { return; }
                title.Text = "Asmora was removed";
                text.Text = !kept ? "Downloaded packages, if there are any, are in %LOCALAPPDATA%\\Asmora." : "Files that you changed stay in " + w.To;
                editor.Visible = go.Visible = false;
                close.Text = "Close";
            });
        };
        ResumeLayout(false);
        PerformLayout();
        ActiveControl = close;
    }
}

static class Program {
    [STAThread]
    static int Main(string[] args) {
        var w = new Remover();
        bool quiet = args.Contains("--quiet"), removed = false;
        string report = null;
        try {
            for (int i = 0; i < args.Length; i++) {
                string a = args[i].ToLowerInvariant();
                if (a == "--quiet") { quiet = true; }
                else if (a == "--keep-path") { w.KeepPath = true; }
                else if (a == "--report" && i + 1 < args.Length) { report = args[++i]; }
                else if (!w.Option(args, ref i)) { throw new Refused("unknown option: " + args[i] + "\noptions: --quiet --keep-path --user"); }
            }
            w.Load();
            if (report != null) {
                int code = Admin.Report(report, w, w.Files);
                if (code == 0) { w.Vanish(); }
                return code;
            }
            if (quiet) {
                if (w.NeedsAdmin && !w.Split) { throw new Refused("this Asmora is for all users: use a terminal that was started as administrator"); }
                w.Say = Console.WriteLine;
                w.Remove();
                if (!w.Split) { w.Vanish(); }
                return 0;
            }
        } catch (Exception e) {
            if (quiet) { Console.Error.WriteLine("error: " + e.Message); }
            else { MessageBox.Show(e.Message, "Asmora Uninstall", MessageBoxButtons.OK, MessageBoxIcon.Error); }
            return 1;
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool admin = !w.NeedsAdmin;
        w.Removed = delegate { removed = true; };
        Application.Run(new RemoveWindow(w));
        if (removed && admin) { w.Vanish(); }
        return 0;
    }
}
