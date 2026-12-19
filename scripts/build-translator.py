#!/usr/bin/env python3
"""Build the browser bundle from the pinned CoC2 modules and CoC1 adapter."""
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
vendor = root / "src/compat"
source = root / "src/desktop"
build = root / ".build/translator"
build.mkdir(parents=True, exist_ok=True)

for script, data, output in (
    ("generate-languages-js.py", "languages.json", "languages.js"),
    ("generate-openai-config.py", "openai-compatible.json", "openai-config.js"),
):
    subprocess.run(
        [sys.executable, vendor / "scripts" / script, vendor / "src" / data, build / output],
        check=True,
    )

version = json.loads((root / "package.json").read_text())["version"]
paths = (
    vendor / "src/translation-core.js", build / "languages.js", build / "openai-config.js",
    vendor / "src/providers.js", source / "game.js", vendor / "src/interface-presets.js",
    vendor / "src/panel-view.js", vendor / "src/translator-runtime.js",
)
bundle = "\n".join(path.read_text().replace("__VERSION__", version) for path in paths)
subprocess.run([sys.executable, root / "scripts/check_discord.py", vendor / "src/panel-view.js",
                *[p for p in paths if p.name != "panel-view.js"], vendor / "src/local_service.py"], check=True)
(build / "translator.bundle.js").write_text(bundle)
