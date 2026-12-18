"use client";

import * as React from "react";
import type { Problem } from "mthds/errors";
import {
  timestampMs,
  type ProgressDegradation,
  type ProgressSnapshot,
} from "@timeline/progressSnapshot";
import {
  SIMPLE_LINE_KIND,
  SIMPLE_LINE_STATE,
  SIMPLE_RUN_NOTE_REASON,
  buildSimpleProgress,
  simpleProgressChanges,
  type SimpleLineState,
  type SimpleOutcome,
  type SimpleProgress,
  type SimpleProgressChange,
  type SimpleProgressLine,
  type SimpleRunNote,
} from "@timeline/styles/simpleProgress";
import type { TimelinePipeRegistry } from "@timeline/styles/registryJoin";
import type { MethodReadings } from "@timeline/styles/methodReadings";
import { invocationTimes, type SnapshotTimes } from "@timeline/timelineTime";
import { drawnLineSites, siteOfLine } from "@timeline/styles/lineSites";
import { HoveredSitesContext, useTimelineStepHover } from "@timeline/react/timelineStepHover";
import { TimelineHead, runHeadline } from "@timeline/react/TimelineHead";
import {
  DEFAULT_SIMPLE_PROGRESS_STRINGS,
  type SimpleProgressStrings,
} from "./simpleProgressStrings";

/**
 * What `RunTimeline` hands the simple style: the snapshot it holds and its
 * stream, the reading clock and the reader's expansion, which every style
 * shares, and its own props.
 */
export interface SimpleProgressViewProps {
  held: ProgressSnapshot;
  stream: string;
  /** Every timestamp of the snapshot, parsed once. */
  times: SnapshotTimes;
  /** The reading clock, and whether it ticks on its own. */
  nowMs: number | null;
  ticking: boolean;
  /** Whether that clock is followed, by the timeline or by its host. */
  clockFollowed: boolean;
  /** The lines the reader opened or closed, by key. */
  expanded: Readonly<Record<string, boolean>>;
  onToggle: (key: string, expanded: boolean) => void;
  pipeRegistry?: TimelinePipeRegistry;
  /** How the method reads, carried on each line as data; this style draws nothing from it. */
  readings?: MethodReadings;
  entryPipeRef?: string;
  wideParallelThreshold?: number;
  /** The container's classes and palette, which `RunTimeline` resolves for every style. */
  containerClassName: string;
  containerStyle: React.CSSProperties;
  /** What `RunTimeline` puts at the end of the header: the style menu, when shown. */
  headerEnd?: React.ReactNode;
  strings?: SimpleProgressStrings;
}

/** A state's mark: drawn, never a glyph, so it reads the same in every font. */
export function StateMark({ state }: { state: SimpleLineState }) {
  let shape: React.ReactNode = null;
  switch (state) {
    case SIMPLE_LINE_STATE.DONE:
      shape = <path d="M3.5 6.2 5.3 8l3.4-3.8" fill="none" strokeWidth="1.6" />;
      break;
    case SIMPLE_LINE_STATE.FAILED:
      shape = <path d="M4 4l4 4M8 4l-4 4" fill="none" strokeWidth="1.6" />;
      break;
    case SIMPLE_LINE_STATE.SKIPPED:
      shape = <path d="M3.8 6h4.4" fill="none" strokeWidth="1.4" />;
      break;
    case SIMPLE_LINE_STATE.STOPPED:
      shape = <rect x="4" y="4" width="4" height="4" rx="0.5" />;
      break;
    case SIMPLE_LINE_STATE.NOT_RUN:
      shape = <path d="M3.8 6h4.4" fill="none" strokeWidth="1.2" />;
      break;
    default:
      shape = null;
  }
  return (
    <svg
      className={`mthds-simple-progress-mark mthds-simple-progress-mark--${state}`}
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="mthds-simple-progress-mark-ring" cx="6" cy="6" r="5.2" />
      {state === SIMPLE_LINE_STATE.RUNNING && (
        <path className="mthds-simple-progress-mark-arc" d="M6 0.8a5.2 5.2 0 0 1 5.2 5.2" />
      )}
      {shape}
    </svg>
  );
}

/** The platform's own words, behind a disclosure. */
function Details({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="mthds-simple-progress-details">
      <summary>{label}</summary>
      <div className="mthds-simple-progress-details-body">{children}</div>
    </details>
  );
}

