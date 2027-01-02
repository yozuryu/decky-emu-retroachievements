import { useEffect, useState } from "react";
import { accountChanged } from "../account";
import { clearSavedData, savedData } from "../backend";
import { fileSize, number } from "../format";
import { reportProblem } from "../log";
import { forgetScan, type Scan } from "../scan";
import { Button, Section } from "./parts";

/** Shows how much the plugin keeps on the device, and clears it. */
export function SavedData({ scan: { running, time } }: { scan: Scan }) {
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof savedData>>>();
  const [busy, setBusy] = useState(false);
  const isRunning = running !== null;

  const measure = () =>
    savedData().then(setSaved, (error) => reportProblem("Could not measure the saved data.", error));

  // biome-ignore lint/correctness/useExhaustiveDependencies: a scan changes what is saved
  useEffect(() => {
    if (!isRunning) measure();
  }, [isRunning, time]);

  async function clear() {
    setBusy(true);
    try {
      await clearSavedData();
      forgetScan();
      accountChanged(); // open pages load everything again
    } catch (error) {
      reportProblem("Could not clear the saved data.", error);
    }
    await measure();
    setBusy(false);
  }

  if (!saved) return null;
  const rows = [
    ["Game Hashes", number(saved.hashes)],
    ["Game Lists", number(saved.lists)],
    ["Size", fileSize(saved.bytes)],
  ];
  return (
    <Section title="Saved Data">
      <div>
        {rows.map(([label, value]) => (
          <div key={label} className="emu-ra-saved">
            <span>{label}</span>
            <span>{value}</span>
          </div>
        ))}
      </div>
      <Button disabled={busy || isRunning || !saved.bytes} onClick={clear}>
        Clear
      </Button>
    </Section>
  );
}
