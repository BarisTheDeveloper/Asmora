# Third-party notices

What is in an Asmora download and was not written for Asmora. Everything else in it (the
compilers, the linker, the language server, the runtime, the standard library, the editor
extension, examples and documents) is Asmora's own, under the Apache License 2.0 with LLVM
Exceptions (`LICENSE`).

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

### Inside `nasm.exe`

| | |
|---|---|
| What | start-up and support code of the mingw-w64 runtime, with which `nasm.exe` was built |
| Licence | several permissive ones; all their notices are in `tools\nasm\COPYING.MinGW-w64-runtime.txt` |
| Text from | `https://github.com/mingw-w64/mingw-w64`, `COPYING.MinGW-w64-runtime/`, unchanged, taken on 2026-12-26 |

`nasm.exe` does not say which version of mingw-w64 it was built with, so these are the notices
of the current one.

| | |
|---|---|
| What | zlib 1.3.1, in the version that is part of the source of NASM 3.02 |
| Copyright | 1995-2022 Jean-loup Gailly and Mark Adler |
| Licence | zlib licence, the text is in `tools\nasm\LICENSE.zlib` |
| Text from | `https://github.com/netwide-assembler/nasm`, tag `nasm-3.02`, `zlib/LICENSE`, unchanged |

NASM is a separate program that Asmora starts. It adds nothing of its own to the programs
that you compile.

## Not included

* **Microsoft's linker and the Windows SDK**: not needed, not included. Asmora links with its
  own linker, which uses no Microsoft file.
* **Git**: needed only for packages from GitHub, to be installed by the user.
* **Parts of Windows**: `kernel32.dll` for every program, and the C runtime of Windows 10 and
  later (`ucrt`) for `nasm.exe`.

## Only in the source repository

* `tools/nasm/ndisasm.exe`: the disassembler of the same NASM, same licence, used by hand.
* Python, Node.js, Bash and Git are used by scripts and tests and are not in the repository.
