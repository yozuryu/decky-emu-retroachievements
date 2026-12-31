import { Focusable, Navigation } from "@decky/ui";
import type { ReactNode } from "react";
import { count, duration, releaseDate } from "../format";
import { useDetails, useGame } from "../gameData";
import type { ShortcutGame } from "../steam/gamePage";
import { Button, Readable, Section, Tab } from "./parts";

const SITE = "https://retroachievements.org";

/** Takes the place of Steam's "detailed information is unavailable" once there is something better to show. */
export function GameInfoTab({ appId, children }: ShortcutGame & { children?: ReactNode }) {
  const game = useGame(appId);
  const { data: progress } = useDetails("progress", appId, game);
  const { data: times } = useDetails("times", appId, game);
  if (!game || !progress) return children;

  const { boxArt, developer, publisher, genre, released, releasedPrecision, players, forumTopic, sets } = progress;
  const screenshots = progress.screenshots.filter((image) => image !== null);
  const rows: [label: string, value: string | false | null][] = [
    ["System", game.system],
    ["Developer", developer],
    ["Publisher", publisher],
    ["Genre", genre],
    ["Release Date", released !== null && releaseDate(released, releasedPrecision)],
    ["Usual Time to Beat", times?.beat ? duration(times.beat) : null],
    ["Usual Time to Master", times?.master ? duration(times.master) : null],
  ];
  const facts = [
    count(game.achievements, "Achievement"),
    count(game.points, "Point"),
    ...(sets.length > 1 ? [count(sets.length - 1, "Subset")] : []),
    count(players, "Player"),
  ];
  const visit = (path: string) => () => Navigation.NavigateToExternalWeb(`${SITE}/${path}`);

  return (
    <Tab>
      <Readable className="emu-ra-info">
        {boxArt ? <img className="emu-ra-cover" alt="" src={boxArt} /> : <div />}
        <div>
          <div className="emu-ra-info-title">{game.title}</div>
          {rows.map(
            ([label, value]) =>
              value && (
                <div key={label} className="emu-ra-info-row">
                  {label}: <span>{value}</span>
                </div>
              ),
          )}
        </div>
        <div className="emu-ra-facts">
          {facts.map((fact) => (
            <div key={fact}>{fact}</div>
          ))}
        </div>
      </Readable>
      <Focusable className="emu-ra-buttons" flow-children="row">
        <Button onClick={visit(`game/${game.id}`)}>RetroAchievements Page</Button>
        {forumTopic && <Button onClick={visit(`forums/topic/${forumTopic}`)}>Discussions</Button>}
      </Focusable>
      {screenshots.length > 0 && (
        <Section heading="Screenshots">
          <Readable className="emu-ra-screenshots">
            {screenshots.map((image) => (
              <img key={image} alt="" loading="lazy" src={image} />
            ))}
          </Readable>
        </Section>
      )}
    </Tab>
  );
}
