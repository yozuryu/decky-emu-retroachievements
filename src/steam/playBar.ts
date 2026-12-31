// Fills in Steam's own "Last Played" and "Play Time", next to the Play button. docs/NOTES.md records how this was found.
import type { ReportProblem } from "./gamePage";

/** Both in seconds; `last` since 1970. */
export interface Played {
  time: number;
  last: number;
}

/** What Steam knows about the app whose page is open. The library's own entry, used for sorting, is a different one. */
interface AppDetails {
  nPlaytimeForever: number; // in minutes
  rtLastTimePlayed: number;
}

interface DetailsStore {
  GetAppData(appId: number): { details?: AppDetails | null };
  RegisterForAppData(appId: number, onChange: (details?: AppDetails | null) => void): { unregister(): void };
}

export interface PlayBar {
  /** Null if there is nothing to show. */
  show(appId: number, played: Played | null): void;
  disconnect(): void;
}

type Times = Pick<AppDetails, "nPlaytimeForever" | "rtLastTimePlayed">;

const isSame = (details: Times, times: Times | undefined) =>
  details.nPlaytimeForever === times?.nPlaytimeForever && details.rtLastTimePlayed === times.rtLastTimePlayed;

export function connectPlayBar(report: ReportProblem): PlayBar {
  const store = () => appDetailsStore as unknown as DetailsStore;
  let shown: { appId: number; played: Played; unregister?: () => void; steams?: Times; ours?: Times } | null = null;
  let failed = false;

  function hide() {
    if (!shown) return;
    const { appId, unregister, steams, ours } = shown;
    shown = null;
    unregister?.();
    const app = store().GetAppData(appId);
    if (app.details && isSame(app.details, ours)) app.details = { ...app.details, ...steams };
  }

  function fill() {
    if (!shown) return;
    const { appId, played, ours } = shown;
    const app = store().GetAppData(appId);
    // Steam's store gives out copies, so our details are recognised by their values.
    if (!app.details || isSame(app.details, ours)) return;
    const { nPlaytimeForever, rtLastTimePlayed } = app.details;
    if (typeof nPlaytimeForever !== "number") throw new Error("Unexpected app details");
    shown.steams = { nPlaytimeForever, rtLastTimePlayed };
    // Steam, or another plugin, may know of time played without RetroAchievements.
    shown.ours = {
      nPlaytimeForever: Math.max(nPlaytimeForever, Math.round(played.time / 60)),
      rtLastTimePlayed: Math.max(rtLastTimePlayed || 0, played.last),
    };
    app.details = { ...app.details, ...shown.ours };
  }

  function attempt(action: () => void) {
    if (failed) return;
    try {
      action();
    } catch (error) {
      failed = true;
      report("Could not show the play time.", error);
    }
  }

  return {
    show(appId, played) {
      attempt(() => {
        const isShown = shown?.appId === appId && shown.played.time === played?.time;
        if (isShown && shown?.played.last === played?.last) return; // another tab of the same page
        hide();
        if (!played) return;
        shown = { appId, played };
        // Steam replaces the details whenever something about the app changes, and then calls this.
        shown.unregister = store().RegisterForAppData(appId, () => attempt(fill)).unregister;
      });
    },
    disconnect: () => attempt(hide),
  };
}
