import { useEffect, useState } from "react";
import { getUsername } from "../backend";
import { reportProblem } from "../log";
import { loadSavedScan, useScan } from "../scan";
import { AccountCard, SignIn, SignOut } from "./Account";
import { Games } from "./Games";
import { SavedData } from "./SavedData";
import { styles } from "./styles";

/** The plugin's page in Decky's menu. */
export function Panel() {
  const [username, setUsername] = useState<string | null>();
  const scan = useScan();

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
      {username ? (
        <>
          <AccountCard username={username} />
          <Games scan={scan} />
          <SavedData scan={scan} />
          {/* Last, because a controller starts at the first button. */}
          <SignOut disabled={scan.running !== null} onDone={() => setUsername(null)} />
        </>
      ) : (
        <SignIn onDone={setUsername} />
      )}
    </>
  );
}
