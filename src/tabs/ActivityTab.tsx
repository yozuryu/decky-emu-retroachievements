import { Focusable, Spinner } from "@decky/ui";
import { type ReactNode, useState } from "react";
import type { Achievement, Details } from "../backend";
import { count, day, hours, number, percent } from "../format";
import { type PanelStatus, useDetails, useGameStatus } from "../gameData";
import { shownRate } from "../markers";
import type { AchievementsPage } from "../steam/achievementsPage";
import type { ShortcutGame } from "../steam/gamePage";
import { openScreenshot, screenshotId, useScreenshots } from "../steam/screenshots";
import { achievementsOpener, type OpenAchievements } from "./openAchievements";
import { Avatar, Badge, Button, HardcoreLabel, openSite, Readable, Row, Section, Tab } from "./parts";

const ENTRIES_AT_FIRST = 6;
const UNLOCKS_PER_ENTRY = 7; // like Steam
const SUMMARY_DAYS = 3; // like Steam
const RECENT_DAYS = 14; // like Steam
const MOST_PICTURES = 30; // what fits in one row

/** Recent unlocks by the player and the players they follow. Also says so when the game has no data to show. */
export function ActivityTab({ appId, name, page }: ShortcutGame & { page: AchievementsPage | null }) {
  const status = useGameStatus(appId);
  const { data: progress, outdated, loading } = useDetails("progress", appId, status);
  const { data: friends } = useDetails("friends", appId, status);

  if (!progress?.sets[0].achievements.length) {
    const { title = name, text } = describe(status, outdated);
    return (
      <Tab>
        <Section heading={title}>
          <Readable className="emu-ra-card emu-ra-body emu-ra-text">
            {loading && <Spinner />}
            {text}
          </Readable>
        </Section>
      </Tab>
    );
  }

  const open = achievementsOpener(page, appId, status, progress, friends);
  return (
    <Tab>
      <PostGameSummary appId={appId} progress={progress} open={open && (() => open())} />
      {friends && friends.played.length > 0 && <Friends {...friends} />}
      <Feed entries={feed(progress, friends)} me={progress.username} open={open} />
      {outdated && <div className="emu-ra-note">RetroAchievements did not answer, so this may not be up to date.</div>}
    </Tab>
  );
}

/** What the player unlocked and took pictures of lately, newest first. Steam has the same for its own games. */
function PostGameSummary({ appId, progress, open }: SummaryProps) {
  const since = Date.now() / 1000 - SUMMARY_DAYS * 24 * 60 * 60;
  const action = open ? { onActivate: open, onOKActionDescription: "View Achievements" } : {};
  const unlocks = progress.sets
    .flatMap((set) => set.achievements)
    .map((achievement) => ({
      kind: "unlock",
      time: Number(achievement.unlocked),
      key: String(achievement.id),
      card: (
        <Unlock achievement={achievement} action={action}>
          <div className="emu-ra-recent-rate">
            {percent(shownRate(achievement), 1)} of players have this achievement
          </div>
        </Unlock>
      ),
    }));
  const screenshots = useScreenshots(appId).map((screenshot) => ({
    kind: "screenshot",
    time: screenshot.nCreated,
    key: screenshotId(screenshot),
    card: (
      <Readable
        className="emu-ra-recent-shot"
        onActivate={() => openScreenshot(screenshot)}
        onOKActionDescription="View Screenshot"
      >
        <img alt="Screenshot" loading="lazy" src={screenshot.strUrl} />
      </Readable>
    ),
  }));
  const items = [...unlocks, ...screenshots].filter(({ time }) => time > since).sort((a, b) => b.time - a.time);
  if (!items.length) return null;

  const days = items.map(({ time }) => day(time));
  const isNewDay = (index: number) => days[index] !== days[index - 1];
  const separator = (index: number) => {
    if (index === 0) return undefined;
    if (isNewDay(index)) return "emu-ra-recent-next";
    return items[index].kind !== items[index - 1].kind ? "emu-ra-recent-other" : undefined;
  };
  return (
    <Section heading="Post-Game Summary">
      <Row className="emu-ra-recent">
        {items.map(({ key, card }, index) => (
          <div key={key} className={separator(index)}>
            <div className="emu-ra-recent-day">{isNewDay(index) && days[index]}</div>
            {card}
          </div>
        ))}
      </Row>
    </Section>
  );
}

