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
| `asmora-VERSION-setup.exe` | the installer: one program with the ZIP file in it; the web page has it, too |
| `SHA256SUMS.txt` | the checksums of the three |
| `Asmora/` | the same as a folder, to try it |

The installer and `uninstall.exe` are `tools/setup/`, compiled by `tools/make_dist.ps1` with the C# compiler
that is part of Windows (.NET Framework 4); nothing of Microsoft goes into them, and they need only what
Windows 10 and 11 have. They follow the rules of `tools/dist/install.ps1` and `uninstall.ps1`: change both.
The window runs without rights; what needs an administrator (Program Files, the `PATH` of the computer)
runs in a second process, for which Windows asks. They are not signed yet (*Signing*, below).

The suite tests what they do with `--quiet` and registry keys of its own. It cannot test the windows and the
question of Windows: before a release install and remove Asmora once by hand.

## Signing

Prepared, and not in use: SignPath Foundation has to accept the project first
(`docs/CODE_SIGNING.md`, which is also the policy that they ask for). The certificate stays with
SignPath, so a signed release is not made on your computer but by `.github/workflows/release.yml`,
started by hand on the page *Actions*:

1. `bash tools/make_release.sh build/release programs` builds everything as above and stops. Our five
   programs are in `build/release/to-sign`.
2. SignPath signs them. It waits until you approve the request there.
3. `tools/make_dist.ps1 -Step package -Signed FOLDER` puts them into the folder, and makes manifest,
   ZIP file and installer of it. The checksums in the manifest are those of the signed programs.
4. SignPath signs the installer, after a second approval.
5. `tools/make_dist.ps1 -Step finish -Signed FOLDER` writes the checksums.

Steps 3 and 5 refuse a program that is not the one made here apart from its signature, and a signature
that Windows does not trust. `tests/dist/signing.ps1`, part of `self-dist`, goes through all of it with a
certificate of its own. Without `sign` the workflow makes the same files unsigned.

What has to be set up once, after they have accepted:

* At SignPath: the project `asmora`, the signing policy `release-signing`, and the artifact configurations
  `programs` and `installer` with the text of `.signpath/artifact-configurations/`. If they give other
  names, change them in the workflow.
* At GitHub, under *Settings, Secrets and variables, Actions*: the secret `SIGNPATH_API_TOKEN` and the
  variable `SIGNPATH_ORGANIZATION_ID`. Two-factor login has to be on, there and at SignPath.
* `docs/CODE_SIGNING.md`, `docs/INSTALLATION.md` and the web page say that nothing is signed: change that
  with the first signed release, not earlier.

## Is it reproducible?

The same commit gives the same ZIP file and installer, byte by byte, on one computer: there is no time, user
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
GitHub release of it with the four files, and say in it what changed. A pushed commit alone is no
release.

## The web page

<https://baristhedeveloper.github.io/Asmora/> is the folder `site/`: one HTML file without a build
step, and its pictures. GitHub Pages serves the branch `gh-pages`, which holds only that folder.
After a change to `site/` is committed:

```bash
git push origin "$(git subtree split --prefix site):refs/heads/gh-pages"
```

The installer is in that folder, too, and only the newest: `site/asmora-VERSION-setup.exe`. The page names sizes, a checksum and the number of tests of a release: bring them up to date with a new
one. The program in the 3D model is the `hello.exe` of 1.2.0, as text in the page, with the places of
its functions.
