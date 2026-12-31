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
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#contributing">Contributing</a>
</p>

Add an emulated game to Steam and you get a Play button and a mostly blank page. This [Decky Loader](https://decky.xyz) plugin fills it in with your [RetroAchievements](https://retroachievements.org) data, so your old games look like they belong next to the rest of your library.

<p align="center">
  <img src="docs/images/games.webp" width="100%" alt="Four game pages side by side: The Minish Cap, Pokémon Emerald, Golden Sun, and Ring of Fates. Each has its play time, progress, and latest achievement.">
</p>

> [!NOTE]
> Still early days. It only works with cartridge games for now, and I've only tested it on Steam for Mac, not on an actual Steam Deck. If you try it on one, let me know how it goes.

## Features

### Your progress, subsets included

The base game and every subset get their own card in **Your Stuff**. Scroll through a row to see what each achievement is for. Anything you unlocked in hardcore gets a gold frame and a "Hardcore" tag.

<img src="docs/images/your-stuff.webp" width="100%" alt="The Your Stuff tab of Pokémon Emerald, with cards for the base game and two subsets">

### The real Steam achievements page

Hit **View All Achievements** and you land on the same page your Steam games use. Search, sorting, and global stats all work, and you can compare yourself with anyone you follow on RetroAchievements.

<table>
  <tr>
    <td width="50%"><img src="docs/images/achievements.webp" alt="Steam's achievements page, filled with three sets for Pokémon Emerald"></td>
    <td width="50%"><img src="docs/images/compare.webp" alt="Steam's achievements page, comparing two players in The Minish Cap"></td>
  </tr>
  <tr>
    <td align="center">All sets in one list</td>
    <td align="center">See who's ahead</td>
  </tr>
</table>

### The other tabs, too

<table>
  <tr>
    <td width="50%"><img src="docs/images/activity.webp" alt="The Activity tab, with achievements by day"></td>
    <td width="50%"><img src="docs/images/community.webp" alt="The Community tab, with players and comments"></td>
  </tr>
  <tr>
    <td><b>Activity.</b> What you and the people you follow have unlocked, day by day.</td>
    <td><b>Community.</b> Who mastered it lately, high scores, leaderboards, and comments.</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/game-info.webp" alt="The Game Info tab, with box art, release details, and screenshots"></td>
    <td width="50%"><img src="docs/images/menu.webp" alt="The plugin's menu, next to its list of scanned games"></td>
  </tr>
  <tr>
    <td><b>Game Info.</b> Box art, release details, screenshots, and how long it usually takes to beat or master.</td>
    <td><b>Decky's menu.</b> Scan all your emulated games in one go and see which ones have achievements.</td>
  </tr>
</table>

**Last Played** and **Play Time** next to the Play button come from RetroAchievements as well.

About the screenshots: the games and my progress are real, but I made up the other players and their comments. The art at the top of each page is from [SteamGridDB](https://www.steamgriddb.com). The plugin doesn't add that part.

## Install

You'll need Decky Loader 4 and a Steam client from December 2026 or newer.

> [!IMPORTANT]
> There's no release yet, so the link below won't work. For now you'll have to [build it yourself](CONTRIBUTING.md#set-up).

1. Turn on developer mode in Decky's settings.
2. Go to the developer settings and install the plugin from this URL:

   ```
   https://github.com/yozuryu/decky-emu-retroachievements/releases/latest/download/Emu-RetroAchievements.zip
   ```

To update, just install it again from the same URL.

You won't find this one in the Decky store. It's built using Claude Code, and the store doesn't take plugins written mostly with AI.

## Set up

1. Add your emulated games to Steam as non-Steam games. EmuDeck can do this for you.
2. Grab your web API key from retroachievements.org, under Settings > Applications. This isn't your password.
3. Open the plugin in Decky's menu, enter your username and key, and hit **Sign In**.
4. Open one of your emulated games. That's it.

Games get checked when you open their page. If you'd rather do them all in one go, use **Scan Games** in the menu.

Your key stays on your device and only ever goes to retroachievements.org. More on that in [SECURITY.md](SECURITY.md).

## Supported games

| Maker           | Systems                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Nintendo        | NES, Famicom Disk System, SNES, Nintendo 64, Virtual Boy, Game Boy, Game Boy Color, Game Boy Advance, Nintendo DS, Pokemon Mini |
| Sega            | SG-1000, Master System, Mega Drive, 32X, Game Gear                                                                              |
| Atari           | Atari 2600, Atari 7800, Atari Jaguar, Atari Lynx                                                                                |
| Other consoles  | PC Engine, ColecoVision, Intellivision, Vectrex, MSX, Magnavox Odyssey 2, Fairchild Channel F, Arcadia 2001                     |
| Other handhelds | Neo Geo Pocket, WonderSwan, Watara Supervision, Mega Duck                                                                       |
| Homebrew        | Arduboy, Uzebox, WASM-4                                                                                                         |

Zipped games are fine. Discs, arcade games, and 7z files don't work yet.

The plugin looks for the game file in the shortcut's launch options, then works out the system from the file extension or the folder. `.bin` and `.rom` could be anything, so keep those in a folder named after the system, like `roms/genesis`. If you use EmuDeck or ES-DE, your folders are already set up that way.

## Troubleshooting

If a game page is empty, check its **Activity** tab first. It'll tell you why. After a scan, the menu also sorts your games into these groups:

| Group               | What it means                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------ |
| With achievements   | You're all set.                                                                            |
| No achievements yet | RetroAchievements knows the game, but nobody has made a set for it yet.                    |
| Unknown version     | RetroAchievements doesn't recognise this file. A different version of the game might work. |
| Could not be read   | The file is missing, broken, or not supported yet. The list tells you which.               |
| Not emulated        | There's no game file in the launch options.                                                |

A few other things you might run into:

- **Play time looks too low.** RetroAchievements only counts time played in an emulator that's signed in to it.
- **The scan list is out of date.** Hit **Scan Again**.
- **Everything vanished after a Steam update.** Steam probably changed something on the page. [Open an issue](CONTRIBUTING.md#report-a-bug) and I'll take a look.

The plugin is English only for now.

## Contributing

Found a bug or want to change something? Start with [CONTRIBUTING.md](CONTRIBUTING.md). If you want to dig into the code, these help:

- [What the plugin does](docs/SPEC.md)
- [How it's put together](docs/ARCHITECTURE.md)
- [Notes on Steam's UI, and what an update could break](docs/NOTES.md)

## License

[MIT](LICENSE). The build configuration comes from the Decky plugin template (BSD-3-Clause).

The built plugin includes [@decky/api](https://github.com/SteamDeckHomebrew/loader-api) 1.1, which is LGPL-2.1. There's a copy of that license in the zip as `LICENSE.decky-api`.

The skills in `.claude/skills` come from other projects and keep their own licenses, found in `.claude/skills-licenses`. Sources are listed in `skills-lock.json`.

Game names, logos, and artwork in the screenshots belong to their owners. This is a fan project and isn't affiliated with Valve, RetroAchievements, or Decky Loader.
