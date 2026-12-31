// Pieces shared by the sections of the panel in Decky's menu, which is only 268 pixels wide.
import { DialogButton, Focusable, PanelSection } from "@decky/ui";
import type { ReactNode } from "react";

export const Section = ({ title, children }: { title?: string; children: ReactNode }) => (
  <PanelSection title={title}>
    <Focusable className="emu-ra-panel">{children}</Focusable>
  </PanelSection>
);

interface ButtonProps {
  children: ReactNode;
  disabled?: boolean;
  onClick(): void;
}

export const Button = ({ children, disabled, onClick }: ButtonProps) => (
  <DialogButton className="emu-ra-panel-button" disabled={disabled} onClick={onClick}>
    {children}
  </DialogButton>
);

export const Note = ({ children }: { children: ReactNode }) => <div className="emu-ra-panel-note">{children}</div>;
export const Problem = ({ children }: { children: ReactNode }) => (
  <div className="emu-ra-panel-problem">{children}</div>
);

export const PROBLEMS = {
  "key-rejected": "RetroAchievements did not accept this key.",
  "unknown-user": "User not found.",
  "no-answer": "RetroAchievements did not answer.",
  failed: "Something went wrong.",
};
