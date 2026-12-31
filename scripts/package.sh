#!/bin/sh
# Builds out/<name>.zip in the layout Decky installs from.
set -eu
cd "$(dirname "$0")/.."
name=$(node -p 'JSON.parse(fs.readFileSync("package.json", "utf8")).name')
pnpm run build
rm -rf out
mkdir -p "out/$name"
cp -R dist main.py plugin.json package.json LICENSE README.md "out/$name/"
(cd out && zip -qr "$name.zip" "$name")
echo "out/$name.zip"
