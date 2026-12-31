import { toaster } from "@decky/api";
import { Focusable, Spinner } from "@decky/ui";
import { count, moment, number } from "../format";
import { reportProblem } from "../log";
import { type Progress, type Scan, type ScanEnd, startScan, stopScan } from "../scan";
import { openGames } from "./GamesPage";
import { groupByOutcome, groupGames } from "./groups";
import { Button, Note, PROBLEMS, Problem, Section } from "./parts";
import { TrophyIcon } from "./TrophyIcon";

const scanAll = () => {
  startScan()
    .then((end) => end && notify(end))
    .catch((error) => reportProblem("The scan failed.", error));
};

/** The menu may be closed by now. */
function notify({ games, problem }: ScanEnd) {
  const { groups, known } = groupGames(games);
  toaster.toast({
    title: problem ? "Scan stopped" : "Scan finished",
    body: problem ? PROBLEMS[problem] : `${number(countMatched(groups))} of ${count(known, "game")} with achievements`,
    logo: (
      <div style={{ display: "grid", placeItems: "center", height: "100%", fontSize: "28px", color: "#e5b143" }}>
        <TrophyIcon />
      </div>
    ),
    onClick: () => groups.length > 0 && openGames(groups[0].id),
  });
}

/** Shows which games RetroAchievements knows, and scans them. */
export function Games({ scan: { games, time, running, problem } }: { scan: Scan }) {
  const { groups, known, unscanned } = groupGames(games);
  const isEmpty = known + unscanned === 0;

  // The button is the same one during a scan, so that a controller stays on it.
  return (
    <Section title="Games">
      {running ? <Running {...running} /> : known > 0 && <Results groups={groups} known={known} />}
      {!running && problem && <Problem>{PROBLEMS[problem]}</Problem>}
      {isEmpty && <Note>No non-Steam games</Note>}
      {!running && time && unscanned > 0 && <Note>{count(unscanned, "game")} not scanned</Note>}
      <Button disabled={isEmpty} onClick={running ? stopScan : scanAll}>
        {running ? "Stop" : time ? "Scan Again" : "Scan Games"}
      </Button>
      {!running && time && <Note>Last scan: {moment(time)}</Note>}
    </Section>
  );
}

/** Looks like the results, which fill in while the scan goes on. */
function Running({ games, total, name, waiting }: Progress) {
  const groups = groupByOutcome(games);
  return (
    <>
      <div className="emu-ra-scan-head">
        <span>
          <b>{number(games.length)}</b> of {number(total)} scanned
        </span>
        <Spinner className="emu-ra-spinner" />
      </div>
      <Bar groups={groups} left={total - games.length} />
      <Note>
        <div className="emu-ra-scan-name">{waiting ? "Waiting for RetroAchievements" : name}</div>
      </Note>
      <div className="emu-ra-groups">
        {groups.map(({ id, label, color, games: { length } }) => (
          <div key={id} className={`emu-ra-group ${length ? "" : "emu-ra-none"}`}>
            <div className="emu-ra-dot" style={{ background: color }} />
            <div>{label}</div>
            <div>{number(length)}</div>
          </div>
        ))}
      </div>
    </>
  );
}

type Groups = ReturnType<typeof groupByOutcome>;

const countMatched = (groups: Groups) => groups.find(({ id }) => id === "matched")?.games.length ?? 0;

function Results({ groups, known }: { groups: Groups; known: number }) {
  return (
    <>
      <div className="emu-ra-scan-head">
        <span>
          <b>{number(countMatched(groups))}</b> of {number(known)} with achievements
        </span>
      </div>
      <Bar groups={groups} />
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
  );
}

const Bar = ({ groups, left = 0 }: { groups: Groups; left?: number }) => (
  <div className="emu-ra-scan-bar">
    {groups
      .filter(({ games }) => games.length > 0)
      .map(({ id, color, games }) => (
        <div key={id} style={{ flexGrow: games.length, background: color }} />
      ))}
    {left > 0 && <div style={{ flexGrow: left }} />}
  </div>
);
