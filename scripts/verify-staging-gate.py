"""Verify the closed staging gate without logging invite or cookie values."""

import argparse
import base64
import http.client
import os
import re
from datetime import datetime, timezone
from http.cookies import CookieError, SimpleCookie
from pathlib import Path
from urllib.parse import urlencode, urlsplit

HOST = "staging.rdo-rpg.de"
ORIGIN = f"https://{HOST}"
INVITE_PATH = "/api/staging-gate/invite"
COOKIE_NAME = "__Host-rdo_staging"
COOKIE_AGE_SECONDS = 7 * 24 * 60 * 60
TOKEN = re.compile(r"[A-Za-z0-9_-]{32}\.[0-9]{1,12}\.[A-Za-z0-9_-]{43}")


def request(method, path, body=None, headers=None, *, source=None):
    source_address = (source, 0) if source else None
    connection = http.client.HTTPSConnection(HOST, timeout=10, source_address=source_address)
    try:
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse()
        return response.status, response.headers
    finally:
        connection.close()


def result(label, passed, details=""):
    print(f"{label}: {'PASS' if passed else 'FAIL'}{details}")
    return passed


def gate_checks(allowed, cookie=None, *, source=None):
    ws = {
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
        ("WebSocket upgrade", 101, "GET", "/colyseus/", None, ws),
    ]
    passed = []
    for label, allowed_status, method, path, *options in checks:
        body, headers = options if options else (None, {})
        if cookie:
            headers = {**headers, "Cookie": f"{COOKIE_NAME}={cookie}"}
        expected = allowed_status if allowed else 403
        try:
            actual, _ = request(method, path, body, headers, source=source)
        except (OSError, http.client.HTTPException) as error:
            actual = type(error).__name__
        passed.append(result(label, actual == expected, f" ({actual}, expected {expected})"))
    return all(passed)


def invite_from_file(path):
    link = urlsplit(path.read_text(encoding="utf-8-sig").strip())
    token = link.fragment[len("token="):]
    if (link.scheme != "https" or link.netloc != HOST or link.path != INVITE_PATH
            or link.query or not link.fragment.startswith("token=") or not TOKEN.fullmatch(token)):
        raise ValueError("Invalid invite file.")
    return token


def cookie_from_file(path):
    value = path.read_text(encoding="utf-8-sig").strip()
    if not TOKEN.fullmatch(value):
        raise ValueError("Invalid cookie file.")
    return value


def redeem(token):
    body = urlencode({"token": token}).encode("ascii")
    return request("POST", INVITE_PATH, body, {
        "Origin": ORIGIN,
        "Content-Type": "application/x-www-form-urlencoded",
    })


def rejected_invite(label, token):
    status, headers = redeem(token)
    return result(label, status == 403 and not headers.get("Set-Cookie"), f" (HTTP {status})")


def invite_checks(token, cookie_out):
    checks = []
    for attempt in range(1, 3):
        status, headers = request("GET", INVITE_PATH)
        checks.append(result(f"Preview GET {attempt}", status == 200 and not headers.get("Set-Cookie")))
    if not all(checks):
        return False

    status, headers = redeem(token)
    checks.append(result("Redeem and redirect", status == 303 and headers.get("Location") == "/",
                         f" (HTTP {status})"))
    cookies = SimpleCookie()
    cookies.load(headers.get("Set-Cookie", ""))
    cookie = cookies.get(COOKIE_NAME)
    valid_cookie = bool(cookie and TOKEN.fullmatch(cookie.value) and cookie["secure"] and cookie["httponly"]
                        and cookie["samesite"].lower() == "lax" and cookie["path"] == "/"
                        and not cookie["domain"] and cookie["max-age"] == str(COOKIE_AGE_SECONDS))
    checks.append(result("Host-only cookie attributes", valid_cookie))
    checks.append(rejected_invite("Invite replay", token))
    if not valid_cookie or status != 303:
        return False
    if cookie_out:
        with os.fdopen(os.open(cookie_out, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as file:
            file.write(cookie.value + "\n")
    checks.append(gate_checks(True, cookie.value))
    return all(checks)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("client", choices=("allowed", "denied", "invite", "expired", "revoked", "ip-change"))
    parser.add_argument("--invite-file", type=Path)
    parser.add_argument("--cookie-file", type=Path)
    parser.add_argument("--cookie-out", type=Path, help="Create a new file containing the accepted cookie value.")
    parser.add_argument("--source-address", action="append", default=[], help="Local bind address for ip-change.")
    args = parser.parse_args()
    if args.client in ("invite", "revoked") and args.invite_file is None:
        parser.error("this mode requires --invite-file")
    if args.client == "expired" and args.invite_file is None and args.cookie_file is None:
        parser.error("expired mode requires --invite-file or --cookie-file")
    if args.client in ("revoked", "ip-change") and args.cookie_file is None:
        parser.error("this mode requires --cookie-file")
    if args.client == "ip-change" and (len(args.source_address) != 2 or len(set(args.source_address)) != 2):
        parser.error("ip-change requires two distinct --source-address values")
    if args.cookie_out and args.client != "invite":
        parser.error("--cookie-out requires invite mode")
    if args.cookie_out and args.cookie_out.exists():
        parser.error("--cookie-out must name a new file")

    print(f"{datetime.now(timezone.utc).isoformat()} {HOST} client={args.client}")
    try:
        cookie = cookie_from_file(args.cookie_file) if args.cookie_file else None
        if args.client == "allowed":
            passed = gate_checks(True, cookie)
        elif args.client == "denied":
            passed = gate_checks(False, cookie)
        elif args.client == "expired":
            probes = []
            if args.invite_file:
                probes.append(rejected_invite("Expired invite", invite_from_file(args.invite_file)))
            if cookie:
                probes.append(gate_checks(False, cookie))
            passed = all(probes)
        elif args.client == "ip-change":
            probes = []
            for source in args.source_address:
                print(f"Source address {source}")
                probes.append(gate_checks(True, cookie, source=source))
            passed = all(probes)
        else:
            token = invite_from_file(args.invite_file)
            if args.client == "invite":
                passed = invite_checks(token, args.cookie_out)
            else:
                invite_revoked = rejected_invite("Unused invite from retired key", token)
                cookie_revoked = gate_checks(False, cookie)
                passed = invite_revoked and cookie_revoked
    except (OSError, ValueError, CookieError, http.client.HTTPException) as error:
        passed = result("Probe", False, f" ({type(error).__name__})")
    return int(not passed)


if __name__ == "__main__":
    raise SystemExit(main())
