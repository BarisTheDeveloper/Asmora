# Licensing

**Astra has no licence yet.** Until there is one, nobody but its author has the right to
copy, change or pass on Astra, even though the source can be read on GitHub. This page has
what is needed to decide; the choice is the author's, and none is made here.

## What there is

| Part | Whose | In a download |
|---|---|---|
| compilers, linker, language server, tools, tests, documents, examples | Astra | yes |
| the runtime, `runtime/` | Astra | yes, and **a part of it is in every program that a user compiles** |
| the standard library, `std/` | Astra | the same |
| the VS Code extension, `editors/vscode/` | Astra | yes |
| NASM 3.02 | the NASM Authors, 2-clause BSD | yes |
| mingw-w64 start-up code and zlib 1.3.1 inside `nasm.exe` | those projects, permissive licences | yes |

Checked on 2026-12-26: the repository has no licence file for Astra, no file of it says that
it comes from another project, and all commits are by the author. The only foreign files are
those in `tools/nasm/`. `THIRD_PARTY_NOTICES.md` has the details.

## What third parties require

* **NASM**: its licence text goes with it. It is in `tools\nasm\LICENSE` of every download.
* **mingw-w64**: its notices go with programs that contain its code. They are in
  `tools\nasm\COPYING.MinGW-w64-runtime.txt`, from the project itself.
* **zlib**: asks for nothing where only the program is given on; its text is there anyway,
  `tools\nasm\LICENSE.zlib`.
* **Microsoft**: nothing. Its linker and libraries are neither included nor used for a
  release, and a release cannot be made of what Microsoft's linker made
  (`docs/RELEASING.md`).

These licences do not limit which licence Astra may have.

## The question that matters most: programs of users

Every compiled program contains the runtime and the parts of `std/` it uses. So the licence of
these two reaches into programs that others write. If people are to be free to sell or keep to
themselves what they write in Astra, the licence of `runtime/` and `std/` must allow that
without conditions on the program, by being permissive or by an exception that says so. A
permissive licence that asks for its text to go along (MIT, BSD) asks that of every program
too, unless there is such an exception.

## Choices

| | Others may | They have to | For Astra that means |
|---|---|---|---|
| **MIT** | do everything, also in closed products | keep the notice | shortest and best known; no word on patents; somebody may sell a closed Astra |
| **Apache-2.0** | the same | keep notices, say what was changed | also a patent grant; longer; the exception of LLVM for compiled programs is a model for `runtime/` and `std/` |
| **MPL-2.0** | use it in closed products | publish changes to Astra's own files | improvements of the compiler come back; programs of users stay free |
| **GPL-3.0** | use, change and pass on | publish the source of what they build on it | nobody can make a closed Astra; `runtime/` and `std/` **need** an exception, or programs of users fall under it |
| **Own terms** (free to use, not open source) | what the text says | what the text says | full control; needs a lawyer; many people and companies stay away |

Two licences are possible, too: one for the compiler and a freer one for `runtime/`, `std/`
and `examples/`.

The texts, from those who wrote them:
[MIT](https://opensource.org/license/mit),
[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) and the
[LLVM exception](https://llvm.org/LICENSE.txt),
[MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/),
[GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html).

This is an overview and no legal advice.

## When the decision is made

1. Put the text into `LICENSE`, with year and name of the copyright holder.
2. If `runtime/` and `std/` have other terms or an exception, put that into both folders and
   into the first section of `THIRD_PARTY_NOTICES.md`.
3. Put the short name (`"license": "..."`) into `editors/vscode/package.json`.
4. Change the first paragraph here and in `README.md`, and make the release again: the
   `license` in `manifest.json` is then no longer `undecided`.
