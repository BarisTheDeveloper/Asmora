# Asmora for VS Code

Support for the Asmora programming language (`.asmo`):

* suggestions while you type: names, fields, modules, keywords with their brackets, and the `#use`
  line of a module that is not imported yet
* errors and warnings while you type, the same as those of the compiler, and a light bulb that repairs
  them; it knows habits from other languages, such as `class`, `this` and `x: Int`
* Run and Build buttons, a test panel, tasks, new projects and libraries, packages
* the types and names of parameters that are not written, as grey text
* hover, parameter help, go to definition and to a type, references, who calls whom, safe rename,
  outline, symbol search, folding, sorted imports, formatting and highlighting
* suggestions and explanations in `asmora.toml`

## Setup

Install Asmora from <https://github.com/BarisTheDeveloper/Asmora/releases/latest>. That is all: the
extension finds it. Then *Asmora: New Project...* in the command palette (Ctrl+Shift+P), and Ctrl+F5
runs it.

For an Asmora in another place, or one that you built yourself, add its folder to `PATH` or set
`asmora.server.path`. The full guide is `docs/EDITOR_SETUP.md` in the repository.

## Settings

| Setting | Default | |
|---|---|---|
| `asmora.server.path` | empty | `asmora-lsp.exe`, `asmora.exe`, or the folder they are in. Empty: search `PATH`, the folder of the installer, then `build\self` of the workspace folders |
| `asmora.diagnostics.delay` | 120 | milliseconds without typing before errors are updated |
| `asmora.inlayHints.types` | true | show types that are not written |
| `asmora.inlayHints.parameterNames` | `literals` | show names of parameters: `none`, `literals`, `all` |
| `asmora.codeLens` | true | *Run* and *Run Test* above `process main` |
| `asmora.trace.server` | `off` | `messages`: how long requests took; `verbose`: every message |

## Commands

* **Asmora: Run** (Ctrl+F5) and **Asmora: Build**: the project of the open file, or that file alone
* **Asmora: Run with Arguments...**, **Asmora: Check for Errors**, **Asmora: Test**
* **Asmora: New Project...**, **Asmora: New File**, **Asmora: Add Package...**
* **Asmora: Get Started** and **Asmora: Documentation**
* **Asmora: Restart Language Server**
* **Asmora: Show Language Server Log**

In a folder that is not trusted, the extension starts no server from that folder and
ignores `asmora.server.path` of that folder, and runs no program.

## Licence

Apache License 2.0 with LLVM Exceptions; the text is in `LICENSE` of the Asmora repository and in
this extension as `LICENSE.txt`.
