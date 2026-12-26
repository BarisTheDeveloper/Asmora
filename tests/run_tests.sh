#!/usr/bin/env bash
# The part of the test suite that is still bash. The suite is tests/suite.asmo, a program in
# Asmora: it runs all large sections itself, and starts this script for the sections
#   ir             the typed IR and its lowering (tests/ir, tests/irlower, tests/iropt)
#   self-boot      tools/bootstrap.sh
#   self-checks    single checks of the compiler written in Asmora (tools/test_selfhost_*.sh)
#   self-stress    large, deep and malformed programs (tools/test_stress.sh)
#   self-build     projects and incremental builds (tests/run_build_tests.sh)
#   self-packages  self-lsp  self-dist   tests/run_package_tests.sh, run_lsp_tests.sh, run_dist_tests.sh
#
#   bash tests/run_tests.sh [JOBS]             everything: makes build/suite.exe and starts it
#   SECTIONS="ir self-lsp" bash tests/run_tests.sh [--verbose]      only these, one after another
#   SHARD=k/n      with SECTIONS: every n-th test, from the k-th (0-based), of self-checks and
#                  self-build; the scripts they call read it too
set -u
cd "$(dirname "$0")/.." || exit 1

ASMORA="build/asmora.exe"
[ -x "$ASMORA" ] || { echo "build/asmora.exe missing -- run tools/build_compiler.sh"; exit 1; }
if [ -z "${SECTIONS:-}" ]; then "$ASMORA" build tests/suite.asmo && exec build/suite.exe "$@"; exit 1; fi

pass=0
fail=0
verbose=0
[ "${1:-}" = "--verbose" ] && verbose=1

