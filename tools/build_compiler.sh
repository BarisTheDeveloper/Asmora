#!/usr/bin/env bash
# Build asmora.exe (the compiler itself) from the NASM sources in compiler/.
set -euo pipefail
cd "$(dirname "$0")/.."

ROOT="$(pwd -W 2>/dev/null || pwd)"
NASM="$ROOT/tools/nasm/nasm.exe"
[ -x "$NASM" ] || NASM="$(command -v nasm || true)"
[ -n "$NASM" ] || { echo "nasm not found"; exit 1; }
[ -f toolchain.conf ] || python tools/setup_toolchain.py

LINK=$(grep '^link=' toolchain.conf | cut -d= -f2- | tr -d '\015')
case "$LINK" in ?:*|[\\/]*) ;; *) LINK="$ROOT/$LINK" ;; esac      # relative: from this folder
OBJ="$ROOT/build/compiler"
mkdir -p "$OBJ" "$ROOT/build"
# Remove the old compiler first: a build that fails must not leave a stale
# binary behind for tests/run_tests.sh to pass against.
rm -f "$OBJ"/*.obj "$ROOT/build/asmora.exe"

# Refuse to build a compiler that would abort on an unregistered diagnostic.
bash tools/check_diag_registration.sh

MODULES="mem lexer diagnostics type module generic parser sema codegen ir irverify irlower irlexpr iropt irframe irgen main"

for m in $MODULES; do
  "$NASM" -f win64 -I compiler/ -g -w-label-redef-late -o "$OBJ/$m.obj" "compiler/$m.asm"
done

# Runtime object is required by every program the compiler produces.
# Without -g: NASM 3.02 crashes when it writes line numbers for many sections out of several
# files, and the object that is committed must not hold the path of this folder.
"$NASM" --reproducible -f win64 -I runtime/ -w-label-redef-late -o runtime/runtime.obj runtime/runtime.asm

RSP="$OBJ/link.rsp"
{
  echo "/NOLOGO"
  echo "/SUBSYSTEM:CONSOLE"
  echo "/ENTRY:asmora_compiler_entry"
  echo "/NODEFAULTLIB"
  echo "kernel32.lib"
  for m in $MODULES; do echo "$OBJ/$m.obj"; done
  echo "/OUT:$ROOT/build/asmora.exe"
  echo "/PDBALTPATH:%_PDB%"
  grep '^libs=' toolchain.conf | cut -d= -f2- | tr ';' '\n' | while read -r lib; do
    [ -z "$lib" ] || echo "/LIBPATH:\"$lib\""
  done
} > "$RSP"

# Link through a .bat so paths containing spaces survive cmd.exe parsing.
BAT="$OBJ/link.bat"
{
  printf '@echo off\r\n'
  printf '"%s" @"%s"\r\n' "$LINK" "$(cygpath -w "$RSP" 2>/dev/null || echo "$RSP")"
} > "$BAT"

# MSYS2_ARG_CONV_EXCL: Git Bash would otherwise rewrite "/c" into "C:/", which
# starts an interactive cmd.exe that never runs the .bat.
MSYS2_ARG_CONV_EXCL='*' cmd.exe /c "$(cygpath -w "$BAT" 2>/dev/null || echo "$BAT")" </dev/null || {
  echo "link failed"; exit 1; }
[ -f "$ROOT/build/asmora.exe" ] || { echo "link produced no asmora.exe"; exit 1; }

echo "built $ROOT/build/asmora.exe"
