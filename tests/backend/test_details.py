import time
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any
from unittest.mock import patch

from emu_ra.details import Details
from emu_ra.ra_api import KeyRejected, RaApi, RaError
from emu_ra.storage import Account, AccountFile, GameLists

from .fake_ra import KEY, FakeRa

PROGRESS = "API_GetGameInfoAndUserProgress.php"
NES = 7
GAME = 1


def achievement(id: int, awarded: int, earned: str | None = None, hardcore: bool = False) -> dict[str, Any]:
    item = {
        "ID": id,
        "Title": f"Achievement {id}",
        "Description": "Do it",
        "Points": 5,
        "BadgeName": str(id),
        "NumAwarded": awarded,
        "NumAwardedHardcore": awarded - 1,
        "DisplayOrder": -id,
    }
    if earned:
        item["DateEarned"] = earned
        if hardcore:
            item["DateEarnedHardcore"] = earned
    return item


def game(id: int, *achievements: dict[str, Any]) -> dict[str, Any]:
    return {
        "ID": id,
        "ImageBoxArt": "/Images/3.png",
        "ImageTitle": "/Images/4.png",
        "ImageIngame": "/Images/000002.png",  # RA's "no image yet"
        "Developer": "Dev",
        "Publisher": None,
        "Genre": "Puzzle",
        "Released": "1990-01-02",
        "ReleasedAtGranularity": "day",
        "NumDistinctPlayers": 10,
        "UserTotalPlaytime": 60,
        "HighestAwardKind": None,
        "ForumTopicID": 9,
        "Achievements": {str(item["ID"]): item for item in achievements} or [],
    }


