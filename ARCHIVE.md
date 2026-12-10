# CoC1 Translator 0.1.7 recovery

The delivered installers were built from commit
`b63e7f688cccddd7f9ca6441176971fc0451f1fb`. Public downloads are available on
[VN Revival](https://vnrevival.fun/share/corruption-of-champions). GitHub stores
the same ZIPs in the [`v0.1.7` recovery draft](https://github.com/Master1C8/corruption-of-champions-translator/releases/tag/untagged-5840d5ad567f6f608378).
Reading the draft requires authenticated access to draft releases.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `CoC1-Translator-Windows-x64-0.1.7.zip` | 175561138 | `1cecbfb6f8362e9ec4aec2d5372b25d64d940fbb082ce5163d0d6c2df4150b9a` |
| `CoC1-Translator-macOS-arm64-0.1.7.zip` | 134395919 | `4da129b160476d74a39e710b10bdcdeb724af3824537d32b2682346c92b3dcc8` |

## Restore the delivered installers

Run these commands from a directory outside the source checkout.

```sh
gh auth status --hostname github.com
gh release download v0.1.7 --repo Master1C8/corruption-of-champions-translator \
  --pattern 'CoC1-Translator-*-0.1.7.zip' --dir restored-release
shasum -a 256 restored-release/*.zip
for archive in restored-release/*.zip; do
  unzip -tq "$archive"
  unzip -p "$archive" vnrevival-release.json
done
```

Compare the digests with the table. The two manifests identify the same build
commit and version, with platform values `windows` and `macos` respectively.

## Rebuild from source

```sh
git clone https://github.com/Master1C8/corruption-of-champions-translator.git
cd corruption-of-champions-translator
git switch --detach b63e7f688cccddd7f9ca6441176971fc0451f1fb
```

On Apple Silicon, put Node.js 22, Python 3, Java 17, Rust 1.100.1 with
`wasm32-unknown-unknown`, `wasm-bindgen` 0.2.127, and `uv` on `PATH`. Use
`RUSTUP_TOOLCHAIN=1.100.1` when using rustup. The macOS packager uses Python
3.12 through `uv` and the pinned requirements in `scripts/packaging-macos.txt`.
The Ruffle recipe checks out `e5f3ecfccbfb53e06a4679f2e06572c67632c297` and
applies the tracked bridge patch. The Windows packager fetches and checksum-verifies
its pinned Electron and Python distributions.

The upstream Apple Silicon `wasm-bindgen-0.2.127-aarch64-apple-darwin.tar.gz`
has SHA-256 `cd93e691eb5953ace5d8ffce52a20b024077a3dac3e2215b8224136b0efb7585`.

```sh
npm ci
scripts/build-ruffle.sh
npm test
npm run build:translator
scripts/build-fixture.sh
npm run test:native
./node_modules/.bin/electron . --fixture-smoke-test --retry-download
scripts/package-windows.sh
scripts/package-macos.sh
```

The normal build writes ZIPs under `dist/`. When rebuilding a VN Revival upload
as `Master1C8`, authenticate with GitHub and package with source provenance.

```sh
scripts/package-windows.sh --vnrevival-release
scripts/package-macos.sh --vnrevival-release
```

The provenance builds write ZIPs under `dist/vnrevival/`. Recover the exact release
bytes through the download procedure above. The translator fetches the game SWF
from the publisher at runtime and verifies its digest. The glossary source,
translations, and editorial evidence are versioned in SiteForMods under
`data/games/corruption-of-champions/` at `b981385c` and `b86c563e`.

## Release acceptance

- The archive check on 2026-12-10 matched every tracked release source file
  against the GitHub source archive. Both restored installer ZIPs passed their
  checksum and integrity checks. The restored Windows executables had x64 PE
  headers, and the restored macOS app passed signature and bundled helper checks.
- The clean rebuild used fresh Ruffle sources and dependency caches. It passed
  all seven unit tests and both Electron fixture runs, including tooltip masking
  and retry after a simulated download failure. Both rebuilt ZIPs passed
  integrity and provenance checks. The rebuilt macOS ZIP also passed signature
  and bundled helper checks after extraction. Windows VM acceptance below is
  for the delivered 0.1.7 payload.
- Windows 11 ARM64 under Parallels ran the x64 application through emulation.
  The application verified the SWF on first download and reopened from cache
  four times. The test exercised Canvas retry, tooltip occlusion at device
  pixel ratio 2, English restoration, and stub output in Russian, Chinese,
  Vietnamese, Hebrew, and Arabic. The archived Windows payload was identical
  to the tested payload, with an added root provenance manifest.
- The delivered macOS application passed code-signature and installation
  checks. It opened the cached game menu and fetched 120 Russian glossary
  entries through the packaged helper. An earlier fresh online smoke run timed
  out. The live translation provider was outside both acceptance runs.
- SiteForMods records checksum verification of both public downloads in
  `data/public-release-evidence.json` at `06787aa5`.
