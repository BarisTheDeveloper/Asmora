#!/usr/bin/env bash
# Bootstrap the compiler written in Asmora and check that it reproduces itself.
#   seed (build/asmora.exe, NASM)  -> stage1
#   stage1 builds the sources     -> stage2
#   stage2 builds the sources     -> stage3
# stage2 and stage3 must be identical (assembly and executable). The result is
# build/self/asmorac.exe. Exit 0 only when every step worked and they match.
cd "$(dirname "$0")/.."
set -e
# never start from a seed that may be stale
bash tools/build_compiler.sh
mkdir -p build/self
echo "stage1: seed compiler"
bash tools/build_selfhost.sh build/asmora.exe
cp build/asmorac.exe build/self/stage1.exe
for n in 2 3; do
    echo "stage$n: built by stage$((n-1))"
    build/self/stage$((n-1)).exe build build/self/asmorac.asmo
    cp build/asmorac.exe build/self/stage$n.exe
    cp build/asmorac.asm build/self/stage$n.asm
done
cmp build/self/stage2.asm build/self/stage3.asm
cmp build/self/stage2.exe build/self/stage3.exe
cp build/self/stage3.exe build/self/asmorac.exe
echo "bootstrap ok: stage2 and stage3 are identical"
