# Notes on Steam, Decky, and RetroAchievements

The facts the plugin depends on, how each was found, and what a Steam update may break. [ARCHITECTURE.md](ARCHITECTURE.md) explains how the plugin itself works.

Checked on 2026-12-31 with client 1798075442 (Steam for Mac, public beta), Decky 4.0.1-pre1, `@decky/ui` 5.0.4, and React 19.1.1.

Sources used: the running Steam client through its [debug port](../CONTRIBUTING.md#try-it-in-steam), Decky Loader's own source, the official plugin template, and the `@decky/ui` / `@decky/api` packages. No other plugin that touches the game page was read to write this hook.

## How the hook works

Steam wraps the content of every game page tab in a small class component. Its `render` returns one `<div>` around the tab's content. The plugin patches `render` on that class's prototype with Decky's `afterPatch`. For a non-Steam game it returns a copy of the `<div>` with one extra child, the panel, before or after Steam's content. In Game Info the panel holds Steam's content and shows it until it has something better. In every other case it returns Steam's element itself.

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

| Fact                                                                                                                                                                        | How it was found                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| A shortcut's program and options are in `strShortcutExe` and `strShortcutLaunchOptions`                                                                                     | Read the answer of `SteamClient.Apps.RegisterForAppDetails` for the test shortcut                        |
| Steam saves the console, including debug lines, to `logs/webhelper_js.txt`                                                                                                  | Printed a marker and searched the log folder                                                             |
| Decky prints the arguments of every backend call to the console                                                                                                             | `frontend/src/wsrouter.ts`. With a marker as the API key, the key was in none of Steam's or Decky's logs |
| Steam's text field ignores `bIsPassword` but passes `type` to the input                                                                                                     | Inspected the rendered input, then read the component's source                                           |
| Steam also lists the shortcuts of the player's other devices while those are online. Each game has its devices in `per_client_data`, where `clientid` is `"0"` for this one | Read the library of a Mac while a Steam Deck was on, which had 76 of the 77 shortcuts                    |
| Steam's own password field has an eye button in `inlineControls`, and the Options button does the same                                                                      | Read the component that uses `#Login_ShowPassword`                                                       |
| Decky's own Python has no `shlex`, but has `certifi`, `ssl`, `urllib`, `zipfile` and `hashlib`                                                                              | Listed the modules inside Decky 4.0.1-pre1 for Linux                                                     |

## Steam's achievements page

Steam's full achievements page (`/library/app/<id>/achievements/my/individual`) supports several sets in one game, which it uses for DLC. RA's subsets fit it exactly, so the plugin fills that page instead of imitating it. This is in `src/steam/achievementsPage.tsx`.

The page reads from a TanStack Query cache, found with `findVar` as the object with `getQueryCache` and `setQueryData`. The plugin writes these entries just before it opens the page:

| Key                                                | Content                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| `["achievements", appId, "schema_v2"]`             | The sets (`groups`) and their achievements. Group 0 is the "Base Game" |
| `["achievements", appId, "globalpercentages"]`     | Percentage of players by achievement                                   |
| `["achievements", appId, "user_achievements", id]` | What the Steam user with this id unlocked, and when                    |
| `["FriendsGameplayInfo", ownId, appId, true]`      | Friends who play this app, for "Compare to friends..."                 |
| `["PlayerLinkDetails", id]`                        | Name and avatar of one player                                          |

- The shapes come from reading the functions that fill these entries in Steam's own script.
- The entries are dated 14 days ahead. Otherwise Steam would find them old and replace them with Valve's empty answer. The query library sets a timer for that date, and timers longer than 24 days fire at once.
- Steam puts its own address before each icon in `BuildCachedAchievementIconURL`. The plugin patches it to leave full addresses alone.
- Steam's page passes its own options for each entry it shows: ask Valve, save the answer on disk, forget it after five minutes. Defaults set with `setQueryDefaults` lose to them, so `hold` replaces `setOptions` on each of our entries. They then stay in memory until the plugin unloads, are not saved on disk, and Valve is not asked. All are written again each time the page opens.
- Everyone the user follows is offered. Steam asks for an entry once a player is picked, and `hold` makes it ask the plugin's backend. If RA does not answer, the page shows no progress for that player, and Steam's three retries are turned off to save requests. Picking the player again asks again.
- Steam's own list has every friend who owns or ever played the game. RA has no such list, so the line above it says "players you follow" instead of "friends play this game". A style replaces the text.
- Steam keeps one percentage for each achievement. The plugin writes it again for the player whose page is open, as it depends on which achievements they unlocked in hardcore mode.
- Followed RA players have no Steam account, so each gets an account number from the end of the range (from `0xffff0000`). Steam only uses it as a key: everything it asks about that number is already in the cache. The user's real friends are not touched, as the list of friends who play is kept by app.
- Steam builds an avatar's address from a hash. The plugin gives it the hash of Steam's default avatar followed by `#` and the player's number, and a style shows RA's picture for that address. What follows the `#` is not sent to Valve.
- In Big Picture mode Steam always compares with its own signed-in user, whatever `your_info` says, and that user's `PlayerLinkDetails` are shown in all of Steam. A style on this page therefore covers the user's Steam name and picture with those from RA. It finds them as the avatars that are not marked as a followed player's.
- All players' pages use the same icons. The icon's address therefore lists, after a `#`, who unlocked it in hardcore mode, and the style marks those of the player whose page is open.
- The icon of a locked achievement that can be missed ends in `#emu-ra-missable`, which the style looks for in the same way.
- The words "Hardcore" and "Missable" are placed by the structure of a list row, which starts at `data-tableindex`. If Steam changes it, only the golden frame remains.
- The style comes from a global component that follows the address. Do not use Decky's `addPatch` for this page: its route is drawn by a function, which Decky 4.0.1-pre1 cannot patch, and the page then fails for every game.
- Friends have no playtime here. With one, Steam also claims how long they played in the last two weeks, which RA does not tell.
- Compared with the page of a Steam game and a real friend, side by side: the same layout except for the hardcore marks and the missing playtime.

## Last played and play time

Steam draws "Last Played" and "Play Time" next to the Play button when the page's details (`appDetailsStore.GetAppData(appId).details`) have `nPlaytimeForever`, in minutes, and `rtLastTimePlayed`. For a non-Steam game the first is 0. `src/steam/playBar.ts` puts a copy of the details with both values there.

- Steam replaces the details whenever something about the app changes, so the plugin registers for changes and fills them in again.
- Steam's store gives out copies of what it is given, so the plugin recognises its own details by their values, not by identity.
- Until Steam has sent the details there are none. Do not write any then: the page needs the rest of them and fails.
- The library's own entry (`appStore`) also has a play time, which Steam uses to sort games and to group them. The plugin leaves it alone.
- `API_GetGameInfoAndUserProgress` gives the time, but not the date. The date comes from `API_GetUserRecentlyPlayedGames`, which has the last 50 games. For older ones the date of the latest unlock is used.
- RA counts only time played with an emulator that is signed in to it. Time in a subset that has its own version of the game is not included.

## Launch screen

Steam has a launch screen on the page of every game, but it never appears for a non-Steam game. Launches are kept in a store under the long id of the game (`GetGameID()`), and the screen looks for the app id. The two are only the same for Steam games. `src/steam/launchScreen.tsx` adds the launch under the app id as well.

- The store is found with `findVar` as the object with `GetActiveLaunches`, `AddActiveLaunch`, and `RemoveActiveLaunch`.
- `RegisterForGameActionStart` gives the number of the action, the long id, and `LaunchApp`. `RegisterForGameActionEnd` gives only the number.
- The screen needs a list of launch options. For a non-Steam game Steam has an empty one, which is enough.
- The screen is a function component inside Steam's code, so it cannot be patched. A style makes the logo larger. It starts at the only element that sets `--controls-overview-height` and goes on by structure.
- The style stays until the next launch, as the screen still fades out when the launch has ended.
- On a Mac, the screen of a shortcut that opens Calculator was there for 1.8 seconds. The logo kept its size the whole time. With the switch off, nothing appeared.

## Covers

Upright covers and the wide cover of the latest game on the home screen are two class components. They are found by their methods `OnVerticalCapsuleLoad` and `OnLandscapeImageLoaded`, next to `GetAssetImage`. `src/steam/covers.tsx` patches `render` of both and adds the badge after the picture.

- What they draw is placed in a tile with `position: relative`, together with Steam's own icons, which stay on top of the badge.
- The glow behind a cover is the same picture component without either class around it, so it gets no badge.
- Steam does not give the launch options of games that only another device has, just the program. A shortcut whose program field also holds the ROM still works.
- A list from Decky's `Dropdown` opens in the main window and closes the menu for that time. The menu then comes back at its top. The badge's settings are therefore buttons.

## Screenshots

In Gaming Mode, Steam files the screenshots of a non-Steam game under what is left of its app id after cutting it, and then looks for them under the full game id. "Media" on the Your Stuff tab is therefore empty. This is a bug in Steam, open since 2022 as [steam-for-linux#9335](https://github.com/ValveSoftware/steam-for-linux/issues/9335). `src/steam/screenshots.tsx` looks under all of them.

- Until the end of 2026 the last 24 bits were left, as in that report. On a Steam Deck with client 1798075442 it is the last 30 bits, with the top 6 of them moved up by 2: screenshots of `0xD1AAE325` were under `0x44AAE325`, and older ones of other games still under the last 24 bits. None were under the full id. Version 0.0.9 found them on that Steam Deck. Steam's interface does not know the new form and takes it for an unknown kind of game.
- `screenshotIds` in `src/steam/shortcut.ts` gives the full id and both cut ones. A cut id that another shortcut or a Steam game in the library has too is not used.
- `SteamClient.Screenshots.GetAllAppsLocalScreenshotsRange` lists the screenshots of all games, with the id each is filed under in `strGameID`. `GetScreenshotsInTimeRange` takes an app id and is what Steam's own summary uses.
- Steam's Your Stuff tab is a function component that draws the sections in its `setSections`. The plugin draws it twice: once with only `screenshots` and an `overview` whose `gameid` is the one that has the newest screenshot, and once with the rest. "Manage my items" follows the same id.
- "Manage my items" also counts uploads. For an id that Steam's interface does not understand, it looks up key 0 in `screenshotStore` to name the game, finds nothing, and counts the uploads of every game: 703 instead of 3. The plugin puts the app id there.
- The screenshots themselves are not changed. Steam opens, exports, and deletes a file by the id it is filed under, so another id in its data would break that.
- `/media/item/screenshot/<strGameID>_<hHandle>` opens one, with the same type and id as `item` in the history's state.
- In Steam's summary a screenshot is 126 pixels tall, achievements beside it are centred, and a dot stands between different kinds of items. Measured with stand-ins in both.

## Highlight and focus

- Steam draws the highlight of the selected element in the closest layer around it, which is normally the one of the whole tab. In a row that scrolls to the side it followed up to 49 pixels late and was not cut off at the row's edge. `src/steam/highlight.ts` gives each row a layer of its own. The row needs `position: relative`, or the layer does not scroll with it.
- Decky's `FocusRing` is meant to be this layer, but finds another function in this version of Steam.
- A new tab slides in from half a screen to the right, and Steam already selects something in it. If that is as wide as the page, the browser scrolls the page to the side, where it stays. `scroll-margin-right: -50vw` on wide elements prevents it.

## Name in Decky

- Decky's menu shows the `name` in `plugin.json`. Settings, data, and logs are kept by the name of the folder instead (`plugin_directory` in Decky's `sandboxed_plugin.py`).
- Changing `name` breaks one update. Decky removes the old version, unpacks the new one, looks for it by the old name (`find_plugin_folder` in `browser.py`), and stops. After a restart of Decky it runs under the new name, still signed in, and later updates work. This was tried with 0.0.5 on Decky 4.0.1-pre1.

## Look of the tabs

Sizes and colours in `src/tabs/styles.ts` were measured on the page of a Steam game with `getComputedStyle`. Steam's own class names change between builds, so they are not used.

- An activity row holds seven achievements, then a tile with how many more there are. Steam's code calls this `maxshown:7`.
- Steam's own "Post-Game Summary" covers the last three days (`r4n` in its code) and leaves out non-Steam games. Its data is in `appSpotlightStore`, whose `BSimulateSummaryFakeAchievement(appId)` shows it for a Steam game without unlocking anything. Steam's also has clips and trading cards, which ours leaves out. Only the desktop version has a close button.
- Steam writes dates on a game's page in the player's language alone (`LocalizeRtime32ToShorterDate`), so a player in Indonesia who uses English sees "December 29". Its achievements page adds the country, and writes "16 Sept 2025".

## RetroAchievements

- A subset is a game of its own in the web API, titled `Game [Subset - Name]`, with the player's progress under its own id. The plugin finds them by title in the list it already has. A title may name two games, as in `Red Version | Blue Version [Subset - Name]`. In the Nintendo DS list this finds the game of all 52 subsets that have achievements. A subset with a different title would not be shown. RA's newer API (v2, `games/<id>?include=achievementSets`) links sets to games directly but gives no id for the progress call.
- RA has no call for "followed players who play this game". The plugin takes the game's most common achievement, asks for its latest 500 unlocks, and keeps the players the user follows. In games with many players, followed ones who played long ago are missed.
- "Played recently" comes from the unlocks that are loaded anyway, so it takes no request. Someone who played without unlocking anything is not in it. Asking RA for the last games of each player would find them, at one request per player. RA has no time for the last two weeks, which Steam shows, so the total time is shown.
- `API_GetGameInfoAndUserProgress` calls the mark of an achievement `Type`, with a capital, although RA's documentation writes `type`. It is `progression`, `win_condition`, `missable`, or null.
- `API_GetUserGameLeaderboards` answers 422 when the game or the player has no entries.
- RA limits this API but publishes no number and sends none in its answers. Its v2 API documents 60 requests a minute. The plugin sends at most 30 a minute, and stops for a minute, or for as long as RA says, after a 429 or a server error.
- Opening all four tabs of a game for the first time takes 9 requests for a game without subsets, leaderboards or followed players. Each subset adds one, each of up to five followed players who play the game adds one for every set, and leaderboards add one. Picking another player to compare with takes one for every set. The list of followed players is shared by all games, and so is the list of recently played ones, which is kept for a minute. A tab asks for nothing until it has been open for 0.4 seconds.
- Details are kept on disk: progress for a minute, community for an hour, followed players for six hours, usual times for a day. Signing out deletes them.
- The hash rules are written in Python, following RA's `rcheevos` (commit b40040b), so no compiled library has to be shipped.
  - Cartridges, in `hashing.py`, were compared with `rcheevos` on 10,016 generated files for all 40 systems. They differed only on files that are cut short, which the plugin calls damaged and `rcheevos` hashes together with leftover memory.
  - Discs, in `disc_hashing.py`, were compared on 360 invented discs for 12 systems, as `.iso`, `.cue`, `.gdi`, and `.chd` with every kind of compression. For a `.chd` the hash was compared with that of the disc it was made from, because `rcheevos` leaves reading those to the emulator. There was no difference.
  - The Wii rule was compared on 70 invented discs and packages, as `.iso`, `.wbfs`, `.gcz`, `.ciso`, and `.wad`. There was no difference.
  - One real disc was tried, the free Celeste Classic PSX 1.1. RA knows it, as `.cue` and as `.chd`.
  - `.cso`, `.ciso`, `.gcz`, `.wbfs`, `.wia`, and `.rvz` were only tried with files the tests make themselves from the formats' descriptions, not with files from the real tools.
- `rcheevos` reads the parts of a GameCube game's program, and the contents of a Wii disc, from the wrong place on the disc. RA's hashes are made with it, so the plugin does the same.
- RA hashes a Wii disc as it was sold, which is encrypted. A `.rvz` holds it decrypted, so the plugin would have to encrypt parts of it again, and Python has no AES of its own.
- `API_GetConsoleIDs` says which systems are active on RA. On 31 December 2026 the plugin knew all of them except "Standalone", which is for games that need no emulator.
- `chdman` uses FLAC for any data that it packs best, not only for music.
- A 1.8 GB `.chd` takes half a second on an M-series Mac. Only its list of blocks and the hashed files are read.
- The hash of a `.cue` or `.gdi` is kept until that file changes. Replacing only the `.bin` next to it is not noticed until **Clear** is used.
- Each kind of compression raises its own error for damaged data, and several are not an `OSError`. `DAMAGED` in `unpack.py` lists them. A new Python version may add one, as 3.14 did with Zstandard.
- Launch commands are split the way `shlex` does it. The tests compare the two on generated commands.
- Folder names come from the ROM folders of EmuDeck and ES-DE.
- The console icons are the ones in `API_GetConsoleIDs`, 32 pixels wide, from `static.retroachievements.org`. RA has none for the Switch, PlayStation Vita, and Xbox 360. The plugin gives those numbers below zero.
- RA answers 403 to Python's default user agent and 401 to a wrong key. It asks unofficial clients to send a unique, descriptive user agent, so the plugin sends its name and version.
- RA asks for `API_GetGameList` answers to be cached for long, so each system's list is kept for a week. If RA cannot be reached, an older list is used.
- A scan takes one request for each system without a saved list, however many games there are.

## Updates

- Decky only updates plugins from its store. Its installer, `utilities/install_plugin`, takes any address, but is not part of `@decky/api`. `src/updates.ts` calls it the way Decky's own interface does.
- Decky removes the old version before it checks the hash of the new one. A wrong hash would leave the player without the plugin, so `updates.py` refuses a release that does not look right.
- To try an update, set an older version in the `package.json` of the installed plugin and restart Decky.

## Choices that are easy to undo by accident

- Saved details, scans, and hashes carry the plugin's version, and another version does not use them. A new interface could otherwise crash on data of an older shape.
- "Sign Out" is the last button in the menu, because a controller starts at the first one.
- The panel's slot is always there for a non-Steam game, even when the panel shows nothing. Steam's content would otherwise be mounted again when the panel appears.
- The slot's key has the tab's name in it. Without it, a crash in one tab could carry over to another.
- After a crash the panel stays off until the plugin reloads. Retrying on each visit would log a React error each time.
- On removal the open page is re-rendered, so the panel goes at once. If the patch itself cannot be undone, it still adds nothing.

## What a Steam update is likely to break

| Change                                                                  | Result                                                                   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `RegisterSection` is renamed, or the class becomes a function component | Warning at load, no panel                                                |
| Section names change, or the page stops using the class                 | Warning 10 seconds after a non-Steam game page opens, no panel           |
| `overview` moves or loses `BIsShortcut`                                 | Warning on the first game page, no panel                                 |
| The achievements cache cannot be found                                  | Warning at load, no "View All Achievements" button                       |
| The cache's keys or shapes change                                       | Steam's achievements page is empty or fails. The tabs are fine           |
| Only the keys for friends change                                        | No players to compare with. The rest of the page is fine                 |
| The page's details move or change                                       | One warning, no "Last Played" and "Play Time"                            |
| The store of launches or the launch screen changes                      | Warning at load, or no launch screen, or a logo of Steam's own size      |
| The cover classes change                                                | Warning at load, no console badges                                       |
| The Your Stuff tab no longer has `setSections`                          | "Media" is empty again                                                   |
| The highlight layer cannot be found                                     | Warning at load, the highlight lags behind in rows                       |
| The history object moves                                                | The second warning above and the hardcore marks on Steam's page are lost |

## Known limits

- Another plugin that fills Game Info for non-Steam games is hidden by this one when the game is matched.
- "Media" shows one id at a time, the one with the newest screenshot. Older ones under the other cut id are missing there, and so are clips, recordings, and anything else under the full id. Steam's media library still has them.
- Screenshots filed under a cut id may fail to upload to Steam. The report above says they do for the last 24 bits.
- Enabling the plugin while a game page is open shows the panel only after the page renders again, for example on the next visit.
- `@decky/ui`'s `unpatch` throws if another plugin replaced the same `render` without using Decky's patch functions.
- With focus inside a tab's content on a freshly opened page, the first press of the next-tab key does nothing visible. Steam does the same without this plugin.

## Not tested

- Uploading a screenshot that is filed under a cut id.
- The launch screen and the console badge on a Steam Deck.
- Every part of the plugin on a Steam Deck. It runs there, but the details were checked on a Mac, with key events for a controller.
- The game page inside the in-game overlay, and Steam's desktop mode.

## Decky on a Mac

Run Decky with `LIVE_RELOAD=0`. Otherwise the first plugin install or update can hang it. Decky keeps its file watcher off on macOS, but `_install` in `backend/decky_loader/browser.py` turns it on again. The watcher then reloads the plugin in a loop, Decky stops answering, and the plugin disappears from Steam. Decky's own Example Plugin fails the same way. This was seen with Decky 4.0.1-pre1, and not checked on Linux.

While the Mac is locked, Steam's screensaver covers the page and takes all key input.
