import { definePlugin } from "@decky/api";
import { AccountSettings } from "./AccountSettings";
import { reportProblem } from "./log";
import { connectAchievementsPage } from "./steam/achievementsPage";
import { addPanels } from "./steam/gamePage";
import { ActivityTab } from "./tabs/ActivityTab";
import { CommunityTab } from "./tabs/CommunityTab";
import { GameInfoTab } from "./tabs/GameInfoTab";
import { YourStuffTab } from "./tabs/YourStuffTab";

export default definePlugin(() => {
  const page = connectAchievementsPage(reportProblem);
  const removePanels = addPanels(
    {
      activity: { place: "after", show: (game) => <ActivityTab {...game} /> },
      achievements: { place: "before", show: (game) => <YourStuffTab {...game} page={page} /> },
      friends: { place: "after", show: (game) => <CommunityTab {...game} /> },
      info: { place: "instead", show: (game, steamContent) => <GameInfoTab {...game}>{steamContent}</GameInfoTab> },
    },
    reportProblem,
  );

  return {
    name: "Emu RetroAchievements",
    titleView: <div>Emu RetroAchievements</div>,
    icon: <span>RA</span>,
    content: <AccountSettings />,
    onDismount() {
      removePanels();
      page?.disconnect();
    },
  };
});
