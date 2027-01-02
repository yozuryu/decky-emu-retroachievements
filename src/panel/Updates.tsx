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

const install = (update: Update) => {
  installUpdate(update).catch((error) => reportProblem("Could not start the update.", error));
};

type VersionProps = ReturnType<typeof useVersion> & { scanning: boolean };

/** Its button turns into the one that updates, so that the player finds it where they asked. */
export function Version({ version, busy, check, scanning }: VersionProps) {
  if (!version) return null;
  const { current, update, failed } = version;
  return (
    <Section title="Version">
      <div className="emu-ra-saved">
        <span>{failed ? "Could not check for updates" : update ? "Current Version" : "Up to date"}</span>
        <span>{current}</span>
      </div>
      {update && (
        <div className="emu-ra-update">
          <span>Update Available</span>
          <span>{update.version}</span>
        </div>
      )}
      <Button disabled={busy || (update !== null && scanning)} onClick={update ? () => install(update) : check}>
        {busy ? "Checking..." : update ? "Update" : "Check for Updates"}
      </Button>
    </Section>
  );
}