function ProblemDetails({
  problem,
  strings,
}: {
  problem: Problem;
  strings: SimpleProgressStrings;
}) {
  const nextStep = problem.next_step?.detail;
  return (
    <Details label={strings.details}>
      <p>{problem.detail}</p>
      {nextStep && <p>{nextStep}</p>}
    </Details>
  );
}

function untilOf(degradation: ProgressDegradation, strings: SimpleProgressStrings): string | null {
  const ms = timestampMs(degradation.ends_at);
  return ms === null ? null : strings.clockTime(ms);
}

interface NoteProps {
  tone: "warning" | "error" | "muted";
  children: React.ReactNode;
}

function Note({ tone, children }: NoteProps) {
  return (
    <div className={`mthds-simple-progress-note mthds-simple-progress-note--${tone}`}>
      {children}
    </div>
  );
}

/**
 * A line's health, worded: trying again, stuck, or the problem it failed with.
 * A line that counts items, a for-each line or a branch step, says how many of
 * its items are in trouble, `item` being what one is called.
 */
function HealthNotes({
  line,
  item,
  strings,
}: {
  line: SimpleProgressLine;
  item: string | null;
  strings: SimpleProgressStrings;
}) {
  const health = line.health;
  if (!health) return null;
  const notes: React.ReactNode[] = [];
  if (health.problem) {
    notes.push(
      <Note key="problem" tone="error">
        <p>{health.problem.title}</p>
        <ProblemDetails problem={health.problem} strings={strings} />
      </Note>,
    );
  }
  if (health.retryingItems > 0) {
    notes.push(
      <Note key="retrying" tone="warning">
        <p>{strings.tryingAgainItems(health.retryingItems, item)}</p>
      </Note>,
    );
  } else if (health.retryAttempt !== null) {
    notes.push(
      <Note key="retrying" tone="warning">
        <p>{strings.tryingAgain(health.retryAttempt)}</p>
      </Note>,
    );
  }
  if (health.degradation) {
    const until = untilOf(health.degradation, strings);
    notes.push(
      <Note key="stuck" tone="warning">
        <p>
          {health.stuckItems > 0
            ? strings.havingTroubleItems(health.stuckItems, item, until)
            : strings.havingTrouble(until)}
        </p>
        <Details label={strings.details}>
          <p>{health.degradation.message}</p>
        </Details>
      </Note>,
    );
  }
  return notes.length > 0 ? <div className="mthds-simple-progress-notes">{notes}</div> : null;
}

/** A batch's determinate bar and its counts in words. */
function BatchCounts({
  line,
  strings,
}: {
  line: SimpleProgressLine;
  strings: SimpleProgressStrings;
}) {
  const counts = line.counts;
  if (!counts || counts.total <= 0) return null;
  const share = (count: number) => `${(Math.min(count, counts.total) / counts.total) * 100}%`;
  // The contract counts a skipped item as done; the reader counts it apart, so
  // that what is done, failed, skipped and going on adds up to the total.
  const skipped = Math.min(line.skippedItems, counts.done);
  const finished = counts.done - skipped;
  const text = strings.batchCounts(finished, counts.total, counts.running, counts.failed, skipped);
  const segments = [
    ["done", finished],
    ["skipped", skipped],
    ["failed", counts.failed],
    ["running", counts.running],
  ] as const;
  return (
    <div className="mthds-simple-progress-batch">
      <div
        className="mthds-simple-progress-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={counts.total}
        aria-valuenow={finished}
        aria-valuetext={text}
      >
        {segments.map(([name, count]) =>
          count > 0 ? (
            <span
              key={name}
              className={`mthds-simple-progress-bar-${name}`}
              style={{ width: share(count) }}
            />
          ) : null,
        )}
      </div>
      <span className="mthds-simple-progress-counts" aria-hidden="true">
        {text}
      </span>
    </div>
  );
}

const TALLY_ORDER = [
  SIMPLE_LINE_STATE.DONE,
  SIMPLE_LINE_STATE.RUNNING,
  SIMPLE_LINE_STATE.FAILED,
  SIMPLE_LINE_STATE.SKIPPED,
  SIMPLE_LINE_STATE.STOPPED,
] as const;

/** A branch step's items at each state: a mark and a count each. */
function Tally({ line, strings }: { line: SimpleProgressLine; strings: SimpleProgressStrings }) {
  const tally = line.tally;
  if (!tally) return null;
  return (
    <span className="mthds-simple-progress-tally">
      {TALLY_ORDER.filter((state) => tally[state] > 0).map((state) => (
        <span key={state} className="mthds-simple-progress-tally-entry" aria-hidden="true">
          <StateMark state={state} />
          {tally[state]}
        </span>
      ))}
      <span className="mthds-run-timeline-sr">{`, ${strings.tally(tally)}`}</span>
    </span>
  );
}

