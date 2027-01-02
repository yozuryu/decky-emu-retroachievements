import { ToggleField } from "@decky/ui";
import { changeSettings, useSettings } from "../settings";
import { Section } from "./parts";

/** Turns off what Steam does not have for its own games. */
export function AchievementSettings() {
  const { missable, story } = useSettings();
  return (
    <Section title="Achievements">
      <div>
        <ToggleField
          label="Missable Achievements"
          checked={missable}
          onChange={(checked) => changeSettings({ missable: checked })}
        />
        <ToggleField
          label="Story Progress"
          checked={story}
          bottomSeparator="none"
          onChange={(checked) => changeSettings({ story: checked })}
        />
      </div>
    </Section>
  );
}
