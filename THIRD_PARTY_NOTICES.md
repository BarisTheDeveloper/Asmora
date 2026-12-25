# Third-party notices

What is in an Astra download and was not written for Astra. Everything else in it (the
compilers, the linker, the language server, the runtime, the standard library, the editor
extension, examples and documents) is Astra's own; `docs/LICENSING.md` says under which
terms.

## NASM 3.02

| | |
|---|---|
| What | the assembler, `tools\nasm\nasm.exe`, unchanged |
| From | `https://www.nasm.us/pub/nasm/releasebuilds/3.02/win64/nasm-3.02-win64.zip` |
| Says | `NASM version 3.02 compiled on Jun 28 2026` |
| SHA-256 | `04ec2385879f7e1c45dbe76c4020970555de48eeb97c23f59620ede061328f51` |
| Copyright | 1996-2025 the NASM Authors |
| Licence | 2-clause BSD (`BSD-2-Clause`), the text is in `tools\nasm\LICENSE` |

The licence allows giving the program to others when its text goes with it; that is what
the file beside it is for.

`nasm.exe` was built with mingw-w64 and contains start-up and support code of it. The
notices of that project are at
`https://github.com/mingw-w64/mingw-w64/blob/master/COPYING.MinGW-w64-runtime/COPYING.MinGW-w64-runtime.txt`
and belong into this folder as `tools\nasm\COPYING.MinGW-w64-runtime.txt`. If your copy of
Astra does not have that file, it was not made for the public (`docs/LICENSING.md`).

NASM is a separate program that Astra starts. It adds nothing of its own to the programs
that you compile.

## Not included

* **Microsoft's linker and the Windows SDK**: not needed, not included. Astra links with its
  own linker, which uses no Microsoft file.
* **Git**: needed only for packages from GitHub, to be installed by the user.
* **Parts of Windows**: `kernel32.dll` for every program, and the C runtime of Windows 10 and
  later (`ucrt`) for `nasm.exe`.

## Only in the source repository

* `tools/nasm/ndisasm.exe`: the disassembler of the same NASM, same licence, used by hand.
* Python, Node.js, Bash and Git are used by scripts and tests and are not in the repository.
