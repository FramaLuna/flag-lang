#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
out=$PWD/build/bench-loops
mkdir -p "$out"
"${1:?missing baseline compiler; pass a baseline flagc as the first argument}" tools/bench/loops.flg -shared -keep -o "$out/base.so"
"${2:-build/flagc}" tools/bench/loops.flg -shared -keep -o "$out/new.so"
clang -O3 tools/bench/loops.c -ldl -o "$out/compare"
"$out/compare" "$out/base.so" "$out/new.so"
