import { useEffect, useState } from "react";
import { checkForUpdate, type Update, type VersionCheck } from "../backend";
import { reportProblem } from "../log";
import { installUpdate } from "../updates";
import { Button, Section } from "./parts";

/** Looks for a new version when the menu opens. The backend asks GitHub at most once a day for that. */
export function useVersion() {
  const [version, setVersion] = useState<VersionCheck>();
  const [busy, setBusy] = useState(false);

  async function check(again: boolean) {
    setBusy(true);
    try {
      setVersion(await checkForUpdate(again));
    } catch (error) {
      reportProblem("Could not look for an update.", error);
    }
    setBusy(false);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the menu opens
  useEffect(() => {
    check(false);
  }, []);

  return { version, busy, check: () => check(true) };
}

/** Stands at the top of the menu when there is a new version. */
export const UpdateCard = ({ update, disabled }: { update: Update; disabled: boolean }) => (
  <Section>
    <div className="emu-ra-update">
      <span>Update available</span>
      <span>{update.version}</span>
    </div>
    <Button
      disabled={disabled}
      onClick={() => installUpdate(update).catch((error) => reportProblem("Could not start the update.", error))}
    >
      Update
    </Button>
  </Section>
);

export function Version({ version, busy, check }: ReturnType<typeof useVersion>) {
  if (!version) return null;
  const { current, update, failed } = version;
  return (
    <Section title="Version">
      <div className="emu-ra-saved">
        <span>{failed ? "Could not check for updates" : update ? "Update available" : "Up to date"}</span>
        <span>{current}</span>
      </div>
      <Button disabled={busy} onClick={check}>
        {busy ? "Checking..." : "Check for Updates"}
      </Button>
    </Section>
  );
}
