import json
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from typing import Any
from unittest.mock import patch

from emu_ra import updates
from emu_ra.updates import CheckFailed, Updates

HASH = "0123456789abcdef" * 4


def release(version: str, **asset: str | None) -> dict[str, Any]:
    return {
        "tag_name": f"v{version}",
        "assets": [
            {"name": "notes.txt", "digest": None},
            {"name": updates.ZIP, "digest": f"sha256:{HASH}", "browser_download_url": "https://example.com/", **asset},
        ],
    }


class UpdatesTest(unittest.TestCase):
    def setUp(self) -> None:
        self.answer: Any = release("0.10.0")
        self.status = 200
        self.user_agents: list[str] = []
        test = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:
                test.user_agents.append(self.headers["User-Agent"])
                self.send_response(test.status)
                self.end_headers()
                self.wfile.write(json.dumps(test.answer).encode())

            def log_message(self, *args: Any) -> None:
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.enterContext(patch.object(updates, "API_URL", f"http://127.0.0.1:{server.server_port}/"))

    def updates(self, version: str = "0.9.1") -> Updates:
        return Updates("Plugin", version, None, "Plugin/0.9.1")

    def test_finds_a_newer_version(self) -> None:
        self.assertEqual(
            self.updates().newer(again=False),
            {
                "name": "Plugin",
                "version": "0.10.0",
                "address": f"https://github.com/{updates.REPOSITORY}/releases/download/v0.10.0/{updates.ZIP}",
                "hash": HASH,
            },
        )
        self.assertEqual(self.user_agents, ["Plugin/0.9.1"])

    def test_leaves_the_same_or_a_later_version_alone(self) -> None:
        for version in ("0.10.0", "0.10.1", "1.0.0"):
            with self.subTest(version=version):
                self.assertIsNone(self.updates(version).newer(again=False))

    def test_asks_once_a_day_or_when_told_to(self) -> None:
        checker = self.updates()
        with patch.object(updates, "time") as clock:
            clock.monotonic.return_value = 5.0
            for again, later, asked in ((False, 0, 1), (False, 86_400, 1), (False, 1, 2), (True, 0, 3)):
                clock.monotonic.return_value += later
                checker.newer(again)
                self.assertEqual(len(self.user_agents), asked)

    def test_refuses_a_release_it_cannot_trust(self) -> None:
        bad = [
            release("0.10.0-beta"),
            release("0.10.0/../../../other"),
            release("0.10.0", digest="sha256:123"),
            release("0.10.0", digest=None),
            release("0.10.0", name="Other.zip"),
            {"tag_name": "v0.10.0"},
            [],
        ]
        for answer in bad:
            with self.subTest(answer=answer), self.assertRaises(CheckFailed):
                self.answer = answer
                self.updates().newer(again=False)

    def test_asks_again_after_a_failure(self) -> None:
        checker = self.updates()
        self.status = 403
        with self.assertRaises(CheckFailed):
            checker.newer(again=False)
        self.status = 200
        self.assertIsNotNone(checker.newer(again=False))
