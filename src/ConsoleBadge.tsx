// The mark on a game's cover that says which console it is for.
import { type CSSProperties, type ReactNode, useState } from "react";
import type { Corner, Edge, Settings } from "./backend";
import { type Console, useConsole } from "./consoles";
import { useSettings } from "./settings";

type Look = Pick<Settings, "badgeStyle" | "badgeCorner" | "badgeEdge" | "badgeName">;

const FOLD = 78;
const FOLD_ANGLES: Record<Corner, number> = {
  "bottom-right": 135,
  "bottom-left": 225,
  "top-left": 315,
  "top-right": 45,
};
const LETTERS: CSSProperties = {
  color: "#fff",
  fontSize: "11px",
  fontWeight: 800,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  textShadow: "0 1px 2px #000",
  whiteSpace: "nowrap",
};
/** How many letters fit next to the icon on a spine across the cover. Longer names are written smaller. */
const SPINE_LETTERS = 13;
const OUTLINE = "drop-shadow(0 0 1px #fffc) drop-shadow(0 0 1px #fff8) drop-shadow(0 2px 4px #000)";

/** Puts something in a corner, `x` and `y` pixels from its sides. */
function inCorner(corner: Corner, x: number, y: number): CSSProperties {
  const [vertical, horizontal] = corner.split("-");
  return { position: "absolute", [vertical]: y, [horizontal]: x };
}

/** RetroAchievements' icon, 32 pixels wide, or something else while there is none, such as without a connection. */
function Icon({ console, style, children }: { console: Console; style?: CSSProperties; children?: ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (!console.icon || failed) return children;
  return (
    <img
      src={console.icon}
      alt=""
      style={{ width: "32px", height: "32px", imageRendering: "pixelated", ...style }}
      onError={() => setFailed(true)}
    />
  );
}

function Fold({ console, corner }: { console: Console; corner: Corner }) {
  const angle = `${FOLD_ANGLES[corner]}deg`;
  const inwards = { x: corner.endsWith("right") ? -3 : 3, y: corner.startsWith("bottom") ? -3 : 3 };
  // The name follows the fold, and is never upside down.
  const slant = corner === "bottom-right" || corner === "top-left" ? -45 : 45;
  return (
    <div
      style={{
        ...inCorner(corner, 0, 0),
        width: FOLD,
        height: FOLD,
        filter: `drop-shadow(${inwards.x}px ${inwards.y}px 6px #0009)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: [
            `linear-gradient(${angle}, #0000 calc(50% - 1px), #ffffffd9 calc(50% - 1px) calc(50% + 1px), #ffffff40 calc(50% + 1px), #fff0 72%)`,
            `linear-gradient(${angle}, #0000 50%, ${console.bright} 50%, ${console.dark})`,
          ].join(", "),
        }}
      />
      <Icon console={console} style={{ ...inCorner(corner, 5, 6), filter: "drop-shadow(0 2px 2px #0008)" }}>
        <div
          style={{
            ...LETTERS,
            ...inCorner(corner, -FOLD / 2 + 26, 18),
            width: FOLD,
            fontSize: "10px",
            letterSpacing: 0,
            lineHeight: "16px",
            textAlign: "center",
            transform: `rotate(${slant}deg)`,
          }}
        >
          {console.short}
        </div>
      </Icon>
    </div>
  );
}

function Spine({ console, edge, name }: { console: Console; edge: Edge; name: string }) {
  const isUpright = edge === "left" || edge === "right";
  const { bright, dark } = console;
  const across = isUpright ? "to top" : "to right";
  const inner = { top: "Bottom", bottom: "Top", left: "Right", right: "Left" }[edge];
  const shade = { top: "0 8px", bottom: "0 -8px", left: "8px 0", right: "-8px 0" }[edge];
  return (
    <div
      style={{
        position: "absolute",
        ...(isUpright ? { top: 0, bottom: 0, width: "34px" } : { left: 0, right: 0, height: "34px" }),
        [edge]: 0,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: isUpright ? "column-reverse" : "row",
        alignItems: "center",
        gap: "8px",
        padding: isUpright ? "6px 0" : "0 6px",
        background: `linear-gradient(${across}, ${bright}, ${dark}f2 60%, #0a0d14e6)`,
        [`border${inner}`]: `2px solid ${bright}`,
        boxShadow: `${shade} 18px #0008`,
      }}
    >
      <Icon console={console} style={{ flexShrink: 0, filter: "drop-shadow(0 2px 3px #000a)" }} />
      <div
        style={{
          ...LETTERS,
          fontSize: `${Math.min(11, (11 * SPINE_LETTERS) / name.length)}px`,
          overflow: "hidden",
          textOverflow: "ellipsis",
          ...(isUpright && { writingMode: "vertical-rl", transform: "rotate(180deg)" }),
        }}
      >
        {name}
      </div>
    </div>
  );
}

const Plain = ({ console, corner }: { console: Console; corner: Corner }) => (
  <Icon console={console} style={{ ...inCorner(corner, 6, 6), filter: OUTLINE }}>
    <div style={{ ...LETTERS, ...inCorner(corner, 8, 8), textShadow: "0 0 3px #000, 0 1px 4px #000" }}>
      {console.short}
    </div>
  </Icon>
);

/** Fills the cover it is placed in, and lets everything through to it. */
export function Badge({ console, badgeStyle, badgeCorner, badgeEdge, badgeName }: Look & { console: Console }) {
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      {badgeStyle === "fold" && <Fold console={console} corner={badgeCorner} />}
      {badgeStyle === "spine" && <Spine console={console} edge={badgeEdge} name={console[badgeName]} />}
      {badgeStyle === "plain" && <Plain console={console} corner={badgeCorner} />}
    </div>
  );
}

function BadgeOf({ appId, look }: { appId: number; look: Look }) {
  const console = useConsole(appId);
  return console && <Badge console={console} {...look} />;
}

/** The badge of one game. Shows nothing if the player does not want any, or if the game is not emulated. */
export function ConsoleBadge({ appId }: { appId: number }) {
  const settings = useSettings();
  return settings.badge ? <BadgeOf appId={appId} look={settings} /> : null;
}
