import { useEffect, useState } from "react";
import { checkForUpdate, type Update, type VersionCheck } from "../backend";
import { reportProblem } from "../log";
import { installUpdate } from "../updates";
import { Button, Section } from "./parts";

/** Looks for a new version when the menu opens. The backend asks GitHub at most once a day for that. */
export function useVersion() {
  const [version, setVersion] = useState<VersionCheck>();
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);

  async function check(again: boolean) {
    setBusy(true);
    setAsked(again);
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

  return { version, busy, asked, check: () => check(true) };
}

const install = (update: Update) => {
  installUpdate(update).catch((error) => reportProblem("Could not start the update.", error));
};

const NewVersion = ({ update }: { update: Update }) => (
  <div className="emu-ra-update">
    <span>Update available</span>
    <span>{update.version}</span>
  </div>
);

/** Stands at the top of the menu when there turns out to be a new version as it opens. */
export const UpdateCard = ({ update, disabled }: { update: Update; disabled: boolean }) => (
  <Section>
    <NewVersion update={update} />
    <Button disabled={disabled} onClick={() => install(update)}>
      Update
    </Button>
  </Section>
);

type VersionProps = Omit<ReturnType<typeof useVersion>, "asked"> & { scanning: boolean };

/** Its button turns into the one that updates, so that the player finds it where they asked. */
export function Version({ version, busy, check, scanning }: VersionProps) {
  if (!version) return null;
  const { current, update, failed } = version;
  return (
    <Section title="Version">
      <div className="emu-ra-saved">
        <span>{failed ? "Could not check for updates" : update ? "Current version" : "Up to date"}</span>
        <span>{current}</span>
      </div>
      {update && <NewVersion update={update} />}
      <Button disabled={busy || (update !== null && scanning)} onClick={update ? () => install(update) : check}>
        {busy ? "Checking..." : update ? "Update" : "Check for Updates"}
      </Button>
    </Section>
  );
}
