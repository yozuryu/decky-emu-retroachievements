#!/bin/sh
# Builds out/<name>.zip in the layout Decky installs from.
# When installing from a URL, Decky finds the installed copy by the name of the zip,
# so it has to match the name in plugin.json. A space would not match.
set -eu
cd "$(dirname "$0")/.."
name=$(node -p 'JSON.parse(fs.readFileSync("plugin.json", "utf8")).name')
pnpm run build
rm -rf out
mkdir -p "out/$name"
cp -R dist main.py py_modules plugin.json package.json LICENSE LICENSE.third-party README.md "out/$name/"
# dist/index.js contains this library, whose license has to come with it.
cp node_modules/@decky/api/LICENSE "out/$name/LICENSE.decky-api"
find "out/$name" -name __pycache__ -prune -exec rm -r {} +
(cd out && zip -qr "$name.zip" "$name")
echo "out/$name.zip"
