// How special achievements are told apart, in the tabs and on Steam's own page.
import type { Achievement } from "./backend";

export const isHardcore = ({ unlocked, hardcore }: Achievement) => Boolean(unlocked) && hardcore;

/** The percentage of players to show: of those who have it in hardcore mode too, if that is how it was unlocked. */
export const shownRate = (achievement: Achievement) =>
  isHardcore(achievement) ? achievement.hardcoreRate : achievement.rate;

const label = (border: string, text: string) => `flex-shrink: 0; align-self: center; padding: 0 5px;
  border: 1px solid ${border}; border-radius: 2px; font-size: 10px; line-height: 14px; font-weight: 700;
  letter-spacing: 0.5px; color: ${text};`;

/** RetroAchievements' own sign for it. The word is needed too, as Steam gives rare achievements a golden glow. */
export const hardcoreFrame = "box-shadow: 0 0 0 2px #cc9a00;";
export const hardcoreLabel = label("#cc9a00", "#e5b143");
export const missableLabel = label("#c9573f", "#ef8a72");
