#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
target="$1"
ruffle=".build/ruffle/web/packages/selfhosted/dist"
mkdir -p "$target/src/desktop" "$target/.build/translator" "$target/$ruffle"
cp "$root/package.json" "$target/package.json"
cp "$root/src/desktop/"* "$target/src/desktop/"
cp "$root/.build/translator/translator.bundle.js" "$target/.build/translator/"
cp "$root/src/compat/LICENSE" "$target/LICENSE-CoC2-Translator"
cp "$root/$ruffle/"*.js "$root/$ruffle/"*.wasm "$root/$ruffle/LICENSE_APACHE" "$root/$ruffle/LICENSE_MIT" "$target/$ruffle/"
