// Pieces shared by the tabs, shaped like Steam's.
import { DialogButton, Focusable, Navigation, Spinner } from "@decky/ui";
import type { ComponentProps, ReactNode } from "react";
import type { Achievement } from "../backend";
import { isHardcore } from "../markers";
import { useSettings } from "../settings";
import { HighlightLayer } from "../steam/highlight";
import { styles } from "./styles";

/** Opens a page of RetroAchievements in Steam's browser. */
export const openSite = (path: string) => Navigation.NavigateToExternalWeb(`https://retroachievements.org/${path}`);

/** Steam's Focusable accepts `focusable`, but @decky/ui does not declare it. For content that can only be read. */
export const Readable = (props: ComponentProps<typeof Focusable>) => (
  <Focusable {...({ focusable: true } as object)} {...props} />
);

/** A line that scrolls to the side. */
export const Row = ({ className, children }: { className?: string; children: ReactNode }) => (
  <Focusable className={className ? `emu-ra-row ${className}` : "emu-ra-row"} flow-children="row">
    <HighlightLayer>{children}</HighlightLayer>
  </Focusable>
);

export const Tab = ({ children, before = false }: { children: ReactNode; before?: boolean }) => (
  <div className={before ? "emu-ra emu-ra-before" : "emu-ra"}>
    <style>{styles}</style>
    {children}
  </div>
);

export const Section = ({ heading, children }: { heading: string; children: ReactNode }) => (
  <div>
    <div className="emu-ra-heading">{heading}</div>
    {children}
  </div>
);

/** A tab without anything to show yet. The spinner appears after a moment, so that a short wait does not flash. */
export const LoadingTab = ({ before }: { before?: boolean }) => (
  <Tab before={before}>
    <div className="emu-ra-loading" role="status" aria-label="Loading">
      <Spinner />
    </div>
  </Tab>
);

export const Button = ({ children, onClick }: { children: ReactNode; onClick(): void }) => (
  <DialogButton className="emu-ra-button" onClick={onClick}>
    {children}
  </DialogButton>
);

export const Avatar = ({ username }: { username: string }) => (
  <img
    className="emu-ra-avatar"
    alt=""
    loading="lazy"
    src={`https://media.retroachievements.org/UserPic/${encodeURIComponent(username)}.png`}
  />
);

export const Badge = ({ achievement }: { achievement: Achievement }) => (
  <img
    className={isHardcore(achievement) ? "emu-ra-hardcore" : undefined}
    alt=""
    loading="lazy"
    src={achievement.unlocked ? achievement.badge : achievement.lockedBadge}
  />
);

export const HardcoreLabel = ({ achievement }: { achievement: Achievement }) =>
  isHardcore(achievement) ? <span className="emu-ra-label-hardcore">HARDCORE</span> : null;

const MissableLabel = ({ achievement: { unlocked, type } }: { achievement: Achievement }) =>
  useSettings().missable && !unlocked && type === "missable" ? (
    <span className="emu-ra-label-missable">MISSABLE</span>
  ) : null;

export const Title = ({ achievement, className }: { achievement: Achievement; className: string }) => (
  <div className="emu-ra-title">
    <div className={className}>{achievement.title}</div>
    <HardcoreLabel achievement={achievement} />
    <MissableLabel achievement={achievement} />
  </div>
);
