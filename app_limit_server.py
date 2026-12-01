#!/usr/bin/env python3
"""In-memory approval server for app-limit, focus-pause, and reward requests."""

from __future__ import annotations

import argparse
import hashlib
import hmac
import json
import os
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

_requests: dict[str, dict[str, Any]] = {}
_requests_lock = threading.RLock()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _nonempty_string(data: dict[str, Any], field: str) -> str:
    value = data.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field} must be a non-empty string")
    return value


def validate_request(data: Any) -> tuple[str, dict[str, Any]]:
    if not isinstance(data, dict):
        raise ValueError("request body must be a JSON object")
    kind = data.get("requestType")
    if not isinstance(kind, str) or kind not in {
        "app_limit", "focus_pause", "friend_control", "pause_countdown", "task_reward"
    }:
        raise ValueError("unsupported requestType")

    if kind == "app_limit":
        package = _nonempty_string(data, "packageName")
        app = _nonempty_string(data, "appName")
        current, target = data.get("currentLimit"), data.get("targetLimit")
        for field, limit in (("currentLimit", current), ("targetLimit", target)):
            if limit is not None and (not _is_int(limit) or not 5 <= limit <= 240):
                raise ValueError(f"{field} must be null or an integer from 5 through 240")
        if current is None:
            raise ValueError("a request with no current limit is not a weakening change")
        if target is not None and target <= current:
            raise ValueError("targetLimit must weaken the current limit")
        identity = {"requestType": kind, "packageName": package, "appName": app,
                    "currentLimit": current, "targetLimit": target}
    elif kind == "focus_pause":
        package = _nonempty_string(data, "packageName")
        app = _nonempty_string(data, "appName")
        if data.get("currentPauseEnabled") is not True or data.get("targetPauseEnabled") is not False:
            raise ValueError("focus_pause requests must change true to false")
        identity = {"requestType": kind, "packageName": package, "appName": app,
                    "currentPauseEnabled": True, "targetPauseEnabled": False}
    elif kind == "friend_control":
        if data.get("currentEnabled") is not True or data.get("targetEnabled") is not False:
            raise ValueError("friend_control requests must change true to false")
        identity = {"requestType": kind, "currentEnabled": True, "targetEnabled": False}
    elif kind == "pause_countdown":
        current, target = data.get("currentPauseSeconds"), data.get("targetPauseSeconds")
        for field, seconds in (
            ("currentPauseSeconds", current),
            ("targetPauseSeconds", target),
        ):
            if (
                not _is_int(seconds)
                or not 5 <= seconds <= 300
                or seconds % 5 != 0
            ):
                raise ValueError(f"{field} must be a multiple of 5 from 5 through 300")
        if target >= current:
            raise ValueError("targetPauseSeconds must be less than currentPauseSeconds")
        identity = {
            "requestType": kind,
            "currentPauseSeconds": current,
            "targetPauseSeconds": target,
        }
    else:
        cycle = _nonempty_string(data, "cycleId")
        attempt = _nonempty_string(data, "attemptId")
        count = data.get("completedTaskCount")
        if not _is_int(count) or count != 5:
            raise ValueError("completedTaskCount must equal 5")
        identity = {"requestType": kind, "cycleId": cycle, "attemptId": attempt}

    if not isinstance(data.get("message"), str):
        raise ValueError("message must be a string")
    return kind, {**identity, "message": data["message"]}


