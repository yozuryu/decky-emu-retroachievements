import { Focusable, Navigation, SidebarNavigation } from "@decky/ui";
import type { ScannedGame } from "../backend";
import { count } from "../format";
import { useScan } from "../scan";
import { groupGames } from "./groups";
import { Note } from "./parts";
import { styles } from "./styles";

export const GAMES_ROUTE = "/emu-retroachievements/games";

export function openGames(group: string) {
  Navigation.CloseSideMenus();
  Navigation.Navigate(`${GAMES_ROUTE}/${group}`);
}

/** A page of its own, because a library can have hundreds of games. */
export function GamesPage() {
  const { groups } = groupGames(useScan().games);
  // Steam's sidebar crashes without pages. The player can clear the saved data while this page is open.
  if (!groups.length) {
    return (
      <div className="emu-ra-no-games">
        <style>{styles}</style>
        No scanned games
      </div>
    );
  }
  return (
    <>
      <style>{styles}</style>
      <SidebarNavigation
        title="RetroAchievements"
        showTitle
        pages={groups.map(({ id, label, color, games }) => ({
          route: `${GAMES_ROUTE}/${id}`,
          title: label,
          icon: (
            <svg viewBox="0 0 24 24" fill={color} aria-hidden="true">
              <circle cx="12" cy="12" r="6" />
            </svg>
          ),
          content: (
            <Focusable className="emu-ra-groups">
              <Note>{count(games.length, "game")}</Note>
              {games.map((game) => (
                <Game key={game.appId} {...game} />
              ))}
            </Focusable>
          ),
        }))}
      />
    </>
  );
}

const Game = ({ appId, name, status }: ScannedGame) => (
  <Focusable
    className="emu-ra-scanned"
    onActivate={() => Navigation.Navigate(`/library/app/${appId}`)}
    onOKActionDescription="View Game"
  >
    <div>{name}</div>
    <Note>{describe(status)}</Note>
  </Focusable>
);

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
