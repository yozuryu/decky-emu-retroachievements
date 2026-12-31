import { ButtonItem, Field, PanelSection, PanelSectionRow, TextField } from "@decky/ui";
import { useEffect, useState } from "react";
import { accountChanged } from "./account";
import { getUsername, signIn, signOut } from "./backend";
import { reportProblem } from "./log";

const ERRORS = {
  "key-rejected": "RetroAchievements did not accept this key. Copy the web API key again.",
  "unknown-user": "RetroAchievements has no user with this name.",
  "no-answer": "RetroAchievements did not answer. Check the connection and try again.",
  failed: "Something went wrong. The details are in the plugin's log.",
};

// Steam ignores TextField's `bIsPassword`, but passes `type` on to the input. @decky/ui does not declare that.
const password = { type: "password" } as object;

export function AccountSettings() {
  const [account, setAccount] = useState<string | null>();
  const [username, setUsername] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof typeof ERRORS>();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (problem) {
      reportProblem("The account settings failed.", problem);
      setError("failed");
    }
    setBusy(false);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: loads the account once
  useEffect(() => {
    run(async () => setAccount(await getUsername()));
  }, []);

  const submit = () =>
    run(async () => {
      const result = await signIn(username, key);
      if ("error" in result) return setError(result.error);
      setAccount(result.username);
      setKey("");
      accountChanged();
    });

  const leave = () =>
    run(async () => {
      await signOut();
      setAccount(null);
      accountChanged();
    });

  const message = error && <PanelSectionRow>{ERRORS[error]}</PanelSectionRow>;

  if (account) {
    return (
      <PanelSection title="RetroAchievements account">
        <PanelSectionRow>
          <Field label="Signed in as">{account}</Field>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} onClick={leave}>
            Sign out
          </ButtonItem>
        </PanelSectionRow>
        {message}
      </PanelSection>
    );
  }

  return (
    <PanelSection title="RetroAchievements account">
      <PanelSectionRow>
        <TextField label="Username" value={username} onChange={(event) => setUsername(event.target.value)} />
      </PanelSectionRow>
      <PanelSectionRow>
        <TextField
          label="Web API key"
          description="On retroachievements.org, open Settings, then Applications. This is not your password."
          {...password}
          value={key}
          onChange={(event) => setKey(event.target.value)}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={busy || !username.trim() || !key.trim()} onClick={submit}>
          {busy ? "Checking..." : "Sign in"}
        </ButtonItem>
      </PanelSectionRow>
      {message}
    </PanelSection>
  );
}
