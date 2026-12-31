// Adds something to the covers of non-Steam games in Steam's library. docs/NOTES.md records how this was found.
import { afterPatch, findVar, type Patch } from "@decky/ui";
import type { Component, ReactElement } from "react";
import { type AppOverview, isShortcut, type ReportProblem } from "./gamePage";
import { Slot } from "./Slot";

type Cover = Component<{ app?: AppOverview }>;

// Steam has one class for upright covers, and one for the wide cover of the latest game on the home screen. The methods
// are those that run once the picture is there.
const COVERS = ["OnVerticalCapsuleLoad", "OnLandscapeImageLoaded"];

const isCover = (value: unknown, method: string): boolean =>
  typeof value === "function" &&
  Boolean(value.prototype?.isReactComponent) &&
  typeof value.prototype.GetAssetImage === "function" &&
  typeof value.prototype[method] === "function";

/** `draw` is placed on top of the cover, which it can position itself in. Returns a function that removes all of it. */
export function connectCovers(draw: (appId: number) => ReactElement, report: ReportProblem): () => void {
  const covers = new Set<Component>();
  let enabled = true;

  function stop(reason: string, error?: unknown) {
    if (!enabled) return;
    enabled = false;
    report(reason, error);
  }

  function withBadge(cover: Cover, rendered: ReactElement) {
    const { app } = cover.props;
    if (!enabled || !app || !isShortcut(app)) return rendered;
    return (
      <>
        {rendered}
        <Slot
          key={app.appid}
          owner={cover}
          owners={covers}
          onCrash={(error) => stop("The console badge crashed and is off until the plugin reloads.", error)}
        >
          {draw(app.appid)}
        </Slot>
      </>
    );
  }

  const patches: Patch[] = [];
  for (const method of COVERS) {
    const CoverClass = findVar((value) => isCover(value, method));
    if (!CoverClass) {
      report(`Could not find Steam's covers with ${method}. They have no console badge.`);
      continue;
    }
    patches.push(
      afterPatch(CoverClass.prototype, "render", function (this: Cover, _args, rendered) {
        try {
          return withBadge(this, rendered);
        } catch (error) {
          stop("Steam's covers are not built as expected.", error);
          return rendered;
        }
      }),
    );
  }

  return () => {
    enabled = false;
    for (const cover of covers) cover.forceUpdate();
    for (const patch of patches) patch.unpatch();
  };
}
