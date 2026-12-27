# Installing Asmora

You need Windows 10 (version 1903 or later) or Windows 11 on an x64 processor, and nothing
else: the assembler and the linker are in the download.
[Git](https://git-scm.com) is needed only for packages from GitHub.

## The installer

One file, `asmora-VERSION-setup.exe`, from <https://baristhedeveloper.github.io/Asmora/>. Start it, press
*Install*, say yes when Windows asks for permission, open a new terminal and go on with "Try it" below. It

* checks every file that is in it and copies them to `C:\Program Files\Asmora`,
* adds `C:\Program Files\Asmora\bin` to the `PATH` of the computer,
* installs the VS Code extension, if VS Code is there,
* makes an entry in *Settings, Apps*.

Start a newer one to update. Without administrator rights tick *Only for me*: Asmora goes to
`%LOCALAPPDATA%\Programs\Asmora` then, and into the `PATH` of your user.

It is not signed yet ([code signing policy](https://github.com/BarisTheDeveloper/Asmora/blob/HEAD/docs/CODE_SIGNING.md)), so Windows may show "Windows protected your PC": *More info*, *Run anyway*. Its
checksum is on the web page; `Get-FileHash` shows that of your file.

Without a window, for scripts, in a terminal that was started as administrator:

```powershell
Start-Process -Wait .\asmora-1.4.0-setup.exe "--quiet"
```

| Option | |
|---|---|
| `--quiet` | no window; exit code 0, or 1 with a message |
| `--user` | only for your user, no administrator |
| `--to FOLDER` | another folder; it has to be empty or have an Asmora in it |
| `--no-path`, `--no-vscode` | leaves `PATH` or VS Code alone |
| `--verify` | only checks the files in it |

The next two parts are about the ZIP file, which needs no administrator and no installing.

## 1. Download and extract

Get `asmora-VERSION-windows-x64.zip` and `SHA256SUMS.txt` from
<https://github.com/BarisTheDeveloper/Asmora/releases/latest>. To check the download, compare
this number with the one in `SHA256SUMS.txt`:

```powershell
Get-FileHash asmora-1.4.0-windows-x64.zip
```

Right-click the ZIP file, *Extract All*. That makes a folder `Asmora`. Extract it completely:
`asmora.exe` does not work from inside the ZIP file.

## 2. Install, or not

**Install**: double-click `install.cmd` in that folder, or in a terminal there:

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1
```

It checks every file, copies Asmora to `%LOCALAPPDATA%\Programs\Asmora` and adds the folder
`bin` in there to the `PATH` of your user. The extracted folder can go afterwards.

| Option | |
|---|---|
| `-To "D:\Tools\Asmora"` | another folder; it has to be empty or have an Asmora in it |
| `-NoPath` | leaves `PATH` alone |
| `-Verify` | only checks that no file is missing or damaged |

**Portable**: do not install. The folder works as it is, wherever it is, also on a USB stick
and with spaces or other letters in its path. Type the whole path, or add `bin` to `PATH`
yourself:

```powershell
D:\Asmora\bin\asmora.exe run hello.asmo
```

Windows may warn about programs from the internet, because they are not signed.

## 3. Try it

In a **new** terminal (one that was open before does not know the new `PATH`):

```powershell
asmora --version
```
```powershell
asmora new hello
```
```powershell
asmora run hello
```

It prints `Hello, Asmora!`. Go on with `BEGINNER_GUIDE.md`; for VS Code see
`EDITOR_SETUP.md` (the extension is in the folder `editors`).

## Newer versions

Start the new installer. Or extract the new ZIP file and run its `install.cmd`. It finds the Asmora that is there,
replaces its files and leaves your own files and `PATH` as they are. Close editors that
use Asmora first. A portable folder is replaced by hand.

## Coming from Astra 1.0.0

Until version 1.0.0 the language was called Astra. Asmora goes into a folder of its own and does
not touch the old one, which you can remove:

```powershell
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\Astra\uninstall.ps1"
```

To move a program, let its files end in `.asmo` instead of `.ast` (also behind `#use`), and call
`astra.toml` and `astra.lock` `asmora.toml` and `asmora.lock`. The language is the same.

## Removing it

*Settings, Apps, Asmora, Uninstall*, or start `uninstall.exe` in the folder of Asmora. It removes the
files of Asmora, its entry in `PATH` and, if you leave the tick there, the VS Code extension. Files that
you added or changed stay. `uninstall.exe --quiet` does it without a window. An Asmora that
`install.cmd` installed is not in *Settings*; its `uninstall.exe` works the same way.

Downloaded packages are in `%LOCALAPPDATA%\Asmora` (or `%ASMORA_HOME%`); delete that folder,
too, if you do not need them.

## What is in the folder

```
bin\asmora.exe         what you type: compiles single files, starts the others
bin\asmorac.exe        projects, tests and packages
bin\asmora-lsp.exe     for editors, and `asmora fmt`
std\                  the standard library, in Asmora
runtime\runtime.obj   what every program needs: memory, printing, files
tools\nasm\           NASM, the assembler
tools\asmora-link.exe  the linker
toolchain.conf        where these are, seen from this file
examples\ docs\ editors\
uninstall.exe         removes all of it
manifest.json         every file with its checksum
```

Asmora finds its parts from where `asmora.exe` is. It never looks for an assembler or a linker in
`PATH`, so a NASM or Visual Studio that you have is not touched and not used.

## When something is wrong

| Message | |
|---|---|
| `'asmora' is not recognized` | open a new terminal; or `bin` is not in `PATH` |
| `a part of Asmora is missing: ...` | the ZIP file was not extracted completely, or a virus scanner took the file away: extract again |
| `cannot start a part of Asmora (is it damaged?)` | the same; `install.ps1 -Verify` lists damaged files |
| `toolchain.conf not found` | `asmora.exe` was moved out of its folder; the whole folder has to stay together |
| `packages from GitHub need Git` | install Git, open a new terminal |
| `cannot replace ...: the file is in use` | the program that you compile is still running |
| `running scripts is disabled` | use the line with `-ExecutionPolicy Bypass` above |

Debug information for Visual Studio or WinDbg (`.pdb`) is made only with Microsoft's
linker: if you have it, `BUILDING.md` in the repository says how to use it.
