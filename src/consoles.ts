// The console of each emulated game: its names, its colours, and RetroAchievements' icon for it.
import { useEffect, useState } from "react";
import { consoleOf } from "./backend";
import { reportProblem } from "./log";
import { getLaunchCommand } from "./steam/shortcut";

export interface Console {
  long: string;
  short: string;
  /** Null if RetroAchievements has none. */
  icon: string | null;
  bright: string;
  dark: string;
}

const ICONS = "https://static.retroachievements.org/assets/images/system";

/** By RetroAchievements' number, or below zero for those it does not have: names, icon, bright and dark colour. */
const CONSOLES: Record<number, [long: string, short: string, icon: string, bright: string, dark: string]> = {
  1: ["Mega Drive", "MD", "md", "#e23b3b", "#1d1f26"],
  2: ["Nintendo 64", "N64", "n64", "#2fae5b", "#123c8c"],
  3: ["SNES", "SNES", "snes", "#9a86e8", "#3d2f7d"],
  4: ["Game Boy", "GB", "gb", "#a6c93a", "#3d5a12"],
  5: ["Game Boy Advance", "GBA", "gba", "#7a5cff", "#2c1a86"],
  6: ["Game Boy Color", "GBC", "gbc", "#c04bd6", "#4c1470"],
  7: ["NES", "NES", "nes", "#ff4b4b", "#7d0f18"],
  8: ["PC Engine", "PCE", "pce", "#ff8a3d", "#7a2c0c"],
  9: ["Sega CD", "SCD", "scd", "#4a86ff", "#14244f"],
  10: ["32X", "32X", "32x", "#ffb52e", "#7a2410"],
  11: ["Master System", "SMS", "sms", "#ff4d5e", "#5e0f1d"],
  12: ["PlayStation", "PS1", "ps1", "#9aa7b8", "#434e60"],
  13: ["Atari Lynx", "Lynx", "lynx", "#ffa531", "#6e3108"],
  14: ["Neo Geo Pocket", "NGP", "ngp", "#38b6d8", "#0e4157"],
  15: ["Game Gear", "GG", "gg", "#3fa7ff", "#123a78"],
  16: ["GameCube", "GC", "gc", "#8a6bff", "#3a1f9c"],
  17: ["Atari Jaguar", "Jaguar", "jag", "#ff4a36", "#570d0a"],
  18: ["Nintendo DS", "DS", "ds", "#8fb4d6", "#33506e"],
  19: ["Wii", "Wii", "wii", "#5fd0f5", "#1a6c92"],
  20: ["Wii U", "Wii U", "wiiu", "#22b5e6", "#0a4d73"],
  21: ["PlayStation 2", "PS2", "ps2", "#2f6bff", "#0a1a5c"],
  22: ["Xbox", "Xbox", "xbox", "#6fcf2f", "#1c4d10"],
  23: ["Odyssey 2", "MO2", "mo2", "#f0b13c", "#6b3a0c"],
  24: ["Pokémon Mini", "Mini", "mini", "#ffd23f", "#8a5a08"],
  25: ["Atari 2600", "2600", "2600", "#e8803a", "#5c260c"],
  26: ["DOS", "DOS", "dos", "#6fb4c9", "#1d4757"],
  27: ["Arcade", "Arcade", "arc", "#ff3fa4", "#5a0f5c"],
  28: ["Virtual Boy", "VB", "vb", "#ff2d3d", "#4a0710"],
  29: ["MSX", "MSX", "msx", "#4f8dff", "#142f72"],
  30: ["Commodore 64", "C64", "c64", "#8f86e0", "#3a3387"],
  31: ["ZX81", "ZX81", "zx81", "#ff5a5a", "#26282e"],
  32: ["Oric", "Oric", "oric", "#ff6a4a", "#2b2f3a"],
  33: ["SG-1000", "SG1K", "sg1k", "#4aa3ff", "#17427c"],
  34: ["VIC-20", "VIC-20", "vic-20", "#d9b98a", "#6b4a26"],
  35: ["Amiga", "Amiga", "amiga", "#ff6b57", "#5a1d3a"],
  36: ["Atari ST", "ST", "ast", "#9fb0a6", "#3f4f49"],
  37: ["Amstrad CPC", "CPC", "cpc", "#4fc46a", "#1b4a3a"],
  38: ["Apple II", "Apple II", "a2", "#7ccf5a", "#2c5a24"],
  39: ["Saturn", "Saturn", "sat", "#5a8cff", "#1b2560"],
  40: ["Dreamcast", "DC", "dc", "#ff8a2b", "#8a3606"],
  41: ["PSP", "PSP", "psp", "#38c6ff", "#0b3a66"],
  42: ["Philips CD-i", "CD-i", "cd-i", "#5aa0d8", "#1c3a5c"],
  43: ["3DO", "3DO", "3do", "#ffc233", "#7d3410"],
  44: ["ColecoVision", "CV", "cv", "#6aa5ff", "#24306b"],
  45: ["Intellivision", "INTV", "intv", "#e0a94a", "#62370f"],
  46: ["Vectrex", "Vectrex", "vect", "#7fe0ff", "#1a3547"],
  47: ["PC-8800", "PC-88", "8088", "#e77f9b", "#5a1f3a"],
  48: ["PC-9800", "PC-98", "9800", "#c7b58a", "#5c4d2a"],
  49: ["PC-FX", "PC-FX", "pc-fx", "#c5a5ff", "#4a2f78"],
  50: ["Atari 5200", "5200", "5200", "#6ab0ff", "#1f3f73"],
  51: ["Atari 7800", "7800", "7800", "#ff7a4a", "#57200f"],
  52: ["Sharp X68000", "X68K", "x68k", "#8a96a8", "#2a303c"],
  53: ["WonderSwan", "WS", "ws", "#4fd1b5", "#125048"],
  55: ["Super Cassette", "SCV", "escv", "#ff8f5a", "#6b2a12"],
  56: ["Neo Geo CD", "NGCD", "ngcd", "#ffcf3a", "#6b4a08"],
  57: ["Channel F", "Ch. F", "chf", "#f2c14a", "#6a430d"],
  58: ["FM Towns", "Towns", "fm-towns", "#9aa4ff", "#343a7c"],
  59: ["ZX Spectrum", "ZX", "zxs", "#ff4fd0", "#20242e"],
  60: ["Game & Watch", "G&W", "g&w", "#d8c25a", "#5e4d14"],
  62: ["Nintendo 3DS", "3DS", "3ds", "#ff5560", "#74101c"],
  63: ["Supervision", "SV", "wsv", "#a9b86a", "#444d1f"],
  64: ["Sharp X1", "X1", "x1", "#ff6a7d", "#5a1826"],
  65: ["TIC-80", "TIC-80", "tic-80", "#59d6c4", "#26305e"],
  66: ["Thomson TO8", "TO8", "to8", "#7aa8e0", "#273f66"],
  69: ["Mega Duck", "Duck", "duck", "#ffd84a", "#7a5a0c"],
  71: ["Arduboy", "Arduboy", "ard", "#5ad1d8", "#17474e"],
  72: ["WASM-4", "WASM-4", "wasm4", "#86c06c", "#1f4a3a"],
  73: ["Arcadia 2001", "2001", "a2001", "#e59a4a", "#5e3010"],
  74: ["VC 4000", "VC4000", "vc4000", "#d88a5a", "#55291a"],
  75: ["Elektor", "Elektor", "elek", "#7fb0c9", "#274454"],
  76: ["PC Engine CD", "PCE CD", "pccd", "#ffa04a", "#6e2f14"],
  77: ["Atari Jaguar CD", "JCD", "jcd", "#ff5a3a", "#4a0f14"],
  78: ["Nintendo DSi", "DSi", "dsi", "#7ec8ea", "#24526e"],
  80: ["Uzebox", "Uzebox", "uze", "#b5d84a", "#465a12"],
  81: ["Famicom Disk", "FDS", "fds", "#ff5a4a", "#7a4a0c"],
  82: ["PlayStation 3", "PS3", "ps3", "#8b95a5", "#1f242d"],
  [-1]: ["Switch", "Switch", "", "#ff3b4a", "#8c0a18"],
  [-2]: ["PS Vita", "Vita", "", "#3f8cff", "#0c2f73"],
  [-3]: ["Xbox 360", "360", "", "#8fd13f", "#3a5c14"],
};

