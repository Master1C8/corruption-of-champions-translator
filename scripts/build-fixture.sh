#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tree="$root/.build/ruffle"
output="$root/.build/fixture"
mkdir -p "$output"
compiler="$tree/tools/asc/asc.jar"
globals="$tree/core/src/avm2/globals"
java -cp "$compiler" macromedia.asc.embedding.ScriptCompiler -optimize -builtin \
  -apiversioning -version 9 -outdir "$output" -out playerglobal "$globals/Toplevel.as" "$globals/globals.as"
cp "$root/tests/BridgeFixture.as" "$output/BridgeFixture.as"
cd "$output"
java -jar "$compiler" -AS3 -import playerglobal.abc -swf BridgeFixture,640,480,24 BridgeFixture.as
test -s BridgeFixture.swf
