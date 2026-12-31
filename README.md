<p align="center">
  <img src="docs/images/banner.svg" width="100%" alt="Emu RetroAchievements: your RetroAchievements, right on the Steam game page">
</p>

<p align="center">
  <a href="https://github.com/yozuryu/decky-emu-retroachievements/actions/workflows/build.yml"><img src="https://github.com/yozuryu/decky-emu-retroachievements/actions/workflows/build.yml/badge.svg?branch=main" alt="Build status"></a>
  <a href="https://decky.xyz"><img src="https://img.shields.io/badge/Decky_Loader-4-1a9fff" alt="Decky Loader 4"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-cc9a00" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#install">Install</a> ·
  <a href="#set-up">Set up</a> ·
  <a href="#supported-games">Supported games</a> ·
  <a href="#if-something-is-missing">Help</a> ·
  <a href="#contribute">Contribute</a>
</p>

Steam's page for an emulated game is nearly empty. It has no achievements, no play time, and no friends. This [Decky Loader](https://decky.xyz) plugin fills that page with your data from [RetroAchievements](https://retroachievements.org), in Steam's own style.

<p align="center">
  <img src="docs/images/games.webp" width="100%" alt="Four game pages side by side: The Minish Cap, Pokémon Emerald, Golden Sun, and Ring of Fates. Each has its play time, progress, and latest achievement.">
</p>

> [!NOTE]
> The plugin is in early development. It recognises cartridge games, and has only been tested on Steam for Mac so far, not on a Steam Deck.

## Features

### Every set, with your progress

**Your Stuff** has a card for the game and one for each of its subsets. Move along the row to read about each achievement. A golden frame and the word "Hardcore" mark what you unlocked in hardcore mode.

<img src="docs/images/your-stuff.webp" width="100%" alt="The Your Stuff tab of Pokémon Emerald, with cards for the base game and two subsets">

### Steam's own achievements page

**View All Achievements** opens the same page that Steam games have. You can search, sort, show global stats, and compare with anyone you follow on RetroAchievements.

<table>
  <tr>
    <td width="50%"><img src="docs/images/achievements.webp" alt="Steam's achievements page, filled with three sets for Pokémon Emerald"></td>
    <td width="50%"><img src="docs/images/compare.webp" alt="Steam's achievements page, comparing two players in The Minish Cap"></td>
  </tr>
  <tr>
    <td align="center">All sets in one list</td>
    <td align="center">Compare with a player you follow</td>
  </tr>
</table>

### All four tabs

<table>
  <tr>
    <td width="50%"><img src="docs/images/activity.webp" alt="The Activity tab, with achievements by day"></td>
    <td width="50%"><img src="docs/images/community.webp" alt="The Community tab, with players and comments"></td>
  </tr>
  <tr>
    <td><b>Activity.</b> What you and the players you follow unlocked, by day.</td>
    <td><b>Community.</b> Latest masters, high scores, leaderboards, and comments.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/game-info.webp" alt="The Game Info tab, with box art, release details, and screenshots"></td>
    <td width="50%"><img src="docs/images/menu.webp" alt="The plugin's menu, next to its list of scanned games"></td>
  </tr>
  <tr>
    <td><b>Game Info.</b> Box art, release details, screenshots, and the usual time to beat and master the game.</td>
    <td><b>Decky's menu.</b> Scan all your games at once and see which ones have achievements.</td>
  </tr>
</table>

Steam's **Last Played** and **Play Time**, next to the Play button, show what RetroAchievements recorded.

