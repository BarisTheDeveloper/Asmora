// What tools/make_dist.ps1 does with finished programs; it compiles this file. Not part of a release.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static class AsmoraProgram {
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr BeginUpdateResource(string file, bool delete);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort language, byte[] data, int size);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool EndUpdateResource(IntPtr h, bool discard);

    // length, length of the value, 1 for text, the key, the value, then the children; each part
    // starts at a multiple of 4
    static byte[] Block(string key, byte[] value, bool text, params byte[][] children) {
        var all = new List<byte>();
        all.AddRange(new byte[2]);
        all.AddRange(BitConverter.GetBytes((ushort)(text ? value.Length / 2 : value.Length)));
        all.AddRange(BitConverter.GetBytes((ushort)(text ? 1 : 0)));
        all.AddRange(Encoding.Unicode.GetBytes(key + "\0"));
        while (all.Count % 4 != 0) { all.Add(0); }
        all.AddRange(value);
        foreach (var c in children) {
            while (all.Count % 4 != 0) { all.Add(0); }
            all.AddRange(c);
        }
        var bytes = all.ToArray();
        BitConverter.GetBytes((ushort)bytes.Length).CopyTo(bytes, 0);
        return bytes;
    }
    static byte[] Line(string key, string value) { return Block(key, Encoding.Unicode.GetBytes(value + "\0"), true); }

    // name and version, as Windows shows them under Properties, Details
    public static void Describe(string file, string version, string description) {
        var n = version.Split('-')[0].Split('.');
        int high = int.Parse(n[0]) << 16 | int.Parse(n[1]), low = int.Parse(n[2]) << 16;
        var numbers = new List<byte>();
        foreach (int v in new[] { unchecked((int)0xFEEF04BD), 0x10000, high, low, high, low, 0x3F, 0, 0x40004, 1, 0, 0, 0 }) { numbers.AddRange(BitConverter.GetBytes(v)); }
        string name = Path.GetFileName(file);
        var data = Block("VS_VERSION_INFO", numbers.ToArray(), false,
            Block("StringFileInfo", new byte[0], true, Block("040904B0", new byte[0], true,
                Line("CompanyName", "BarisTheDeveloper"), Line("FileDescription", description), Line("FileVersion", version),
                Line("InternalName", name), Line("LegalCopyright", "Apache License 2.0 with LLVM Exceptions"),
                Line("OriginalFilename", name), Line("ProductName", "Asmora"), Line("ProductVersion", version))),
            Block("VarFileInfo", new byte[0], true, Block("Translation", new byte[] { 9, 4, 0xB0, 4 }, false)));
        // a virus scanner can hold a new program for a moment
        for (int again = 0; ; again++) {
            IntPtr h = BeginUpdateResource(file, false);
            if (h != IntPtr.Zero && UpdateResource(h, (IntPtr)16, (IntPtr)1, 1033, data, data.Length) && EndUpdateResource(h, false)) { return; }
            var e = new Win32Exception();
            if (again == 20) { throw e; }
            System.Threading.Thread.Sleep(100);
        }
    }

    // the bytes of a program without its signature: that is behind everything else, and the header
    // has its place and a checksum
    static byte[] Bare(string file) {
        var b = File.ReadAllBytes(file);
        int pe = BitConverter.ToInt32(b, 60);
        if (BitConverter.ToUInt32(b, pe) != 0x4550 || BitConverter.ToUInt16(b, pe + 24) != 0x20B) { throw new InvalidDataException("not a 64-bit program: " + file); }
        int entry = pe + 24 + 112 + 4 * 8, at = BitConverter.ToInt32(b, entry), size = BitConverter.ToInt32(b, entry + 4);
        if (at != 0) {
            if (size <= 0 || (long)at + size != b.Length) { throw new InvalidDataException("something is behind the signature: " + file); }
            Array.Resize(ref b, at);
        }
        Array.Clear(b, entry, 8);
        Array.Clear(b, pe + 24 + 64, 4);
        return b;
    }
    public static bool Same(string a, string b) {
        byte[] x = Bare(a), y = Bare(b);
        if (x.Length != y.Length) { return false; }
        for (int i = 0; i < x.Length; i++) { if (x[i] != y[i]) { return false; } }
        return true;
    }
}
