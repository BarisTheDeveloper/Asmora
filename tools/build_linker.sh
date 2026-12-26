#!/usr/bin/env bash
# Build the linker of Asmora, build/self/asmora-link.exe (docs/LINKER.md).
#   bash tools/build_linker.sh [compiler]     default: build/self/asmorac.exe
# Which linker makes it is in toolchain.conf, as for every program.
cd "$(dirname "$0")/.."
set -e
mkdir -p build/self
"${1:-build/self/asmorac.exe}" build linker/asmora-link.asmo
# It cannot replace itself while it runs, but it has ended by now.
cp build/asmora-link.exe build/self/asmora-link.exe
