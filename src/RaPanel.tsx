import { Focusable } from "@decky/ui";
import { useEffect, useState } from "react";
import { useAccountVersion } from "./account";
import { type GameStatus, identify } from "./backend";
import { reportProblem } from "./log";
import type { ShortcutGame } from "./steam/gamePage";
import { getLaunchCommand } from "./steam/shortcut";

type PanelStatus = GameStatus | { state: "checking" | "failed" };

// Steam's Focusable accepts `focusable`, but @decky/ui does not declare it.
const focusable = { focusable: true } as object;

export function RaPanel({ appId, name }: ShortcutGame) {
  const { title = name, text } = describe(useStatus(appId));
  return (
    <Focusable
      {...focusable}
      style={{ margin: "16px 0", padding: "16px 20px", borderRadius: 4, background: "rgba(255, 255, 255, 0.08)" }}
    >
      <div style={{ fontSize: 12, letterSpacing: 1, opacity: 0.6 }}>RetroAchievements</div>
      <div style={{ fontSize: 20, margin: "4px 0" }}>{title}</div>
      <div style={{ fontSize: 14, opacity: 0.8, overflowWrap: "anywhere" }}>{text}</div>
    </Focusable>
  );
}

function useStatus(appId: number): PanelStatus {
  const [status, setStatus] = useState<PanelStatus>({ state: "checking" });
  const accountVersion = useAccountVersion();

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new account needs a new answer
  useEffect(() => {
    let wanted = true;
    const show = (next: PanelStatus) => wanted && setStatus(next);
    show({ state: "checking" });
    getLaunchCommand(appId)
      .then(identify)
      .then(show, (error) => {
        reportProblem("Could not identify a game.", error);
        show({ state: "failed" });
      });
    return () => {
      wanted = false;
    };
  }, [appId, accountVersion]);

  return status;
}

function describe(status: PanelStatus): { title?: string; text: string } {
  switch (status.state) {
    case "checking":
      return { text: "Checking this game..." };
    case "matched": {
      const { title, system, achievements, points } = status.game;
      return { title, text: `${system} · ${achievements} achievements · ${points} points` };
    }
    case "no-set":
      return { title: status.game.title, text: `${status.game.system} · This game has no achievements yet.` };
    case "unknown-hash":
      return {
        text: `RetroAchievements does not know this version of the game. File: ${status.file} (${status.system}, hash ${status.hash})`,
      };
    case "unreadable":
      return { text: `${UNREADABLE[status.reason]} File: ${status.file}` };
    case "unavailable":
      return { text: UNAVAILABLE[status.reason] };
    case "signed-out":
      return { text: "Sign in to RetroAchievements in this plugin's Decky menu to see achievements." };
    case "not-a-rom":
      return { text: "This does not look like an emulated game." };
    case "failed":
      return { text: "Something went wrong. The details are in the plugin's log." };
  }
}

const UNREADABLE = {
  missing: "The game's file is missing.",
  unsupported: "This plugin cannot identify this kind of file yet.",
  damaged: "The game's file could not be read. It may be damaged.",
};

const UNAVAILABLE = {
  "key-rejected": "RetroAchievements no longer accepts your key. Sign in again in this plugin's Decky menu.",
  "no-answer": "RetroAchievements did not answer. Open this page again to retry.",
};
