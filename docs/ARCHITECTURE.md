# Architecture

The plugin has two halves. The interface is TypeScript and runs inside Steam. The backend is Python and runs inside Decky Loader. The interface only draws. The backend reads ROMs, asks RetroAchievements (RA), and saves the answers. The one thing Steam loads from RA directly is pictures.

## Parts

| Path                                             | Job                                                                  |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| `src/index.tsx`                                  | Connects everything when Decky loads the plugin, and removes it      |
| `src/steam/`                                     | The only code that knows Steam's private interface                   |
| `src/tabs/`                                      | What the plugin adds to the four tabs of a game page                 |
| `src/panel/`                                     | The menu in Decky, and the page that lists scanned games             |
| `src/PlayTime.tsx`                               | Gives the times next to the Play button to `src/steam/playBar.ts`    |
| `src/ConsoleBadge.tsx`, `src/consoles.ts`        | The badge on covers, and the name, colours, and icon of each console |
| `src/gameData.ts`                                | Gives the tabs their data                                            |
| `src/scan.ts`                                    | Scans all games, also while the menu is closed                       |
| `src/settings.ts`                                | What the player chose to see on game pages                           |
| `src/updates.ts`                                 | Hands a new version to Decky's installer                             |
| `src/backend.ts`                                 | Every call to the backend, with the types of the answers             |
| `main.py`                                        | The backend's side of those calls                                    |
| `py_modules/emu_ra/roms.py`                      | Finds the ROM in a launch command and opens it                       |
| `py_modules/emu_ra/systems.py`                   | The supported systems, with their folders and file extensions        |
| `py_modules/emu_ra/hashing.py`                   | RA's rules for hashing a cartridge ROM                               |
| `py_modules/emu_ra/disc_hashing.py`              | RA's rules for hashing a disc                                        |
| `py_modules/emu_ra/discs.py`                     | Reads the tracks and files of a disc                                 |
| `py_modules/emu_ra/chd.py`, `flac.py`, `bits.py` | Read a `.chd`                                                        |
| `py_modules/emu_ra/images.py`                    | Reads `.cso`, `.ciso`, `.gcz`, `.wbfs`, `.wia`, and `.rvz`           |
| `py_modules/emu_ra/sevenzip.py`                  | Reads a `.7z`                                                        |
| `py_modules/emu_ra/unpack.py`                    | What the readers of compressed files share                           |
| `py_modules/emu_ra/consoles.py`                  | Says which console a launch command is for, without reading the ROM  |
| `py_modules/emu_ra/identify.py`                  | Puts those together to say which RA game a shortcut launches         |
| `py_modules/emu_ra/details.py`                   | Asks RA about one game, and turns the answers into the tabs' shape   |
| `py_modules/emu_ra/ra_api.py`                    | Every request to RA, and the limit on them                           |
| `py_modules/emu_ra/updates.py`                   | Asks GitHub for the latest release                                   |
| `py_modules/emu_ra/storage.py`                   | The saved account, settings, game lists, and hashes                  |

## What happens when a game page opens

1. Steam draws a tab. `src/steam/gamePage.tsx` adds a panel to it if the game is a non-Steam game.
2. The panel asks Steam for the game's launch command and sends it to the backend.
3. The backend finds the ROM in the command, hashes it, and looks the hash up in RA's list of games for that system. The answer is one of the states in [SPEC.md](SPEC.md#states).
4. If RA has the game, the panel shows the last saved details at once.
5. After 0.4 seconds, the panel asks for recent details. The backend asks RA only if the saved ones are too old.

The panel asks again when the game closes, so new unlocks appear.

## What happens when a cover appears

1. Steam draws the cover. `src/steam/covers.tsx` adds a badge to it if the game is a non-Steam game.
2. The badge asks Steam for the launch command, and the backend for the console. The answer is kept until the plugin unloads, so each game is asked about once.

## What is saved

The API key is in `account.json`, and what the player chose to see is in `settings.json`. Both are in Decky's `settings` folder for the plugin. Everything else is in Decky's `data` folder for the plugin.

| File                            | Content                            | Used for                                      |
| ------------------------------- | ---------------------------------- | --------------------------------------------- |
| `hashes.json`                   | The hashes of each ROM             | Until the ROM or the plugin's version changes |
| `game-lists/<system>.json`      | RA's games and their hashes        | A week, or longer if RA does not answer       |
| `scan.json`                     | The result of the last scan        | Until the next scan or a new plugin version   |
| `details/<game>-progress.json`  | The game, and the player's unlocks | A minute                                      |
| `details/<game>-community.json` | Comments, rankings, leaderboards   | An hour                                       |
| `details/<game>-friends.json`   | Followed players and their unlocks | Six hours                                     |
| `details/<game>-times.json`     | Usual times to beat and master     | A day                                         |

Older details are still shown until RA gives newer ones. Details from another account or another version of the plugin are never shown.

**Sign Out** deletes the account and the details. **Clear** deletes everything except the account and the settings.

## Requests to RetroAchievements

RA asks its users to be careful with requests and does not publish a limit. The plugin therefore:

- sends at most 30 requests a minute
- stops for a minute, or for as long as RA says, when RA is too busy
- asks only when you open or close something, never on a timer
- asks for another player's progress only when you pick that player

[NOTES.md](NOTES.md#retroachievements) counts the requests for each action.

## When Steam changes

Steam has no public interface for any of this, so an update can break it. Each connection in `src/steam/` checks that it found what it expects. If it did not, it writes one warning to the log and leaves Steam's page alone. [NOTES.md](NOTES.md#what-a-steam-update-is-likely-to-break) lists what each change would break.