/** A line's duration once ended, its elapsed time while it runs, or its state where it has neither. */
function timeText(
  line: SimpleProgressLine,
  nowMs: number | null,
  strings: SimpleProgressStrings,
): string | null {
  if (
    line.state === SIMPLE_LINE_STATE.SKIPPED ||
    line.state === SIMPLE_LINE_STATE.STOPPED ||
    line.state === SIMPLE_LINE_STATE.NOT_RUN
  ) {
    return strings.state[line.state];
  }
  const invocation = line.invocation;
  if (!invocation || line.kind === SIMPLE_LINE_KIND.NOW) return null;
  const times = invocationTimes(invocation);
  if (times.startedMs === null) return null;
  if (times.endedMs !== null) return strings.duration(times.endedMs - times.startedMs);
  if (line.state === SIMPLE_LINE_STATE.RUNNING && nowMs !== null) {
    return strings.duration(nowMs - times.startedMs);
  }
  return null;
}

/**
 * What a style built on the simple one's lines adds to each of them, at any
 * depth. The simple style adds nothing. The object is handed to memoized
 * lines, so a style keeps the same one while what it draws stays the same.
 */
export interface LineMarks {
  /** A class of its own on the line. */
  className?: (line: SimpleProgressLine) => string | null;
  /** Between the state's mark and the title. */
  before?: (line: SimpleProgressLine) => React.ReactNode;
  /** After the title, its tags and its outcome. */
  after?: (line: SimpleProgressLine) => React.ReactNode;
  /** Under the row, above the line's counts and notes. */
  beneath?: (line: SimpleProgressLine) => React.ReactNode;
}

interface LineViewProps {
  line: SimpleProgressLine;
  /** What one of the items is called, on a line that counts them: its own on a for-each line, its batch's on a branch step. */
  item: string | null;
  /**
   * The reading clock, handed only to a line that runs or holds a drawn line
   * that runs, so the others stay as they are while it ticks.
   */
  nowMs: number | null;
  onToggle: (key: string, expanded: boolean) => void;
  strings: SimpleProgressStrings;
  marks?: LineMarks;
}

/** Whether a line runs, or holds a drawn line that runs: what decides that it is handed the clock. */
function followsClock(line: SimpleProgressLine): boolean {
  return line.state === SIMPLE_LINE_STATE.RUNNING || line.children.some(followsClock);
}

/** What one of a child's items is called: its own on a for-each line, else its parent's on a for-each line's branch step. */
function itemOfChild(parent: SimpleProgressLine, child: SimpleProgressLine): string | null {
  if (child.kind === SIMPLE_LINE_KIND.FOR_EACH) return child.forEachItem;
  return parent.kind === SIMPLE_LINE_KIND.FOR_EACH ? parent.forEachItem : null;
}

/**
 * An outcome's class: its tone's, as the model stores it by the one rule
 * every view colours an outcome by (`outcomeTone`), and none for an outcome
 * with no tone, which keeps the line's own colour.
 */
function outcomeClass(outcome: SimpleOutcome): string {
  const base = "mthds-simple-progress-outcome";
  return outcome.tone === null ? base : `${base} ${base}--${outcome.tone}`;
}

