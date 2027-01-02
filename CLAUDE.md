# Emu RetroAchievements

A Decky Loader plugin that shows RetroAchievements (RA) data on the Steam page of emulated games. The interface is TypeScript in `src/`. The backend is Python in `py_modules/emu_ra/`, and can only import the standard library and what Decky ships, such as `certifi`.

Setup, commands, and code rules are here: @CONTRIBUTING.md

## Read before changing

| Change                   | Read                                                                           |
| ------------------------ | ------------------------------------------------------------------------------ |
| Any behavior             | [docs/SPEC.md](docs/SPEC.md), and keep the rules at its end                    |
| Where code goes          | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)                                   |
| `src/steam/` or RA calls | [docs/NOTES.md](docs/NOTES.md), which says how each fact about Steam was found |
| The API key or updates   | [SECURITY.md](SECURITY.md)                                                     |

If a change makes one of these wrong, fix it in the same commit.

## Easy to get wrong

- Hashes must match RA's own code, [rcheevos](https://github.com/RetroAchievements/rcheevos), even where it looks like a bug. Compare with it before changing `hashing.py` or `disc_hashing.py`.
- Check facts about RA, such as which systems have achievements, with its API. Don't rely on memory.
- A file the plugin can't read is "not supported". Never guess a hash.
- Steam's class names and components change. Look at the running client, and don't invent names.
- `pnpm run check` needs the Python environment to be active.
- Don't edit the version in `package.json`. The Release workflow does that.
- Never print or commit an API key. The real one is in Decky's `settings` folder, outside this repository.

## Wording

Text in the plugin and the docs is short and plain. No slogans, and no explaining what the player can already see. Labels use title case, as in Steam. Sentences do not.

## Commits

One short sentence in the imperative, such as "Identify Wii games". No co-author lines, tool credits, or session links. Ask before you push or release.
