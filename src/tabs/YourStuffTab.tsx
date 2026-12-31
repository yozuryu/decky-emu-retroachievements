import { Focusable } from "@decky/ui";
import { useState } from "react";
import type { Achievement, AchievementSet, Details } from "../backend";
import { count, duration, number, percent } from "../format";
import { useDetails, useGame } from "../gameData";
import type { AchievementsPage } from "../steam/achievementsPage";
import type { ShortcutGame } from "../steam/gamePage";
import { Badge, Button, Section, Tab, Title } from "./parts";

type OpenAll = (() => void) | undefined;

/** The player's achievements, one card for each set. */
export function YourStuffTab({ appId, page }: ShortcutGame & { page: AchievementsPage | null }) {
  const game = useGame(appId);
  const { data: progress } = useDetails("progress", appId, game);
  const { data: friends } = useDetails("friends", appId, game);
  if (!progress?.sets[0].achievements.length) return null;

  const { sets } = progress;
  const openAll = page ? () => page.open(appId, sets, friends?.friends ?? []) : undefined;
  return (
    <Tab before>
      <Section heading="Achievements">
        <Focusable className="emu-ra-cards">
          {sets.map((set) => (
            <SetCard
              key={set.id}
              set={set}
              heading={sets.length > 1 ? (set.name ?? "Base Game") : null}
              open={openAll}
            />
          ))}
          <div className="emu-ra-note">{totals(progress)}</div>
          {openAll && (
            <Focusable className="emu-ra-buttons">
              <Button onClick={openAll}>View All Achievements</Button>
            </Focusable>
          )}
        </Focusable>
      </Section>
    </Tab>
  );
}

function SetCard({ set, heading, open }: { set: AchievementSet; heading: string | null; open: OpenAll }) {
  const total = set.achievements.length;
  const unlocked = set.achievements
    .filter((achievement) => achievement.unlocked)
    .sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
  const locked = set.achievements.filter((achievement) => !achievement.unlocked).sort((a, b) => b.rate - a.rate);
  const share = (100 * unlocked.length) / total;

  return (
    <div className="emu-ra-card">
      <div className="emu-ra-summary">
        <div className="emu-ra-summary-text">
          {heading ? `${heading}: ` : "You've unlocked "}
          {unlocked.length}/{total} <small>({percent(share)})</small>
        </div>
        <div className="emu-ra-bar">
          <div style={{ width: `${share}%` }} />
        </div>
      </div>
      <div className="emu-ra-body">
        {unlocked.length > 0 && <BadgeRow achievements={unlocked} first={unlocked[0].id} open={open} />}
        {locked.length > 0 && (
          <div className="emu-ra-locked">
            <div className="emu-ra-label">Locked Achievements</div>
            <BadgeRow achievements={locked} first={null} open={open} />
          </div>
        )}
      </div>
    </div>
  );
}

interface BadgeRowProps {
  achievements: Achievement[];
  /** The one that is open before the player reaches the row. */
  first: number | null;
  open: OpenAll;
}

/** A row of badges. The focused one opens to show its text, and stays open. */
function BadgeRow({ achievements, first, open }: BadgeRowProps) {
  const [selected, select] = useState(first);
  return (
    <Focusable className="emu-ra-row" flow-children="row">
      {achievements.map((achievement) => (
        <Focusable
          key={achievement.id}
          className={achievement.id === selected ? "emu-ra-badge emu-ra-open" : "emu-ra-badge"}
          onGamepadFocus={() => select(achievement.id)}
          onActivate={open ?? (() => select(achievement.id))}
          onOKActionDescription={open && "View All Achievements"}
        >
          <Badge achievement={achievement} />
          {achievement.id === selected && (
            <div className="emu-ra-badge-text">
              <Title achievement={achievement} className="emu-ra-badge-title" />
              <div className="emu-ra-badge-description">{achievement.description}</div>
              <div className="emu-ra-badge-rate">
                {[
                  `${percent(achievement.rate, 1)} of players have this achievement`,
                  `${percent(achievement.hardcoreRate, 1)} in hardcore`,
                  count(achievement.points, "point"),
                  ...(!achievement.unlocked && achievement.type === "missable" ? ["Missable"] : []),
                ].join(" · ")}
              </div>
            </div>
          )}
        </Focusable>
      ))}
    </Focusable>
  );
}

const AWARDS = {
  "beaten-softcore": "Beaten",
  "beaten-hardcore": "Beaten in hardcore",
  completed: "Completed",
  mastered: "Mastered",
};

function totals({ sets, playtime, award }: Details["progress"]): string {
  const points = (achievements: Achievement[]) => achievements.reduce((sum, { points }) => sum + points, 0);
  const all = sets.flatMap((set) => set.achievements);
  const hardcore = all.filter((item) => item.unlocked && item.hardcore).length;
  return [
    ...(hardcore ? [`${number(hardcore)} unlocked in hardcore`] : []),
    `${number(points(all.filter((item) => item.unlocked)))} of ${number(points(all))} points`,
    ...(playtime ? [`${duration(playtime)} played`] : []),
    ...(award ? [AWARDS[award]] : []),
  ].join(" · ");
}
