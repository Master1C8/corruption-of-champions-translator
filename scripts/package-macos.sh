#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
[[ "$(uname -s)" == Darwin && "$(uname -m)" == arm64 ]]
version="$(node -p 'require("./package.json").version')"
output="$root/dist"
if [[ "${1:-}" == --vnrevival-release && "$#" -eq 1 ]]; then
  output="$output/vnrevival"
elif [[ "$#" -ne 0 ]]; then
  printf '%s\n' 'Usage: scripts/package-macos.sh [--vnrevival-release]' >&2
  exit 2
fi
archive="$output/CoC1-Translator-macOS-arm64-$version.zip"
[[ ! -e "$archive" ]] || { printf '%s\n' "Archive already exists: $archive" >&2; exit 1; }
work="$(mktemp -d "$root/.build/package-macos.XXXXXXXX")"
if [[ "$#" -eq 1 ]]; then
  python3 -B scripts/write-release-provenance.py macos "$work/vnrevival-release.json"
fi
bundle="$work/CoC1 Translator.app"
resources="$bundle/Contents/Resources"
packer="$root/.build/packaging-env/bin/pyinstaller"
if [[ ! -x "$packer" ]]; then
  uv venv --python 3.12 "$root/.build/packaging-env"
  uv pip sync --python "$root/.build/packaging-env/bin/python" scripts/packaging-macos.txt
fi
npm run build:translator
ditto "$root/node_modules/electron/dist/Electron.app" "$bundle"
scripts/stage-app.sh "$resources/app"
"$packer" --noconfirm --onefile --noupx --name coc1-service \
  --workpath "$work/python-build" --specpath "$work" --distpath "$resources" \
  --paths "$root/src/compat/src" --add-data "$root/src/compat/src/openai-compatible.json:." \
  "$root/src/desktop/service.py"
mv "$bundle/Contents/MacOS/Electron" "$bundle/Contents/MacOS/CoC1 Translator"
plutil -replace CFBundleExecutable -string "CoC1 Translator" "$bundle/Contents/Info.plist"
plutil -replace CFBundleName -string "CoC1 Translator" "$bundle/Contents/Info.plist"
plutil -replace CFBundleDisplayName -string "CoC1 Translator" "$bundle/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string "local.vnrevival.coc1-translator" "$bundle/Contents/Info.plist"
plutil -replace CFBundleShortVersionString -string "$version" "$bundle/Contents/Info.plist"
codesign --force --deep --sign - "$bundle"
codesign --verify --deep --strict "$bundle"
"$bundle/Contents/MacOS/CoC1 Translator" --check-installation
mkdir -p "$output"
ditto -c -k --keepParent --sequesterRsrc "$bundle" "$work/verified.zip"
if [[ "$#" -eq 1 ]]; then
  (cd "$work" && zip -q "$work/verified.zip" vnrevival-release.json)
fi
size="$(stat -f '%z' "$work/verified.zip")"
[[ "$size" -le 200000000 ]] || { printf 'Archive too large: %s bytes\n' "$size" >&2; exit 1; }
mv "$work/verified.zip" "$archive"
shasum -a 256 "$archive"
printf 'Archive size: %s bytes\n' "$size"
