#!/bin/sh
# Builds and runs the C++ core tests on this machine (no phone needed).
set -e
DIR=$(cd "$(dirname "$0")" && pwd)
OUT="$DIR/.build"
mkdir -p "$OUT"
c++ -std=c++17 -Wall -Wextra -Werror -O1 -fsanitize=address,undefined \
  -I "$DIR/include" "$DIR/src/core.cpp" "$DIR/src/dsp.cpp" "$DIR/src/pos.cpp" \
  "$DIR/tests/core_test.cpp" \
  -o "$OUT/core_test"
"$OUT/core_test"
