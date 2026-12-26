# Asmora for VS Code

Support for the Asmora programming language (`.asmo`): errors and warnings while you
type, completion, hover, go to definition, find references, safe rename, parameter
help, outline, symbol search, formatting and highlighting.

All of it but the basic highlighting comes from `asmora-lsp.exe`, which is made of the
front end of the Asmora compiler, so the editor and `asmora check` agree.

## Setup

1. Build the server once, in the Asmora repository: `bash tools/bootstrap.sh`, then
   `bash tools/build_lsp.sh`. It is `build\self\asmora-lsp.exe`.
2. Tell the extension where it is, unless it is found by itself: put
   `...\Asmora\build` in `PATH`, or set `asmora.server.path` to that folder.

The full guide is `docs/EDITOR_SETUP.md` in the repository.

## Settings

| Setting | Default | |
|---|---|---|
| `asmora.server.path` | empty | `asmora-lsp.exe`, `asmora.exe`, or the folder they are in. Empty: search `PATH`, then `build\self` of the workspace folders |
| `asmora.diagnostics.delay` | 120 | milliseconds without typing before errors are updated |
| `asmora.trace.server` | `off` | `messages`: how long requests took; `verbose`: every message |

## Commands

* **Asmora: Restart Language Server**
* **Asmora: Show Language Server Log**

In a folder that is not trusted, the extension starts no server from that folder and
ignores `asmora.server.path` of that folder.

## Licence

Apache License 2.0 with LLVM Exceptions; the text is in `LICENSE` of the Asmora repository and in
this extension as `LICENSE.txt`.
