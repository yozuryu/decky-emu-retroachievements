# Security

## Report a problem

Use [private vulnerability reporting](https://github.com/yozuryu/decky-emu-retroachievements/security/advisories/new) on GitHub. Do not open a public issue. Only the latest release gets fixes.

## Your API key

- The plugin saves the key in `account.json`, in its folder under Decky's `settings`. Only your user can read the file. The key is not encrypted, so other Decky plugins and programs that run as your user can read it too.
- The plugin sends the key only to `https://retroachievements.org`. That site's API takes the key as part of the address.
- The plugin never writes the key to a log, and never sends it back to the interface after you sign in.
- If the key leaks, make a new one on retroachievements.org under Settings, then Applications.

## Your files

The plugin reads the ROMs that your non-Steam games launch. It never changes or uploads them. It asks RetroAchievements for lists of games by system, and for details of the games it recognises. It never sends the names or hashes of your files. Pictures, such as the console icons on covers, come from its servers too.

## Updates

When you open the plugin's menu, it asks GitHub for the latest release, at most once a day. GitHub sees your IP address and the plugin's name and version. If you choose to update, Decky downloads the zip from this repository and checks it against the SHA-256 that GitHub reports. Nothing is installed without asking you.
