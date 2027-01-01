#!/bin/sh
# Prints the release notes for a version tag, such as v0.0.8.
# They list the commits since the version before it, except those that leave the plugin's own code alone.
set -eu
cd "$(dirname "$0")/.."
tag=$1
previous=$(git describe --tags --abbrev=0 "$tag^")
changes=$(git log --reverse --no-merges --format='- %s' "$previous..$tag" -- src py_modules main.py plugin.json)
if [ -n "$changes" ]; then
  printf "## What's Changed\n\n%s\n\n" "$changes"
fi
echo "**Full Changelog**: https://github.com/yozuryu/decky-emu-retroachievements/compare/$previous...$tag"
