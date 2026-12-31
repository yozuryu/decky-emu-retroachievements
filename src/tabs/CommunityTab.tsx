import { Focusable } from "@decky/ui";
import { useState } from "react";
import type { Details, LeaderboardEntry, RankedUser } from "../backend";
import { count, date, number } from "../format";
import { useDetails, useGameStatus } from "../gameData";
import type { ShortcutGame } from "../steam/gamePage";
import { Avatar, Button, LoadingTab, Readable, Section, Tab } from "./parts";

const BEST_PLAYERS = 5;
const LEADERBOARDS_AT_FIRST = 5;

export function CommunityTab({ appId }: ShortcutGame) {
  const { data: community, loading } = useDetails("community", appId, useGameStatus(appId));
  if (loading) return <LoadingTab />;
  if (!community) return null;
  const { latestMasters, highScores, leaderboards, comments, totalComments } = community;
  return (
    <Tab>
      {highScores.length > 0 && (
        <Section heading="Players">
          <Focusable className="emu-ra-columns" flow-children="row">
            {latestMasters.length > 0 && <Players label="Latest Masters" users={latestMasters} />}
            <Players label="High Scores" users={highScores} />
          </Focusable>
        </Section>
      )}
      {leaderboards.length > 0 && <Leaderboards boards={leaderboards} />}
      {comments.length > 0 && (
        <Section heading={`Comments (${number(totalComments)})`}>
          <Focusable className="emu-ra-comments" flow-children="grid">
            {comments.map((comment) => (
              <Comment key={`${comment.username}/${comment.time}`} comment={comment} />
            ))}
          </Focusable>
        </Section>
      )}
    </Tab>
  );
}

const Players = ({ label, users }: { label: string; users: RankedUser[] }) => (
  <div>
    <div className="emu-ra-column-label">{label}</div>
    <Readable className="emu-ra-card emu-ra-list">
      {users.slice(0, BEST_PLAYERS).map(({ username, points, time }) => (
        <div key={username} className="emu-ra-person">
          <Avatar username={username} />
          <span className="emu-ra-name">{username}</span>
          <span>
            {count(points, "point")}
            {time ? ` · ${date(time)}` : ""}
          </span>
        </div>
      ))}
    </Readable>
  </div>
);

function Leaderboards({ boards }: { boards: Details["community"]["leaderboards"] }) {
  const [all, showAll] = useState(false);
  // The ones the player is on come first.
  const sorted = [...boards].sort((a, b) => Number(Boolean(b.own)) - Number(Boolean(a.own)));
  const shown = all ? sorted : sorted.slice(0, LEADERBOARDS_AT_FIRST);
  return (
    <Section heading="Leaderboards">
      <Focusable className="emu-ra-cards">
        {shown.map(({ id, title, description, best, own }) => (
          <Readable key={id} className="emu-ra-card emu-ra-board">
            <div>
              <div className="emu-ra-board-title">{title}</div>
              <div className="emu-ra-note">{description}</div>
            </div>
            {own && <Score entry={own} label={`You are number ${number(own.rank)}`} />}
            {best && <Score entry={best} label={`Best: ${best.username}`} />}
          </Readable>
        ))}
        {shown.length < boards.length && <Button onClick={() => showAll(true)}>Show All {boards.length}</Button>}
      </Focusable>
    </Section>
  );
}

const Score = ({ entry, label }: { entry: LeaderboardEntry; label: string }) => (
  <div className="emu-ra-board-score">
    {entry.score}
    <small>{label}</small>
  </div>
);

/** Long comments are cut short until the player selects them. */
function Comment({ comment: { username, text, time } }: { comment: Details["community"]["comments"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <Focusable
      className={open ? "emu-ra-comment emu-ra-open" : "emu-ra-comment"}
      onActivate={() => setOpen(!open)}
      onOKActionDescription={open ? "Show Less" : "Show All"}
    >
      <div className="emu-ra-comment-text">
        <div>{text}</div>
      </div>
      <div className="emu-ra-comment-foot">
        <Avatar username={username} />
        <div>
          {username}
          <small>{date(time)}</small>
        </div>
      </div>
    </Focusable>
  );
}
