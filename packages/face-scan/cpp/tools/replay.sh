#!/bin/sh
# Builds the replay tool and runs it on recorded scan traces (CSV).
set -e
DIR=$(cd "$(dirname "$0")/.." && pwd)
OUT="$DIR/.build"
mkdir -p "$OUT"
c++ -std=c++17 -O2 -Wall -Wextra -I "$DIR/include" \
  "$DIR/src/core.cpp" "$DIR/src/dsp.cpp" "$DIR/src/pos.cpp" "$DIR/tools/replay.cpp" \
  -o "$OUT/replay"
"$OUT/replay" "$@"
