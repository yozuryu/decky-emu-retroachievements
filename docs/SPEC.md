# RetroAchievements on the Steam game page: spec

Public name: Decky Emu RetroAchievements. Inside Decky: `Emu-RetroAchievements`.

## Goal

When a player opens an emulated game (a non-Steam shortcut) in Steam's Big Picture / Gaming Mode, the game page shows real RetroAchievements (RA) data where it would otherwise be empty.

RetroAchievements is the only source. Descriptions, ratings and artwork from elsewhere are out of scope for now.

## Origin rules

- This is an independent work, intended for a permissive license (MIT unless the owner decides otherwise).
- Do not copy code from Emuchievements, its forks or MetaDeck. They are GPL-3.0. Similar ideas and features are fine.
- Record in `docs/NOTES.md` how each fact about Steam's interface was found, so its origin can be shown later.

## Phase 0: one-panel proof (done)

Show a small panel in the Activity tab of a non-Steam game's page.

Acceptance criteria:

1. The panel shows the plugin's name, the game's Steam app id and its shortcut name.
2. It appears only for non-Steam shortcuts. The page of a normal Steam game is unchanged.
3. Steam's own content in that tab is kept.
4. It survives leaving the page and returning, switching tabs, and moving between the test shortcut and a normal Steam game, without duplicate panels.
5. It can be reached with directional (gamepad style) focus, and focus is not trapped or lost.
6. If the hook cannot find what it expects, or the panel throws, the player sees Steam's normal page. One clear warning is logged, not one per render.
7. Disabling or unloading the plugin removes the panel and every patch, without restarting Steam.

No network requests, no API key and no hashing in this phase.

## Later phases

### Phase 1: identify the game

Done for cartridge systems:

- The player signs in with an RA username and web API key in the plugin's Decky menu.
- The ROM is found in the shortcut's launch command, also inside a zip, and hashed by RA's rules.
- The hash is looked up in RA's list of games for that system. Lists are kept for a week.
- Hashes are saved, so a ROM is read again only after it or the plugin's version changes.
- "Scan Games" in the menu checks every non-Steam game and groups the results. Each group opens on a page of its own, as a library can have hundreds of games. The scan goes on when the menu closes, can be stopped, and ends early if RA does not answer. The last result is saved.
- The menu shows how much is saved and can clear it.

Still to do: disc games, arcade games, 7z files, and a manual RA game id as an override.

Every game ends in exactly one state, and the interface always says which:

| State        | Meaning                                                               |
| ------------ | --------------------------------------------------------------------- |
| matched      | The hash belongs to an RA game with achievements                      |
| no-set       | RA knows the game, but it has no achievements                         |
| unknown-hash | RA does not know this version of the file                             |
| unreadable   | The file is missing, damaged, or of a kind the plugin cannot identify |
| not-a-rom    | The shortcut does not appear to launch a ROM                          |
| signed-out   | No RA account is configured                                           |
| unavailable  | RA did not answer and there is no saved list, or RA refused the key   |

### Phase 2: fill the tabs (done)

- Activity: unlocks by day, by the player and by up to five followed players who have the game's most common achievement.
- Above the feed, "Friends" shows pictures of the followed players who have the most common achievement, in the way Steam does. A picture opens the player's RA profile.
- Your Stuff: progress, unlocked and locked achievements, hardcore unlocks marked, one card per set. "View All Achievements" opens Steam's own achievements page, filled with RA's sets.
- On that page, "Show Global Stats" shows RA's percentages, and "Compare to friends..." offers everyone the player follows. RA is asked for a followed player's progress only when they are picked. The player too appears with their RA name and picture there.
- An unlocked achievement shows the percentage of players who unlocked it the same way: in hardcore mode, or in any mode. On Steam's page this follows the player it is about. Locked achievements show the percentage for any mode.
- Achievements unlocked in hardcore mode have a golden frame and the word "Hardcore", on that page too, for the player it is about.
- Next to the Play button, Steam's own "Last Played" and "Play Time" show what RA recorded. If Steam or another plugin knows a later date or a longer time, that is shown. The library's sorting and its lists by play time are not affected.
- Community: latest masters, high scores, leaderboards with the player's own entry, comments.
- Game Info: replaces Steam's "detailed information is unavailable" once RA's data is there.
- Only the Activity tab explains why there is nothing to show. The other tabs stay as Steam made them.
- The last known data is shown first, then refreshed. If it cannot be refreshed, the Activity tab says so.
- The game's progress is refreshed when the game closes.

The hero image, logo and cover in the page's header are left to artwork plugins such as SteamGridDB.

## Design constraints for all phases

- Requests to RA are made only by the plugin's own Python backend. Never use Decky's `fetchNoCors` for them: Decky writes the full address to its log, and RA's API takes the key as a query parameter.
- The API key is never logged and never sent back to the frontend after it is saved. Decky prints the arguments of backend calls to the console and Steam saves the console to a file, so the key is sent as an object, which prints as `[object Object]`.
- All knowledge of Steam's private internals lives in one small module, separate from the panels, so a Steam update means fixing one file.
- The panels know nothing about where data comes from.
- Respect RA's guidance to cache; no polling.
