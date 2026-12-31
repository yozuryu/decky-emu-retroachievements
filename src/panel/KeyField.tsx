import { DialogButton, Focusable, TextField } from "@decky/ui";
import { useState } from "react";

/** Hides the key until the player asks to see it. Works like the password field on Steam's sign-in page. */
export function KeyField({ value, onChange }: { value: string; onChange(value: string): void }) {
  const [shown, setShown] = useState(false);
  const toggle = () => setShown((before) => !before);
  const action = shown ? "Hide Key" : "Show Key";
  // Steam ignores TextField's `bIsPassword`, but passes `type` on to the input. @decky/ui does not declare that.
  const type = { type: shown ? "text" : "password" } as object;

  return (
    <Focusable onOptionsButton={toggle} onOptionsActionDescription={action}>
      <TextField
        label="Web API key"
        {...type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inlineControls={
          <DialogButton className="emu-ra-eye" aria-label={action} onClick={toggle}>
            <Eye crossed={shown} />
          </DialogButton>
        }
      />
    </Focusable>
  );
}

const Eye = ({ crossed }: { crossed: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M2 12c2.4-4.4 5.7-6.6 10-6.6s7.6 2.2 10 6.6c-2.4 4.4-5.7 6.6-10 6.6S4.4 16.4 2 12Z" />
    <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    {crossed && <path d="M4 20 20 4" />}
  </svg>
);