const LineView = React.memo(function LineView({
  line,
  item,
  nowMs,
  onToggle,
  strings,
  marks,
}: LineViewProps) {
  const time = timeText(line, line.state === SIMPLE_LINE_STATE.RUNNING ? nowMs : null, strings);
  const site = siteOfLine(line);
  const isHovered = React.useContext(HoveredSitesContext).has(site ?? "");
  const classes = [
    "mthds-simple-progress-line",
    `mthds-simple-progress-line--${line.state}`,
    `mthds-simple-progress-line--${line.kind}`,
    isHovered && "mthds-simple-progress-line--step-hovered",
    marks?.className?.(line),
  ]
    .filter(Boolean)
    .join(" ");
  const title =
    line.kind === SIMPLE_LINE_KIND.FINISHED
      ? strings.finishedBranches(line.foldedCount ?? 0)
      : line.title;
  return (
    <li
      className={classes}
      data-key={line.key}
      data-state={line.state}
      data-step-site={site ?? undefined}
    >
      <div className="mthds-simple-progress-row">
        <StateMark state={line.state} />
        {marks?.before?.(line)}
        <span className="mthds-simple-progress-title">
          {line.kind === SIMPLE_LINE_KIND.NOW && (
            <span className="mthds-simple-progress-now">{strings.now} </span>
          )}
          <span className="mthds-simple-progress-name">{title}</span>
          {line.kind === SIMPLE_LINE_KIND.FOR_EACH && (
            <span className="mthds-simple-progress-tag">{` · ${strings.forEach(line.forEachItem)}`}</span>
          )}
          {line.kind === SIMPLE_LINE_KIND.TOGETHER && (
            <span className="mthds-simple-progress-tag">{` · ${strings.together}`}</span>
          )}
          {line.outcome && (
            <span className={outcomeClass(line.outcome)}>
              {line.outcome.resolved
                ? strings.outcomeTaken(line.outcome.key, line.outcome.label)
                : strings.branchFor(line.outcome.key, line.outcome.label)}
            </span>
          )}
          {marks?.after?.(line)}
          <span className="mthds-run-timeline-sr">{`, ${strings.state[line.state]}`}</span>
        </span>
        <Tally line={line} strings={strings} />
        {time !== null && <span className="mthds-simple-progress-time">{time}</span>}
        {line.expandable ? (
          <button
            type="button"
            className={`mthds-run-timeline-toggle ${TOGGLE_CLASS}`}
            aria-expanded={line.expanded}
            aria-label={line.expanded ? strings.collapse(title) : strings.expand(title)}
            onClick={() => onToggle(line.key, !line.expanded)}
          >
            <svg
              className="mthds-simple-progress-chevron"
              viewBox="0 0 12 12"
              width="12"
              height="12"
              aria-hidden="true"
            >
              <path d="M4.5 2.5 8 6l-3.5 3.5" />
            </svg>
          </button>
        ) : (
          <span className="mthds-simple-progress-toggle-spacer" aria-hidden="true" />
        )}
      </div>
      {line.outcome?.resolved && line.outcome.description && (
        <p className="mthds-simple-progress-outcome-description">{line.outcome.description}</p>
      )}
      {marks?.beneath?.(line)}
      <BatchCounts line={line} strings={strings} />
      <HealthNotes line={line} item={item} strings={strings} />
      {/* Explicit role="list": list-style:none strips implicit list semantics in Safari. */}
      {line.expanded && line.children.length > 0 && (
        <ol className="mthds-simple-progress-lines mthds-simple-progress-lines--nested" role="list">
          {line.children.map((child) => (
            <LineView
              key={child.key}
              line={child}
              item={itemOfChild(line, child)}
              nowMs={followsClock(child) ? nowMs : null}
              onToggle={onToggle}
              strings={strings}
              marks={marks}
            />
          ))}
        </ol>
      )}
    </li>
  );
});

function findLine(lines: SimpleProgressLine[], key: string): SimpleProgressLine | null {
  for (const line of lines) {
    if (line.key === key) return line;
  }
  return null;
}

/** The title of the top-level line a failed run failed in, when one holds the failure. */
function failedLineTitle(progress: SimpleProgress): string | null {
  const key = progress.failure?.lineKey ?? null;
  return key === null ? null : (findLine(progress.lines, key)?.title ?? null);
}

function RunNoteView({ note, strings }: { note: SimpleRunNote; strings: SimpleProgressStrings }) {
  const degradation = note.degradation;
  if (note.reason === SIMPLE_RUN_NOTE_REASON.UNREACHABLE) {
    return (
      <Note tone="warning">
        <p role="status">{strings.unreachable}</p>
      </Note>
    );
  }
  if (note.reason === SIMPLE_RUN_NOTE_REASON.STUCK) {
    return (
      <Note tone="warning">
        <p role="status">{strings.runStuck(untilOf(degradation, strings))}</p>
        <Details label={strings.details}>
          <p>{degradation.message}</p>
        </Details>
      </Note>
    );
  }
  return (
    <Note tone="warning">
      <p role="status">{degradation.message}</p>
    </Note>
  );
}

/** What the live region last said, and the reading it said it of. */
interface Announcement<P extends SimpleProgress> {
  stream: string;
  progress: P;
  message: string;
}

/** What the live region says of the lines that ended or started, the run's end left out. */
export function changePhrases(
  change: SimpleProgressChange,
  strings: SimpleProgressStrings,
): string[] {
  return [
    ...change.done.map(strings.announceDone),
    ...change.failed.map(strings.announceFailed),
    ...(change.runEnded ? [] : change.started.map(strings.announceNow)),
  ];
}

