import json
import re
import subprocess
import sys
from pathlib import Path


def run(*args):
    return subprocess.check_output(args, text=True).strip()


def main():
    platform, destination = sys.argv[1:]
    if platform not in {"windows", "macos"}:
        raise ValueError("Expected Windows or macOS release platform.")
    if run("git", "status", "--porcelain"):
        raise ValueError("The build source checkout must be clean.")
    commit = run("git", "rev-parse", "HEAD")
    remote = run("git", "remote", "get-url", "origin")
    match = re.fullmatch(
        r"(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)"
        r"(Master1C8/[A-Za-z0-9_.-]+?)"
        r"(?:\.git)?/?", remote
    )
    if not match:
        raise ValueError("The origin must be the approved Master1C8 GitHub repository.")
    repository = match[1]
    subprocess.run(["gh", "auth", "status", "--hostname", "github.com"], check=True)
    if run("gh", "api", "--hostname", "github.com", "user", "--jq", ".login") != "Master1C8":
        raise ValueError("The active GitHub account must be Master1C8.")
    identity = json.loads(run("gh", "repo", "view", repository, "--json",
                              "nameWithOwner,url,visibility"))
    if identity["nameWithOwner"] != repository or identity["visibility"] != "PUBLIC":
        raise ValueError("The origin must match the verified public project repository.")
    published_commit = run("gh", "api", "--hostname", "github.com",
                           f"repos/{repository}/commits/{commit}", "--jq", ".sha")
    if published_commit != commit:
        raise ValueError("The exact build commit must be present in the public repository.")
    manifest = {
        "schemaVersion": 1,
        "gameSlug": "corruption-of-champions",
        "platform": platform,
        "version": json.loads(Path("package.json").read_text())["version"],
        "repositoryUrl": identity["url"],
        "sourceCommit": commit,
        "sourceTreeClean": True,
    }
    Path(destination).write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
