#!/usr/bin/env bash
# Build the compiler written in Asmora (selfhost/).
#   bash tools/build_selfhost.sh [compiler]
# The sources are concatenated in name order into one program,
# build/self/asmorac.asmo, and compiled with `compiler build` (default:
# build/asmora.exe, the NASM seed).
cd "$(dirname "$0")/.."
set -e
mkdir -p build/self
cat selfhost/*.asmo | tr -d '\r' > build/self/asmorac.asmo
"${1:-build/asmora.exe}" build build/self/asmorac.asmo
