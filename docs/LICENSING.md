# Licensing

Asmora is under the **Apache License 2.0 with LLVM Exceptions**, the licence of LLVM and Clang.
The author chose it on 2026-12-26. The text is in `LICENSE`; its short name is
`Apache-2.0 WITH LLVM-exception`.

Copyright 2026 BarisTheDeveloper

## What that means

This is a summary and no legal advice; what counts is `LICENSE`.

**You write programs in Asmora.** They are yours. You may sell them, give them away or keep their
source to yourself, under any licence. Every compiled program contains the runtime and the parts of
the standard library it uses; the exception says that such parts, which get in by compiling, do
not even need the licence text beside them.

**You use Asmora**, at home, at school or in a company: free, for every purpose.

**You pass on Asmora itself**, changed or not, or build something on its source: you may, also in a
product that is sold and whose source is not shown. Then

* the licence text goes with it,
* files that you changed say so,
* the notices of copyright stay in the source.

**Patents**: everybody who contributes gives permission to use their patents that the contribution
needs. Who sues over patents in Asmora loses that permission.

**Name and guarantee**: the licence gives no right to the name, and there is no guarantee.

**Contributions**: what somebody sends in for Asmora is under the same licence, unless they say
otherwise (section 5 of `LICENSE`).

## What it covers

Everything in this repository except the files in `tools/nasm/`: compilers, linker, language server,
runtime, standard library, tools, tests, documents, examples and the VS Code extension.

## What third parties require

* **NASM**: its licence text goes with it. It is in `tools\nasm\LICENSE` of every download.
* **mingw-w64**: its notices go with programs that contain its code. They are in
  `tools\nasm\COPYING.MinGW-w64-runtime.txt`, from the project itself.
* **zlib**: asks for nothing where only the program is given on; its text is there anyway,
  `tools\nasm\LICENSE.zlib`.
* **Microsoft**: nothing. Its linker and libraries are neither included nor used for a
  release, and a release cannot be made of what Microsoft's linker made
  (`docs/RELEASING.md`).

None of these limits what may be done with Asmora or with programs made with it.

## Where the text comes from

Taken on 2026-12-26 and not changed: the Apache License from
`https://www.apache.org/licenses/LICENSE-2.0.txt`, the exceptions from
`https://llvm.org/LICENSE.txt`. The lines in brackets at the end of the Apache License are part
of its text, an example for others, and are not to be filled in.

The short name stands in `editors/vscode/package.json` and in `manifest.json` of a release
(`tools/make_dist.ps1`).
