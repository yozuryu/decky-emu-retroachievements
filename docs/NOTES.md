# Notes: Steam, Decky and RetroAchievements

Client 1798075442 (Steam for Mac, public beta), Decky 4.0.1-pre1, `@decky/ui` 5.0.4, React 19.1.1. Checked 2026-12-31.

Sources used: the running Steam client through its local debug port (`tools/cdp.mjs`), Decky Loader's own source, the official plugin template, and the `@decky/ui` / `@decky/api` packages. No other plugin that touches the game page was read to write this hook.

## How the hook works

Steam wraps the content of every game page tab in a small class component. Its `render` returns one `<div>` around the tab's content. The plugin patches `render` on that class's prototype with Decky's `afterPatch`. For the Activity section of a non-Steam game it returns a copy of the `<div>` with one extra child, the panel, after Steam's content. In every other case it returns Steam's element itself.

All of this is in `src/steam/gamePage.tsx`.

## Facts and how each was found

| Fact                                                                                       | How it was found                                                                                                          |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| The game page route is `/library/app/:appid`; a chosen tab adds `/tab/<id>`                | Listed the routes Decky's router hook holds, then read Steam's history object while switching tabs                        |
| The page's tabs are `WhatsNew`, `YourStuff`, `Community`, `GameInfo`                       | Opened the test shortcut, walked the React tree from `#root`, and read the props of the component that has a `tabs` array |
| Each tab's content is wrapped in a class component with props `name`, `parent`, `children` | Same walk, going up from the Activity content. Its source calls `this.props.parent.RegisterSection(this.props.name, ...)` |
| The section names are `activity`, `achievements`, `friends`, `info`                        | Searched the loaded Steam scripts for the code that builds the tab list                                                   |
| Only the open tab's section is mounted                                                     | Switched tabs and read which section was in the tree                                                                      |
| The class can be found with `findVar`, but not `findModuleExport`                          | Tried both with the same structural test. It is a module-level variable, not an export                                    |
| The content element's props hold `overview` (`appid`, `display_name`, `BIsShortcut()`)     | Read the props of the section's child                                                                                     |
| The Activity tab of the test shortcut renders no content of its own                        | Its section set is `nonsteam, notes, screenshots`, and the Activity component draws none of these                         |
| Steam's `Focusable` takes `focusable: true`                                                | Read the component's source; `@decky/ui` does not declare it                                                              |
| The window's history is `Router.WindowStore.GamepadUIMainWindowInstance.m_history`         | Listed the object's keys. It has react-router's `listen`                                                                  |

## Other facts about Steam and Decky

| Fact                                                                                           | How it was found                                                                                         |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| A shortcut's program and options are in `strShortcutExe` and `strShortcutLaunchOptions`        | Read the answer of `SteamClient.Apps.RegisterForAppDetails` for the test shortcut                        |
| Steam saves the console, including debug lines, to `logs/webhelper_js.txt`                     | Printed a marker and searched the log folder                                                             |
| Decky prints the arguments of every backend call to the console                                | `frontend/src/wsrouter.ts`. With a marker as the API key, the key was in none of Steam's or Decky's logs |
| Steam's text field ignores `bIsPassword` but passes `type` to the input                        | Inspected the rendered input, then read the component's source                                           |
| Decky's own Python has no `shlex`, but has `certifi`, `ssl`, `urllib`, `zipfile` and `hashlib` | Listed the modules inside Decky 4.0.1-pre1 for Linux                                                     |

## RetroAchievements

- The hash rules are written in Python in `py_modules/emu_ra/hashing.py`, following RA's `rcheevos` (commit b40040b), so no compiled library has to be shipped. They were compared with `rcheevos` on 8,516 generated files for all 34 systems. They differed only on files that are cut short, which the plugin calls damaged and `rcheevos` hashes together with leftover memory.
- Folder names come from the ROM folders of EmuDeck and ES-DE.
- RA answers 403 to Python's default user agent and 401 to a wrong key. It asks unofficial clients to send a unique, descriptive user agent, so the plugin sends its name and version.
- RA asks for `API_GetGameList` answers to be cached for long, so each system's list is kept for a week. If RA cannot be reached, an older list is used.

## Choices that are easy to undo by accident

- Steam's content stays the first child and the panel second. With the panel first, React would remount Steam's content when the panel is added or removed.
- After a crash the panel stays off until the plugin reloads. Retrying on each visit would log a React error each time.
- On removal the open page is re-rendered, so the panel goes at once. If the patch itself cannot be undone, it still adds nothing.

## What a Steam update is likely to break

| Change                                                                  | Result                                                         |
| ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| `RegisterSection` is renamed, or the class becomes a function component | Warning at load, no panel                                      |
| Section names change, or the page stops using the class                 | Warning 10 seconds after a non-Steam game page opens, no panel |
| `overview` moves or loses `BIsShortcut`                                 | Warning on the first game page, no panel                       |
| The history object moves                                                | The second warning above is lost. The panel is not affected    |

## Known limits

- Enabling the plugin while a game page is open shows the panel only after the page renders again, for example on the next visit.
- `@decky/ui`'s `unpatch` throws if another plugin replaced the same `render` without using Decky's patch functions.
- With focus inside a tab's content on a freshly opened page, the first press of the next-tab key does nothing visible. Steam does the same without this plugin.

## Not tested

- A Steam Deck, SteamOS or a physical controller. Focus was driven with real key events.
- The game page inside the in-game overlay, and Steam's desktop mode.

## Testing on this Mac

Run Decky with `LIVE_RELOAD=0`. Otherwise the first plugin install or update can hang it: Decky keeps its file watcher off on macOS, but `_install` in `backend/decky_loader/browser.py` turns it on again. The watcher then reloads the plugin in a loop, Decky stops answering, and the plugin disappears from Steam. Decky's own Example Plugin fails the same way. With `LIVE_RELOAD=0`, updating this plugin from a URL works. Seen with Decky 4.0.1-pre1; not checked on Linux.

While the Mac is locked, Steam shows its screensaver, which blacks out screenshots and swallows key input. The tests cleared the screensaver's in-memory React state; no Steam setting was changed, and a UI reload restores it.
