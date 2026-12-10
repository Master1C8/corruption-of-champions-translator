#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
tree="$root/.build/ruffle"
revision=e5f3ecfccbfb53e06a4679f2e06572c67632c297
if [[ ! -d "$tree/.git" ]]; then
  git init "$tree"
  git -C "$tree" fetch --depth 1 https://github.com/ruffle-rs/ruffle.git "$revision"
  git -C "$tree" checkout --detach FETCH_HEAD
fi
python3 "$root/scripts/patch-ruffle.py" "$tree"
cd "$tree/web"
npm ci --no-audit --no-fund
npm run build --workspace ruffle-core
npm run build --workspace ruffle-selfhosted
