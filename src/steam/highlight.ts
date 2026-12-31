import { findVar } from "@decky/ui";
import { type ComponentType, Fragment, type ReactNode } from "react";
import { reportProblem } from "../log";

type Layer = ComponentType<{ children?: ReactNode }>;

// Not Decky's FocusRing, which finds something else in current versions of Steam.
const isLayer = (value: unknown): value is Layer =>
  typeof value === "function" &&
  ["OnForceMeasureFocusRing:", "disableFocusRing:"].every((part) => `${value}`.includes(part));

const found: Layer | undefined = findVar(isLayer);
if (!found) reportProblem("Could not find Steam's highlight, so it lags behind in rows that scroll to the side.");

/**
 * Steam draws the highlight of the selected element in the closest one of these around it. A part of the page that
 * scrolls needs its own. Otherwise the highlight follows late, and shows outside of that part.
 */
export const HighlightLayer: Layer = found ?? Fragment;
