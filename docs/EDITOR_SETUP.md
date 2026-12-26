# Setting up an editor

## VS Code with an installed Asmora

You need VS Code 1.75 or newer and Asmora installed as in `INSTALLATION.md`. The installer
(`asmora-VERSION-setup.exe`) sets up VS Code, too. After `install.cmd` do it by hand; the extension is
in the folder `editors` of Asmora:

```powershell
code --install-extension "$env:LOCALAPPDATA\Programs\Asmora\editors\asmora-language-1.3.0.vsix"
```

If `code` is not found, in VS Code: Extensions, `...`, *Install from VSIX...*. With a portable Asmora set
`asmora.server.path` in the settings to its folder `bin`. Go on with step 4 below.

## VS Code with the repository

What the compiler needs is in `docs/BUILDING.md`; Node.js only to make the extension file, no
npm packages.

**1. Build the compiler and the server**, in Git Bash in the repository:

```bash
python tools/setup_toolchain.py     # once
bash tools/build_compiler.sh        # build/asmora.exe
bash tools/bootstrap.sh             # build/self/asmorac.exe
bash tools/build_lsp.sh             # build/self/asmora-lsp.exe
```

**2. Make and install the extension:**

```powershell
node tools/package_vscode.js
```
```powershell
code --install-extension build\asmora-language-1.3.0.vsix
```

If `code` is not found, in VS Code: Extensions, `...`, *Install from VSIX...*.

**3. Tell it where the server is.** One of:

* Work in the repository itself: nothing to do, `build\self` of the workspace is searched.
* Put the folder `build` of the repository into `PATH` (then `asmora` works in every
  terminal, too) and start VS Code again.
* Set `asmora.server.path` in the settings to that folder, to `asmora.exe` or to
  `asmora-lsp.exe`.

**4. Try it.** Open a folder with `asmora.toml` (`asmora new hello` makes one) and a `.asmo`
file. At the right of the status bar is `✓ Asmora`. Type `io.`: four names are offered.

### While you type

Suggestions open by themselves, and with Ctrl+Space. Tab or Enter takes one:

* `if`, `while`, `for`, `for each`, `switch`, `process`, `struct`, `enum` bring their brackets and braces;
  Tab goes from one place to fill in to the next. In an empty file `process main` is the first.
* A function brings its brackets and shows its parameters.
* A module of the standard library that the file does not import yet, `math` for example, writes its
  `#use std.math` at the top as well.

### Run and build

The triangle at the right above the text, *Run* above `process main`, or Ctrl+F5 runs the project of
the file, or the file alone when there is no `asmora.toml`; the tool beside it only builds. Programs
are only started in folders that you trust.

In the command palette (Ctrl+Shift+P), and with a click on `✓ Asmora` in the status bar:

| | |
|---|---|
| *Asmora: New Project...* | makes a program or a library and opens it |
| *Asmora: Run with Arguments...* | asks for them |
| *Asmora: Check for Errors*, *Asmora: Test* | the whole project, also files that are not open |
| *Asmora: Add Package...* | from GitHub or a folder |
| *Asmora: Get Started* | a short tour |

*Terminal: Run Task...* has the same for every project of the workspace, and Ctrl+Shift+B builds.

### Repair an error

A light bulb at a red line, or Ctrl+., offers what helps: `class` becomes a `struct`, `x: Int` becomes
`Int x`, a missing `#use` is added. *Organize Imports* sorts the `#use` lines
and takes out those that nothing uses.

### Tests

The flask at the left lists the programs in `tests\` of every project. A click runs one or all, and
shows what was expected beside what came. In a test, *Run Test* above `main` runs it and *Show Output*
shows what it prints; the second does not know packages of the project.

### Hints in the text

Grey text says the type of a `let` and the name of a parameter in front of a number. Turn it off with
`asmora.inlayHints.types` and `asmora.inlayHints.parameterNames`, the buttons with `asmora.codeLens`.
F12 goes to a declaration, Shift+F12 to its uses, Shift+Alt+H shows who calls a function.

There is no debugger for Asmora in VS Code yet.

### Format on save

```json
"[asmora]": { "editor.formatOnSave": true }
```

Indentation comes from `[format]` in `asmora.toml` when it is there, else from
`editor.tabSize`.

### Several projects

One server serves the whole window. Every folder of the workspace, and every project
directly in one, is found by its `asmora.toml`.

### Packages

The editor never installs anything. When `asmora.toml` shows "the dependencies are not
installed", run `asmora install` in that project; the editor notices.

## When something is wrong

| | |
|---|---|
| "The Asmora language server was not found" | step 3; *Asmora: Show Language Server Log* lists the places that were searched |
| The folder is not trusted | the server is not started from it; trust the folder, or use `PATH` |
| "ended 4 times in a short time" | the log has the exit codes; *Asmora: Restart Language Server* tries again. A bug report needs the file that was open |
| `build_lsp.sh` says the old server is still running | restart it with *Asmora: Restart Language Server* |
| No highlighting | the file has to end in `.asmo`; check the language at the right of the status bar |
| "cannot rename safely ..." | the message says what is in the way (`docs/LSP.md`, "Rename") |
| What is sent and how long it takes | set `asmora.trace.server` to `messages` or `verbose` |

## Other editors

Any editor with a language client: the command is `asmora-lsp.exe` (or `asmora lsp`), no
arguments, for files `*.asmo`; the root is the folder with `asmora.toml`.

Neovim 0.11:

```lua
vim.filetype.add({ extension = { asmo = 'asmora' } })
vim.lsp.config('asmora', { cmd = { 'C:/path/to/build/self/asmora-lsp.exe' }, filetypes = { 'asmora' }, root_markers = { 'asmora.toml', '.git' } })
vim.lsp.enable('asmora')
```

Only VS Code is tested. The TextMate grammar `editors/vscode/syntaxes/asmora.tmLanguage.json`
works by itself where such grammars are used.

## Working on the extension

It is plain JavaScript without a build step: open `editors/vscode` in VS Code and press
F5, or start `code --extensionDevelopmentPath=<repository>\editors\vscode`.

```bash
build/suite.exe 3 self-lsp           # server, formatter, extension (with a stand-in for VS Code)
node editors/vscode/test/real.js     # the same in the real VS Code; opens a window for some seconds
```
