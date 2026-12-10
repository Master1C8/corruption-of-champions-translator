"""Start the CoC2 loopback helper for the standalone CoC1 application."""
from pathlib import Path
import re
import sys
import threading

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "compat" / "src"))

from local_service import (  # noqa: E402
    BridgeError, LocalServiceBridge, LocalServiceHTTPServer, LocalServiceRequestHandler,
)


class CoC1Bridge(LocalServiceBridge):
    def openai_translate(self, target, target_name, text, model, *args, **kwargs):
        if isinstance(model, str) and "astra" in model.casefold():
            raise BridgeError("model_not_allowed", "Select a permitted model.", 400)
        return super().openai_translate(target, target_name, text, model, *args, **kwargs)


def main():
    data_dir = Path(sys.argv[1])
    token = sys.stdin.readline(128).strip()
    if not re.fullmatch(r"[0-9a-f]{48}", token):
        raise SystemExit("Invalid local service bootstrap")
    bridge = CoC1Bridge(data_dir, credential_id="coc1-translator")
    with LocalServiceHTTPServer(
        ("127.0.0.1", 0), LocalServiceRequestHandler, bridge, token
    ) as server:
        threading.Thread(target=lambda: (sys.stdin.read(), server.shutdown()), daemon=True).start()
        print(server.server_port, flush=True)
        server.serve_forever(poll_interval=0.25)


if __name__ == "__main__":
    main()
