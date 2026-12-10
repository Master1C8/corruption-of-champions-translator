#!/usr/bin/env python3
"""Apply the CoC1 text bridge to the pinned upstream Ruffle tree."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVISION = "e5f3ecfccbfb53e06a4679f2e06572c67632c297"
tree = Path(sys.argv[1]).resolve()
revision = subprocess.check_output(["git", "-C", tree, "rev-parse", "HEAD"], text=True).strip()
if revision != REVISION:
    raise SystemExit(f"Ruffle revision mismatch: {revision}")


def prepare(relative, replacements):
    path = tree / relative
    original = subprocess.check_output(["git", "-C", tree, "show", f"HEAD:{relative}"], text=True)
    patched = original
    for before, after in replacements:
        if patched.count(before) != 1:
            raise SystemExit(f"Ruffle integration anchor changed: {relative}")
        patched = patched.replace(before, after, 1)
    if path.read_text() not in (original, patched):
        raise SystemExit(f"Ruffle contains other edits: {relative}")
    return path, patched


player_anchor = "    pub fn is_fullscreen(&mut self) -> bool {"
core = prepare("core/src/player.rs", [
    (player_anchor, (ROOT / "ruffle/player_text.rs").read_text().rstrip() + "\n\n" + player_anchor),
])
web_anchor = "        let args = args.iter().map(js_to_external_value);"
web = prepare("web/src/lib.rs", [
    ("mod storage;", "mod storage;\nmod text_bridge;"),
    (web_anchor, '        if let Some(result) = text_bridge::call(self, name, &args) {\n'
                 '            return result;\n'
                 '        }\n' + web_anchor),
])
bridge = tree / "web/src/text_bridge.rs"
bridge_source = (ROOT / "ruffle/text_bridge.rs").read_text()
if bridge.exists() and bridge.read_text() != bridge_source:
    raise SystemExit("Ruffle already has a different text bridge")

for path, source in (core, web, (bridge, bridge_source)):
    path.write_text(source)
