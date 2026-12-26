#!/usr/bin/env bash
# Makes the test runner, tests/suite.asmo, and starts it: a program in Asmora, which has all tests.
#   bash tests/run_tests.sh [JOBS] [SECTIONS...]
cd "$(dirname "$0")/.." || exit 1
[ -x build/asmora.exe ] || { echo "build/asmora.exe missing -- run tools/build_compiler.sh"; exit 1; }
build/asmora.exe build tests/suite.asmo && exec build/suite.exe "$@"
exit 1
