#!/bin/sh
# Builds out/<name>.zip in the layout Decky installs from.
# The folder's name is not the plugin's: Decky keeps the settings in a folder with the same name, so it has to stay.
# updates.py expects the zip under this name.
set -eu
cd "$(dirname "$0")/.."
name=Emu-RetroAchievements
pnpm run build
rm -rf out
mkdir -p "out/$name"
cp -R dist main.py py_modules plugin.json package.json LICENSE LICENSE.third-party README.md "out/$name/"
# dist/index.js contains this library, whose license has to come with it.
cp node_modules/@decky/api/LICENSE "out/$name/LICENSE.decky-api"
find "out/$name" -name __pycache__ -prune -exec rm -r {} +
(cd out && zip -qr "$name.zip" "$name")
echo "out/$name.zip"
