#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
version="$(node -p 'require("./package.json").version')"
output="$root/dist"
if [[ "${1:-}" == --vnrevival-release && "$#" -eq 1 ]]; then
  output="$output/vnrevival"
elif [[ "$#" -ne 0 ]]; then
  printf '%s\n' 'Usage: scripts/package-windows.sh [--vnrevival-release]' >&2
  exit 2
fi
archive="$output/CoC1-Translator-Windows-x64-$version.zip"
[[ ! -e "$archive" ]] || { printf '%s\n' "Archive already exists: $archive" >&2; exit 1; }
work="$(mktemp -d "$root/.build/package-windows.XXXXXXXX")"
inputs="$root/.build/package-inputs"
mkdir -p "$inputs"
if [[ "$#" -eq 1 ]]; then
  python3 -B scripts/write-release-provenance.py windows "$work/vnrevival-release.json"
fi

fetch_artifact() {
  local file="$1" url="$2" checksum="$3"
  if [[ ! -f "$inputs/$file" ]]; then
    curl --fail --location --silent --show-error --max-time 300 "$url" -o "$work/$file"
    printf '%s  %s\n' "$checksum" "$work/$file" | shasum -a 256 -c -
    mv "$work/$file" "$inputs/$file"
  fi
  printf '%s  %s\n' "$checksum" "$inputs/$file" | shasum -a 256 -c -
}

electron=electron-v45.7.0-win32-x64.zip
[[ "$(node -p 'require("./package.json").devDependencies.electron')" == 45.7.0 ]]
python=python-3.11.9-embed-amd64.zip
fetch_artifact "$electron" "https://github.com/electron/electron/releases/download/v45.7.0/$electron" \
  911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82
fetch_artifact "$python" "https://www.python.org/ftp/python/3.11.9/$python" \
  009d6bf7e3b2ddca3d784fa09f90fe54336d5b60f0e0f305c37f400bf83cfd3b

target="$work/CoC1 Translator"
mkdir -p "$target"
unzip -q "$inputs/$electron" -d "$target"
mv "$target/electron.exe" "$target/CoC1 Translator.exe"
unzip -q "$inputs/$python" -d "$target/resources/python"
npm run build:translator
scripts/stage-app.sh "$target/resources/app"
mkdir -p "$target/resources/app/src/compat/src"
cp "$root/src/compat/src/"{local_service.py,openai-compatible.json} "$target/resources/app/src/compat/src/"
(cd "$work" && zip -q -r "$work/verified.zip" "CoC1 Translator")
if [[ "$#" -eq 1 ]]; then
  (cd "$work" && zip -q "$work/verified.zip" vnrevival-release.json)
fi
unzip -tq "$work/verified.zip"
size="$(wc -c < "$work/verified.zip" | tr -d '[:space:]')"
[[ "$size" -le 200000000 ]] || { printf 'Archive too large: %s bytes\n' "$size" >&2; exit 1; }
mkdir -p "$output"
mv "$work/verified.zip" "$archive"
shasum -a 256 "$archive"
printf 'Archive size: %s bytes\n' "$size"
