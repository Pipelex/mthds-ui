import * as React from "react";
import {
  PROGRESS_MODE,
  RUN_PROGRESS_STATUS,
  type ProgressSnapshot,
  type RunProgressStatus,
} from "@timeline/progressSnapshot";
import type { SnapshotTimes } from "@timeline/timelineTime";
import type { SimpleProgressStrings } from "@timeline/react/styles/simple/simpleProgressStrings";

/**
 * The run's elapsed time: from its first start to the reading clock while it
 * goes on, to its last recorded moment once ended. `null` when nothing started,
 * and for a canceled run that recorded nothing after its first start: a
 * canceled invocation records no end, so how long that run took is not known.
 */
function runElapsedMs(
  status: RunProgressStatus,
  times: SnapshotTimes,
  nowMs: number | null,
): number | null {
  const recorded = times.recorded;
  if (!recorded) return null;
  if (status === RUN_PROGRESS_STATUS.RUNNING && nowMs !== null) {
    return Math.max(0, Math.max(nowMs, recorded.endMs) - recorded.startMs);
  }
  if (status === RUN_PROGRESS_STATUS.CANCELED && times.recordedMs === 0) return null;
  return times.recordedMs;
}

export interface HeadlineOptions {
  status: RunProgressStatus;
  times: SnapshotTimes;
  nowMs: number | null;
  /** On a failed run, the title of the line it failed in, when the style knows one. */
  failedIn?: string | null;
  /** Set by a style that draws nothing for a run that ended before anything started, so the headline says it. */
  saysNothingRecorded?: boolean;
}

/** Where the run stands, in words: `Working on it · 12s`, `Done in 6.4s`. The same in every style. */
export function runHeadline(
  { status, times, nowMs, failedIn = null, saysNothingRecorded = false }: HeadlineOptions,
  strings: SimpleProgressStrings,
): string {
  const elapsedMs = runElapsedMs(status, times, nowMs);
  let elapsed: string | null = null;
  if (elapsedMs !== null) {
    elapsed =
      status === RUN_PROGRESS_STATUS.RUNNING
        ? strings.elapsed(elapsedMs)
        : strings.duration(elapsedMs);
  }
  const nothing = saysNothingRecorded && times.recorded === null;
  switch (status) {
    case RUN_PROGRESS_STATUS.PENDING:
      return strings.waiting;
    case RUN_PROGRESS_STATUS.SUCCEEDED:
      return strings.done(elapsed);
    case RUN_PROGRESS_STATUS.FAILED:
      return nothing ? strings.nothingRecorded : strings.failed(failedIn, elapsed);
    case RUN_PROGRESS_STATUS.CANCELED:
      return nothing ? strings.nothingRecorded : strings.canceled(elapsed);
    case RUN_PROGRESS_STATUS.RUNNING:
      return strings.working(elapsed);
    default: {
      // A run status a later contract adds: drawn as it is.
      const unknown: string = status;
      return elapsed === null ? unknown : `${unknown} · ${elapsed}`;
    }
  }
}

export interface TimelineHeadProps {
  held: ProgressSnapshot;
  headline: string;
  /** Whether the clock the headline reads is followed, by the timeline or by its host: a running run then shows a spinner. */
  clockFollowed: boolean;
  strings: SimpleProgressStrings;
  /** What `RunTimeline` puts at the end of the head: the style switch, when shown. */
  headerEnd?: React.ReactNode;
  /** What the style adds beneath the title, on a line of its own. */
  children?: React.ReactNode;
}

/** The head every style shares: the spinner while the run works, the headline, the dry-run badge and the style switch. */
export function TimelineHead({
  held,
  headline,
  clockFollowed,
  strings,
  headerEnd,
  children,
}: TimelineHeadProps) {
  return (
    <header className="mthds-run-timeline-header">
      {clockFollowed && held.status === RUN_PROGRESS_STATUS.RUNNING && (
        <span className="mthds-run-timeline-spinner" aria-hidden="true" />
      )}
      <p
        className={`mthds-run-timeline-headline mthds-run-timeline-headline--${held.status}`}
        data-testid="run-timeline-status"
      >
        {headline}
      </p>
      {held.mode === PROGRESS_MODE.DRY && (
        <span className="mthds-run-timeline-mode">{strings.dryRun}</span>
      )}
      {headerEnd}
      {children}
    </header>
  );
}
