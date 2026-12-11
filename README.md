# CoC1 Translator

Desktop realtime translator for the Fenoxo release of Corruption of Champions. The
Electron shell hosts an isolated Ruffle player and loads the publisher's online
SWF at runtime. It tries updated game files in the isolated player and keeps the
last copy that starts with working story text and controls. The repository
contains no game files.

The panel, providers, cache, and credential service are adapted from
CoC2 Translator revision `3180aa24838b3d25c8cbe93ddc9c7b67430b9b98`.
The original license is in `src/compat/LICENSE`. The two projects use separate
settings, cache, and credentials. The Ruffle patch targets the pinned upstream
revision in `scripts/patch-ruffle.py`.

## Run a packaged build

See the [0.1.7 recovery record](ARCHIVE.md) for release checksums and rebuild steps.

- macOS on Apple Silicon: extract the ZIP and open **CoC1 Translator.app**.
- Windows x64: extract the full ZIP and open **CoC1 Translator.exe** inside
  the extracted directory. Leave the resources alongside the EXE.

Choose the target language in the panel. The app starts in English and loads
the current online SWF from Fenoxo on each launch. If the update cannot be
downloaded or its menu does not expose supported story text and controls, the
app uses the last working cached copy. Existing verified caches still work.
On a first launch with no cached game, a failure offers a retry. If Ruffle
fails to start or the menu does not load, the retry button can use its Canvas
compatibility renderer. The game cache is separate from the translation cache.

## Development

Requirements include Node.js 22+, Python 3, Java, Rust 1.100.1 with the
`wasm32-unknown-unknown` target, and `wasm-bindgen` 0.2.127. Put the selected
Java and Rust toolchain on PATH before running the Ruffle build.

```sh
npm ci
scripts/build-ruffle.sh
npm test
npm run build:translator
scripts/build-fixture.sh
npm run test:native
npm run test:online
```

The synthetic test uses an original AVM2 fixture. The online smoke test
opens the verified Fenoxo build and uses a stub translation response to test
the real menu fields. Both run in hidden Electron windows with separate
temporary settings and without live translation requests. To test the update
and rollback path with a preserved Fenoxo SWF, put it in
`.build/online/verified.swf` and run
`./node_modules/.bin/electron . --movie-update-smoke-test`. `npm start` loads
the online game and uses the system Python for the development credential
service.

Build local archives with `scripts/package-macos.sh` on Apple Silicon or
`scripts/package-windows.sh` for Windows x64. Both packages include the
credential helper. The Chromium engine dominates archive size, and the
packages omit source maps, compiler output, build dependencies, and the SWF.
For a VN Revival upload, pass `--vnrevival-release` to either packaging script.
This requires a clean checkout and the exact commit on the public GitHub origin.
The upload ZIPs include source provenance and are written under `dist/vnrevival/`.

Browser save import and full gameplay coverage are pending. HTML fields
whose parsed text differs from the Flash snapshot fall back to escaped
translated text. Exact original markup is used when restoring the field.

Chromium lays out translated game text over its original Flash fields using
the target language’s writing direction and system font fallbacks. The display
uses plain text to preserve bidirectional ordering across segments. The Flash fields keep their original text and input behavior.
The online smoke test checks Hebrew and Arabic controls, story scrolling, and
restoration of the English display.
