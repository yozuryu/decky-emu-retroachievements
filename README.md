<p align="center">
  <img src="docs/images/banner.svg" width="100%" alt="Emu RetroAchievements: make your console games feel right at Steam">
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
  <a href="#faq">FAQ</a> ·
  <a href="#contributing">Contributing</a>
</p>

A [Decky Loader](https://decky.xyz) plugin that shows your [RetroAchievements](https://retroachievements.org) progress on the Steam page of your emulated games, laid out the way Steam does it for its own games.

<p align="center">
  <img src="docs/images/games.webp" width="100%" alt="Four game pages side by side: The Wind Waker, Pokémon Emerald, Golden Sun, and Final Fantasy VII. Each has its play time, progress, and latest achievement.">
</p>

> [!NOTE]
> Work in progress. I've tested it on a Steam Deck and on Steam for Mac.

## Features

### Achievements

**Your Stuff** shows your progress in the base game and its subsets. Hardcore unlocks have a gold frame. Achievements you can miss are marked too, and you can see how far you are in the story. You can turn off either one in the plugin's menu.

<img src="docs/images/your-stuff.webp" width="100%" alt="The Your Stuff tab of Digital Devil Saga, with 3 of 86 achievements, the story progress, and the missable achievements in their own row">

**View All Achievements** opens Steam's own achievements page, with search, sorting, and global stats.

<img src="docs/images/achievements.webp" width="100%" alt="Steam’s achievements page for Pokémon Emerald and The Minish Cap">

Games you've mastered get the same 100% banner as on Steam.

<img src="docs/images/mastered.webp" width="100%" alt="Steam’s achievements page for 7th Dragon 2020, mastered with 80 of 80 achievements">

### Compare

Compare your achievements with up to three people you follow on RetroAchievements at a time.

<img src="docs/images/compare.webp" width="100%" alt="Four players compared in The Minish Cap, with 7, 55, 3, and 4 of 66 achievements">

### Activity and Community

See what you unlocked and the screenshots you took in the last few days, and what the people you follow are up to. There are also the latest masters, high scores, leaderboards, and comments.

<img src="docs/images/activity-community.webp" width="100%" alt="The Activity and Community tabs of Digital Devil Saga, with a post-game summary, the latest masters, and comments">

### Screenshots

Steam loses track of screenshots you take of non-Steam games in Gaming Mode, so **Media** stays empty. This plugin finds them again, for all your non-Steam games. Uploading them to Steam may still fail, because of [a bug in Steam](https://github.com/ValveSoftware/steam-for-linux/issues/9335).

<img src="docs/images/screenshots.webp" width="100%" alt="Digital Devil Saga on a Steam Deck, with two screenshots next to an achievement in the post-game summary, and the same screenshots in Media">

### Game Info

Release details, screenshots, and the usual time to beat and master the game.

<img src="docs/images/game-info.webp" width="100%" alt="The Game Info tab of The Minish Cap, with its box art, release details, and two screenshots">

### Scan

Scan all your emulated games from the Decky menu to see which ones have achievements.

<img src="docs/images/menu.webp" width="100%" alt="Four games next to the plugin’s menu, which found achievements for all of them and has switches for missable achievements and story progress">

### Library

Covers show which console a game is for. Pick a folded corner, a spine with the console's name, or just the icon, and where it goes.

<img src="docs/images/library.webp" width="100%" alt="The covers of Pokémon Emerald, Odin Sphere, and The Wind Waker, each with a different console badge, next to the launch screen of Golden Sun">

Emulated games also open with Steam's launch screen, with a bigger logo. It works for your other non-Steam games too.

You can turn off either one in the menu.

> Other players and their comments are made up for these pictures. The big game art comes from [SteamGridDB](https://www.steamgriddb.com), not this plugin.

## Install

You'll need Decky Loader 4 and a Steam client from December 2026 or newer.

1. Turn on developer mode in Decky's settings.
2. Go to the developer settings and install the plugin from this URL:

   ```
   https://github.com/yozuryu/decky-emu-retroachievements/releases/latest/download/Emu-RetroAchievements.zip
   ```

When there's a new version, an **Update** button shows up at the bottom of the plugin's menu. **Check for Updates** looks right away. Version 0.0.1 doesn't have that button yet, so update that one by installing it again from the same URL.

The update from 0.0.5 or older to 0.0.6 stops at "Installing plugin", because the plugin's name in Decky changed. Restart your Steam Deck to finish it. You stay signed in.

## Set up

1. Add your emulated games to Steam as non-Steam games. EmuDeck can do this for you.
2. Grab your web API key from retroachievements.org, under Settings > Applications. This isn't your password.
3. Open the plugin in Decky's menu, enter your username and key, and hit **Sign In**.
4. Open one of your emulated games.

Games get checked when you open their page. If you'd rather do them all in one go, use **Scan Games** in the menu. You'll get a notification when it's done.

Your key stays on your device and only ever goes to retroachievements.org. More on that in [SECURITY.md](SECURITY.md).

## Supported games

| Maker           | Systems                                                                                                                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nintendo        | NES, Famicom Disk System, SNES, Nintendo 64, GameCube, Wii, Virtual Boy, Game Boy, Game Boy Color, Game Boy Advance, Nintendo DS, Nintendo DSi, Pokemon Mini                              |
| Sony            | PlayStation, PlayStation 2, PSP                                                                                                                                                           |
| Sega            | SG-1000, Master System, Mega Drive, Sega CD, 32X, Saturn, Dreamcast, Game Gear                                                                                                            |
| Atari           | Atari 2600, Atari 7800, Atari Jaguar, Jaguar CD, Atari Lynx                                                                                                                               |
| Other consoles  | PC Engine, PC Engine CD, PC-FX, 3DO, Neo Geo CD, ColecoVision, Intellivision, Vectrex, Magnavox Odyssey 2, Fairchild Channel F, Arcadia 2001, Interton VC 4000, Elektor TV Games Computer |
| Other handhelds | Neo Geo Pocket, WonderSwan, Watara Supervision, Mega Duck                                                                                                                                 |
| Computers       | MSX, Amstrad CPC, Apple II, PC-8000/8800                                                                                                                                                  |
| Arcade          | Anything RetroAchievements lists, including Neo Geo                                                                                                                                       |
| Homebrew        | Arduboy, Uzebox, WASM-4                                                                                                                                                                   |

Cartridge games can be zipped, as `.zip` or `.7z`. These disc files work:

- `.iso`, `.cue` with `.bin`, `.gdi`, `.chd`, and `.m3u`
- `.cso` and `.pbp` for the PSP. PlayStation games as `.pbp` don't work yet.
- `.gcm`, `.rvz`, `.gcz`, and `.ciso` for the GameCube
- `.wbfs`, `.gcz`, `.ciso`, and `.wad` for the Wii. Wii games as `.rvz` don't work yet.

The plugin looks for the game file in the shortcut's launch options, then works out the system from the file extension or the folder. `.bin` and `.rom` could be anything, so keep those in a folder named after the system, like `roms/genesis`. Arcade games go by their file name, so don't rename them, and keep them in a folder like `roms/arcade`. If you use EmuDeck or ES-DE, your folders are already set up that way.

## Troubleshooting

If a game page is empty, check its **Activity** tab first. It'll tell you why. After a scan, the menu also sorts your games into these groups:

| Group               | What it means                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------ |
| With Achievements   | Your progress shows on the game page.                                                      |
| No Achievements Yet | RetroAchievements knows the game, but nobody has made a set for it yet.                    |
| Unknown Version     | RetroAchievements doesn't recognise this file. A different version of the game might work. |
| Unreadable          | The file is missing, broken, or not supported yet. The list tells you which.               |
| Not Emulated        | There's no game file in the launch options.                                                |

- **Play time looks too low.** RetroAchievements only counts time played in an emulator that's signed in to it.
- **The scan list is out of date.** Hit **Scan Again**.
- **A game isn't in the scan.** Steam also lists games from your other devices. The scan only checks the ones on this device.
- **Everything vanished after a Steam update.** Steam probably changed something on the page. [Open an issue](CONTRIBUTING.md#report-a-bug).

## FAQ

**Does this unlock achievements?**
No, your emulator does that. Turn on RetroAchievements in the emulator and sign in there too. This plugin only shows what you've unlocked.

**Which emulators does it work with?**
Any of them, as long as the Steam shortcut launches the game file directly. A shortcut that only opens the emulator won't work.

**Can my Steam friends see these achievements?**
No, they only show up on your own device. Your Steam profile doesn't change.

**Do ROM hacks and translations work?**
Yes, if RetroAchievements knows that exact version of the file. If it doesn't, the game shows up as **Unknown Version**.

**Does it work offline?**
Games you've opened before show the last known data. Everything else needs a connection.

**Why does it want an API key and not my password?**
The key is enough to read your progress, so the plugin never needs your password. You can replace the key on retroachievements.org at any time.

## Contributing

Found a bug or want to change something? Start with [CONTRIBUTING.md](CONTRIBUTING.md). If you want to dig into the code, these help:

- [What the plugin does](docs/SPEC.md)
- [How it's put together](docs/ARCHITECTURE.md)
- [Notes on Steam's UI, and what an update could break](docs/NOTES.md)

## License

[MIT](LICENSE). The build configuration comes from the Decky plugin template (BSD-3-Clause), and the hash rules follow RetroAchievements' own library (MIT). Their licenses are in [LICENSE.third-party](LICENSE.third-party).

The built plugin includes [@decky/api](https://github.com/SteamDeckHomebrew/loader-api) 1.1, which is LGPL-2.1. There's a copy of that license in the zip as `LICENSE.decky-api`.

The skills in `.claude/skills` come from other projects and keep their own licenses, found in `.claude/skills-licenses`. Sources are listed in `skills-lock.json`.

Game names, logos, and artwork in the screenshots belong to their owners. This is a fan project and isn't affiliated with Valve, RetroAchievements, or Decky Loader.
