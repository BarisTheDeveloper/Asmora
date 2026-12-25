#!/usr/bin/env bash
# Build the linker of Astra, build/self/astra-link.exe (docs/LINKER.md).
#   bash tools/build_linker.sh [compiler]     default: build/self/astrac.exe
# Which linker makes it is in toolchain.conf, as for every program.
cd "$(dirname "$0")/.."
set -e
mkdir -p build/self
"${1:-build/self/astrac.exe}" build linker/astra-link.ast
# It cannot replace itself while it runs, but it has ended by now.
cp build/astra-link.exe build/self/astra-link.exe
