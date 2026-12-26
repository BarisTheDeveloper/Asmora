# Platform Support

## Supported today

| Property | Value |
|----------|-------|
| Host | Windows x86-64 (Windows 10 version 1903 or later, Windows 11) |
| Target | Windows x86-64, PE/COFF, console subsystem |
| Object format | COFF via `nasm -f win64` |
| Linker | Asmora's own, `asmora-link.exe` (`docs/LINKER.md`), or MSVC `link.exe` |
| Imports | `kernel32.dll` only (runtime is freestanding) |
| Calling convention | Microsoft x64 |
| Output | `build/<name>.exe`, no CRT dependency, no CRT startup |

The compiler binary itself (`build/asmora.exe`) is also NASM-written and links
against `kernel32` alone.

## Not supported

* **ARM64** — no code generator exists. It is not partially supported, not
  "experimental": there is simply no backend. The compiler prints nothing
  about ARM64 because it cannot target it.
* **Linux / macOS** — the runtime, ABI and object format are Windows-specific.
  A port would need a new runtime, a new calling-convention mapping and ELF or
  Mach-O emission.
* **32-bit x86** — no.
* **UEFI / freestanding kernels** — no.

## Toolchain requirements

To use an Asmora download: nothing. NASM and the linker are in it, `toolchain.conf` names them
with relative paths, and the folder can be anywhere. Git is needed for packages from GitHub.

To work on Asmora itself: `docs/BUILDING.md`.

## Verification performed

* `nasm -v` → NASM 3.02
* `link.exe` → MSVC 14.52.37025, SDK 10.0.26100.0
* the section `self-dist` of the test suite: a download on a `PATH` with nothing but Windows in it
* `asmora build examples/hello.asmo` → 3.5 KB PE that prints `Hello, Asmora!`
* Runtime links with `/NODEFAULTLIB kernel32.lib` and no CRT initialisers
