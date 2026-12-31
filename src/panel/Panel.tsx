import { useEffect, useState } from "react";
import { getUsername } from "../backend";
import { reportProblem } from "../log";
import { loadSavedScan, useScan } from "../scan";
import { AccountCard, SignIn, SignOut } from "./Account";
import { AchievementSettings } from "./AchievementSettings";
import { Games } from "./Games";
import { LibrarySettings } from "./LibrarySettings";
import { SavedData } from "./SavedData";
import { styles } from "./styles";
import { UpdateCard, useVersion, Version } from "./Updates";

/** The plugin's page in Decky's menu. */
export function Panel() {
  const [username, setUsername] = useState<string | null>();
  const scan = useScan();
  const { asked, ...version } = useVersion();
  const update = version.version?.update;
  const scanning = scan.running !== null;

  useEffect(() => {
    getUsername().then(setUsername, (error) => {
      reportProblem("Could not load the account.", error);
      setUsername(null);
    });
    loadSavedScan().catch((error) => reportProblem("Could not load the last scan.", error));
  }, []);

  if (username === undefined) return null;
  return (
    <>
      <style>{styles}</style>
      {update && !asked && <UpdateCard update={update} disabled={scanning} />}
      {username ? (
        <>
          <AccountCard username={username} />
          <Games scan={scan} />
          <AchievementSettings />
          <LibrarySettings />
          <SavedData scan={scan} />
          <Version {...version} scanning={scanning} />
          {/* Last, because a controller starts at the first button. */}
          <SignOut disabled={scanning} onDone={() => setUsername(null)} />
        </>
      ) : (
        <>
          <SignIn onDone={setUsername} />
          <LibrarySettings />
          <Version {...version} scanning={scanning} />
        </>
      )}
    </>
  );
}
