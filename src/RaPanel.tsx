import { Focusable } from "@decky/ui";
import type { ShortcutGame } from "./steam/gamePage";

// Steam's Focusable accepts `focusable`, but @decky/ui does not declare it.
const focusable = { focusable: true } as object;

export function RaPanel({ appId, name }: ShortcutGame) {
  return (
    <Focusable
      {...focusable}
      style={{ margin: "16px 0", padding: "16px 20px", borderRadius: 4, background: "rgba(255, 255, 255, 0.08)" }}
    >
      <div style={{ fontSize: 12, letterSpacing: 1, opacity: 0.6 }}>Emu RetroAchievements</div>
      <div style={{ fontSize: 20, margin: "4px 0" }}>{name}</div>
      <div style={{ fontSize: 14, opacity: 0.8 }}>App id {appId}</div>
    </Focusable>
  );
}
