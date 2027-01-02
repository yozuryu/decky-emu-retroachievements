import { definePlugin, routerHook } from "@decky/api";
import { ConsoleBadge } from "./ConsoleBadge";
import { reportProblem } from "./log";
import { PlayTime } from "./PlayTime";
import { GAMES_ROUTE, GamesPage } from "./panel/GamesPage";
import { Panel } from "./panel/Panel";
import { TrophyIcon } from "./panel/TrophyIcon";
import { stopScan } from "./scan";
import { currentSettings, loadSettings } from "./settings";
import { connectAchievementsPage } from "./steam/achievementsPage";
import { connectCovers } from "./steam/covers";
import { addPanels, type PanelPlacement } from "./steam/gamePage";
import { connectLaunchScreen } from "./steam/launchScreen";
import { connectPlayBar } from "./steam/playBar";
import { disconnectScreenshots, findScreenshots } from "./steam/screenshots";
import { ActivityTab } from "./tabs/ActivityTab";
import { CommunityTab } from "./tabs/CommunityTab";
import { GameInfoTab } from "./tabs/GameInfoTab";
import { YourStuffTab } from "./tabs/YourStuffTab";

export default definePlugin(() => {
  loadSettings();
  const page = connectAchievementsPage(reportProblem);
  const bar = connectPlayBar(reportProblem);
  const removeLaunchScreen = connectLaunchScreen(() => currentSettings().launch, reportProblem);
  const removeBadges = connectCovers((appId) => <ConsoleBadge appId={appId} />, reportProblem);
  const withPlayTime = ({ show, ...placement }: PanelPlacement): PanelPlacement => ({
    ...placement,
    show: (game, steamContent) => (
      <PlayTime appId={game.appId} bar={bar}>
        {show(game, steamContent)}
      </PlayTime>
    ),
  });
  const removePanels = addPanels(
    {
      activity: withPlayTime({ place: "after", show: (game) => <ActivityTab {...game} page={page} /> }),
      achievements: withPlayTime({
        place: "before",
        show: (game) => <YourStuffTab {...game} page={page} />,
        adapt: findScreenshots,
      }),
      friends: withPlayTime({ place: "after", show: (game) => <CommunityTab {...game} /> }),
      info: withPlayTime({
        place: "instead",
        show: (game, steamContent) => <GameInfoTab {...game}>{steamContent}</GameInfoTab>,
      }),
    },
    reportProblem,
  );

  routerHook.addRoute(GAMES_ROUTE, GamesPage);

  return {
    name: "Emu RetroAchievements",
    titleView: <div style={{ fontSize: "17px", whiteSpace: "nowrap" }}>Emu RetroAchievements</div>,
    icon: <TrophyIcon />,
    content: <Panel />,
    onDismount() {
      stopScan();
      routerHook.removeRoute(GAMES_ROUTE);
      removePanels();
      removeBadges();
      removeLaunchScreen();
      bar.disconnect();
      disconnectScreenshots();
      page?.disconnect();
    },
  };
});
