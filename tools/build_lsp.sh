#!/usr/bin/env bash
# Build the language server and formatter, build/self/asmora-lsp.exe (docs/LSP.md):
# the front end of the compiler written in Asmora and lsp/, one program.
#   bash tools/build_lsp.sh [compiler]     default: build/self/asmorac.exe
cd "$(dirname "$0")/.."
set -e
mkdir -p build/self build/lsp
front="00_base 08_files 10_lexer 20_types 25_modules 30_parser 32_generics 40_sema 45_escape
       82_toml 89_sha256 90_deps 91_archive 92_resolve"
files="selfhost/00_base.asmo lsp/05_host.asmo"
for f in $front; do [ "$f" = 00_base ] || files="$files selfhost/$f.asmo"; done
cat $files lsp/9*.asmo | tr -d '\r' > build/lsp/asmora-lsp.asmo
"${1:-build/self/asmorac.exe}" build build/lsp/asmora-lsp.asmo
# an editor may be running the old one: Windows lets it be renamed, not replaced
rm -f build/self/asmora-lsp.old.exe 2>/dev/null || true
if ! cp build/asmora-lsp.exe build/self/asmora-lsp.exe 2>/dev/null; then
  mv build/self/asmora-lsp.exe build/self/asmora-lsp.old.exe
  cp build/asmora-lsp.exe build/self/asmora-lsp.exe
  echo "the old server is still running; restart it in the editor"
fi