want() { case " $SECTIONS " in *" $1 "*) return 0 ;; esac; return 1; }
shard_i=0
mine() { # true for what belongs to this shard
  [ -z "${SHARD:-}" ] && return 0
  shard_i=$((shard_i + 1)); [ $(( (shard_i - 1) % ${SHARD#*/} )) -eq ${SHARD%/*} ]
}

tmp_err="$(mktemp)"
trap 'rm -f "$tmp_err"' EXIT

# strip CR from a string in a variable (portable, no tr quoting traps)
strip_cr() { printf '%s' "$1" | tr -d '\015'; }

note() { [ $verbose -eq 1 ] && echo "ok   $1"; return 0; }

if want ir; then
echo "== ir =="
if bash tools/build_ir_test.sh >"$tmp_err" 2>&1; then
  ir_out="$(timeout 120 build/ir/ir_test.exe)"; ir_rc=$?
  ir_out="$(strip_cr "$ir_out")"
  ir_exp="$(strip_cr "$(cat tests/ir/ir_test.expected)")"
  while read -r ir_status ir_name; do
    [ "$ir_status" = ok ] || continue
    if printf '%s\n' "$ir_out" | grep -qx "ok $ir_name"; then
      pass=$((pass+1)); note "ir/$ir_name"
    else
      echo "FAIL ir/$ir_name"; fail=$((fail+1))
    fi
  done <<< "$ir_exp"
  if [ $ir_rc -ne 0 ] || [ "$ir_out" != "$ir_exp" ]; then
    echo "FAIL ir/output (exit $ir_rc)"; fail=$((fail+1))
    diff <(printf '%s\n' "$ir_out") <(printf '%s\n' "$ir_exp") | head -10
  fi
else
  echo "FAIL ir/build"; head -10 "$tmp_err"; fail=$((fail+1))
fi

echo "== irlower =="
if bash tools/build_irlower_test.sh >"$tmp_err" 2>&1; then
  # one result: run the driver on the given arguments, compare with a file.
  # Exit 2 is accepted only where the expected output ends in frontend-error.
  run_low() {
    local n="$1" exp="$2" out rc want
    shift 2
    if [ ! -f "$exp" ]; then
      echo "FAIL $n (no .expected)"; fail=$((fail+1)); return
    fi
    out="$(timeout 60 build/irlower/lower_test.exe "$@" 2>&1)"; rc=$?
    out="$(strip_cr "$out")"; want="$(strip_cr "$(cat "$exp")")"
    if [ "$out" = "$want" ] && { [ $rc -eq 0 ] || { [ $rc -eq 2 ] && [ "${want##*$'\n'}" = frontend-error ]; }; }; then
      pass=$((pass+1)); note "$n"
    else
      echo "FAIL $n (exit $rc)"; fail=$((fail+1))
      diff <(printf '%s\n' "$out") <(printf '%s\n' "$want") | head -10
    fi
  }
  for src in tests/irlower/*.asmo; do
    run_low "irlower/$(basename "$src" .asmo)" "${src%.asmo}.expected" "$src"
  done
  # the generated source the sequence tests use as the input that fails
  low_gen="build/irlower/gen_locals.asmo"
  { printf 'process main() -> Int {\n    Bool b = true;\n'; printf '    Int _v%d;\n' $(seq 8188); printf '    b = b && b;\n%.0s' $(seq 8); printf '    return 0;\n}\n'; } > "$low_gen"
  echo "error builder-limit at 8194:9" > build/irlower/gen_locals.expected
  # the optimiser: its output IR for each pass, validated (lower_test --opt verifies it)
  for src in tests/iropt/*.asmo; do
    run_low "iropt/$(basename "$src" .asmo)" "${src%.asmo}.expected" --opt "$src"
  done
  # several files in one process, or a flag
  for cmd in tests/irlower/*.cmd; do
    run_low "irlower/$(basename "$cmd" .cmd)" "${cmd%.cmd}.expected" $(strip_cr "$(cat "$cmd")")
  done
  # IR table limits reached by real source: 65536 constants, 65536 blocks
  low_gen="build/irlower/gen_consts.asmo"
  { printf 'process main() -> Int {\n    Int x = 0;\n'; printf '    x = 1;\n%.0s' $(seq 66000); printf '    return x;\n}\n'; } > "$low_gen"
  echo "error builder-limit at 65537:5" > build/irlower/gen_consts.expected
  run_low irlower/const-limit build/irlower/gen_consts.expected --capc=65536 "$low_gen"
  low_gen="build/irlower/gen_blocks.asmo"
  { printf 'process main() -> Int {\n    Int x = 0;\n'; printf '    if (x == 1) { }\n%.0s' $(seq 33000); printf '    return x;\n}\n'; } > "$low_gen"
  echo "error builder-limit at 32770:5" > build/irlower/gen_blocks.expected
  run_low irlower/block-limit build/irlower/gen_blocks.expected --capb=65536 "$low_gen"
  run_low irlower/locals-limit build/irlower/gen_locals.expected --capl=8192 build/irlower/gen_locals.asmo
  # the deepest nesting the front end accepts must still lower
  for deep in paren right elif; do
    low_gen="build/irlower/gen_deep_$deep.asmo"
    { printf 'process main() -> Int {\n    Int x = 1;\n'
      case $deep in
        paren) printf '    x = '; printf '(%.0s' $(seq 180); printf x; printf ' + x)%.0s' $(seq 180); printf ';\n' ;;
        right) printf '    x = '; printf 'x + (%.0s' $(seq 180); printf x; printf ')%.0s' $(seq 180); printf ';\n' ;;
        elif) printf '    if (x == 1) { }'; printf ' else if (x == 1) { }%.0s' $(seq 180); echo ;;
      esac
      printf '    return 0;\n}\n'; } > "$low_gen"
    if timeout 60 build/irlower/lower_test.exe "$low_gen" >/dev/null 2>&1; then pass=$((pass+1))
    else echo "FAIL irlower/deep-$deep"; fail=$((fail+1)); fi
  done
else
  echo "FAIL irlower/build"; head -10 "$tmp_err"; fail=$((fail+1))
fi

fi  # ir



# The compiler written in Asmora. Its results are counted with the seed's and
# every failure line starts with "FAIL self". SKIP_SELF=1 leaves them out.
if want self-boot || want self-stress || want self-checks || want self-build || want self-packages || want self-lsp || want self-dist; then
echo "== compiler written in Asmora =="
if [ -n "${SKIP_SELF:-}" ]; then
  echo "SKIPPED: SKIP_SELF is set; the compiler written in Asmora is not verified"
else
  # without self-boot the compilers must already be in build/self (the parallel runner puts them there)
  if want self-boot; then rm -f build/self/stage1.exe build/self/stage3.exe build/self/asmorac.exe; fi
  if ! want self-boot && [ -x build/self/stage1.exe ] && [ -x build/self/stage3.exe ]; then booted=0
  elif want self-boot && bash tools/bootstrap.sh > build/bootstrap.log 2>&1; then
    booted=0; pass=$((pass + 1)); note "self/bootstrap_stage2_equals_stage3"
  else booted=1; fi
  if [ $booted = 0 ]; then
    if want self-checks; then
    if ! mine; then :
    elif bash tools/test_selfhost_verify.sh build/self/stage3.exe > build/verify.log 2>&1; then
      pass=$((pass + 1)); note "self/ir_verifier_rejects_broken_ir"
    else
      fail=$((fail + 1)); echo "FAIL self/ir_verifier_rejects_broken_ir"; tail -20 build/verify.log
    fi
    if ! mine; then :
    elif bash tools/test_selfhost_opt.sh build/self/stage3.exe > build/opt_shape.log 2>&1; then
      pass=$((pass + 1)); note "self/optimizations_apply"
    else
      fail=$((fail + 1)); echo "FAIL self/optimizations_apply"; cat build/opt_shape.log
    fi
    if ! mine; then :
    elif bash tools/test_selfhost_modules.sh build/self/stage3.exe > build/selfmod.log 2>&1; then
      pass=$((pass + 1)); note "self/built_as_many_modules"
    else
      fail=$((fail + 1)); echo "FAIL self/built_as_many_modules"; tail -20 build/selfmod.log
    fi
    fi
    if want self-build; then
    # projects, --file, asmora.toml, the cache: tests/run_build_tests.sh
    bash tests/run_build_tests.sh > build/build_tests.log 2>&1
    grep '^FAIL' build/build_tests.log
    read -r p f < <(sed -n 's/^passed: \([0-9]*\)   failed: \([0-9]*\)\r*$/\1 \2/p' build/build_tests.log | tail -1)
    if [ -z "$p" ]; then fail=$((fail + 1)); echo "FAIL self/build_tests did not complete"; tail -5 build/build_tests.log; fi
    pass=$((pass + ${p:-0})); fail=$((fail + ${f:-0}))
    if ! mine; then :
    elif bash tools/diff_build.sh 1 24 5 > build/diffbuild.log 2>&1; then
      pass=$((pass + 1)); note "self/incremental_builds_equal_fresh_builds"
    else
      fail=$((fail + 1)); echo "FAIL self/incremental_builds_equal_fresh_builds"; tail -20 build/diffbuild.log
    fi
    fi
    if want self-packages; then
    # packages from GitHub (local repositories stand in for it) and from folders
    bash tests/run_package_tests.sh > build/package_tests.log 2>&1
    grep '^FAIL' build/package_tests.log
    read -r p f < <(sed -n 's/^passed: \([0-9]*\)   failed: \([0-9]*\)\r*$/\1 \2/p' build/package_tests.log | tail -1)
    if [ -z "$p" ]; then fail=$((fail + 1)); echo "FAIL self/package_tests did not complete"; tail -5 build/package_tests.log; fi
    pass=$((pass + ${p:-0})); fail=$((fail + ${f:-0}))
    fi
    if want self-lsp; then
    # the language server, `asmora fmt` and the VS Code extension
    bash tests/run_lsp_tests.sh > build/lsp_tests.log 2>&1
    grep '^FAIL' build/lsp_tests.log
    read -r p f < <(sed -n 's/^passed: \([0-9]*\)   failed: \([0-9]*\)\r*$/\1 \2/p' build/lsp_tests.log | tail -1)
    if [ -z "$p" ]; then fail=$((fail + 1)); echo "FAIL self/lsp_tests did not complete"; tail -5 build/lsp_tests.log; fi
    pass=$((pass + ${p:-0})); fail=$((fail + ${f:-0}))
    fi
    if want self-dist; then
    # the ZIP file for users, on a computer without NASM and without Microsoft's linker
    bash tests/run_dist_tests.sh > build/dist_tests.log 2>&1
    grep '^FAIL' build/dist_tests.log
    read -r p f < <(sed -n 's/^passed: \([0-9]*\)   failed: \([0-9]*\)\r*$/\1 \2/p' build/dist_tests.log | tail -1)
    if [ -z "$p" ]; then fail=$((fail + 1)); echo "FAIL self/dist_tests did not complete"; tail -5 build/dist_tests.log; fi
    pass=$((pass + ${p:-0})); fail=$((fail + ${f:-0}))
    fi
    if want self-stress; then
    # no debug info is ever emitted, so --release must not change the code
    mkdir -p build/self/rel
    for f in tests/bench/*.asmo; do
      n=$(basename "$f" .asmo); cp "$f" build/self/rel/selfrel_$n.asmo; ok=0
      build/self/stage3.exe build build/self/rel/selfrel_$n.asmo >/dev/null 2>&1 \
        && cp build/selfrel_$n.asm build/self/rel/$n.asm \
        && build/self/stage3.exe build --release build/self/rel/selfrel_$n.asmo >/dev/null 2>&1 \
        && cmp -s build/selfrel_$n.asm build/self/rel/$n.asm || ok=1
      if [ $ok = 0 ]; then pass=$((pass + 1)); note "self[release]/$n"; else fail=$((fail + 1)); echo "FAIL self[release]/$n"; fi
    done
    fi
    if want self-stress; then
    # large, deep and malformed programs, given to both compilers
    if bash tools/test_stress.sh build/self/stage3.exe > build/stress.log 2>&1; then
      pass=$((pass + 1)); note "self/stress"
    else
      fail=$((fail + 1)); echo "FAIL self/stress"; grep -E "^FAIL|^stress:" build/stress.log
    fi
    fi
  else
    fail=$((fail + 1)); echo "FAIL self/bootstrap_stage2_equals_stage3"; tail -20 build/bootstrap.log
  fi
fi
fi  # self

echo
echo "passed: $pass   failed: $fail"
[ $fail -eq 0 ] || exit 1