The screenshots show real games and real progress. The names, pictures, and comments of other players are made up. The artwork at the top of the game pages comes from [SteamGridDB](https://www.steamgriddb.com), not from this plugin.

## Install

You need Decky Loader 4 and a Steam client from December 2026 or later.

> [!IMPORTANT]
> There is no release yet, so the address below does not work. Until then, [build the plugin yourself](CONTRIBUTING.md#set-up).

1. In Decky's settings, turn on developer mode.
2. In the developer settings, install the plugin from this address:

   ```
   https://github.com/yozuryu/decky-emu-retroachievements/releases/latest/download/Emu-RetroAchievements.zip
   ```

To update, install it again from the same address.

The plugin is built using Claude Code. The Decky store does not accept plugins written mostly with AI, so it is only available here.

## Set up

1. Add your emulated games to Steam as non-Steam games. EmuDeck can do this for you.
2. On retroachievements.org, open Settings, then Applications, and copy your web API key. It is not your password.
3. Open the plugin in Decky's menu. Enter your username and the key, and select **Sign In**.
4. Open the page of an emulated game.

You can also select **Scan Games** in the menu to check all your games at once. This is optional, as the plugin checks a game when you open its page.

The plugin keeps your key on your device and sends it only to retroachievements.org. [SECURITY.md](SECURITY.md) has the details.

## Supported games

| Maker           | Systems                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Nintendo        | NES, Famicom Disk System, SNES, Nintendo 64, Virtual Boy, Game Boy, Game Boy Color, Game Boy Advance, Nintendo DS, Pokemon Mini |
| Sega            | SG-1000, Master System, Mega Drive, 32X, Game Gear                                                                              |
| Atari           | Atari 2600, Atari 7800, Atari Jaguar, Atari Lynx                                                                                |
| Other consoles  | PC Engine, ColecoVision, Intellivision, Vectrex, MSX, Magnavox Odyssey 2, Fairchild Channel F, Arcadia 2001                     |
| Other handhelds | Neo Geo Pocket, WonderSwan, Watara Supervision, Mega Duck                                                                       |
| Homebrew        | Arduboy, Uzebox, WASM-4                                                                                                         |

A game may be in a zip. Disc games, arcade games, and 7z files are not supported yet.

The plugin finds the game file in the launch options, and tells the system from the file's extension or folder. A file that ends in `.bin` or `.rom` must be in a folder named after its system, such as `roms/genesis`. EmuDeck and ES-DE already name their folders this way.

## If something is missing

The **Activity** tab says why a game has no data. After a scan, the menu groups your games by result:

| Result              | Meaning                                                                          |
| ------------------- | -------------------------------------------------------------------------------- |
| With achievements   | The game page shows your data.                                                   |
| No achievements yet | RetroAchievements knows the game, but it has no achievements.                    |
| Unknown version     | RetroAchievements does not know this file. Another version of the game may work. |
| Could not be read   | The file is missing, damaged, or not supported yet. The list says which.         |
| Not emulated        | The launch options do not name a game file.                                      |

- **Play time looks too low.** RetroAchievements only counts time in an emulator that is signed in to it.
- **The list of scanned games is out of date.** Select **Scan Again**.
- **Everything disappeared after a Steam update.** The update may have changed the page. [Report it](CONTRIBUTING.md#report-a-bug).

The plugin's own texts are in English only.

## Contribute

[CONTRIBUTING.md](CONTRIBUTING.md) says how to report a bug, build the plugin, and test a change. More about the plugin:

- [What it does](docs/SPEC.md)
- [How it is built](docs/ARCHITECTURE.md)
- [What is known about Steam's interface, and what an update may break](docs/NOTES.md)

## License

[MIT](LICENSE). The build configuration comes from the Decky plugin template (BSD-3-Clause).

The built plugin contains [@decky/api](https://github.com/SteamDeckHomebrew/loader-api) 1.1, which has the LGPL-2.1 license. The zip has a copy of it in `LICENSE.decky-api`.

The skills in `.claude/skills` come from other projects and keep their own licenses, which are in `.claude/skills-licenses`. `skills-lock.json` names the sources.

Game names, logos, and artwork in the screenshots belong to their owners. This project is not affiliated with Valve, RetroAchievements, or Decky Loader.
