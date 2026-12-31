# Contributing

## Report a bug

Open an [issue](https://github.com/yozuryu/decky-emu-retroachievements/issues) with:

1. What you did, what you expected, and what you saw.
2. The versions of Steam, Decky Loader, and this plugin.
3. The newest file in `homebrew/logs/Emu-RetroAchievements`. It never contains your API key.

For a security problem, follow [SECURITY.md](SECURITY.md) instead.

## Set up

You need Node.js 24, pnpm 9, and Python 3.11 or later. Decky 4 runs the plugin on Python 3.14.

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

The tests need no account and send nothing to RetroAchievements (RA).

## Try it in Steam

1. Run `pnpm run package`. It creates `out/Emu-RetroAchievements.zip`.
2. In Decky's developer settings, install the plugin from that zip.
3. Add an emulated game to Steam as a non-Steam game, and open its page.

To inspect Steam's interface, create an empty file named `.cef-enable-remote-debugging` in Steam's folder and restart Steam. Then open `http://localhost:8080` in a Chromium browser.

Decky's Mac build needs `LIVE_RELOAD=0`. [docs/NOTES.md](docs/NOTES.md#decky-on-a-mac) says why.

## Rules for the code

- Do not copy code from Emuchievements, its forks, or MetaDeck. Their license is GPL-3.0, and this project's is MIT.
- Keep everything that depends on Steam's private interface in `src/steam/`. Write down in [docs/NOTES.md](docs/NOTES.md) how you found it.
- Send requests to RA only from `py_modules/emu_ra/ra_api.py`. It limits how many there are and keeps the API key out of the logs.
- Do not add game files to the repository. Tests make their own.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the parts fit together.

## Release

Before the first release, remove the note in the README that says there is none.

1. Set the new version in `package.json`, and commit it to `main`.
2. Wait until the build passes.
3. Push a tag with the same version, such as `v0.1.0`.

GitHub then builds the plugin again and publishes the zip. The release fails if the tag and `package.json` do not match.
