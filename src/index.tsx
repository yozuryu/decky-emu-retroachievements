import { definePlugin } from "@decky/api";
import { AccountSettings } from "./AccountSettings";
import { reportProblem } from "./log";
import { RaPanel } from "./RaPanel";
import { addActivityPanel } from "./steam/gamePage";

export default definePlugin(() => {
  const removePanel = addActivityPanel(RaPanel, reportProblem);

  return {
    name: "Emu RetroAchievements",
    titleView: <div>Emu RetroAchievements</div>,
    icon: <span>RA</span>,
    content: <AccountSettings />,
    onDismount: removePanel,
  };
});
