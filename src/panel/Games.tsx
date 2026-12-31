import { Focusable, Navigation } from "@decky/ui";
import { useState } from "react";
import type { ScannedGame } from "../backend";
import { count, moment, number } from "../format";
import { reportProblem } from "../log";
import { type Scan, startScan, stopScan } from "../scan";
import { listShortcuts } from "../steam/shortcut";
import { Button, Note, PROBLEMS, Problem, Section } from "./parts";

type State = ScannedGame["status"]["state"];

const GROUPS: { label: string; color: string; states: State[] }[] = [
  { label: "With achievements", color: "#59bf40", states: ["matched"] },
  { label: "No achievements yet", color: "#4a8fc7", states: ["no-set"] },
  { label: "Unknown version", color: "#d9a336", states: ["unknown-hash"] },
  { label: "Could not be read", color: "#c9573f", states: ["unreadable", "failed"] },
  { label: "Not emulated", color: "#5b626b", states: ["not-a-rom"] },
];

/** Shows which games RetroAchievements knows, and scans them. */
export function Games({ scan: { games, time, running, problem } }: { scan: Scan }) {
  if (running) {
    const { done, total, name } = running;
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
          <div className="emu-ra-scan-name">{name}</div>
        </Note>
        <Button onClick={stopScan}>Stop</Button>
      </Section>
    );
  }

  const library = new Set(listShortcuts().map(({ appId }) => appId));
  const known = games.filter(({ appId }) => library.has(appId));
  const unscanned = library.size - known.length;
  const groups = GROUPS.map((group) => ({
    ...group,
    games: known.filter(({ status }) => group.states.includes(status.state)),
  })).filter((group) => group.games.length > 0);
  const scanAll = () => {
    startScan().catch((error) => reportProblem("The scan failed.", error));
  };

  return (
    <Section title="Games">
      {known.length > 0 && (
        <>
          <div className="emu-ra-scan-head">
            <span>
              <b>{number(known.filter(({ status }) => status.state === "matched").length)}</b> of {number(known.length)}{" "}
              with achievements
            </span>
          </div>
          <div className="emu-ra-scan-bar">
            {groups.map(({ label, color, games: { length } }) => (
              <div key={label} style={{ flex: length, background: color }} />
            ))}
          </div>
          <Focusable className="emu-ra-groups">
            {groups.map((group) => (
              <Group key={group.label} {...group} />
            ))}
          </Focusable>
        </>
      )}
      {problem && <Problem>{PROBLEMS[problem]}</Problem>}
      {library.size === 0 && <Note>No non-Steam games</Note>}
      {time && unscanned > 0 && <Note>{count(unscanned, "game")} not scanned</Note>}
      <Button disabled={library.size === 0} onClick={scanAll}>
        {time ? "Scan Again" : "Scan Games"}
      </Button>
      {time && <Note>Last scan: {moment(time)}</Note>}
    </Section>
  );
}

function Group({ label, color, games }: { label: string; color: string; games: ScannedGame[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Focusable
        className={open ? "emu-ra-group emu-ra-open" : "emu-ra-group"}
        onActivate={() => setOpen(!open)}
        onOKActionDescription={open ? "Hide Games" : "Show Games"}
      >
        <div className="emu-ra-dot" style={{ background: color }} />
        <div>{label}</div>
        <div>{number(games.length)}</div>
        <div className="emu-ra-arrow" />
      </Focusable>
      {open &&
        games.map(({ appId, name, status }) => (
          <Focusable
            key={appId}
            className="emu-ra-scanned"
            onActivate={() => {
              Navigation.CloseSideMenus();
              Navigation.Navigate(`/library/app/${appId}`);
            }}
            onOKActionDescription="View Game"
          >
            <div>{name}</div>
            <Note>{describe(status)}</Note>
          </Focusable>
        ))}
    </>
  );
}

const UNREADABLE = {
  missing: "Missing file",
  unsupported: "Unsupported file",
  damaged: "Damaged file",
};

function describe(status: ScannedGame["status"]): string {
  switch (status.state) {
    case "matched":
      return `${status.game.system} · ${count(status.game.achievements, "achievement")}`;
    case "no-set":
      return status.game.system;
    case "unknown-hash":
      return `${status.system} · ${status.file}`;
    case "unreadable":
      return `${UNREADABLE[status.reason]} · ${status.file}`;
    case "failed":
      return "Scan failed";
    default:
      return "No game file";
  }
}
