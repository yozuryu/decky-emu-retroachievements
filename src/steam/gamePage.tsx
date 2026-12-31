// Everything this plugin knows about Steam's private game page lives in this file.
// docs/NOTES.md records how each fact was found.
import { afterPatch, findVar, Router } from "@decky/ui";
import { Component, cloneElement, type FC, type ReactElement, type ReactNode } from "react";

export interface ShortcutGame {
  appId: number;
  name: string;
}

export type ReportProblem = (message: string, error?: unknown) => void;

interface AppOverview {
  appid: number;
  display_name: string;
  BIsShortcut(): boolean;
}

// Steam wraps the content of each game page tab in one of these.
type TabSection = Component<{ name: string; children: ReactElement<{ overview: AppOverview }> }>;

interface SteamWindows {
  WindowStore?: {
    GamepadUIMainWindowInstance?: {
      m_history?: { listen?(onChange: (location: { pathname: string }) => void): () => void };
    };
  };
}

const ACTIVITY = "activity";
const KNOWN_SECTIONS = [ACTIVITY, "achievements", "friends", "info"];
const GAME_PAGE = /^\/library\/app\/(\d+)(?:\/tab\/\w+)?$/;
const PAGE_LOAD_MS = 10_000;

const isTabSection = (value: unknown): boolean =>
  typeof value === "function" &&
  Boolean(value.prototype?.isReactComponent) &&
  /\.RegisterSection\(this\.props\.name,/.test(String(value.prototype.render));

/** Adds a panel to the Activity tab of non-Steam games. Returns a function that removes it. */
export function addActivityPanel(Panel: FC<ShortcutGame>, report: ReportProblem): () => void {
  const reported = new Set<string>();
  let enabled = true;
  const mountedSections = new Set<TabSection>();
  const recognisedApps = new Set<number>();

  // Steam renders the page often, so each kind of problem is reported once.
  function warn(reason: string, error?: unknown) {
    if (reported.has(reason)) return;
    reported.add(reason);
    report(`${reason} Steam's own page is shown instead.`, error);
  }

  class PanelSlot extends Component<{ section: TabSection; game: ShortcutGame }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
      return { failed: true };
    }

    componentDidCatch(error: unknown) {
      enabled = false;
      warn("The panel crashed and is off until the plugin reloads.", error);
    }

    componentDidMount() {
      mountedSections.add(this.props.section);
    }

    componentWillUnmount() {
      mountedSections.delete(this.props.section);
    }

    render() {
      return this.state.failed ? null : <Panel {...this.props.game} />;
    }
  }

  function withPanel(section: TabSection, rendered: ReactElement<{ children?: ReactNode }>) {
    const { name, children: steamContent } = section.props;
    if (!KNOWN_SECTIONS.includes(name)) return rendered;

    const { appid, display_name, BIsShortcut } = steamContent.props.overview;
    if (typeof appid !== "number" || typeof BIsShortcut !== "function") throw new Error("Unexpected app overview");
    recognisedApps.add(appid);

    if (name !== ACTIVITY || !enabled || !isShortcut(steamContent.props.overview)) return rendered;
    // Steam's content stays the first child, so adding or removing the slot never remounts it.
    return cloneElement(
      rendered,
      undefined,
      rendered.props.children,
      <PanelSlot key="emu-retroachievements" section={section} game={{ appId: appid, name: display_name }} />,
    );
  }

  const TabSectionClass = findVar(isTabSection);
  if (!TabSectionClass) {
    warn("Could not find the game page's tab sections.");
    return () => {};
  }

  const patch = afterPatch(TabSectionClass.prototype, "render", function (this: TabSection, _args, rendered) {
    try {
      return withPanel(this, rendered);
    } catch (error) {
      warn("The game page's tabs are not built as expected.", error);
      return rendered;
    }
  });

  const stopWatching = watchShortcutPages((appId) => {
    if (!recognisedApps.has(appId)) warn("A non-Steam game page opened without any tab this plugin recognises.");
  });

  return () => {
    stopWatching();
    enabled = false;
    for (const section of mountedSections) section.forceUpdate();
    patch.unpatch();
  };
}

const isShortcut = (overview: AppOverview | null | undefined) => overview?.BIsShortcut() === true;

/** Calls back once a non-Steam game page has been open long enough to have loaded. */
function watchShortcutPages(onLoaded: (appId: number) => void): () => void {
  const history = (Router as unknown as SteamWindows).WindowStore?.GamepadUIMainWindowInstance?.m_history;
  if (typeof history?.listen !== "function") return () => {};

  let timer: number | undefined;
  const stopListening = history.listen((location) => {
    window.clearTimeout(timer);
    const appId = Number(GAME_PAGE.exec(location.pathname)?.[1]);
    if (!appId || !isShortcut(appStore.GetAppOverviewByAppID(appId) as unknown as AppOverview)) return;
    timer = window.setTimeout(() => onLoaded(appId), PAGE_LOAD_MS);
  });

  return () => {
    window.clearTimeout(timer);
    stopListening();
  };
}
