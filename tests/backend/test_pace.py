from unittest.mock import patch

from emu_ra import ra_api
from emu_ra.ra_api import RaApi, RaError

from .fake_ra import KEY, FakeRa


class PaceTest(FakeRa):
    def setUp(self) -> None:
        super().setUp()
        self.now = 1000.0
        self.slept: list[float] = []
        clock = self.enterContext(patch.object(ra_api, "time"))
        clock.monotonic.side_effect = lambda: self.now
        clock.sleep.side_effect = self.sleep
        self.api = RaApi(None, "Test/1")

    def sleep(self, seconds: float) -> None:
        self.assertTrue(self.api.is_waiting)
        self.slept.append(seconds)
        self.now += seconds

    def ask(self) -> None:
        self.api.games(7, KEY)

    def ask_in_vain(self) -> None:
        with self.assertRaises(RaError):
            self.ask()

    def test_waits_when_a_minute_is_full(self) -> None:
        for _ in range(ra_api.MOST_REQUESTS_PER_MINUTE):
            self.ask()
            self.now += 1
        self.assertEqual(sum(self.slept), 0)
        self.ask()
        self.assertEqual(sum(self.slept), 60 - ra_api.MOST_REQUESTS_PER_MINUTE)
        self.assertFalse(self.api.is_waiting)

    def test_asks_nothing_for_as_long_as_ra_says(self) -> None:
        self.status, self.headers = 429, {"Retry-After": "90"}
        self.ask_in_vain()
        self.status = 200
        self.now += 89
        self.ask_in_vain()
        self.assertEqual(len(self.requests), 1)
        self.now += 2
        self.ask()
        self.assertEqual(len(self.requests), 2)

    def test_has_its_own_pause_when_ra_gives_none(self) -> None:
        for status, header in ((429, {}), (503, {"Retry-After": "Fri, 01 Jan 2027 00:00:00 GMT"})):
            with self.subTest(status=status):
                self.status, self.headers = status, header
                self.ask_in_vain()
                asked = len(self.requests)
                self.now += ra_api.PAUSE_SECONDS - 1
                self.ask_in_vain()
                self.assertEqual(len(self.requests), asked)
                self.now += 2
