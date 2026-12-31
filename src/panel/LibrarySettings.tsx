import { ToggleField } from "@decky/ui";
import type { BadgeStyle, ConsoleName, Corner, Edge } from "../backend";
import { Badge } from "../ConsoleBadge";
import { describeConsole, PLAYSTATION_2 } from "../consoles";
import { changeSettings, useSettings } from "../settings";
import { Button, Section } from "./parts";

const STYLES: Record<BadgeStyle, string> = { fold: "Fold", spine: "Spine", plain: "Plain" };
// Both go around the cover.
const CORNERS: Record<Corner, string> = {
  "bottom-left": "Bottom left",
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-right": "Bottom right",
};
const EDGES: Record<Edge, string> = { bottom: "Bottom", left: "Left", top: "Top", right: "Right" };
const NAMES: Record<ConsoleName, string> = { long: "Long", short: "Short" };
const EXAMPLE = describeConsole(PLAYSTATION_2);

interface ChoiceProps<T extends string> {
  label: string;
  choices: Record<T, string>;
  chosen: T;
  onChoose(choice: T): void;
}

/** Goes on to the next choice in place. Steam's own list would close the menu, and with it the example. */
function Choice<T extends string>({ label, choices, chosen, onChoose }: ChoiceProps<T>) {
  const names = Object.keys(choices) as T[];
  return (
    <Button onClick={() => onChoose(names[(names.indexOf(chosen) + 1) % names.length])}>
      <span className="emu-ra-choice">
        {label}
        <b>{choices[chosen]}</b>
        <span className="emu-ra-arrow" />
      </span>
    </Button>
  );
}

/** What the plugin adds to Steam outside of game pages. Works without an account. */
export function LibrarySettings() {
  const settings = useSettings();
  const { launch, badge, badgeStyle, badgeCorner, badgeEdge, badgeName } = settings;
  return (
    <Section title="Library">
      <div>
        <ToggleField
          label="Launch screen"
          checked={launch}
          onChange={(checked) => changeSettings({ launch: checked })}
        />
        <ToggleField
          label="Console badge"
          checked={badge}
          bottomSeparator="none"
          onChange={(checked) => changeSettings({ badge: checked })}
        />
      </div>
      {badge && EXAMPLE && (
        <>
          {/* Above the buttons, so that it stays in view while the player goes through them. */}
          <div className="emu-ra-example">
            <Badge console={EXAMPLE} {...settings} />
          </div>
          <Choice
            label="Style"
            choices={STYLES}
            chosen={badgeStyle}
            onChoose={(choice) => changeSettings({ badgeStyle: choice })}
          />
          {badgeStyle === "spine" ? (
            <>
              <Choice
                label="Position"
                choices={EDGES}
                chosen={badgeEdge}
                onChoose={(choice) => changeSettings({ badgeEdge: choice })}
              />
              <Choice
                label="Console name"
                choices={NAMES}
                chosen={badgeName}
                onChoose={(choice) => changeSettings({ badgeName: choice })}
              />
            </>
          ) : (
            <Choice
              label="Position"
              choices={CORNERS}
              chosen={badgeCorner}
              onChoose={(choice) => changeSettings({ badgeCorner: choice })}
            />
          )}
        </>
      )}
    </Section>
  );
}
