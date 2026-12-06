import json
import os
import sys
import urllib.error
import urllib.request


def _primary_host() -> str:
    raw = os.environ.get("ALLOWED_HOSTS", "localhost")
    for host in raw.split(","):
        stripped = host.strip()
        if stripped and stripped != "*":
            return stripped
    return "localhost"


def main() -> int:
    req = urllib.request.Request(
        "http://127.0.0.1:8000/api/ready",
        headers={
            "Host": _primary_host(),
            "X-Forwarded-Proto": "https",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            if resp.status != 200:
                return 1
            payload = json.loads(resp.read().decode("utf-8"))
            return 0 if payload.get("status") == "ready" else 1
    except (OSError, urllib.error.URLError, ValueError):
        return 1


if __name__ == "__main__":
    sys.exit(main())
