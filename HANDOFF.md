## Offline panel regressions, 2026-12-19

Local source after CoC1 0.1.9 (897f429), targeting Windows and macOS. The shared panel follows CoC2 at 7795dff. The existing locale catalog and game adapter are unchanged. Diagnostic JS bundle SHA-256 `781eed26f62fef08988c72a05f9f56c220c8a8c52f68fe459089db9f61487b83`.

The CoC2 repository's `tests/panel-interactions.cjs` accepts this game's generated JS bundle as an argument. Run it with Node, Playwright and an isolated Chromium executable in `VNREVIVAL_CHROME`. A fresh page intercepts helper requests. No provider credentials or live responses are required.

- PASS — Hold model discovery, change selection and release the reply. The displayed, persisted and requested models agree. Other settings remain enabled. Changing endpoint or provider discards stale responses.
- PASS — Invalid custom addresses with credentials, query strings, fragments, remote HTTP and traversal leave the prior valid address in storage. The editor shortcut is ignored and the same shortcut outside it sends the selected model.
- PASS — In a second isolated run, switched through all presets, submitted a masked dummy key once, checked local storage, reopened saved Unicode prompt and glossary settings, and restored an out-of-bounds legacy position. A legacy address containing a query was cleared on reload.
- PASS — Help dispatch remains available during refresh. Dragging the expanded panel and resizing from 1280×720 to 680×460 and 640×480 keeps the panel reachable. Collapse and reopen work.
- PASS — Manual model entry uses an inline field. Enter or leaving the field saves the ID. Escape discards it. Choosing the empty option keeps the existing ID.

All nine Node tests passed with the packaging Python after a helper startup timeout. In an isolated Electron window, pointer clicks on the website and Telegram reached the real window policy once each. A recorder replaced the OS browser. The allowlist test also covers email and rejected URLs. No Flash game was required for this check.

No public archive was created or replaced. Full native launcher and gameplay verification on each target, live providers, real vaults, visual inspection and final external navigation remain open.
