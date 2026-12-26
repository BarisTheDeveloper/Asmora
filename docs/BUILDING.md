# Building

This is about building Asmora itself from its repository. To use Asmora none of it is needed:
`INSTALLATION.md`.

## Requirements

* Windows 10/11 x86-64, Git with its Bash
* Python 3 (only for `tools/setup_toolchain.py`)
* a linker, one of
  * Microsoft's (`link.exe` of the Visual Studio C++ build tools, `kernel32.lib` of the
    Windows 10 SDK): faster to debug with, because it makes `.pdb` files
  * Asmora's own, `tools\asmora-link.exe` of an Asmora download or an earlier
    `build/self/asmora-link.exe`
* Node.js for the tests of the language server and to pack the VS Code extension

NASM 3.02 is in the repository under `tools/nasm/`.

## One-time setup

```bash
python tools/setup_toolchain.py                                         # Microsoft's linker
python tools/setup_toolchain.py --link D:/Asmora/tools/asmora-link.exe    # Asmora's
```

It writes `toolchain.conf`: the paths of `nasm.exe`, of the linker, of its libraries (none
for Asmora's linker) and of the runtime object. A path that is not a full one starts at the
folder of `toolchain.conf`. The compilers take tools from there only, never from `PATH`.

`tools/nasm/` is the content of
`https://www.nasm.us/pub/nasm/releasebuilds/3.02/win64/nasm-3.02-win64.zip`;
`tools/nasm/SHA256SUMS` has the checksums that a release must have. Another version of NASM
is a change of its own: new files, checksums, `THIRD_PARTY_NOTICES.md`, whole suite.

## Build the compiler

```bash
bash tools/build_compiler.sh
```

This assembles every compiler module, assembles the runtime, and links
`build/asmora.exe`.

## Use it

```bash
build/asmora.exe version
build/asmora.exe check  examples/hello.asmo
build/asmora.exe build  examples/hello.asmo
build/asmora.exe run    examples/hello.asmo
build/asmora.exe clean
```

## Tests

```bash
bash tests/run_tests.sh --verbose
```

`tests/run/*.asmo` are executed and their stdout compared with `*.expected`
(and stderr with `*.expected_stderr` when present). `tests/runtime/*.asmo` are
executed and their **exit code** compared with `*.exit`, which is how panic
paths like division by zero are tested. `tests/diagnostics/*.asmo` must fail
with the code listed in `*.expected_err`, and `tests/warnings/*.asmo` must
compile successfully while emitting the warning in `*.expected_warn`.

## Troubleshooting

* `error: toolchain.conf not found` — run `python tools/setup_toolchain.py`.
* `a part of Asmora is missing` — the path behind it, from `toolchain.conf`, does not exist.
* `link failed` — with Microsoft's linker check that `libs=` in `toolchain.conf` points at
  existing `um/x64`, `ucrt/x64` and MSVC `lib/x64` directories.
* `asmora-link: error: 'Name' is not defined` for a function of kernel32 — it has to go into
  the list `KERNEL32` in `linker/asmora-link.asmo`.
* `error: NASM failed` — NASM prints the exact line of the generated `.asm`;
  the file is kept in `build/` for inspection.
* If a stale `LINK` environment variable is set, MSVC's linker treats it as
  default options and fails. Unset it before building.

## The linker, and the download

```bash
bash tools/build_linker.sh          # build/self/asmora-link.exe (docs/LINKER.md)
bash tests/run_dist_tests.sh        # makes a download and uses it without any other tool
bash tools/make_release.sh          # the files of a release (docs/RELEASING.md)
```

## Projects

`asmora new`, `build`, `run`, `check`, `test` and `clean` for a folder with
`asmora.toml`, and `--file` for one source, are described in `docs/STAGE12.md`
(options, configuration, cache). They need `build/self/asmorac.exe`
(`bash tools/bootstrap.sh`).

A project with `[dependencies]` is built from what `asmora install` put into `packages\`
and never uses the network. `error: not installed: ...` or `asmora.lock does not match`
means: run `asmora install`. Git has to be in `PATH` for `add`, `install` and `update` of
packages from GitHub (`docs/PACKAGES.md`).

## Language server, formatter, VS Code

```bash
bash tools/bootstrap.sh             # once: build/self/asmorac.exe
bash tools/build_lsp.sh             # build/self/asmora-lsp.exe
node tools/package_vscode.js        # build/asmora-language-VERSION.vsix
bash tests/run_lsp_tests.sh         # their tests (Node.js, no packages)
```

`asmora fmt` and `asmora lsp` need `asmora-lsp.exe` beside `asmorac.exe`. Build it again after
a change in `selfhost/` or `lsp/`. An editor may keep the old one running: the script
renames it then, and the editor has to restart the server. Setting up an editor:
`docs/EDITOR_SETUP.md`.

What follows is about the form `asmora build file.asmo`.

## Command line behaviour


* `--debug`, `--release` and `--ultra` conflict with each other (exit 2);
  repeating one is allowed. `check`, `tokens`, `clean`, `explain`, `version`
  and `help` take no mode flag.
* `build`, `run` and `check` warn about an unknown `--` flag and carry on.
  The warning never changes the exit status. The
  other commands refuse it. Extra file arguments and single-dash flags are
  refused (exit 2).
* File and folder names may have any character (Windows 10 1903 or later; on an older
  Windows a name that the ANSI code page cannot represent is refused, exit 2). NASM
  itself opens only names of that code page, so the `.asm` and `.obj` of `ağaç.asmo`
  have another name, `a__a__~<hash>`; the executable is `build\ağaç.exe`. In a folder that
  NASM cannot open, code is assembled without line numbers for a debugger.
* The output is `build\<name>.exe`, relative to the current directory.
  `build\<name>.owner` records the source; building a different source of the
  same name is refused (exit 2) while the first one still exists.
* `build` removes the old executable just before linking, waiting about five
  seconds for it to be released. If it is still in use: exit 3, and it is kept.
  After a failed link no executable is left. Compile and assembly errors keep
  the old one.
* One `build` or `clean` at a time per directory: others wait up to 60 seconds
  (`build\.asmora-lock`).
* `clean` deletes only direct children of `build\` listed in its manifest.
* `check` accepts some file names that `build` rejects (no `.asmo` extension,
  over-long names).
* With a closed, invalid or read-only standard handle, output is lost and the
  exit status is unchanged. This is permitted behaviour.
