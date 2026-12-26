#!/usr/bin/env python3
"""Discover the local Windows toolchain and write toolchain.conf for asmora.exe.

Keys written (absolute paths, no trailing slash on libs):
  nasm=<path to nasm.exe>
  link=<path to MSVC link.exe>
  libs=<um/x64>;<ucrt/x64>;<msvc/lib/x64>
  runtime=runtime\\runtime.obj      (relative to the compiler directory)

The compiler reads this file from its own directory, so the repository stays
relocatable as long as the toolchain paths stay valid. A nasm or link that is not a full
path starts at the folder of toolchain.conf.

  python tools/setup_toolchain.py                 Microsoft's linker, if there is one
  python tools/setup_toolchain.py --link PATH     another one: asmora-link.exe of an Asmora
                                                  download (tools\\asmora-link.exe) or of
                                                  tools/build_linker.sh; needs no libraries
"""
import glob
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def find_nasm():
    candidates = [
        os.path.join(ROOT, "tools", "nasm", "nasm.exe"),
    ]
    candidates += sorted(glob.glob(os.path.join(ROOT, "tools", "nasm*", "nasm.exe")))
    for c in candidates:
        if os.path.isfile(c):
            return c
    return None


def find_link():
    patterns = [
        r"C:\Program Files\Microsoft Visual Studio\*\*\VC\Tools\MSVC\*\bin\Hostx64\x64\link.exe",
        r"C:\Program Files (x86)\Microsoft Visual Studio\*\*\VC\Tools\MSVC\*\bin\Hostx64\x64\link.exe",
    ]
    hits = []
    for p in patterns:
        hits += glob.glob(p)
    if not hits:
        return None

    def ver(path):
        parts = path.split(os.sep)
        for part in parts:
            if part.count(".") == 2 and part[0].isdigit():
                return tuple(int(x) for x in part.split("."))
        return (0,)

    hits.sort(key=ver)
    return hits[-1]


def find_msvc_libdir(link):
    # ...\MSVC\<ver>\bin\Hostx64\x64\link.exe -> ...\MSVC\<ver>\lib\x64
    ver_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(link))))
    cand = os.path.join(ver_dir, "lib", "x64")
    return cand if os.path.isdir(cand) else None


def find_sdk_libs():
    um = sorted(glob.glob(r"C:\Program Files (x86)\Windows Kits\10\Lib\*\um\x64"))
    ucrt = sorted(glob.glob(r"C:\Program Files (x86)\Windows Kits\10\Lib\*\ucrt\x64"))
    return (um[-1] if um else None), (ucrt[-1] if ucrt else None)


def main():
    nasm = find_nasm()
    if not nasm:
        sys.exit("nasm.exe not found under tools/ (docs/BUILDING.md says where it is from).")
    if len(sys.argv) == 3 and sys.argv[1] == "--link":
        link = os.path.abspath(sys.argv[2])
        if not os.path.isfile(link):
            sys.exit("no such file: " + link)
        libs = ""
    elif len(sys.argv) > 1:
        sys.exit("usage: setup_toolchain.py [--link PATH]")
    else:
        link = find_link()
        msvc_lib = find_msvc_libdir(link) if link else None
        um, ucrt = find_sdk_libs()
        if not (link and msvc_lib and um and ucrt):
            sys.exit("Microsoft's linker and libraries were not found. Install the Visual Studio\n"
                     "C++ build tools, or name the linker of an Asmora download:\n"
                     "  python tools/setup_toolchain.py --link PATH\\tools\\asmora-link.exe")
        libs = "%s;%s;%s" % (um, ucrt, msvc_lib)

    conf = os.path.join(ROOT, "toolchain.conf")
    with open(conf, "w", encoding="utf-8") as f:
        f.write("nasm=%s\n" % nasm)
        f.write("link=%s\n" % link)
        f.write("libs=%s\n" % libs)
        f.write("runtime=%s\n" % os.path.join("runtime", "runtime.obj"))
    print("wrote", conf)
    print("  nasm:", nasm)
    print("  link:", link)


if __name__ == "__main__":
    main()
