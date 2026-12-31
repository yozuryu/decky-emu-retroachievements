# RetroAchievements on the Steam game page: spec

Working folder name: `ra-game-page`. The public name is undecided. Do not use "Emuchievements" or anything close to it.

## Goal

When a player opens an emulated game (a non-Steam shortcut) in Steam's Big Picture / Gaming Mode, the game page shows real RetroAchievements (RA) data where it would otherwise be empty.

Achievements only. Descriptions, ratings and other metadata sources are out of scope for now.

## Origin rules

- This is an independent work, intended for a permissive license (MIT unless the owner decides otherwise).
- Do not copy code from Emuchievements, its forks or MetaDeck. They are GPL-3.0. Similar ideas and features are fine.
- Record in `docs/NOTES.md` how each fact about Steam's interface was found, so its origin can be shown later.

## Phase 0: one-panel proof (done)

Show a small panel in the Activity tab of a non-Steam game's page.

Acceptance criteria:

1. The panel shows the plugin's working name, the game's Steam app id and its shortcut name.
2. It appears only for non-Steam shortcuts. The page of a normal Steam game is unchanged.
3. Steam's own content in that tab is kept.
4. It survives leaving the page and returning, switching tabs, and moving between the test shortcut and a normal Steam game, without duplicate panels.
5. It can be reached with directional (gamepad style) focus, and focus is not trapped or lost.
6. If the hook cannot find what it expects, or the panel throws, the player sees Steam's normal page. One clear warning is logged, not one per render.
7. Disabling or unloading the plugin removes the panel and every patch, without restarting Steam.

No network requests, no API key and no hashing in this phase.

## Later phases

### Phase 1: identify the game

- Find the ROM from the shortcut, hash it with `rcheevos`, and match it to an RA game.
- Allow a manual RA game id as an override.
- Every game ends in exactly one state, and the interface always says which:

| State        | Meaning                                          |
| ------------ | ------------------------------------------------ |
| matched      | The hash belongs to an RA game with achievements |
| no-set       | RA knows the game, but it has no achievements    |
| unknown-hash | RA does not know this version of the file        |
| unreadable   | Missing file, unsupported format or read error   |
| not-a-rom    | The shortcut does not appear to launch a ROM     |
| signed-out   | No RA account is configured                      |

### Phase 2: achievements

- Progress, unlocked and locked achievements, hardcore and casual shown separately.
- Activity: unlocks by date. Community: RA comments and top players.
- Cached data is shown first with its age, then refreshed.

## Design constraints for all phases

- Requests to RA are made only by the plugin's own Python backend. Never use Decky's `fetchNoCors` for them: Decky writes the full address to its log, and RA's API takes the key as a query parameter.
- The API key is never logged and never sent back to the frontend after it is saved.
- All knowledge of Steam's private internals lives in one small module, separate from the panels, so a Steam update means fixing one file.
- The panels know nothing about where data comes from.
- Respect RA's guidance to cache; no polling.
