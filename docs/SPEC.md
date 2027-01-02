# What the plugin does

When a player opens an emulated game in Steam's Gaming Mode, the game page shows real RetroAchievements (RA) data where it would otherwise be empty. An emulated game is a non-Steam shortcut that launches a ROM.

Decky's menu calls the plugin Emu RetroAchievements. Its folder and zip are named `Emu-RetroAchievements`, and its public name is Decky Emu RetroAchievements.

## Scope

RA is the only source. The hero image, logo, and cover in the page's header are left to artwork plugins such as SteamGridDB.

Not done yet:

- Some kinds of files, listed under [Files it cannot identify](#files-it-cannot-identify)
- Choosing the RA game by hand when the plugin does not find it

## Identify the game

- The player signs in with an RA username and web API key in the plugin's Decky menu. The key is hidden while it is typed, unless the player asks to see it. A saved key can never be shown.
- The plugin finds the ROM in the shortcut's launch command and hashes it by RA's rules.
- A cartridge game can be inside a zip or 7z. The largest ROM in it counts.
- A disc is recognised by what is on it, whatever its folder is called. An `.m3u` stands for its first disc.
- An arcade game goes by its file name, as RA does it, and has to be in a folder such as `arcade`, `mame`, or `fbneo`.
- It looks the hash up in RA's list of games for that system.

### States

Every game ends in exactly one state, and the interface always says which:

| State        | Meaning                                                               |
| ------------ | --------------------------------------------------------------------- |
| matched      | The hash belongs to an RA game with achievements                      |
| no-set       | RA knows the game, but it has no achievements                         |
| unknown-hash | RA does not know this version of the file                             |
| unreadable   | The file is missing, damaged, or of a kind the plugin cannot identify |
| not-a-rom    | The shortcut does not appear to launch a ROM                          |
| elsewhere    | Only another device of the player has the game                        |
| signed-out   | No RA account is configured                                           |
| unavailable  | RA did not answer and there is no saved list, or RA refused the key   |

### Files it cannot identify

- PlayStation games as `.pbp`, and discs as `.ccd`, `.mds`, `.cdi`, or `.zso`
- Discs inside a zip or 7z
- Wii games as `.rvz` or `.wia`, and those split into `.wbfs` and `.wbf1` files when the second one is needed
- 7z files made with PPMd, a filter, or a password
- `.chd` files from before 2012, and Jaguar CD games as `.chd`, which lacks what RA's rule needs
- Systems RA has no achievements for, such as the Wii U, 3DS, and Switch

## Menu

- "Scan Games" checks every non-Steam game on this device and groups the results, which fill in as it goes. The scan goes on when the menu closes, stops at once when asked, and ends early if RA does not answer.
- A notification says when a scan is done, or why it ended early. There is none if the player stopped it.
- If the scan has to wait to stay within the limit on requests, the menu says so.
- Each group opens on a page of its own, as a library can have hundreds of games.
- "Missable achievements" and "Story progress" turn those marks on game pages off. They have a switch because RA has them but Steam does not.
- "Launch screen" and "Console badge" turn off what the plugin adds [outside of game pages](#library). They work without an account. The badge's style, position, and name step to the next choice with each press, and an example above them shows the result.
- Every switch is on at first. Neither "Sign Out" nor "Clear" changes the settings.
- The menu shows how much is saved and can clear it.
- The menu shows the plugin's version, also to a player who is not signed in. When it opens, it looks for a newer release on GitHub, at most once a day. "Check for Updates" looks right away.
- If there is a newer version, it appears below the current one and "Check for Updates" turns into "Update". A newer version found as the menu opens also gets an "Update" button at the top. Neither can be used during a scan. Decky asks the player, then installs it.

## Game page

- **Activity** shows unlocks by day, by the player and by up to five followed players who have the game's most common achievement. A day's unlocks are one row that scrolls to the side. After seven, the row ends with how many more there are. Each one opens the achievements page of the player who has it.
- At the top, "Post-Game Summary" shows the achievements and screenshots of the last three days, newest first, as Steam does for its own games. Without any, it is not there. A screenshot opens in Steam's own viewer.
- Above the feed, "Friends" shows the followed players who have that achievement. Those among the five who unlocked something in the last two weeks have "played recently", with their total time in the game and the day of their last unlock. The others are shown as pictures. Both open the player's RA profile.
- **Your Stuff** shows progress and achievements, with one card for each set. "View All Achievements" opens Steam's own achievements page, filled with RA's sets.
- Steam's "Media" section on the same tab shows the screenshots taken in Gaming Mode, which Steam itself does not find for a non-Steam game. This goes for every non-Steam game, emulated or not.
- On the achievements page, "Show Global Stats" shows RA's percentages, and "Compare to friends..." offers everyone the player follows. The player appears with their RA name and picture.
- **Community** shows the latest masters, high scores, leaderboards with the player's own entry, and comments.
- **Game Info** replaces Steam's "detailed information is unavailable" once RA's data is there.
- Next to the Play button, Steam's own "Last Played" and "Play Time" show what RA recorded. A later date or a longer time that Steam already knows wins. The library's sorting does not change.

### Hardcore mode

- An achievement unlocked in hardcore mode has a golden frame and the word "Hardcore", also on Steam's achievements page.
- It shows the percentage of players who unlocked it in hardcore mode. Every other achievement shows the percentage for any mode.

### Missable achievements and the story

- RA's set makers mark achievements that can be missed, and those needed to beat the game. Not every set has these marks.
- A missable achievement that is still locked has the word "Missable", also on Steam's achievements page. On Your Stuff, they have a row of their own above the other locked ones.
- Under the progress bar, Your Stuff shows how many of the achievements for beating the game are done, and how many missable ones are left.
- The player can turn off each of the two in the menu. Missable achievements are then in the row with the other locked ones.

### Missing or old data

- Every tab shows that it is loading. If there turns out to be nothing to show, only the Activity tab explains why. The other tabs stay as Steam made them.
- The last known data is shown first, then refreshed. If RA does not answer, the Activity tab says that the data may be old.

## Library

### Launch screen

- Starting a non-Steam game shows the same screen as starting a Steam game: its artwork opens up with the logo in the middle. This goes for every non-Steam game, emulated or not.
- The logo, or the name if there is none, is larger than on Steam's own. Steam games keep theirs.

### Console badge

- The covers of emulated games show their console, in the library and on the home screen.
- There are three styles. "Fold" is a turned-down corner in the console's colours, "Spine" is a strip with the console's name, and "Plain" is only the icon. A fold and an icon go in any corner, and a spine on any side.
- A spine has the console's long or short name, such as "PlayStation 2" or "PS2".
- The bottom left is first, as most titles are at the top and Steam puts an icon at the bottom right of the selected cover.
- The console comes from the launch command alone: the folder of the ROM, then its extension. The ROM is not read and RA is not asked. This includes consoles without achievements, such as the Switch.
- If the command does not say it, there is no badge. An `.iso` outside of a console's folder is an example. The same goes for most games that only another device has, as Steam does not give their launch options.
- The icons come from RA. Without one, or without a connection, the short name takes its place.

## Rules that every change must keep

- The page, the cover, and the launch screen of a normal Steam game never change.
- If Steam changes or a panel crashes, the player sees Steam's normal page, and the log gets one warning.
- Unloading the plugin removes everything it added, without a restart of Steam.
- Everything can be reached with a controller, and focus never gets lost or stuck.
- Only the Python backend sends requests to RA. Do not use Decky's `fetchNoCors` for them: Decky logs the full address, which holds the API key.
- The API key is never logged and never goes back to the interface. Decky prints the arguments of backend calls to the console, and Steam saves the console to a file. The key is therefore sent as an object, which prints as `[object Object]`.
- RA is never asked on a timer.
