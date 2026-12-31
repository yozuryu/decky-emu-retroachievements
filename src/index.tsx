import { definePlugin } from "@decky/api";
import { PanelSection, PanelSectionRow } from "@decky/ui";
import { reportProblem } from "./log";
import { RaPanel } from "./RaPanel";
import { addActivityPanel } from "./steam/gamePage";

export default definePlugin(() => {
  const removePanel = addActivityPanel(RaPanel, reportProblem);

  return {
    name: "Emu RetroAchievements",
    titleView: <div>Emu RetroAchievements</div>,
    icon: <span>RA</span>,
    content: (
      <PanelSection>
        <PanelSectionRow>Open a non-Steam game to see its panel in the Activity tab.</PanelSectionRow>
      </PanelSection>
    ),
    onDismount: removePanel,
  };
});
