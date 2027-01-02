// Finds the screenshots of non-Steam games, which Steam loses track of. docs/NOTES.md records how this was found.
import { cloneElement, type ReactElement, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { reportProblem } from "../log";
import type { AppOverview, SteamContent } from "./gamePage";
import { mainWindowHistory } from "./history";
import { screenshotIds } from "./shortcut";

interface Screenshot {
  /** The id that Steam filed it under. */
  strGameID: string;
  /** Its number in that game. */
  hHandle: number;
  /** In seconds. */
  nCreated: number;
  strUrl: string;
}

const SECTION = "screenshots";
const MOST_AT_ONCE = 1000; // like Steam

/** The name Steam gives a screenshot that is not uploaded. */
export const screenshotId = ({ strGameID, hHandle }: Screenshot) => `${strGameID}_${hHandle}`;

/** Opens a screenshot as Steam's own pages do. */
export function openScreenshot(screenshot: Screenshot) {
  const item = { type: "screenshot", id: screenshotId(screenshot) };
  mainWindowHistory()?.push(`/media/item/${item.type}/${item.id}`, { item });
}

async function load(appId: number): Promise<Screenshot[]> {
  const { Screenshots } = SteamClient;
  const ids = screenshotIds(appId);
  const found: Screenshot[] = [];
  const count = await Screenshots.GetAllAppsLocalScreenshotsCount();
  for (let start = 0; start < count; start += MOST_AT_ONCE) {
    const end = Math.min(count, start + MOST_AT_ONCE) - 1;
    const some = (await Screenshots.GetAllAppsLocalScreenshotsRange(start, end)) as unknown as Screenshot[];
    found.push(...some.filter(({ strGameID }) => ids.includes(strGameID)));
  }
  return found
    .map((screenshot) => ({ ...screenshot, strUrl: fullAddress(screenshot.strUrl) }))
    .sort((a, b) => b.nCreated - a.nCreated);
}

const fullAddress = (url: string) => (url.startsWith("https://") ? url : `https://steamloopback.host/${url}`);

/** The screenshots of a non-Steam game on this device, newest first. */
export function useScreenshots(appId: number): Screenshot[] {
  const [screenshots, setScreenshots] = useState<Screenshot[]>([]);
  useEffect(() => {
    let isOpen = true;
    const refresh = () =>
      load(appId).then(
        (found) => isOpen && setScreenshots(found),
        (error) => reportProblem("Could not read the screenshots.", error),
      );
    refresh();
    const registration = SteamClient.GameSessions.RegisterForScreenshotNotification(refresh);
    return () => {
      isOpen = false;
      registration.unregister();
    };
  }, [appId]);
  return screenshots;
}

/**
 * Steam also counts the uploads of the game. It does not understand every cut id, looks for the game under 0 then, and
 * counts the uploads of all games if nothing is there.
 */
function countUploadsOf(appId: number | undefined) {
  const store = (window as unknown as { screenshotStore?: ScreenshotStore }).screenshotStore;
  store?.SetShortcutOverride?.(0, appId);
}

interface ScreenshotStore {
  SetShortcutOverride?(appId: number, uploadedAs: number | undefined): void;
}

export const disconnectScreenshots = () => countUploadsOf(undefined);

type YourStuff = ReactElement<{ overview: AppOverview; setSections: Set<string> }>;

/** Makes the "Media" section of Steam's Your Stuff tab look where the screenshots are. */
export function findScreenshots(steamContent: SteamContent): ReactElement {
  const { setSections } = (steamContent as YourStuff).props;
  return setSections instanceof Set && setSections.has(SECTION) ? (
    <YourStuffWithMedia steamContent={steamContent as YourStuff} />
  ) : (
    steamContent
  );
}

function YourStuffWithMedia({ steamContent }: { steamContent: YourStuff }) {
  const { overview, setSections } = steamContent.props;
  // Before Steam's own effects, which start the count.
  useLayoutEffect(() => countUploadsOf(overview.appid), [overview.appid]);
  const filedUnder = useScreenshots(overview.appid)[0]?.strGameID;
  const game = useMemo(
    // Everything but the id still comes from Steam's own entry, also when that changes.
    () => (filedUnder ? Object.create(overview, { gameid: { value: filedUnder } }) : overview),
    [overview, filedUnder],
  );
  const others = new Set(setSections);
  others.delete(SECTION);
  // Steam draws the sections that it is told to, so "Media" can be drawn alone, for another id than the rest.
  return (
    <>
      {cloneElement(steamContent, { key: "media", overview: game, setSections: new Set([SECTION]) })}
      {cloneElement(steamContent, { key: "others", setSections: others })}
    </>
  );
}
