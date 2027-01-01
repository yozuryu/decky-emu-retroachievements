# Contributing

## Report a bug

Open an [issue](https://github.com/yozuryu/decky-emu-retroachievements/issues) and include:

1. What you did, what you expected, and what happened instead.
2. Your Steam, Decky Loader, and plugin versions.
3. The newest log from `homebrew/logs/Emu-RetroAchievements`. Your API key is never in there.

If it's a security problem, please don't open an issue. Follow [SECURITY.md](SECURITY.md) instead.

## Set up

You'll need Node.js 24, pnpm 9, and Python 3.11 or newer. Decky 4 itself runs the plugin on Python 3.14.

```bash
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements-dev.txt
pnpm install
```

## Check a change

```bash
pnpm run check    # everything below
pnpm run format   # fixes the formatting of everything except Python
```

| Command                 | Checks                                |
| ----------------------- | ------------------------------------- |
| `pnpm run lint`         | TypeScript and JSON style             |
| `pnpm run typecheck`    | TypeScript types                      |
| `pnpm run test`         | The interface, with a pretend Steam   |
| `pnpm run lint:backend` | Python style and types                |
| `pnpm run test:backend` | The backend, with a pretend RA server |

You don't need an account to run the tests, and they never contact RetroAchievements (RA).

GitHub runs the same checks on every pull request. It also checks the workflows, looks for known vulnerabilities in new dependencies, and scans the code with CodeQL. Pull requests are squashed into one commit.

## Try it in Steam

1. Run `pnpm run package` to build `out/Emu-RetroAchievements.zip`.
2. Install that zip from Decky's developer settings.
3. Add an emulated game to Steam as a non-Steam game and open its page.

Want to poke around in Steam's UI? Create an empty file named `.cef-enable-remote-debugging` in Steam's folder and restart Steam. Then open `http://localhost:8080` in a Chromium browser.

Decky's Mac build needs `LIVE_RELOAD=0`. The reason is in [docs/NOTES.md](docs/NOTES.md#decky-on-a-mac).

## Rules for the code

- Don't copy code from Emuchievements, its forks, or MetaDeck. They're GPL-3.0 and this project is MIT.
- Anything that relies on Steam's private UI code goes in `src/steam/`. Leave a note in [docs/NOTES.md](docs/NOTES.md) on how you found it.
- All requests to RA go through `py_modules/emu_ra/ra_api.py`. It keeps us within a sensible number of requests and the API key out of the logs.
- Never commit game files. The tests make their own, or use the invented ones in `tests/backend/files`.

To see how it all fits together, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Release

1. On GitHub, open **Actions > Release** and choose **Run workflow**.
2. Choose `patch` (0.0.1 to 0.0.2), `minor` (0.0.2 to 0.1.0), or `major` (0.1.0 to 1.0.0).

It tests and builds the plugin, then commits the new version to `main`, tags it, and publishes the zip. If anything fails before that commit, nothing changes and you can run it again.

The release notes list the commits that changed the plugin's own code, so write commit messages that players can read. `scripts/release-notes.sh v0.0.8` shows the notes of a version.