class DetailsTest(FakeRa):
    def setUp(self) -> None:
        super().setUp()
        folder = Path(self.enterContext(TemporaryDirectory()))
        self.account = AccountFile(folder / "account.json")
        self.account.save(Account("Player", KEY))
        api = RaApi(None, "Test/1")
        self.folder = folder / "details"
        self.lists = GameLists(folder / "lists", api)
        self.api = api
        self.details = self.with_version("1")
        self.games = [
            {"ID": id, "Title": title, "NumAchievements": achievements, "Points": 1, "Hashes": []}
            for id, title, achievements in [
                (GAME, "Homebrew", 2),
                (2, "Homebrew [Subset - Bonus]", 1),
                (3, "Homebrew [Subset - Empty]", 0),
                (4, "Homebrew 2", 1),
                (5, "Homebrew 2 [Subset - Bonus]", 1),
                (6, "Other Version | Homebrew  [Subset - Shared]", 1),
            ]
        ]
        self.answers = {
            (PROGRESS, "Player"): game(GAME, achievement(11, 9, "2026-01-02 03:04:05", True), achievement(12, 3)),
        }

    def load(self, part: str) -> Any:
        return self.details.load(part, NES, GAME)

    def with_version(self, version: str) -> Details:
        return Details(self.folder, version, self.account, self.lists, self.api)

    def test_progress_has_the_game_and_its_achievements(self) -> None:
        self.games = self.games[:1]
        self.answers[PROGRESS, "Player"]["Achievements"]["12"]["Type"] = "missable"
        progress = self.load("progress")
        self.assertEqual(progress["screenshots"], ["https://media.retroachievements.org/Images/4.png", None])
        self.assertEqual(progress["released"], 631238400)
        [achievements] = progress["sets"]
        self.assertIsNone(achievements["name"])
        locked, unlocked = achievements["achievements"]  # in RA's display order
        self.assertEqual((locked["id"], locked["unlocked"], locked["hardcore"]), (12, None, False))
        self.assertEqual((locked["type"], unlocked["type"]), ("missable", None))
        self.assertEqual((locked["rate"], locked["hardcoreRate"]), (30, 20))
        self.assertEqual((unlocked["id"], unlocked["unlocked"], unlocked["hardcore"]), (11, 1767323045, True))

    def test_last_played_covers_subsets_and_falls_back_to_the_last_unlock(self) -> None:
        unlocked = achievement(11, 9, "2026-01-02 03:04:05")
        del self.answers[PROGRESS, "Player"]
        self.answers |= {(PROGRESS, str(id)): game(id, unlocked) for id in (GAME, 2, 4, 5, 6)}
        self.assertEqual(self.load("progress")["lastPlayed"], 1767323045)  # RA did not say

        self.answers["API_GetUserRecentlyPlayedGames.php"] = [
            {"GameID": GAME, "LastPlayed": "2026-01-03 00:00:00"},
            {"GameID": 2, "LastPlayed": "2026-01-04 00:00:00"},
            {"GameID": 4, "LastPlayed": "2026-01-05 00:00:00"},  # another game
        ]
        with patch("emu_ra.details.time.time", return_value=time.time() + 120):
            self.assertEqual(self.load("progress")["lastPlayed"], 1767484800)
            self.details.load("progress", NES, 4)
        self.assertEqual(self.requests.count("API_GetUserRecentlyPlayedGames.php"), 2)  # once for both games

    def test_progress_includes_subsets_that_have_achievements(self) -> None:
        sets = self.load("progress")["sets"]
        self.assertEqual([item["name"] for item in sets], [None, "Bonus", "Shared"])
        self.assertEqual(self.requests.count(PROGRESS), 3)

    def test_a_game_without_achievements(self) -> None:
        self.answers[PROGRESS, "Player"] = game(GAME)
        self.assertEqual(self.load("progress")["sets"][0]["achievements"], [])
        self.answers["API_GetUsersIFollow.php"] = {"Results": [{"User": "b"}, {"User": "A"}]}
        self.assertEqual(self.load("friends"), {"followed": ["A", "b"], "played": [], "friends": []})

    def test_recent_details_are_kept_and_old_ones_are_replaced(self) -> None:
        self.assertIsNone(self.details.saved("progress", GAME))
        first = self.load("progress")
        asked = len(self.requests)
        self.assertEqual(self.load("progress"), first)
        self.assertEqual(self.details.saved("progress", GAME), first)
        self.assertEqual(len(self.requests), asked)
        with patch("emu_ra.details.time.time", return_value=time.time() + 120):
            self.load("progress")
        self.assertGreater(len(self.requests), asked)

    def test_old_details_stay_when_ra_does_not_answer(self) -> None:
        first = self.load("progress")
        self.status = 500
        with patch("emu_ra.details.time.time", return_value=time.time() + 120), self.assertRaises(RaError):
            self.load("progress")
        self.assertEqual(self.details.saved("progress", GAME), first)

    def test_details_belong_to_one_account(self) -> None:
        self.load("progress")
        self.account.save(Account("Other", KEY))
        self.assertIsNone(self.details.saved("progress", GAME))
        self.account.delete()
        self.assertIsNone(self.details.saved("progress", GAME))
        with self.assertRaises(RaError):
            self.load("progress")

    def test_a_new_version_does_not_use_the_details_of_an_old_one(self) -> None:
        self.details.load("progress", NES, GAME)
        self.assertIsNotNone(self.with_version("1").saved("progress", GAME))
        updated = self.with_version("2")
        self.assertIsNone(updated.saved("progress", GAME))
        asked = len(self.requests)
        updated.load("progress", NES, GAME)
        self.assertGreater(len(self.requests), asked)

    def test_forget_removes_everything(self) -> None:
        self.load("progress")
        self.details.forget()
        self.assertFalse(self.folder.exists())

    def test_friends_are_followed_players_who_have_the_most_common_achievement(self) -> None:
        self.answers |= {
            "API_GetUsersIFollow.php": {"Results": [{"User": "Friend"}, {"User": "Elsewhere"}]},
            "API_GetAchievementUnlocks.php": {
                "Unlocks": [{"User": "Friend"}, {"User": "Stranger"}, {"User": "Friend"}]
            },
            (PROGRESS, "Friend"): game(GAME, achievement(11, 9, "2026-02-01 00:00:00"), achievement(12, 3)),
        }
        friends = self.load("friends")
        self.assertEqual((friends["followed"], friends["played"]), (["Elsewhere", "Friend"], ["Friend"]))
        self.assertEqual((friends["friends"][0]["username"], friends["friends"][0]["playtime"]), ("Friend", 60))
        # The fake answers every set of a player with the same achievements.
        sets = [(one["name"], [item["id"] for item in one["achievements"]]) for one in friends["friends"][0]["sets"]]
        self.assertEqual(sets, [(None, [11]), ("Bonus", [11]), ("Shared", [11])])

        self.answers[PROGRESS, "Player"] = game(4, achievement(41, 9))
        self.details.load("friends", NES, 4)
        self.assertEqual(self.requests.count("API_GetUsersIFollow.php"), 1)  # the same for every game

    def test_the_followed_players_and_played_games_of_another_account_are_not_used(self) -> None:
        self.answers |= {
            "API_GetUsersIFollow.php": {"Results": [{"User": "Friend"}]},
            "API_GetAchievementUnlocks.php": {"Unlocks": []},
            "API_GetUserRecentlyPlayedGames.php": [{"GameID": GAME, "LastPlayed": "2026-03-01 00:00:00"}],
            (PROGRESS, "Other"): self.answers[PROGRESS, "Player"],
        }
        first = self.load("progress")
        self.assertEqual(self.load("friends")["followed"], ["Friend"])

        self.account.save(Account("Other", KEY))
        self.answers["API_GetUsersIFollow.php"] = {"Results": [{"User": "Someone"}]}
        self.answers["API_GetUserRecentlyPlayedGames.php"][0]["LastPlayed"] = "2026-04-01 00:00:00"
        self.assertGreater(self.load("progress")["lastPlayed"], first["lastPlayed"])
        self.assertEqual(self.load("friends")["followed"], ["Someone"])

    def test_another_player(self) -> None:
        self.answers[PROGRESS, "Other"] = game(GAME, achievement(11, 9), achievement(12, 3, "2026-02-01 00:00:00"))
        sets = self.details.player(NES, GAME, "Other")
        self.assertEqual([[item["id"] for item in one["achievements"]] for one in sets], [[12], [12], [12]])
        self.answers[PROGRESS, "Other"] = {}
        with self.assertRaises(RaError):
            self.details.player(NES, GAME, "Other")

    def test_another_player_needs_an_account(self) -> None:
        self.account.delete()
        with self.assertRaises(RaError):
            self.details.player(NES, GAME, "Other")
        self.assertEqual(self.requests, [])

    def test_community(self) -> None:
        board = {"ID": 5, "Title": " Speedrun", "Description": "Be fast"}
        self.answers |= {
            "API_GetComments.php": {
                "Total": 30,
                "Results": [{"User": "A", "CommentText": "Nice", "Submitted": "2026-04-22T02:25:52.000000Z"}],
            },
            "API_GetGameRankAndScore.php": [{"User": "B", "TotalScore": 5, "LastAward": "2026-01-01 00:00:00"}],
            "API_GetGameLeaderboards.php": {
                "Results": [board | {"TopEntry": {"User": "C", "FormattedScore": "0:33.10"}}]
            },
        }
        community = self.load("community")  # the player has no entry, for which RA answers 422
        self.assertEqual(community["comments"], [{"username": "A", "text": "Nice", "time": 1776824752}])
        self.assertEqual(community["latestMasters"][0]["username"], "B")
        [speedrun] = community["leaderboards"]
        self.assertEqual((speedrun["title"], speedrun["own"]), ("Speedrun", None))
        self.assertEqual(speedrun["best"], {"username": "C", "score": "0:33.10", "rank": 1})

        self.details.forget()
        entry = {"User": "Player", "FormattedScore": "1:00.00", "Rank": 8}
        self.answers["API_GetUserGameLeaderboards.php"] = {"Results": [board | {"UserEntry": entry}]}
        own = self.load("community")["leaderboards"][0]["own"]
        self.assertEqual(own, {"username": "Player", "score": "1:00.00", "rank": 8})

    def test_times_prefer_hardcore(self) -> None:
        self.answers["API_GetGameProgression.php"] = {
            "MedianTimeToBeat": 9,
            "MedianTimeToBeatHardcore": 8,
            "MedianTimeToMaster": None,
            "MedianTimeToComplete": 20,
        }
        self.assertEqual(self.load("times"), {"beat": 8, "master": 20})

    def test_an_answer_of_another_shape_is_an_ra_problem(self) -> None:
        self.answers[PROGRESS, "Player"] = {"unexpected": True}
        with self.assertRaises(RaError):
            self.load("progress")
        self.assertIsNone(self.details.saved("progress", GAME))

    def test_a_refused_key_is_reported_as_such(self) -> None:
        self.account.save(Account("Player", "old-key"))
        with self.assertRaises(KeyRejected):
            self.load("progress")
