import { type ReactNode, useEffect } from "react";
import { useDetails, useGameStatus } from "./gameData";
import type { PlayBar } from "./steam/playBar";

/** Goes around the content of each tab, as only the open one is there, and fills in the bar above the tabs. */
export function PlayTime({ appId, bar, children }: { appId: number; bar: PlayBar; children: ReactNode }) {
  const { data } = useDetails("progress", appId, useGameStatus(appId));
  const time = data?.playtime ?? 0;
  const last = data?.lastPlayed ?? 0;
  useEffect(() => bar.show(appId, time ? { time, last } : null), [bar, appId, time, last]);
  return children;
}