export const PLAYSTATION_2 = 21;

export function describeConsole(id: number): Console | null {
  const found = CONSOLES[id];
  if (!found) return null;
  const [long, short, icon, bright, dark] = found;
  return {
    long,
    short,
    icon: icon ? `${ICONS}/${encodeURIComponent(icon)}.png` : null,
    bright,
    dark,
  };
}

const known = new Map<number, number | null>();
const asked = new Map<number, Promise<number | null>>();
let reported = false;

function reportOnce(error: unknown) {
  if (reported) return;
  reported = true;
  reportProblem("Could not find out a game's console.", error);
}

function ask(appId: number): Promise<number | null> {
  const asking = getLaunchCommand(appId)
    .then(consoleOf)
    .then((id) => {
      known.set(appId, id);
      return id;
    })
    .finally(() => asked.delete(appId));
  asked.set(appId, asking);
  return asking;
}

/** Null until it is known, and for games that are not emulated. It is asked for once, as there can be many covers. */
export function useConsole(appId: number): Console | null {
  const [id, setId] = useState(() => known.get(appId) ?? null);

  useEffect(() => {
    if (known.has(appId)) return;
    let isShown = true;
    (asked.get(appId) ?? ask(appId)).then((found) => isShown && setId(found), reportOnce);
    return () => {
      isShown = false;
    };
  }, [appId]);

  return id === null ? null : describeConsole(id);
}
