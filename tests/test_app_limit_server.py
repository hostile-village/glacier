"""HTTP contract tests for the approval server."""

import json
import sys
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import app_limit_server  # noqa: E402


REQUESTS = [
    {
        "requestType": "app_limit",
        "packageName": "com.example.app",
        "appName": "Example",
        "currentLimit": 60,
        "targetLimit": 90,
        "message": "App limit request",
    },
    {
        "requestType": "focus_pause",
        "packageName": "com.example.app",
        "appName": "Example",
        "currentPauseEnabled": True,
        "targetPauseEnabled": False,
        "message": "Focus pause request",
    },
    {
        "requestType": "friend_control",
        "currentEnabled": True,
        "targetEnabled": False,
        "message": "Friend control request",
    },
    {
        "requestType": "pause_countdown",
        "currentPauseSeconds": 30,
        "targetPauseSeconds": 20,
        "message": "Pause countdown request",
    },
    {
        "requestType": "task_reward",
        "cycleId": "cycle-1",
        "attemptId": "attempt-1",
        "completedTaskCount": 5,
        "message": "Task reward request",
    },
]


class ApprovalServerPostTests(unittest.TestCase):
    def setUp(self):
        app_limit_server._reset_store()
        self.server = app_limit_server.ThreadingHTTPServer(
            ("127.0.0.1", 0), app_limit_server.create_handler({"*"})
        )
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.base_url = f"http://127.0.0.1:{self.server.server_port}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def request(self, path, payload=None):
        body = None if payload is None else json.dumps(payload).encode()
        headers = {} if body is None else {"Content-Type": "application/json"}
        request = Request(f"{self.base_url}{path}", data=body, headers=headers)
        try:
            with urlopen(request) as response:
                return response.status, json.loads(response.read())
        except HTTPError as error:
            status, body = error.code, error.read()
            error.close()
            return status, json.loads(body)

    def test_accepts_and_deduplicates_every_client_post_type(self):
        request_ids = []
        for payload in REQUESTS:
            status, acknowledgement = self.request("/", payload)
            self.assertEqual(status, 200)
            self.assertEqual(acknowledgement["status"], "pending")
            self.assertTrue(acknowledgement["requestId"])
            request_ids.append(acknowledgement["requestId"])

        self.assertEqual(len(app_limit_server.list_requests()), len(REQUESTS))
        self.assertTrue(app_limit_server.decide(request_ids[0], "approved"))

        duplicate = {**REQUESTS[0], "message": "Retry"}
        status, acknowledgement = self.request("/", duplicate)
        self.assertEqual(status, 200)
        self.assertEqual(acknowledgement["requestId"], request_ids[0])

        records = app_limit_server.list_requests()
        self.assertEqual(len(records), len(REQUESTS))
        saved = next(row for row in records if row["requestId"] == request_ids[0])
        self.assertEqual(saved["status"], "approved")
        self.assertEqual(saved["message"], REQUESTS[0]["message"])

    def test_status_query_resolves_friend_control_and_pause_countdown(self):
        for payload, params, expected in (
            (
                REQUESTS[2],
                {
                    "requestType": "friend_control",
                    "currentEnabled": "true",
                    "targetEnabled": "false",
                },
                {
                    "requestType": "friend_control",
                    "currentEnabled": True,
                    "targetEnabled": False,
                },
            ),
            (
                REQUESTS[3],
                {
                    "requestType": "pause_countdown",
                    "currentPauseSeconds": "30",
                    "targetPauseSeconds": "20",
                },
                {
                    "requestType": "pause_countdown",
                    "currentPauseSeconds": 30,
                    "targetPauseSeconds": 20,
                },
            ),
        ):
            _, acknowledgement = self.request("/", payload)
            status, result = self.request(f"/status?{urlencode(params)}")
            self.assertEqual(status, 200)
            self.assertEqual(result["status"], "pending")
            for key, value in expected.items():
                self.assertEqual(result[key], value)
            self.assertTrue(acknowledgement["requestId"])

    def test_invalid_post_bodies_receive_bad_request(self):
        for payload in (
            {"requestType": ["app_limit"]},
            {**REQUESTS[3], "targetPauseSeconds": 21},
            {**REQUESTS[3], "currentPauseSeconds": 305},
            {**REQUESTS[2], "targetEnabled": True},
        ):
            status, result = self.request("/", payload)
            self.assertEqual(status, 400)
            self.assertIn("error", result)


if __name__ == "__main__":
    unittest.main()
