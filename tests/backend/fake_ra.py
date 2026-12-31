"""A stand-in for RetroAchievements' web API, served on this computer."""

import json
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
from typing import Any
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from emu_ra import ra_api

KEY = "correct-key"


class FakeRa(unittest.TestCase):
    def setUp(self) -> None:
        self.status = 200
        self.games: Any = []
        self.requests: list[str] = []
        self.user_agent = ""
        test = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:
                address = urlsplit(self.path)
                query = {name: values[0] for name, values in parse_qs(address.query).items()}
                test.requests.append(address.path.rsplit("/", 1)[1])
                test.user_agent = self.headers["User-Agent"]
                status, answer = test.status, test.games
                if test.user_agent.startswith("Python"):
                    status = 403
                elif query.get("y") != KEY:
                    status = 401
                elif "u" in query:
                    known = query["u"].lower() == "player"
                    status, answer = (status if known else 404), ({"User": "Player"} if known else [])
                self.send_response(status)
                self.end_headers()
                self.wfile.write(json.dumps(answer).encode() if answer != "not json" else b"<html>")

            def log_message(self, *args: Any) -> None:
                pass

        server = HTTPServer(("127.0.0.1", 0), Handler)
        Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.enterContext(patch.object(ra_api, "BASE_URL", f"http://127.0.0.1:{server.server_port}/API/"))
