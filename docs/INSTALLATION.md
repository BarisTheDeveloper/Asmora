# Installing Astra

You need Windows 10 (version 1903 or later) or Windows 11 on an x64 processor, and nothing
else: the assembler and the linker are in the download. No administrator rights.
[Git](https://git-scm.com) is needed only for packages from GitHub.

## 1. Download and extract

Get `astra-VERSION-windows-x64.zip` and `SHA256SUMS.txt` from
<https://github.com/BarisTheDeveloper/AstraLang/releases/latest>. To check the download, compare
this number with the one in `SHA256SUMS.txt`:

```powershell
Get-FileHash astra-1.0.0-windows-x64.zip
```

Right-click the ZIP file, *Extract All*. That makes a folder `Astra`. Extract it completely:
`astra.exe` does not work from inside the ZIP file.

## 2. Install, or not

**Install**: double-click `install.cmd` in that folder, or in a terminal there:

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1
```

It checks every file, copies Astra to `%LOCALAPPDATA%\Programs\Astra` and adds the folder
`bin` in there to the `PATH` of your user. The extracted folder can go afterwards.

| Option | |
|---|---|
| `-To "D:\Tools\Astra"` | another folder; it has to be empty or have an Astra in it |
| `-NoPath` | leaves `PATH` alone |
| `-Verify` | only checks that no file is missing or damaged |

**Portable**: do not install. The folder works as it is, wherever it is, also on a USB stick
and with spaces or other letters in its path. Type the whole path, or add `bin` to `PATH`
yourself:

```powershell
D:\Astra\bin\astra.exe run hello.ast
```

Windows may warn about programs from the internet, because they are not signed.

## 3. Try it

In a **new** terminal (one that was open before does not know the new `PATH`):

```powershell
astra --version
```
```powershell
astra new hello
```
```powershell
astra run hello
```

It prints `Hello, Astra!`. Go on with `BEGINNER_GUIDE.md`; for VS Code see
`EDITOR_SETUP.md` (the extension is in the folder `editors`).

## Newer versions

Extract the new ZIP file and run its `install.cmd`. It finds the Astra that is there,
replaces its files and leaves your own files and `PATH` as they are. Close editors that
use Astra first. A portable folder is replaced by hand.

## Removing it

```powershell
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\Astra\uninstall.ps1"
```

It removes the files of Astra and its entry in `PATH`. Files that you added or changed stay.
Downloaded packages are in `%LOCALAPPDATA%\Astra` (or `%ASTRA_HOME%`); delete that folder,
too, if you do not need them.

## What is in the folder

```
bin\astra.exe         what you type: compiles single files, starts the others
bin\astrac.exe        projects, tests and packages
bin\astra-lsp.exe     for editors, and `astra fmt`
std\                  the standard library, in Astra
runtime\runtime.obj   what every program needs: memory, printing, files
tools\nasm\           NASM, the assembler
tools\astra-link.exe  the linker
toolchain.conf        where these are, seen from this file
examples\ docs\ editors\
manifest.json         every file with its checksum
```

Astra finds its parts from where `astra.exe` is. It never looks for an assembler or a linker in
`PATH`, so a NASM or Visual Studio that you have is not touched and not used.

## When something is wrong

| Message | |
|---|---|
| `'astra' is not recognized` | open a new terminal; or `bin` is not in `PATH` |
| `a part of Astra is missing: ...` | the ZIP file was not extracted completely, or a virus scanner took the file away: extract again |
| `cannot start a part of Astra (is it damaged?)` | the same; `install.ps1 -Verify` lists damaged files |
| `toolchain.conf not found` | `astra.exe` was moved out of its folder; the whole folder has to stay together |
| `packages from GitHub need Git` | install Git, open a new terminal |
| `cannot replace ...: the file is in use` | the program that you compile is still running |
| `running scripts is disabled` | use the line with `-ExecutionPolicy Bypass` above |

Debug information for Visual Studio or WinDbg (`.pdb`) is made only with Microsoft's
linker: if you have it, `BUILDING.md` in the repository says how to use it.
