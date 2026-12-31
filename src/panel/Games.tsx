import { Focusable } from "@decky/ui";
import { count, moment, number } from "../format";
import { reportProblem } from "../log";
import { type Scan, startScan, stopScan } from "../scan";
import { openGames } from "./GamesPage";
import { groupGames } from "./groups";
import { Button, Note, PROBLEMS, Problem, Section } from "./parts";

/** Shows which games RetroAchievements knows, and scans them. */
export function Games({ scan: { games, time, running, problem } }: { scan: Scan }) {
  if (running) {
    const { total, name, waiting } = running;
    const done = running.games.length;
    return (
      <Section title="Games">
        <div className="emu-ra-scan-head">
          <span>Scanning</span>
          <span>
            {number(done + 1)} of {number(total)}
          </span>
        </div>
        <div className="emu-ra-scan-bar">
          <div className="emu-ra-done" style={{ width: `${(100 * done) / total}%` }} />
        </div>
        <Note>
          <div className="emu-ra-scan-name">{waiting ? "Waiting for RetroAchievements" : name}</div>
        </Note>
        <Button onClick={stopScan}>Stop</Button>
      </Section>
    );
  }

  const { groups, known, unscanned } = groupGames(games);
  const isEmpty = known + unscanned === 0;
  const scanAll = () => {
    startScan().catch((error) => reportProblem("The scan failed.", error));
  };

  return (
    <Section title="Games">
      {known > 0 && (
        <>
          <div className="emu-ra-scan-head">
            <span>
              <b>{number(groups.find(({ id }) => id === "matched")?.games.length ?? 0)}</b> of {number(known)} with
              achievements
            </span>
          </div>
          <div className="emu-ra-scan-bar">
            {groups.map(({ label, color, games: { length } }) => (
              <div key={label} style={{ flex: length, background: color }} />
            ))}
          </div>
          <Focusable className="emu-ra-groups">
            {groups.map((group) => (
              <Focusable
                key={group.id}
                className="emu-ra-group"
                onActivate={() => openGames(group.id)}
                onOKActionDescription="Show Games"
              >
                <div className="emu-ra-dot" style={{ background: group.color }} />
                <div>{group.label}</div>
                <div>{number(group.games.length)}</div>
                <div className="emu-ra-arrow" />
              </Focusable>
            ))}
          </Focusable>
        </>
      )}
      {problem && <Problem>{PROBLEMS[problem]}</Problem>}
      {isEmpty && <Note>No non-Steam games</Note>}
      {time && unscanned > 0 && <Note>{count(unscanned, "game")} not scanned</Note>}
      <Button disabled={isEmpty} onClick={scanAll}>
        {time ? "Scan Again" : "Scan Games"}
      </Button>
      {time && <Note>Last scan: {moment(time)}</Note>}
    </Section>
  );
}
