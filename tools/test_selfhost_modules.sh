#!/usr/bin/env bash
# The compiler's own source as a program of many modules.
#   bash tools/test_selfhost_modules.sh [compiler] [modules]
# build/self/asmorac.asmo is split into about 20 files that import each other.
# 1. COMPILER and the seed build it; both results compile the compiler's
#    ordinary source to the same assembly as COMPILER does;
# 2. the result builds the split source again, and the assembly is the one it
#    was made from.
cd "$(dirname "$0")/.."
C=${1:-build/self/asmorac.exe}; K=${2:-20}
W=build/self/modules; rm -rf $W; mkdir -p $W/src
bad() { echo "FAIL modules: $*"; exit 1; }
[ -f build/self/asmorac.asmo ] || bad "no build/self/asmorac.asmo (run tools/bootstrap.sh)"
awk -v seed=1 -v chunks=$K -v dir=$W/src -f tools/split_modules.awk build/self/asmorac.asmo || bad split
mv $W/src/p.asmo $W/src/asmoram.asmo
n=$(ls $W/src/m*.asmo | wc -l)
[ $n -ge 5 ] || bad "only $n modules"
make() { # COMPILER SOURCE KEPT_AS
    local b=$(basename $2 .asmo); rm -f build/$b.exe build/$b.asm build/$b.owner
    $1 build $2 > $W/log 2>&1 || { head -20 $W/log; bad "$1 cannot build $2"; }
    cp build/$b.exe build/self/asmoram_$3.exe; cp build/$b.asm $W/$3.asm
}
make $C build/self/asmorac.asmo want
make $C $W/src/asmoram.asmo by_self
make build/asmora.exe $W/src/asmoram.asmo by_seed
for by in by_self by_seed; do
    make build/self/asmoram_$by.exe build/self/asmorac.asmo out
    cmp $W/out.asm $W/want.asm || bad "the split compiler ($by) compiles differently"
done
make build/self/asmoram_by_self.exe $W/src/asmoram.asmo again
cmp $W/again.asm $W/by_self.asm || bad "the split compiler does not reproduce itself"
rm -f build/self/asmoram_*.exe build/asmoram.* build/asmorac.owner
echo "modules ok: the compiler as $n modules builds itself ($(cat $W/src/*.asmo | wc -l) lines)"
