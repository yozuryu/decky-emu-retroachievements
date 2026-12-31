// Everything this plugin knows about Steam's private game page lives in this file.
// docs/NOTES.md records how each fact was found.
import { afterPatch, findVar, Router } from "@decky/ui";
import { Component, cloneElement, type ReactElement, type ReactNode } from "react";

export interface ShortcutGame {
  appId: number;
  name: string;
}

export interface PanelPlacement {
  /** Where the panel goes. "instead" gives it Steam's own content, to show when it has nothing better. */
  place: "before" | "after" | "instead";
  show(game: ShortcutGame, steamContent: ReactNode): ReactElement;
}

/** Steam's names for the tabs Activity, Your Stuff, Community and Game Info. */
export type SectionName = "activity" | "achievements" | "friends" | "info";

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

const GAME_PAGE = /^\/library\/app\/(\d+)(?:\/tab\/\w+)?$/;
const PAGE_LOAD_MS = 10_000;

const isTabSection = (value: unknown): boolean =>
  typeof value === "function" &&
  Boolean(value.prototype?.isReactComponent) &&
  /\.RegisterSection\(this\.props\.name,/.test(String(value.prototype.render));

interface SlotProps {
  section: TabSection;
  mountedSections: Set<TabSection>;
  game: ShortcutGame;
  show: PanelPlacement["show"];
  onCrash(section: TabSection["props"], error: unknown): void;
  children?: ReactNode;
}

/** Holds a panel, and shows what was there before if the panel crashes. */
class PanelSlot extends Component<SlotProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onCrash(this.props.section.props, error);
  }

  componentDidMount() {
    this.props.mountedSections.add(this.props.section);
  }

  componentWillUnmount() {
    this.props.mountedSections.delete(this.props.section);
  }

  render() {
    const { show, game, children } = this.props;
    return this.state.failed ? children : show(game, children);
  }
}

/** Adds a panel to each tab of non-Steam games. Returns a function that removes them. */
export function addPanels(panels: Record<SectionName, PanelPlacement>, report: ReportProblem): () => void {
  const reported = new Set<string>();
  const enabled = new Set(Object.keys(panels));
  const mountedSections = new Set<TabSection>();
  const recognisedApps = new Set<number>();

  // Steam renders the page often, so each kind of problem is reported once.
  function warn(reason: string, error?: unknown) {
    if (reported.has(reason)) return;
    reported.add(reason);
    report(`${reason} Steam's own page is shown instead.`, error);
  }

  function onCrash({ name }: TabSection["props"], error: unknown) {
    enabled.delete(name);
    warn(`The panel in the "${name}" tab crashed and is off until the plugin reloads.`, error);
  }

  function withPanel(section: TabSection, rendered: ReactElement<{ children?: ReactNode }>) {
    const { name, children: steamContent } = section.props;
    if (!(name in panels)) return rendered;

    const { appid, display_name, BIsShortcut } = steamContent.props.overview;
    if (typeof appid !== "number" || typeof BIsShortcut !== "function") throw new Error("Unexpected app overview");
    recognisedApps.add(appid);

    if (!enabled.has(name) || !isShortcut(steamContent.props.overview)) return rendered;
    const { show, place } = panels[name as SectionName];
    const slot = (
      <PanelSlot
        key={`emu-retroachievements/${name}`}
        section={section}
        mountedSections={mountedSections}
        game={{ appId: appid, name: display_name }}
        show={show}
        onCrash={onCrash}
      >
        {place === "instead" ? rendered.props.children : null}
      </PanelSlot>
    );
    if (place === "instead") return cloneElement(rendered, undefined, slot);
    // The slot is always there, also while the panel shows nothing, so Steam's content is not mounted again.
    return place === "before"
      ? cloneElement(rendered, undefined, slot, rendered.props.children)
      : cloneElement(rendered, undefined, rendered.props.children, slot);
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
    enabled.clear();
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
