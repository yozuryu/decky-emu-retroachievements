# Decky Emu RetroAchievements

A [Decky Loader](https://decky.xyz) plugin that brings [RetroAchievements](https://retroachievements.org) to the game pages of emulated games in Steam's Gaming Mode.

**Early development.** It recognises cartridge games. Disc games, arcade games and 7z files are not recognised yet. See [docs/SPEC.md](docs/SPEC.md) for the plan.

For a game it recognises, it fills the tabs of the game page:

- **Activity**: what you and the players you follow unlocked, by day.
- **Your Stuff**: your progress, unlocked and locked achievements, with a card for each subset. A button opens the full list in Steam's own achievements page, where you can also show global stats and compare with anyone you follow.
- **Community**: latest masters, high scores, leaderboards and comments.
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

## Development

Requires Node.js 24, pnpm 9 and Python 3.11 or later. Decky 4 runs the plugin on Python 3.14.

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements-dev.txt
pnpm install
pnpm run check     # lint, type checks and tests
pnpm run package   # builds out/Emu-RetroAchievements.zip
```

The interface is in `src/`, and everything in it that depends on Steam's private interface is in `src/steam/`. Reading ROMs and talking to RetroAchievements is in `py_modules/emu_ra/`. [docs/NOTES.md](docs/NOTES.md) explains how it works and what a Steam update may break.

To release, set the version in `package.json` and push a matching tag, such as `v0.1.0`.

## License

[MIT](LICENSE). The build configuration comes from the Decky plugin template (BSD-3-Clause).

The skills in `.claude/skills` come from other projects and keep their own licenses, which are in `.claude/skills-licenses`. `skills-lock.json` names the sources.

Not affiliated with Valve, RetroAchievements or Decky Loader.
