import { Focusable, Spinner } from "@decky/ui";
import { useState } from "react";
import type { Achievement, Details } from "../backend";
import { day, number } from "../format";
import { type PanelStatus, useDetails, useGameStatus } from "../gameData";
import type { ShortcutGame } from "../steam/gamePage";
import { Avatar, Badge, Button, openSite, Readable, Section, Tab, Title } from "./parts";

const ENTRIES_AT_FIRST = 6;
const UNLOCKS_PER_ENTRY = 9;
const MOST_PICTURES = 30; // what fits in one row

/** Recent unlocks by the player and the players they follow. Also says so when the game has no data to show. */
export function ActivityTab({ appId, name }: ShortcutGame) {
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

  return (
    <Tab>
      {friends && friends.played.length > 0 && <Friends played={friends.played} />}
      <Feed entries={feed(progress, friends)} />
      {outdated && <div className="emu-ra-note">RetroAchievements did not answer, so this may not be up to date.</div>}
    </Tab>
  );
}

/** Like Steam's: only pictures, which open the player's profile. */
const Friends = ({ played }: { played: string[] }) => (
  <Section heading="Friends">
    <div className="emu-ra-column-label">Played previously</div>
    <Focusable className="emu-ra-card emu-ra-pictures" flow-children="row">
      {played.slice(0, MOST_PICTURES).map((username) => (
        <Focusable
          key={username}
          className="emu-ra-picture"
          onActivate={() => openSite(`user/${encodeURIComponent(username)}`)}
          onOKActionDescription="View Profile"
        >
          <Avatar username={username} />
        </Focusable>
      ))}
      {played.length > MOST_PICTURES && (
        <div className="emu-ra-picture emu-ra-more">+{number(played.length - MOST_PICTURES)}</div>
      )}
    </Focusable>
  </Section>
);

interface Entry {
  day: string;
  username: string;
  unlocks: Achievement[];
}

function Feed({ entries }: { entries: Entry[] }) {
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
            <Readable className="emu-ra-entry">
              <div className="emu-ra-entry-head">
                <Avatar username={entry.username} />
                <div>
                  <span className="emu-ra-name">{entry.username}</span> achieved
                </div>
              </div>
              <div className="emu-ra-entry-body">
                {entry.unlocks.slice(0, UNLOCKS_PER_ENTRY).map((achievement) => (
                  <div key={achievement.id} className="emu-ra-unlock">
                    <Badge achievement={achievement} />
                    <div>
                      <Title achievement={achievement} className="emu-ra-unlock-title" />
                      <div className="emu-ra-unlock-description">{achievement.description}</div>
                    </div>
                  </div>
                ))}
                {entry.unlocks.length > UNLOCKS_PER_ENTRY && (
                  <div className="emu-ra-text">and {number(entry.unlocks.length - UNLOCKS_PER_ENTRY)} more</div>
                )}
              </div>
            </Readable>
          </div>
        ))}
      </Focusable>
      {shown.length < entries.length && <Button onClick={() => showAll(true)}>Load More Activity</Button>}
    </Section>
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
