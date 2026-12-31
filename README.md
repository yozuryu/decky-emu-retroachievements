# Decky Emu RetroAchievements

A [Decky Loader](https://decky.xyz) plugin that brings [RetroAchievements](https://retroachievements.org) to the game pages of emulated games in Steam's Gaming Mode.

**Early development.** It recognises [cartridge games](#supported-games). Disc games, arcade games, and 7z files are not recognised yet.

For a game it recognises, it fills the tabs of the game page:

- **Activity**: what you and the players you follow unlocked, by day.
- **Your Stuff**: your progress, unlocked and locked achievements, with a card for each subset. A button opens the full list in Steam's own achievements page, where you can also show global stats and compare with anyone you follow.
- **Community**: latest masters, high scores, leaderboards, and comments.
- **Game Info**: box art, developer, publisher, genre, release date, usual times to beat and master, and screenshots.

Achievements unlocked in hardcore mode have a golden frame and the word "Hardcore", and show the percentage of players who unlocked them in hardcore mode too.

Next to the Play button it shows when you last played the game and for how long, as recorded by RetroAchievements.

The plugin's own texts are in English only.

## Requirements

Decky Loader 4 and a Steam client from December 2026 or later. So far it has only been tested on Steam for Mac, not on a Steam Deck.

## Install

1. In Decky's settings, turn on developer mode.
2. In the developer settings, install the plugin from this address:

   ```
   https://github.com/yozuryu/decky-emu-retroachievements/releases/latest/download/Emu-RetroAchievements.zip
   ```

To update, install it again from the same address.

The plugin is built using Claude Code. The Decky store does not accept plugins written mostly with AI, so it is only available here.

## Sign in

Open the plugin in Decky's menu and enter your RetroAchievements username and web API key. The key is on retroachievements.org under Settings, then Applications. It is not your password.

The key is saved on your device, and the plugin sends it only to retroachievements.org. [SECURITY.md](SECURITY.md) says how it is kept and how to report a problem.

## Scan games

"Scan Games" in the same menu checks all non-Steam games and lists the results. A game is also checked when you open its page, so scanning is optional.

Results are saved on your device. "Clear" under "Saved data" deletes them. You stay signed in.

| Result              | Meaning                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------ |
| With achievements   | The game page shows RetroAchievements data.                                                |
| No achievements yet | RetroAchievements knows the game, but it has no achievements.                              |
| Unknown version     | RetroAchievements does not know this file. Another version of the game may work.           |
| Could not be read   | The file is missing, damaged, or of a kind that is not supported yet. The list says which. |
| Not emulated        | The launch options do not name a game file.                                                |

## Supported games

32X, Arcadia 2001, Arduboy, Atari 2600, Atari 7800, Atari Jaguar, Atari Lynx, ColecoVision, Fairchild Channel F, Famicom Disk System, Game Boy, Game Boy Advance, Game Boy Color, Game Gear, Intellivision, Magnavox Odyssey 2, Master System, Mega Drive, Mega Duck, MSX, Neo Geo Pocket, NES, Nintendo 64, Nintendo DS, PC Engine, Pokemon Mini, SG-1000, SNES, Uzebox, Vectrex, Virtual Boy, WASM-4, Watara Supervision, and WonderSwan.

The game file may be in a zip. The plugin finds the file in the game's launch options and tells the system from its extension or folder. Files that end in `.bin` or `.rom` must be in a folder named after the system, with the names that EmuDeck and ES-DE use, such as `roms/genesis`.

## Contribute

[CONTRIBUTING.md](CONTRIBUTING.md) says how to report a bug, build the plugin, and test a change. More about the plugin:

- [What it does](docs/SPEC.md)
- [How it is built](docs/ARCHITECTURE.md)
- [What is known about Steam's interface, and what an update may break](docs/NOTES.md)

## License

[MIT](LICENSE). The build configuration comes from the Decky plugin template (BSD-3-Clause).

The built plugin contains [@decky/api](https://github.com/SteamDeckHomebrew/loader-api) 1.1, which has the LGPL-2.1 license. The zip has a copy of it in `LICENSE.decky-api`.

The skills in `.claude/skills` come from other projects and keep their own licenses, which are in `.claude/skills-licenses`. `skills-lock.json` names the sources.

This project is not affiliated with Valve, RetroAchievements, or Decky Loader.