def request_id(identity: dict[str, Any]) -> str:
    encoded = json.dumps(identity, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def store_request(kind: str, payload: dict[str, Any]) -> str:
    identity = {key: value for key, value in payload.items() if key != "message"}
    rid = request_id(identity)
    with _requests_lock:
        _requests.setdefault(rid, {
            "id": rid,
            "request_type": kind,
            "identity": identity,
            "status": "pending",
            "submitted_at": utc_now(),
            "decided_at": None,
            "message": payload["message"],
        })
    return rid


def status_payload(record: dict[str, Any]) -> dict[str, Any]:
    result = {"status": record["status"], **record["identity"]}
    if record["request_type"] == "task_reward":
        result["completedTaskCount"] = 5
    return result


def list_requests() -> list[dict[str, Any]]:
    with _requests_lock:
        rows = sorted(_requests.values(), key=lambda row: row["submitted_at"], reverse=True)
        return [
            {
                "requestId": row["id"],
                **status_payload(row),
                "submittedAt": row["submitted_at"],
                "decidedAt": row["decided_at"],
                "message": row["message"],
            }
            for row in rows
        ]


def decide(rid: str, status: str) -> bool:
    if status not in {"approved", "rejected"}:
        raise ValueError("decision must be approved or rejected")
    with _requests_lock:
        record = _requests.get(rid)
        if record is None or record["status"] != "pending":
            return False
        record["status"] = status
        record["decided_at"] = utc_now()
        return True


def _reset_store() -> None:
    with _requests_lock:
        _requests.clear()


def parse_limit(value: str) -> int | None:
    normalized = value.strip().lower()
    if normalized in {"no limit", "null", "none"}:
        return None
    import re
    hours = re.search(r"(\d+)\s*h", normalized)
    minutes = re.search(r"(\d+)\s*m", normalized)
    if hours or minutes:
        total = (int(hours.group(1)) * 60 if hours else 0) + (int(minutes.group(1)) if minutes else 0)
        return total if total else None
    if normalized.isdigit():
        return int(normalized)
    raise ValueError("invalid limit query")


def query_identity(params: dict[str, list[str]]) -> tuple[str, dict[str, Any]]:
    def required(name: str) -> str:
        value = params.get(name, [None])[0]
        if value is None:
            raise ValueError(f"missing query parameter: {name}")
        return value

    def pause_seconds(name: str) -> int:
        value = required(name)
        if not value.isdigit():
            raise ValueError(f"{name} must be an integer")
        seconds = int(value)
        if not 5 <= seconds <= 300 or seconds % 5 != 0:
            raise ValueError(f"{name} must be a multiple of 5 from 5 through 300")
        return seconds

    kind = required("requestType")
    if kind == "app_limit":
        target_raw, current_raw = required("targetLimit"), required("currentLimit")
        identity = {"requestType": kind, "packageName": required("packageName"),
                    "appName": required("appName"), "currentLimit": parse_limit(current_raw),
                    "targetLimit": parse_limit(target_raw)}
    elif kind == "focus_pause":
        current, target = required("currentPauseEnabled"), required("targetPauseEnabled")
        if current.lower() not in {"true", "false"} or target.lower() not in {"true", "false"}:
            raise ValueError("pause parameters must be true or false")
        identity = {"requestType": kind, "packageName": required("packageName"),
                    "appName": required("appName"), "currentPauseEnabled": current.lower() == "true",
                    "targetPauseEnabled": target.lower() == "true"}
    elif kind == "friend_control":
        current, target = required("currentEnabled"), required("targetEnabled")
        if current.lower() not in {"true", "false"} or target.lower() not in {"true", "false"}:
            raise ValueError("friend-control parameters must be true or false")
        identity = {
            "requestType": kind,
            "currentEnabled": current.lower() == "true",
            "targetEnabled": target.lower() == "true",
        }
    elif kind == "pause_countdown":
        identity = {
            "requestType": kind,
            "currentPauseSeconds": pause_seconds("currentPauseSeconds"),
            "targetPauseSeconds": pause_seconds("targetPauseSeconds"),
        }
    elif kind == "task_reward":
        count = required("completedTaskCount")
        if count != "5":
            raise ValueError("completedTaskCount must equal 5")
        identity = {"requestType": kind, "cycleId": required("cycleId"), "attemptId": required("attemptId")}
    else:
        raise ValueError("unsupported requestType")
    return kind, identity


def create_handler(allowed_origins: set[str] | None = None):
    origins = allowed_origins or {"http://localhost:3000"}

    class Handler(BaseHTTPRequestHandler):
        server_version = "ApprovalServer/1.0"

        def _json(self, code: int, payload: dict[str, Any] | None = None) -> None:
            body = b"" if payload is None else json.dumps(payload, separators=(",", ":")).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            origin = self.headers.get("Origin")
            if origin and ("*" in origins or origin in origins):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.end_headers()
            if body:
                self.wfile.write(body)

        def _read_json(self) -> Any:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 65536:
                raise ValueError("body must be between 1 and 65536 bytes")
            return json.loads(self.rfile.read(length))

        def _is_admin(self) -> bool:
            configured = os.environ.get("APPROVAL_ADMIN_TOKEN", "")
            authorization = self.headers.get("Authorization", "")
            supplied = authorization.removeprefix("Bearer ") if authorization.startswith("Bearer ") else ""
            return bool(configured) and hmac.compare_digest(supplied, configured)

        def do_OPTIONS(self) -> None:
            self._json(204)

        def do_POST(self) -> None:
            path = urlparse(self.path).path
            if path == "/admin/decide":
                if not self._is_admin():
                    self._json(401, {"error": "unauthorized"})
                    return
                try:
                    payload = self._read_json()
                    if not isinstance(payload, dict):
                        raise ValueError("request body must be a JSON object")
                    rid, status = payload.get("requestId"), payload.get("status")
                    if not isinstance(rid, str) or not isinstance(status, str):
                        raise ValueError("requestId and status are required")
                    if decide(rid, status):
                        self._json(200, {"requestId": rid, "status": status})
                    else:
                        self._json(409, {"error": "request not found or already decided"})
                except (ValueError, json.JSONDecodeError, UnicodeDecodeError) as error:
                    self._json(400, {"error": str(error)})
                except Exception:
                    self._json(500, {"error": "internal server error"})
                return

            if path != "/":
                self._json(404, {"error": "not found"})
                return
            try:
                payload = self._read_json()
                kind, validated = validate_request(payload)
                rid = store_request(kind, validated)
                self._json(200, {"status": "pending", "requestId": rid})
            except (ValueError, json.JSONDecodeError, UnicodeDecodeError) as error:
                self._json(400, {"error": str(error)})
            except Exception:
                self._json(500, {"error": "internal server error"})

        def do_GET(self) -> None:
            path = urlparse(self.path).path
            if path == "/admin/requests":
                if not self._is_admin():
                    self._json(401, {"error": "unauthorized"})
                else:
                    self._json(200, {"requests": list_requests()})
                return
            if path != "/status":
                self._json(404, {"error": "not found"})
                return
            try:
                kind, identity = query_identity(parse_qs(urlparse(self.path).query, keep_blank_values=True))               
                with _requests_lock:
                    record = _requests.get(request_id(identity))
                    if record is None or record["request_type"] != kind:
                        record = None
                    else:
                        record = dict(record)
                if record is None:
                    self._json(404, {"error": "request not found"})
                else:
                    self._json(200, status_payload(record))
            except ValueError as error:
                self._json(400, {"error": str(error)})
            except Exception:
                self._json(500, {"error": "internal server error"})

        def log_message(self, fmt: str, *args: Any) -> None:
            print(f"[{self.log_date_time_string()}] {fmt % args}")

    return Handler


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", nargs="?", choices=["serve"], default="serve")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "80")))
    parser.add_argument("--allow-origin", action="append", default=["http://localhost:3000"])
    args = parser.parse_args()
    origins = set(args.allow_origin)
    with ThreadingHTTPServer((args.host, args.port), create_handler(origins)) as server:
        print(f"Approval server listening on {server.server_address[0]}:{server.server_address[1]} (memory-only storage)")
        server.serve_forever()


if __name__ == "__main__":
    main()
