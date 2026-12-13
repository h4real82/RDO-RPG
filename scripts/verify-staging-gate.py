"""Check the real Staging HTTPS gate from a known allowed or denied client."""

import argparse
import base64
import http.client
import os
from datetime import datetime, timezone

HOST = "staging.rdo-rpg.de"


def status(method, path, body=None, headers=None):
    connection = http.client.HTTPSConnection(HOST, timeout=10)
    try:
        connection.request(method, path, body=body, headers=headers or {})
        return connection.getresponse().status
    finally:
        connection.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("client", choices=("allowed", "denied"))
    args = parser.parse_args()
    websocket_headers = {
        "Connection": "Upgrade",
        "Upgrade": "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": base64.b64encode(os.urandom(16)).decode("ascii"),
    }
    checks = [
        ("Frontend", 200, "GET", "/"),
        ("Health", 200, "GET", "/health"),
        ("Auth API", 200, "GET", "/api/auth/capabilities"),
        ("Matchmaking", 200, "POST", "/colyseus/matchmake/joinOrCreate/world_room",
         b"{}", {"Content-Type": "application/json"}),
        ("WebSocket upgrade", 101, "GET", "/colyseus/", None, websocket_headers),
    ]
    failed = False
    print(f"{datetime.now(timezone.utc).isoformat()} {HOST} client={args.client}")
    for label, allowed_status, *request in checks:
        expected = allowed_status if args.client == "allowed" else 403
        try:
            actual = status(*request)
        except (OSError, http.client.HTTPException) as error:
            actual = type(error).__name__
        print(f"{label}: {actual} (expected {expected})")
        failed |= actual != expected
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
