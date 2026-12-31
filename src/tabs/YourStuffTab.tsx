import { Focusable } from "@decky/ui";
import { useState } from "react";
import type { Achievement, AchievementSet, Details } from "../backend";
import { number, percent } from "../format";
import { useDetails, useGameStatus } from "../gameData";
import { shownRate } from "../markers";
import { useSettings } from "../settings";
import type { AchievementsPage } from "../steam/achievementsPage";
import type { ShortcutGame } from "../steam/gamePage";
import { achievementsOpener } from "./openAchievements";
import { Badge, Button, LoadingTab, Section, Tab, Title } from "./parts";

type OpenAll = (() => void) | null;

/** The player's achievements, one card for each set. */
export function YourStuffTab({ appId, page }: ShortcutGame & { page: AchievementsPage | null }) {
  const status = useGameStatus(appId);
  const { data: progress, loading } = useDetails("progress", appId, status);
  const { data: friends } = useDetails("friends", appId, status);
  if (loading && status.state !== "no-set") return <LoadingTab before />;
  if (!progress?.sets[0].achievements.length) return null;

  const { sets } = progress;
  const open = achievementsOpener(page, appId, status, progress, friends);
  const openAll = open && (() => open());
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
  const settings = useSettings();
  const total = set.achievements.length;
  const unlocked = set.achievements
    .filter((achievement) => achievement.unlocked)
    .sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
  const locked = set.achievements.filter((achievement) => !achievement.unlocked).sort((a, b) => b.rate - a.rate);
  const share = (100 * unlocked.length) / total;
  const missable = settings.missable ? locked.filter(({ type }) => type === "missable") : [];
  const others = locked.filter((achievement) => !missable.includes(achievement));
  const story = settings.story ? set.achievements.filter(({ type }) => type && type !== "missable") : [];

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
      {story.length + missable.length > 0 && (
        <div className="emu-ra-goals">
          {story.length > 0 && (
            <span>
              Story <b>{`${story.filter((item) => item.unlocked).length}/${story.length}`}</b>
            </span>
          )}
          {missable.length > 0 && (
            <span>
              Missable <b>{missable.length} left</b>
            </span>
          )}
        </div>
      )}
      <div className="emu-ra-body">
        {unlocked.length > 0 && <BadgeRow achievements={unlocked} first={unlocked[0].id} open={open} />}
        {missable.length > 0 && (
          <div className="emu-ra-locked">
            <div className="emu-ra-label">Missable Achievements</div>
            <BadgeRow achievements={missable} first={null} open={open} />
          </div>
        )}
        {others.length > 0 && (
          <div className="emu-ra-locked">
            <div className="emu-ra-label">Locked Achievements</div>
            <BadgeRow achievements={others} first={null} open={open} />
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
          onOKActionDescription={open ? "View All Achievements" : undefined}
        >
          <Badge achievement={achievement} />
          {achievement.id === selected && (
            <div className="emu-ra-badge-text">
              <Title achievement={achievement} className="emu-ra-badge-title" />
              <div className="emu-ra-badge-description">{achievement.description}</div>
              <div className="emu-ra-badge-rate">
                {percent(shownRate(achievement), 1)} of players have this achievement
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

function totals({ sets, award }: Details["progress"]): string {
  const points = (achievements: Achievement[]) => achievements.reduce((sum, { points }) => sum + points, 0);
  const all = sets.flatMap((set) => set.achievements);
  return [
    `${number(points(all.filter((item) => item.unlocked)))} of ${number(points(all))} points`,
    ...(award ? [AWARDS[award]] : []),
  ].join(" · ");
}
