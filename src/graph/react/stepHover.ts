"use client";

import * as React from "react";
import { createStepHover, type StepHover } from "@graph/stepHover";

/**
 * A `StepHover` kept for the component's life, for a host that shows a method's
 * flowchart beside its run's timeline: hand the same one to `GraphViewer` and
 * `RunTimeline`, and a step hovered in one is highlighted in the other.
 */
export function useStepHover(): StepHover {
  const [stepHover] = React.useState(createStepHover);
  return stepHover;
}

const NEVER_CHANGES = () => () => {};
const NO_SITE = () => null;

/** The hovered step's site path, re-rendering the caller when it changes; `null` without a `StepHover`. */
export function useHoveredSite(stepHover: StepHover | null | undefined): string | null {
  return React.useSyncExternalStore(
    stepHover?.subscribe ?? NEVER_CHANGES,
    stepHover?.getSite ?? NO_SITE,
    NO_SITE,
  );
}

/**
 * The setter a view reports its own hovered step through. A view that goes away
 * under the pointer hears no leave event, so the step it had set is cleared
 * with it; one another view has set since is left alone.
 */
export function useReportStepHover(
  stepHover: StepHover | null | undefined,
): (site: string | null) => void {
  const ownRef = React.useRef<string | null>(null);
  React.useEffect(
    () => () => {
      if (ownRef.current !== null && stepHover?.getSite() === ownRef.current) {
        stepHover.setSite(null);
      }
      ownRef.current = null;
    },
    [stepHover],
  );
  return React.useCallback(
    (site: string | null) => {
      ownRef.current = site;
      stepHover?.setSite(site);
    },
    [stepHover],
  );
}
