// Pieces shared by the tabs, shaped like Steam's.
import { DialogButton, Focusable, Navigation } from "@decky/ui";
import type { ComponentProps, ReactNode } from "react";
import type { Achievement } from "../backend";
import { isHardcore } from "../hardcore";
import { styles } from "./styles";

/** Opens a page of RetroAchievements in Steam's browser. */
export const openSite = (path: string) => Navigation.NavigateToExternalWeb(`https://retroachievements.org/${path}`);

/** Steam's Focusable accepts `focusable`, but @decky/ui does not declare it. For content that can only be read. */
export const Readable = (props: ComponentProps<typeof Focusable>) => (
  <Focusable {...({ focusable: true } as object)} {...props} />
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

export const Title = ({ achievement, className }: { achievement: Achievement; className: string }) => (
  <div className="emu-ra-title">
    <div className={className}>{achievement.title}</div>
    {isHardcore(achievement) && <div className="emu-ra-label-hardcore">HARDCORE</div>}
  </div>
);