interface SummaryProps {
  appId: number;
  progress: Details["progress"];
  open: (() => void) | null;
}

/**
 * Like Steam's: those who played lately with their times, and only pictures of the others.
 * RetroAchievements does not list who played a game lately, so the last unlock counts.
 */
function Friends({ played, friends }: Details["friends"]) {
  const since = Date.now() / 1000 - RECENT_DAYS * 24 * 60 * 60;
  const recent = friends
    .map((friend) => ({
      ...friend,
      last: Math.max(0, ...friend.sets.flatMap((set) => set.achievements.map(({ unlocked }) => Number(unlocked)))),
    }))
    .filter(({ last }) => last > since)
    .sort((a, b) => b.last - a.last);
  const others = played.filter((username) => !recent.some((friend) => friend.username === username));
  return (
    <Section heading="Friends">
      {recent.length > 0 && (
        <>
          <div className="emu-ra-column-label">
            {recent.length === 1 ? "1 friend has" : `${recent.length} friends have`} played recently
          </div>
          <Row className="emu-ra-card emu-ra-players">
            {recent.map(({ username, playtime, last }) => (
              <Profile key={username} username={username} className="emu-ra-player">
                <div>
                  <div className="emu-ra-player-name">{username}</div>
                  <div className="emu-ra-player-time">
                    {[playtime && `${hours(playtime)} played`, day(last)].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </Profile>
            ))}
          </Row>
        </>
      )}
      {others.length > 0 && (
        <>
          <div className="emu-ra-column-label">Played previously</div>
          <Focusable className="emu-ra-card emu-ra-pictures" flow-children="row">
            {others.slice(0, MOST_PICTURES).map((username) => (
              <Profile key={username} username={username} className="emu-ra-picture" />
            ))}
            {others.length > MOST_PICTURES && (
              <div className="emu-ra-picture emu-ra-more">+{number(others.length - MOST_PICTURES)}</div>
            )}
          </Focusable>
        </>
      )}
    </Section>
  );
}

const Profile = ({ username, className, children }: { username: string; className: string; children?: ReactNode }) => (
  <Focusable
    className={className}
    onActivate={() => openSite(`user/${encodeURIComponent(username)}`)}
    onOKActionDescription="View Profile"
  >
    <Avatar username={username} />
    {children}
  </Focusable>
);

interface Entry {
  day: string;
  username: string;
  unlocks: Achievement[];
}

interface FeedProps {
  entries: Entry[];
  /** The user's name on RetroAchievements. */
  me: string;
  open: OpenAchievements | null;
}

function Feed({ entries, me, open }: FeedProps) {
  const [all, showAll] = useState(false);
  const shown = all ? entries : entries.slice(0, ENTRIES_AT_FIRST);
  return (
    <Section heading="Activity">
      {!entries.length && (
        <Readable className="emu-ra-card emu-ra-body emu-ra-text">
          Achievements you unlock in this game will appear here.
        </Readable>
      )}
      <Focusable>
        {shown.map((entry, index) => (
          <div key={`${entry.day}/${entry.username}`}>
            {entry.day !== shown[index - 1]?.day && <div className="emu-ra-day">{entry.day}</div>}
            <div className="emu-ra-entry">
              <div className="emu-ra-entry-head">
                <Avatar username={entry.username} />
                <div>
                  <span className="emu-ra-name">{entry.username}</span> achieved
                </div>
              </div>
              <UnlockRow
                entry={entry}
                open={open && (() => open(entry.username === me ? undefined : entry.username))}
              />
            </div>
          </div>
        ))}
      </Focusable>
      {shown.length < entries.length && <Button onClick={() => showAll(true)}>Load More Activity</Button>}
    </Section>
  );
}

interface UnlockProps {
  achievement: Achievement;
  action: { onActivate?(): void; onOKActionDescription?: string };
  children?: ReactNode;
}

const Unlock = ({ achievement, action, children }: UnlockProps) => (
  <Readable className="emu-ra-unlock" {...action}>
    <Badge achievement={achievement} />
    <div>
      <div className="emu-ra-unlock-title">
        {achievement.title} <HardcoreLabel achievement={achievement} />
      </div>
      <div className="emu-ra-unlock-description">{achievement.description}</div>
      {children}
    </div>
  </Readable>
);

/** One line that scrolls to the side, as in Steam's feed. */
function UnlockRow({ entry: { username, unlocks }, open }: { entry: Entry; open: (() => void) | null }) {
  const shown = unlocks.slice(0, UNLOCKS_PER_ENTRY);
  const next = unlocks[UNLOCKS_PER_ENTRY];
  const more = unlocks.length - shown.length;
  const action = open ? { onActivate: open, onOKActionDescription: "View Achievements" } : {};
  return (
    <Row className="emu-ra-unlocks">
      {shown.map((achievement) => (
        <Unlock key={achievement.id} achievement={achievement} action={action} />
      ))}
      {next && (
        <Readable className="emu-ra-unlock" {...action}>
          <div className="emu-ra-unlock-more">
            <img alt="" loading="lazy" src={next.badge} />
            <span>+{number(more)}</span>
          </div>
          <div>
            <div className="emu-ra-unlock-title">...and {count(more, "more achievement")}</div>
            <div className="emu-ra-unlock-description">View all of {username}'s achievements</div>
          </div>
        </Readable>
      )}
    </Row>
  );
}

/** Newest first, with one entry for everything a player unlocked on the same day. */
function feed(progress: Details["progress"], friends: Details["friends"] | undefined): Entry[] {
  const players = [progress, ...(friends?.friends ?? [])];
  const unlocks = players
    .flatMap(({ username, sets }) =>
      sets.flatMap((set) => set.achievements.map((achievement) => ({ username, achievement }))),
    )
    .filter(({ achievement }) => achievement.unlocked)
    .sort((a, b) => Number(b.achievement.unlocked) - Number(a.achievement.unlocked));

  const entries = new Map<string, Entry>();
  for (const { username, achievement } of unlocks) {
    const on = day(Number(achievement.unlocked));
    const key = `${on}/${username}`;
    const entry = entries.get(key) ?? { day: on, username, unlocks: [] };
    entry.unlocks.push(achievement);
    entries.set(key, entry);
  }
  return [...entries.values()];
}

function describe(status: PanelStatus, failed: boolean): { title?: string; text: string } {
  switch (status.state) {
    case "checking":
      return { text: "Checking this game..." };
    case "matched":
      return { title: status.game.title, text: failed ? UNAVAILABLE["no-answer"] : "Loading achievements..." };
    case "no-set":
      return { title: status.game.title, text: `${status.game.system} · This game has no achievements yet.` };
    case "unknown-hash":
      return {
        text: `RetroAchievements does not know this version of the game. File: ${status.file} (${status.system}, hash ${status.hash})`,
      };
    case "unreadable":
      return { text: `${UNREADABLE[status.reason]} File: ${status.file}` };
    case "unavailable":
      return { text: UNAVAILABLE[status.reason] };
    case "signed-out":
      return { text: "Sign in to RetroAchievements in this plugin's Decky menu to see achievements." };
    case "not-a-rom":
      return { text: "This does not look like an emulated game." };
    case "elsewhere":
      return { text: "This game is on another device." };
    case "failed":
      return { text: "Something went wrong. The details are in the plugin's log." };
  }
}

const UNREADABLE = {
  missing: "The game's file is missing.",
  unsupported: "This plugin cannot identify this kind of file yet.",
  damaged: "The game's file could not be read. It may be damaged.",
};

const UNAVAILABLE = {
  "key-rejected": "RetroAchievements no longer accepts your key. Sign in again in this plugin's Decky menu.",
  "no-answer": "RetroAchievements did not answer. Open this page again to retry.",
};
