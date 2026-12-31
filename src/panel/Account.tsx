import { Navigation, TextField } from "@decky/ui";
import { useState } from "react";
import { accountChanged } from "../account";
import { signIn, signOut } from "../backend";
import { reportProblem } from "../log";
import { openSite } from "../tabs/parts";
import { Button, Note, PROBLEMS, Problem, Section } from "./parts";
import { TrophyIcon } from "./TrophyIcon";

// Steam ignores TextField's `bIsPassword`, but passes `type` on to the input. @decky/ui does not declare that.
const password = { type: "password" } as object;

/** Runs one action at a time and shows what went wrong. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS>();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setProblem(undefined);
    try {
      await action();
    } catch (error) {
      reportProblem("The account settings failed.", error);
      setProblem("failed");
    }
    setBusy(false);
  }

  return { busy, run, setProblem, message: problem && <Problem>{PROBLEMS[problem]}</Problem> };
}

export const AccountCard = ({ username }: { username: string }) => (
  <Section>
    <div className="emu-ra-account">
      <img alt="" src={`https://media.retroachievements.org/UserPic/${encodeURIComponent(username)}.png`} />
      <div>
        <div className="emu-ra-account-name">{username}</div>
        <Note>Signed in</Note>
      </div>
    </div>
  </Section>
);

export function SignIn({ onDone }: { onDone(username: string): void }) {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const { busy, run, setProblem, message } = useAction();

  const submit = () =>
    run(async () => {
      const result = await signIn(name, key);
      if ("error" in result) return setProblem(result.error);
      onDone(result.username);
      accountChanged();
    });

  return (
    <Section>
      <div className="emu-ra-account">
        <TrophyIcon />
        <div>
          <div className="emu-ra-account-name">RetroAchievements</div>
          <Note>Not signed in</Note>
        </div>
      </div>
      <TextField label="Username" value={name} onChange={(event) => setName(event.target.value)} />
      <TextField label="Web API key" {...password} value={key} onChange={(event) => setKey(event.target.value)} />
      {message}
      <Button disabled={busy || !name.trim() || !key.trim()} onClick={submit}>
        {busy ? "Checking..." : "Sign In"}
      </Button>
      <Button
        onClick={() => {
          Navigation.CloseSideMenus();
          openSite("settings");
        }}
      >
        Get Key
      </Button>
    </Section>
  );
}

export function SignOut({ disabled, onDone }: { disabled: boolean; onDone(): void }) {
  const { busy, run, message } = useAction();
  const leave = () =>
    run(async () => {
      await signOut();
      onDone();
      accountChanged();
    });

  return (
    <Section>
      {message}
      <Button disabled={busy || disabled} onClick={leave}>
        Sign Out
      </Button>
    </Section>
  );
}
