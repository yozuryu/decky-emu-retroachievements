import { Router } from "@decky/ui";

interface SteamWindows {
  WindowStore?: { GamepadUIMainWindowInstance?: { m_history?: Partial<SteamHistory> } };
}

interface SteamHistory {
  location: { pathname: string };
  push(path: string, state?: unknown): void;
  listen(onChange: (location: { pathname: string }) => void): () => void;
}

/** What Big Picture's main window shows, or null if Steam has changed. */
export function mainWindowHistory(): SteamHistory | null {
  const history = (Router as unknown as SteamWindows).WindowStore?.GamepadUIMainWindowInstance?.m_history;
  return typeof history?.listen === "function" && history.location ? (history as SteamHistory) : null;
}
