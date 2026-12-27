#!/usr/bin/env bash
# Make the files of a release (docs/RELEASING.md):
#   bash tools/make_release.sh [OUT] [STEP]     default: build/release all
# STEP is for a signed release: with `programs` it stops when our programs are made and are in
# OUT/to-sign; tools/make_dist.ps1 in OUT/src does the rest (docs/RELEASING.md).
# Everything is made in a new clone of the last commit, OUT/src, in this order:
#   1. the compilers with the linker of this checkout's toolchain.conf, and our linker
#   2. the compilers, the linker and the language server again, now linked by our linker
#   3. the folder, the ZIP file, checksums and manifest (tools/make_dist.ps1)
# and it stops when one of these is not so:
#   * the compiler reproduces itself (tools/bootstrap.sh), with either linker the same code
#   * the linker reproduces itself; linked by it, the seed and the compiler are the same twice
#   * the compiler in the finished folder makes the same compiler once more
# Nothing is published.
cd "$(dirname "$0")/.." || exit 1
set -euo pipefail
TOP=$PWD
OUT=${1:-build/release}
STEP=${2:-all}
case "$STEP" in all|programs) ;; *) echo "error: the step is all or programs"; exit 1 ;; esac
[ -z "$(git status --porcelain --untracked-files=no | grep -v ' runtime/runtime.obj$' || true)" ] || { echo "error: there are changes that are not committed"; exit 1; }
[ -f toolchain.conf ] || { echo "error: no toolchain.conf; run python tools/setup_toolchain.py"; exit 1; }
command -v node > /dev/null || { echo "error: Node.js is needed to pack the VS Code extension"; exit 1; }
mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
rm -rf "$OUT/src" "$OUT/Asmora" "$OUT/to-sign" "$OUT/to-sign-setup"; rm -f "$OUT"/asmora-*.zip "$OUT"/asmora-*-setup.exe "$OUT"/asmora-*.manifest.json "$OUT/SHA256SUMS.txt"
git clone -q --no-hardlinks -c core.autocrlf=true "$TOP" "$OUT/src"
cd "$OUT/src"
[ "$(git rev-parse HEAD)" = "$(git -C "$TOP" rev-parse HEAD)" ]

nasm() { printf 'nasm=tools\\nasm\\nasm.exe\r\n'; }
echo "== 1. with the linker of this checkout"
link=$(grep '^link=' "$TOP/toolchain.conf" | cut -d= -f2- | tr -d '\015')
case "$link" in ?:*|[\\/]*) ;; *) link="$(cd "$TOP" && pwd -W)/$link" ;; esac
{ nasm; echo "link=$link"; grep '^libs=' "$TOP/toolchain.conf"; echo 'runtime=runtime\runtime.obj'; } > toolchain.conf
bash tools/bootstrap.sh
cp build/self/stage3.asm "$OUT/src/build/first.asm"
bash tools/build_linker.sh
cp build/self/asmora-link.exe build/link1.exe

echo "== 2. with our linker"
{ nasm; printf 'link=build\\link.exe\r\nlibs=\r\nruntime=runtime\\runtime.obj\r\n'; } > toolchain.conf
cp build/link1.exe build/link.exe
bash tools/build_linker.sh; cp build/self/asmora-link.exe build/link2.exe
cp build/link2.exe build/link.exe
bash tools/build_linker.sh
cmp build/link2.exe build/self/asmora-link.exe
echo "the linker reproduces itself"
bash tools/bootstrap.sh
cmp build/first.asm build/self/stage3.asm
cp build/asmora.exe build/seed1.exe
bash tools/build_compiler.sh
cmp build/seed1.exe build/asmora.exe
echo "the compilers are the same with either linker, and the same twice"
bash tools/build_lsp.sh
node tools/package_vscode.js build/asmora-language.vsix

echo "== 3. files"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/make_dist.ps1 -Out "$(cygpath -w "$OUT")" -Vsix build/asmora-language.vsix -Step "$STEP"
mkdir -p build/again/build/self; cp build/self/asmorac.asmo build/again/build/self/
(cd build/again && "$OUT/Asmora/bin/asmorac.exe" build build/self/asmorac.asmo)
cmp build/again/build/asmorac.exe build/self/asmorac.exe      # that one has no name and version yet
echo "the compiler of the release makes itself once more"
