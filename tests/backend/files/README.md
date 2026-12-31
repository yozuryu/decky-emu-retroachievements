# Test files

Made from the invented data in `fake_discs.py`. None of it is from a real game.

- `dvd*.chd`, `cd*.chd`: `psp_for_chd()`, packed by MAME's `chdman` 0.289 with `createdvd` or `createcd`. `-zstd` used `-c zstd` or `-c cdzs`, `-plain` used `-c none`, and `cd.chd` used `-c cdzl,cdfl`.
- `tracks.chd`: `music(10)`, then the start of `pc_engine_cd()` after two seconds of silence, packed with `chdman createcd`.
- `*.7z`: a text file, a 16 KiB NES ROM, an empty file, and an empty folder, packed by 7-Zip with the method in the file's name.