/**
 * What the live region says: the top-level lines that ended or started since
 * the previous reading, then the run's end in the headline's words, rather
 * than every snapshot. A reading that changed none of those keeps the last
 * message, so nothing is said again; another stream starts silent. A style
 * words the change its own way with `phrasesOf`.
 */
function useAnnouncement<P extends SimpleProgress>(
  progress: P,
  stream: string,
  headline: string,
  strings: SimpleProgressStrings,
  phrasesOf?: (previous: P, current: P) => string[],
): string {
  const [state, setState] = React.useState<Announcement<P>>({ stream, progress, message: "" });
  if (state.progress === progress) return state.message;
  let message = "";
  if (state.stream === stream) {
    const change = simpleProgressChanges(state.progress, progress);
    const parts = [
      ...(phrasesOf ? phrasesOf(state.progress, progress) : changePhrases(change, strings)),
      ...(change.runEnded ? [strings.announceEnd(headline)] : []),
    ];
    message = parts.length > 0 ? parts.join(" ") : state.message;
  }
  setState({ stream, progress, message });
  return message;
}

export interface ProgressLinesProps {
  lines: SimpleProgressLine[];
  /** The reading clock, handed on to each line that follows it. */
  nowMs: number | null;
  onToggle: (key: string, expanded: boolean) => void;
  strings: SimpleProgressStrings;
  /** The list's accessible name, when it is not named by an element beside it. */
  label?: string;
  /** The id of the element that names the list, in place of `label`. */
  labelledBy?: string;
  /** What a style built on these lines adds to each. */
  marks?: LineMarks;
}

/** A list of top-level lines, each drawn with what it holds: the simple style's checklist, and each of the guided style's chapters. */
export function ProgressLines({
  lines,
  nowMs,
  onToggle,
  strings,
  label,
  labelledBy,
  marks,
}: ProgressLinesProps) {
  return (
    // Explicit role="list": list-style:none strips implicit list semantics in Safari.
    <ol
      className="mthds-simple-progress-lines"
      role="list"
      aria-label={label}
      aria-labelledby={labelledBy}
    >
      {lines.map((line) => (
        <LineView
          key={line.key}
          line={line}
          item={line.forEachItem}
          nowMs={followsClock(line) ? nowMs : null}
          onToggle={onToggle}
          strings={strings}
          marks={marks}
        />
      ))}
    </ol>
  );
}

const TOGGLE_CLASS = "mthds-simple-progress-toggle";

/** The key of the line a toggle opens, its innermost line's. */
function lineKeyOfToggle(toggle: Element): string | null {
  return toggle.closest("li[data-key]")?.getAttribute("data-key") ?? null;
}

/**
 * Keeps the reader's focus on a line's toggle when the line is drawn anew
 * elsewhere, as when the guided style's first chapters appear or a group moves
 * to another chapter: the focus goes to the same line's new toggle instead of
 * being lost with the old one. Returns the container's handlers.
 */
function useKeptToggleFocus(): Pick<React.HTMLAttributes<HTMLElement>, "onFocus" | "onBlur"> {
  const focused = React.useRef<{ toggle: Element; key: string; container: Element } | null>(null);
  // After every draw, since any of them may have moved the line.
  React.useLayoutEffect(() => {
    if (!focused.current || focused.current.toggle.isConnected) return;
    const { key, container } = focused.current;
    focused.current = null;
    const toggles = container.querySelectorAll<HTMLElement>(`.${TOGGLE_CLASS}`);
    Array.from(toggles)
      .find((toggle) => lineKeyOfToggle(toggle) === key)
      ?.focus({ preventScroll: true });
  });
  return React.useMemo(
    () => ({
      onFocus: (event) => {
        const toggle = (event.target as Element).closest(`.${TOGGLE_CLASS}`);
        const key = toggle && lineKeyOfToggle(toggle);
        focused.current = toggle && key ? { toggle, key, container: event.currentTarget } : null;
      },
      onBlur: () => {
        focused.current = null;
      },
    }),
    [],
  );
}

