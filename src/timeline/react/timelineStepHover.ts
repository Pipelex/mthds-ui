"use client";

import * as React from "react";
import { matchStepSites, type StepHover } from "@graph/stepHover";
import { useHoveredSite, useReportStepHover } from "@graph/react/stepHover";

/** The `StepHover` the host handed `RunTimeline`, for whichever style draws the run; `null` without one. */
export const StepHoverContext = React.createContext<StepHover | null>(null);

const NONE: ReadonlySet<string> = new Set();

/** The sites highlighted among the lines drawn. A line reads it to mark itself. */
export const HoveredSitesContext = React.createContext<ReadonlySet<string>>(NONE);

/** The attribute naming the site of the step an element stands for, which the pointer is read against. */
export const STEP_SITE_ATTRIBUTE = "data-step-site";

/** What a style's container needs to take part in the shared hover. */
export interface TimelineStepHover {
  /** The drawn sites the hovered step highlights. */
  hovered: ReadonlySet<string>;
  /** The container's pointer handlers; none without a `StepHover`. */
  handlers: Pick<React.HTMLAttributes<HTMLElement>, "onMouseOver" | "onMouseLeave">;
}

/**
 * A timeline style's side of the shared hover. The container listens for all of
 * its lines, which nest: the step hovered is the innermost element under the
 * pointer that names one, so a line's children are never taken for the line.
 */
export function useTimelineStepHover(drawnSites: ReadonlySet<string>): TimelineStepHover {
  const stepHover = React.useContext(StepHoverContext);
  const site = useHoveredSite(stepHover);
  const report = useReportStepHover(stepHover);
  const hovered = React.useMemo(
    () => (site === null ? NONE : new Set(matchStepSites(site, drawnSites))),
    [site, drawnSites],
  );
  const handlers = React.useMemo<TimelineStepHover["handlers"]>(
    () =>
      stepHover
        ? {
            onMouseOver: (event) => {
              const line = (event.target as Element).closest(`[${STEP_SITE_ATTRIBUTE}]`);
              report(line?.getAttribute(STEP_SITE_ATTRIBUTE) ?? null);
            },
            onMouseLeave: () => report(null),
          }
        : {},
    [stepHover, report],
  );
  return { hovered, handlers };
}
