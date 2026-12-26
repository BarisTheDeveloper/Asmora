# Making a release

A release is the ZIP file for users, its checksums and its manifest. Making it publishes
nothing.

## Before

1. The version is right in `VERSION`, `compiler/main.asm`, `selfhost/80_driver.asmo`,
   `lsp/99_server.asmo`, `linker/asmora-link.asmo`, `editors/vscode/package.json`, and in the file
   names in `docs/EDITOR_SETUP.md` and `docs/INSTALLATION.md`. The scripts refuse programs
   that say another version than `VERSION`.
2. Everything is committed, and the whole suite passes: `bash tests/run_tests.sh`.
3. `LICENSE` is there; it goes into the ZIP file and the extension (`docs/LICENSING.md`).

## Making it

```bash
bash tools/make_release.sh          # or with another folder than build/release
```

It needs what building needs (`docs/BUILDING.md`) and Node.js, takes some minutes, and works in a
new clone of the last commit, so nothing uncommitted and nothing from your `build/` gets in:

1. The compilers are made with the linker of your `toolchain.conf`; the self-hosted one has to
   reproduce itself (`tools/bootstrap.sh`). Then Asmora's linker is made.
2. Compilers, linker and language server are made again, now linked by Asmora's linker. The
   linker has to reproduce itself, and the compilers have to be the same as in step 1 (their
   code) and the same when made twice (the files).
3. `tools/make_dist.ps1` makes the folder. It stops if `nasm.exe` is not the one in
   `tools/nasm/SHA256SUMS`, if a version differs, or if a file has a path of your computer in it.
4. The compiler in the finished folder makes itself once more: the same file.

| File in `build/release/` | |
|---|---|
| `asmora-VERSION-windows-x64.zip` | for users; one folder `Asmora` in it |
| `asmora-VERSION-windows-x64.manifest.json` | version, commit, assembler, licence, every file with size and SHA-256; also in the ZIP file as `manifest.json` |
| `SHA256SUMS.txt` | the checksums of the two |
| `Asmora/` | the same as a folder, to try it |

## Is it reproducible?

The same commit gives the same ZIP file, byte by byte, on one computer: there is no time, user
name or path in it, files are sorted, and all dates are that of the commit. Compare two:

```bash
bash tools/make_release.sh build/release
bash tools/make_release.sh build/release2
cmp build/release/*.zip build/release2/*.zip
```

The clone has Windows line ends whatever Git is set to. On another computer the ZIP file can still differ if its PowerShell compresses differently; the
checksums of the files, in the manifest, should still be the same. That has not been tried on a
second computer.

## Trying it

`build/suite.exe 1 self-dist` makes a download out of the checkout and uses it with nothing but
Windows in `PATH`: it extracts, compiles, installs, updates, removes, and takes parts away. On
a second computer without developer tools go through `docs/INSTALLATION.md` by hand once.

## Publishing

Not done by any script. When it is decided: tag the commit `vVERSION`, push the tag, make a
GitHub release of it with the three files, and say in it what changed. A pushed commit alone is no
release.

## The web page

<https://baristhedeveloper.github.io/Asmora/> is the folder `site/`: one HTML file without a build
step, and its pictures. GitHub Pages serves the branch `gh-pages`, which holds only that folder.
After a change to `site/` is committed:

```bash
git push origin "$(git subtree split --prefix site):refs/heads/gh-pages"
```

It names sizes, a checksum and the number of tests of a release: bring them up to date with a new
one. The program in the 3D model is the `hello.exe` of 1.2.0, as text in the page, with the places of
its functions.