/** What every style built on the simple style's projection shares around its lines. */
export interface ProgressFrameProps<P extends SimpleProgress = SimpleProgress> {
  held: ProgressSnapshot;
  stream: string;
  times: SnapshotTimes;
  nowMs: number | null;
  ticking: boolean;
  clockFollowed: boolean;
  /** The projection the lines are drawn from, which the headline, the notes and the live region read. */
  progress: P;
  /** What the live region says of a change from one projection to the next, when the style words it its own way. */
  phrasesOfChange?: (previous: P, current: P) => string[];
  /** The style's own class, beside `mthds-simple-progress`, whose rules every such style takes. */
  styleClassName?: string;
  containerClassName: string;
  containerStyle: React.CSSProperties;
  headerEnd?: React.ReactNode;
  /** What the style adds to the head, on a line of its own under the headline. */
  headExtra?: React.ReactNode;
  strings: SimpleProgressStrings;
  /** The lines, as the style lays them out. */
  children: React.ReactNode;
}

/**
 * The frame of the simple style and of every style built on its projection:
 * the container, the head with the headline, the live region's announcements,
 * and the run's own notes (the entry sequence being tried again, the run's
 * degradation, a failure no line shows), around the lines the style lays out.
 */
export function ProgressFrame<P extends SimpleProgress>({
  held,
  stream,
  times,
  nowMs,
  ticking,
  clockFollowed,
  progress,
  phrasesOfChange,
  styleClassName,
  containerClassName,
  containerStyle,
  headerEnd,
  headExtra,
  strings,
  children,
}: ProgressFrameProps<P>) {
  const headline = runHeadline(
    {
      status: held.status,
      times,
      nowMs,
      failedIn: failedLineTitle(progress),
      saysNothingRecorded: progress.lines.length === 0,
    },
    strings,
  );
  const failure = progress.failure;
  const announcement = useAnnouncement(progress, stream, headline, strings, phrasesOfChange);
  const drawnSites = React.useMemo(() => drawnLineSites(progress.lines), [progress.lines]);
  const stepHover = useTimelineStepHover(drawnSites);
  const keptFocus = useKeptToggleFocus();

  const classes = [
    containerClassName,
    "mthds-simple-progress",
    styleClassName,
    ticking && "mthds-run-timeline--self-clocked",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section
      className={classes}
      style={containerStyle}
      aria-label="Run progress"
      data-run-status={held.status}
      data-version={held.version}
      {...stepHover.handlers}
      {...keptFocus}
    >
      <TimelineHead
        held={held}
        headline={headline}
        clockFollowed={clockFollowed}
        strings={strings}
        headerEnd={headerEnd}
      >
        {headExtra}
      </TimelineHead>
      <p className="mthds-run-timeline-sr" aria-live="polite">
        {announcement}
      </p>
      {progress.retryAttempt !== null && (
        <Note tone="warning">
          <p>{strings.runTryingAgain(progress.retryAttempt)}</p>
        </Note>
      )}
      {progress.runNote && <RunNoteView note={progress.runNote} strings={strings} />}
      {failure?.problem && !failure.shownOnLine && (
        <Note tone="error">
          <p>{failure.problem.title}</p>
          <ProblemDetails problem={failure.problem} strings={strings} />
        </Note>
      )}
      <HoveredSitesContext.Provider value={stepHover.hovered}>
        {children}
      </HoveredSitesContext.Provider>
    </section>
  );
}

/**
 * The simple timeline style: the run as a checklist of its steps in the
 * method's own words, a batch as one line with a bar and its counts, only the
 * work going on unfolded, and the time a quiet duration on each line.
 */
export function SimpleProgressView({
  held,
  stream,
  times,
  nowMs,
  ticking,
  clockFollowed,
  expanded,
  onToggle: toggle,
  pipeRegistry,
  readings,
  entryPipeRef,
  wideParallelThreshold,
  containerClassName,
  containerStyle,
  headerEnd,
  strings = DEFAULT_SIMPLE_PROGRESS_STRINGS,
}: SimpleProgressViewProps) {
  const progress = React.useMemo(
    () =>
      buildSimpleProgress(held, {
        pipeRegistry,
        readings,
        entryPipeRef,
        expanded,
        wideParallelThreshold,
      }),
    [held, pipeRegistry, readings, entryPipeRef, expanded, wideParallelThreshold],
  );
  return (
    <ProgressFrame
      held={held}
      stream={stream}
      times={times}
      nowMs={nowMs}
      ticking={ticking}
      clockFollowed={clockFollowed}
      progress={progress}
      containerClassName={containerClassName}
      containerStyle={containerStyle}
      headerEnd={headerEnd}
      strings={strings}
    >
      {progress.lines.length > 0 && (
        <ProgressLines
          lines={progress.lines}
          nowMs={nowMs}
          onToggle={toggle}
          strings={strings}
          label={strings.checklistLabel}
        />
      )}
    </ProgressFrame>
  );
}
