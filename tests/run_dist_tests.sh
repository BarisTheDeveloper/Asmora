#!/usr/bin/env bash
# Tests of an Astra download and of the linker (docs/RELEASING.md, docs/LINKER.md):
#   bash tests/run_dist_tests.sh
# Makes the linker, the language server, the extension and the ZIP file out of this checkout,
# then runs tests/dist/dist_tests.ast, which extracts it and uses it without NASM, Microsoft's
# linker or Git in PATH. Needs build/astra.exe, build/self/astrac.exe and Node.js. Everything
# happens in build/dist_tmp/.
cd "$(dirname "$0")/.." || exit 1
W=build/dist_tmp
rm -rf "$W"; mkdir -p "$W/work – 世界"
fail() { echo "FAIL dist/$1"; echo "passed: 0   failed: 1"; exit 1; }
[ -x build/astra.exe ] && [ -x build/self/astrac.exe ] || fail "astra.exe or build/self/astrac.exe is missing"
bash tools/build_linker.sh > "$W/make.log" 2>&1 || { cat "$W/make.log"; fail build_linker; }
bash tools/build_lsp.sh >> "$W/make.log" 2>&1 || { tail -20 "$W/make.log"; fail build_lsp; }
node tools/package_vscode.js "$W/x.vsix" >> "$W/make.log" 2>&1 || { tail -5 "$W/make.log"; fail vsix; }
for d in a b; do
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/make_dist.ps1 -Out "$W/$d" -Vsix "$W/x.vsix" >> "$W/make.log" 2>&1 || { tail -20 "$W/make.log"; fail make_dist; }
done
p=0; f=0
check() { if "${@:2}" > /dev/null 2>&1; then p=$((p + 1)); else f=$((f + 1)); echo "FAIL dist/$1"; fi; }
check same_zip_twice cmp "$W"/a/astra-*.zip "$W"/b/astra-*.zip
check checksums bash -c "cd '$W/a' && sha256sum -c SHA256SUMS.txt"
# the linker made by itself, and the compilers linked by it: the same as before
L=$PWD/$W/a/Astra/tools/astra-link.exe
mkdir -p "$W/again/build/self" "$W/seed"
cat selfhost/*.ast | tr -d '\r' > "$W/again/build/self/astrac.ast"
check linker_makes_itself bash -c "cp -r linker '$W/again/' && cd '$W/again' && ../a/Astra/bin/astrac.exe build linker/astra-link.ast && cp build/astra-link.exe one.exe && cp -r ../b/Astra other && cp -f one.exe other/tools/astra-link.exe && other/bin/astrac.exe build linker/astra-link.ast && cmp one.exe build/astra-link.exe"
check compiler_makes_itself bash -c "cd '$W/again' && ../a/Astra/bin/astrac.exe build build/self/astrac.ast && cp build/astrac.exe other/bin/astrac.exe && cp build/astrac.exe two.exe && cp build/astrac.asm two.asm && other/bin/astrac.exe build build/self/astrac.ast && cmp two.exe build/astrac.exe && cmp two.asm build/astrac.asm"
for m in $(sed -n 's/^MODULES="\(.*\)".*/\1/p' tools/build_compiler.sh); do
  tools/nasm/nasm.exe -f win64 -I compiler/ -w-label-redef-late -o "$W/seed/$m.obj" "compiler/$m.asm" || fail "assembling $m"
done
check link_nasm_compiler env MSYS2_ARG_CONV_EXCL='*' "$L" /NOLOGO /SUBSYSTEM:CONSOLE /ENTRY:astra_compiler_entry /NODEFAULTLIB kernel32.lib "$W"/seed/*.obj /OUT:"$W/b/Astra/bin/seed.exe"
# the linker knows every function of Windows that a source here names, and Windows has all it knows
{ sed -n 's/.*KERNEL32 = "\(.*\)".*/\1/p' linker/astra-link.ast | tr ' ' '\n'
  grep -rhE '^ *extern ' compiler runtime tests --include=*.asm --include=*.inc | sed 's/;.*//; s/^ *extern//' | tr ', ' '\n\n' | grep -E '^[A-Z][a-z]'
} | tr -d '\r' | grep . | sort -u > "$W/names"
{ echo "bits 64"; echo "global go"; sed 's/^/extern /' "$W/names"; echo "section .data"; sed 's/^/dq /' "$W/names"
  echo "section .text"; echo "go: sub rsp, 40"; echo "xor ecx, ecx"; echo "call ExitProcess"; } > "$W/names.asm"
tools/nasm/nasm.exe -f win64 -o "$W/names.obj" "$W/names.asm" || fail "assembling names"
check windows_functions bash -c "[ \$(wc -l < '$W/names') -gt 50 ] && MSYS2_ARG_CONV_EXCL='*' '$L' /NOLOGO /ENTRY:go '$W/names.obj' /OUT:'$W/names.exe' && '$W/names.exe'"
check nasm_compiler_runs "$W/b/Astra/bin/seed.exe" --version
export DIST_ZIP DIST_WORK DIST_GIT
DIST_ZIP=$(cygpath -w "$(ls "$PWD/$W"/a/astra-*.zip)"); DIST_WORK=$(cygpath -w "$PWD/$W/work – 世界"); 
# the folder that the installer of Git puts into PATH; the git.exe in it finds the rest
DIST_GIT=$(cygpath -w "$(cd "$(git --exec-path)/../../../cmd" && pwd)")
build/self/astrac.exe build tests/dist/dist_tests.ast > "$W/make.log" 2>&1 || { cat "$W/make.log"; fail compile; }
build/dist_tests.exe > "$W/tests.log" 2>&1
grep -v '^passed: ' "$W/tests.log"
read -r a b < <(sed -n 's/^passed: \([0-9]*\)   failed: \([0-9]*\)\r*$/\1 \2/p' "$W/tests.log" | tail -1)
[ -n "${a:-}" ] || { f=$((f + 1)); echo "FAIL dist/tests did not complete"; }
p=$((p + ${a:-0})); f=$((f + ${b:-0}))
echo "passed: $p   failed: $f"
[ $f -eq 0 ]
