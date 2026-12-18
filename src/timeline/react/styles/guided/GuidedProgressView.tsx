"use client";

import * as React from "react";
import { CategoryIcon, AiSparkle } from "@graph/react/styles/simple/simpleColorIcons";
import {
  FileBadge,
  FileBadges,
  StakesMark,
  TaskIcon,
  VerdictChips,
  fileFormatsWords,
} from "@graph/react/styles/simple/simpleMarkIcons";
import {
  SIMPLE_LINE_STATE,
  simpleProgressChanges,
  type SimpleLineState,
  type SimpleProgressLine,
} from "@timeline/styles/simpleProgress";
import {
  buildGuidedProgress,
  chapterTimeMs,
  foreseenOutcomes,
  type GuidedChapter,
  type GuidedProgress,
  type GuidedResult,
} from "@timeline/styles/guidedProgress";
import { PROGRESS_MODE } from "@timeline/progressSnapshot";
import type { MethodReadings, StepReading } from "@timeline/styles/methodReadings";
import type { TimelinePipeRegistry } from "@timeline/styles/registryJoin";
import {
  ProgressFrame,
  ProgressLines,
  StateMark,
  changePhrases,
  type LineMarks,
  type SimpleProgressViewProps,
} from "@timeline/react/styles/simple/SimpleProgressView";
import type { SimpleProgressStrings } from "@timeline/react/styles/simple/simpleProgressStrings";
import {
  DEFAULT_GUIDED_PROGRESS_STRINGS,
  type GuidedProgressStrings,
} from "./guidedProgressStrings";

/**
 * What `RunTimeline` hands the guided style: what it hands the simple one,
 * since the guided style is built on the same projection, with its own
 * phrases. Its `readings` are what lays the lines out by stage.
 */
export interface GuidedProgressViewProps extends Omit<SimpleProgressViewProps, "strings"> {
  strings?: GuidedProgressStrings;
}

/** The flowchart's icons at a line's scale, in pixels. */
const ICON_PX = { task: 16, sparkle: 14, file: 20, result: 24 } as const;

/** The states a stage of the arc carries a mark for, after its name: what ended it. */
const ARC_MARKED: ReadonlySet<SimpleLineState> = new Set([
  SIMPLE_LINE_STATE.DONE,
  SIMPLE_LINE_STATE.FAILED,
  SIMPLE_LINE_STATE.STOPPED,
]);

/** A stage's mark in the arc: a bare check, cross or square, smaller than a line's, drawn rather than a glyph. */
function ArcMark({ state }: { state: SimpleLineState }) {
  let shape: React.ReactNode;
  if (state === SIMPLE_LINE_STATE.DONE) shape = <path d="M2.5 6.4 4.9 8.8 9.5 3.6" />;
  else if (state === SIMPLE_LINE_STATE.FAILED)
    shape = <path d="M3.2 3.2l5.6 5.6M8.8 3.2 3.2 8.8" />;
  else shape = <rect x="3.5" y="3.5" width="5" height="5" rx="0.6" />;
  return (
    <svg
      className={`mthds-guided-progress-arc-mark mthds-guided-progress-arc-mark--${state}`}
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
    >
      {shape}
    </svg>
  );
}

/** The arrow between two stages of the arc. */
function ArcArrow() {
  return (
    <svg
      className="mthds-guided-progress-arc-arrow"
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1.5 6h8.5M7 3l3 3-3 3" />
    </svg>
  );
}

/** A chapter with how long it took, or has been going, in words; `null` when that is not known. */
interface TimedChapter {
  chapter: GuidedChapter;
  ms: number | null;
  time: string | null;
}

/**
 * The method's arc, in the head: each stage in the order the method runs
 * through them, a mark after the stages that ended ("Intake ✓ → Analysis ✓ →
 * Judgment → Delivery"), the stage the run is in marked as the current step,
 * and the stages still to come quieter. Each stage the run went through says
 * how long it took.
 */
function StageArc({
  chapters,
  strings,
}: {
  chapters: TimedChapter[];
  strings: GuidedProgressStrings;
}) {
  return (
    // Explicit role="list": list-style:none strips implicit list semantics in Safari.
    <ol className="mthds-guided-progress-arc" role="list" aria-label={strings.arcLabel}>
      {chapters.map(({ chapter, time }, index) => (
        <li
          key={chapter.key}
          className={`mthds-guided-progress-arc-stage mthds-guided-progress-arc-stage--${chapter.state}`}
          data-stage={chapter.stage}
          data-state={chapter.state}
          aria-current={chapter.state === SIMPLE_LINE_STATE.RUNNING ? "step" : undefined}
        >
          {index > 0 && <ArcArrow />}
          <span className="mthds-guided-progress-arc-name" aria-hidden="true">
            {strings.stage[chapter.stage]}
          </span>
          {ARC_MARKED.has(chapter.state) && <ArcMark state={chapter.state} />}
          {time !== null && (
            <span className="mthds-guided-progress-arc-time" aria-hidden="true">
              {time}
            </span>
          )}
          <span className="mthds-run-timeline-sr">
            {strings.stageState(strings.stage[chapter.stage], strings.state[chapter.state], time)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * How long each stage took beside the others: one bar, a part per stage in the
 * arc's order, as wide as its share of the time. The arc above it names each
 * stage and says its time, so the strip is drawn for the eye alone; it needs
 * two stages to compare.
 */
function StageTimes({
  chapters,
  strings,
}: {
  chapters: TimedChapter[];
  strings: GuidedProgressStrings;
}) {
  const timed = chapters.flatMap(({ chapter, ms, time }) =>
    ms !== null && ms > 0 && time !== null ? [{ chapter, ms, time }] : [],
  );
  if (timed.length < 2) return null;
  return (
    <div className="mthds-guided-progress-times" aria-hidden="true">
      {timed.map(({ chapter, ms, time }) => (
        <span
          key={chapter.key}
          className={`mthds-guided-progress-times-part mthds-guided-progress-times-part--${chapter.state}`}
          data-stage={chapter.stage}
          title={strings.stageTime(strings.stage[chapter.stage], time)}
          style={{ flexGrow: ms }}
        />
      ))}
    </div>
  );
}

// ─── A line's marks ──────────────────────────────────────────────────────────

/** Whether the readings hold any step, so the lines keep a column for its icon. */
function readsSteps(readings: MethodReadings | undefined): boolean {
  if (!readings) return false;
  return Object.keys(readings.sites).length > 0 || Object.keys(readings.pipes).length > 0;
}

/**
 * The icon a step's card opens with in the flowchart: its task's, else its
 * category's, which for a step that calls a model with no task known is the AI
 * sparkle itself.
 */
function StepIcon({ reading }: { reading: StepReading | null }) {
  let icon: React.ReactNode = null;
  if (reading?.task.value) icon = <TaskIcon task={reading.task.value} size={ICON_PX.task} />;
  else if (reading?.category === "ai") {
    icon = <AiSparkle size={ICON_PX.task} label="Calls an AI model" />;
  } else if (reading) icon = <CategoryIcon category={reading.category} size={ICON_PX.task} />;
  return <span className="mthds-guided-progress-icon">{icon}</span>;
}

/** Whether a line is the one to show the file its step produces: an opened group leaves it to the line inside. */
function showsFile(line: SimpleProgressLine): boolean {
  return line.reading?.fileOut != null && !line.expanded;
}

/** Whether a line's file is there to be had: its step ended, and no dry run only simulated it. */
function fileIsReady(line: SimpleProgressLine, simulated: boolean): boolean {
  return !simulated && showsFile(line) && line.state === SIMPLE_LINE_STATE.DONE;
}

/** After a line's title: the AI sparkle, the high-stakes flag, then the file it produces. */
function TitleMarks({
  line,
  simulated,
  strings,
}: {
  line: SimpleProgressLine;
  simulated: boolean;
  strings: GuidedProgressStrings;
}) {
  const reading = line.reading;
  if (!reading) return null;
  const sparkle = reading.callsModel && reading.task.value !== null;
  const stakes = reading.stakes.value === "high";
  const file = showsFile(line) ? reading.fileOut : null;
  if (!sparkle && !stakes && file === null) return null;
  const ready = file !== null && fileIsReady(line, simulated);
  return (
    <span className="mthds-guided-progress-marks">
      {sparkle && <AiSparkle size={ICON_PX.sparkle} label="Calls an AI model" />}
      {stakes && <StakesMark />}
      {file !== null && (
        // Once the file is ready its words say its format, so the badge is for the eye.
        <span className="mthds-guided-progress-file" aria-hidden={ready || undefined}>
          <FileBadge format={file} size={ICON_PX.file} />
        </span>
      )}
      {ready && file !== null && (
        <span className="mthds-guided-progress-ready">
          {strings.fileReady(fileFormatsWords([file]))}
        </span>
      )}
    </span>
  );
}

/** Under a decision not taken yet: the outcomes it may take, in their tones. */
function ForeseenOutcomes({
  line,
  pipeRegistry,
  strings,
}: {
  line: SimpleProgressLine;
  pipeRegistry: TimelinePipeRegistry | undefined;
  strings: GuidedProgressStrings;
}) {
  const outcomes = foreseenOutcomes(line, pipeRegistry);
  if (outcomes.length === 0) return null;
  return (
    <div className="mthds-guided-progress-outcomes">
      <span>{strings.couldLeadTo}</span>
      <VerdictChips
        options={outcomes.map(({ target, label, description, tone }) => ({
          value: target,
          label,
          description: description ?? undefined,
          tone: tone ?? undefined,
        }))}
      />
    </div>
  );
}

/** A line's own classes: a high-stakes step's, whose failure is stressed, and a file's, a milestone once ready. */
function lineClass(line: SimpleProgressLine, simulated: boolean): string | null {
  const classes: string[] = [];
  if (line.reading?.stakes.value === "high") classes.push("mthds-guided-progress-line--stakes");
  if (fileIsReady(line, simulated)) {
    classes.push("mthds-guided-progress-line--milestone");
  }
  return classes.length > 0 ? classes.join(" ") : null;
}

/** The checklist's last line: the method's result, named as the flowchart's end shape names it. */
function ResultLine({
  result,
  simulated,
  strings,
}: {
  result: GuidedResult;
  simulated: boolean;
  strings: GuidedProgressStrings;
}) {
  const ended = result.state !== SIMPLE_LINE_STATE.UPCOMING;
  const onlySimulated = simulated && result.state === SIMPLE_LINE_STATE.DONE;
  return (
    <div
      className={`mthds-guided-progress-result mthds-guided-progress-result--${result.state}`}
      data-state={result.state}
    >
      <StateMark state={result.state} />
      <p>
        <span className="mthds-guided-progress-result-label">{strings.result} </span>
        <span className="mthds-guided-progress-result-name">{result.title}</span>
        {result.subtitle && (
          <span className="mthds-guided-progress-result-label">{` · ${result.subtitle}`}</span>
        )}
      </p>
      {result.fileFormats && <FileBadges formats={result.fileFormats} size={ICON_PX.result} />}
      <span className={ended ? "mthds-guided-progress-result-state" : "mthds-run-timeline-sr"}>
        {onlySimulated ? strings.resultSimulated : strings.resultState[result.state]}
      </span>
    </div>
  );
}

// ─── The headline and the live region ────────────────────────────────────────

/**
 * The frame's phrases with the headline this run deserves: what it is about in
 * place of "Working on it", by the entry pipe's own `activity`, else by the
 * method's subject; the high-stakes steps under way; and the high-stakes step
 * it failed at.
 */
function headlineStrings(
  progress: GuidedProgress,
  strings: GuidedProgressStrings,
): SimpleProgressStrings {
  const { activity, subject } = progress.about;
  const about = activity ?? (subject ? strings.workingOnSubject(subject) : null);
  const running = progress.highStakes.running.map((step) => step.title);
  const { failedAt } = progress.highStakes;
  return {
    ...strings,
    working: (elapsed) => strings.workingAbout(about, running, elapsed),
    failed: (where, elapsed) =>
      failedAt ? strings.failedHighStakes(failedAt.title, elapsed) : strings.failed(where, elapsed),
  };
}

/**
 * What the live region says of a change: the simple style's phrases, a
 * high-stakes step that started or failed being said as one, whatever line it
 * stands at, and said once: the step a run failed at is left to the headline
 * said at its end, which names it.
 */
function guidedPhrases(
  previous: GuidedProgress,
  current: GuidedProgress,
  strings: GuidedProgressStrings,
): string[] {
  const { running, failed } = current.highStakes;
  const own = new Set([...running, ...failed].map((step) => step.key));
  const change = simpleProgressChanges(previous, {
    ...current,
    lines: current.lines.filter((line) => !own.has(line.key)),
  });
  // A batch's step is under way again at each item: it is said when the run
  // first reaches it, and its failure when the first item fails at it.
  const reachedBefore = new Set(previous.highStakes.reached);
  const failedBefore = new Set(previous.highStakes.failed.map((step) => step.key));
  const inHeadline = change.runEnded ? current.highStakes.failedAt?.key : undefined;
  const newlyFailed = failed.filter(
    (step) => !failedBefore.has(step.key) && step.key !== inHeadline,
  );
  const newlyRunning = change.runEnded
    ? []
    : running.filter((step) => !reachedBefore.has(step.key));
  return [
    ...changePhrases(change, strings),
    ...newlyFailed.map((step) => strings.announceFailedHighStakes(step.title)),
    ...newlyRunning.map((step) => strings.announceNowHighStakes(step.title)),
  ];
}

// ─── The chapters ────────────────────────────────────────────────────────────

interface ChapterViewProps {
  chapter: GuidedChapter;
  /** The id its head is given, which names its list of lines. */
  headId: string;
  nowMs: number | null;
  onToggle: (key: string, expanded: boolean) => void;
  strings: GuidedProgressStrings;
  marks: LineMarks;
}

/**
 * One stage of the method: its name and where it stands, then its lines, the
 * simple style's, drawn as that style draws them. A chapter is a section the
 * other readings of the method are laid out within, each line keeping its own.
 */
function ChapterView({ chapter, headId, nowMs, onToggle, strings, marks }: ChapterViewProps) {
  return (
    <li
      className={`mthds-guided-progress-chapter mthds-guided-progress-chapter--${chapter.state}`}
      data-key={chapter.key}
      data-stage={chapter.stage}
      data-state={chapter.state}
    >
      <div className="mthds-guided-progress-chapter-head" id={headId}>
        <StateMark state={chapter.state} />
        <span className="mthds-guided-progress-chapter-name">{strings.stage[chapter.stage]}</span>
        <span className="mthds-run-timeline-sr">{`, ${strings.state[chapter.state]}`}</span>
      </div>
      <ProgressLines
        lines={chapter.lines}
        nowMs={nowMs}
        onToggle={onToggle}
        strings={strings}
        labelledBy={headId}
        marks={marks}
      />
    </li>
  );
}

/**
 * The guided timeline style: the simple style's checklist, laid out by the
 * method's stages. Each stage the run goes through is a chapter of its
 * top-level lines, and the head draws the method's arc, the stages done
 * marked as such, and how long each took. Each line carries the flowchart's
 * own marks of its step, and the last one names the method's result. With no
 * readings, or a method that reads as one stage, it draws the lines without
 * chapters, in the method's own words.
 */
export function GuidedProgressView({
  held,
  stream,
  times,
  nowMs,
  ticking,
  clockFollowed,
  expanded,
  onToggle,
  pipeRegistry,
  readings,
  entryPipeRef,
  wideParallelThreshold,
  containerClassName,
  containerStyle,
  headerEnd,
  strings = DEFAULT_GUIDED_PROGRESS_STRINGS,
}: GuidedProgressViewProps) {
  const progress = React.useMemo(
    () =>
      buildGuidedProgress(held, {
        pipeRegistry,
        readings,
        entryPipeRef,
        expanded,
        wideParallelThreshold,
      }),
    [held, pipeRegistry, readings, entryPipeRef, expanded, wideParallelThreshold],
  );
  const idPrefix = React.useId();
  const chapters = progress.chapters;
  const withIcons = readsSteps(readings);
  // A dry run mocks what its steps produce, so nothing it ends with is there to be had.
  const simulated = progress.mode === PROGRESS_MODE.DRY;
  // The same object while the method and the phrases are the same, so a line
  // the clock does not move is not drawn again.
  const marks = React.useMemo<LineMarks>(
    () => ({
      className: (line) => lineClass(line, simulated),
      before: withIcons ? (line) => <StepIcon reading={line.reading} /> : undefined,
      after: (line) => <TitleMarks line={line} simulated={simulated} strings={strings} />,
      beneath: (line) => (
        <ForeseenOutcomes line={line} pipeRegistry={pipeRegistry} strings={strings} />
      ),
    }),
    [withIcons, simulated, pipeRegistry, strings],
  );
  const timed = chapters.map((chapter): TimedChapter => {
    const ms = chapterTimeMs(chapter, nowMs);
    return { chapter, ms, time: ms === null ? null : strings.duration(ms) };
  });

  let body: React.ReactNode = null;
  if (chapters.length > 0) {
    body = (
      // Explicit role="list": list-style:none strips implicit list semantics in Safari.
      <ol
        className="mthds-guided-progress-chapters"
        role="list"
        aria-label={strings.checklistLabel}
      >
        {chapters.map((chapter) => (
          <ChapterView
            key={chapter.key}
            chapter={chapter}
            headId={`${idPrefix}-${chapter.stage}`}
            nowMs={nowMs}
            onToggle={onToggle}
            strings={strings}
            marks={marks}
          />
        ))}
      </ol>
    );
  } else if (progress.lines.length > 0) {
    body = (
      <ProgressLines
        lines={progress.lines}
        nowMs={nowMs}
        onToggle={onToggle}
        strings={strings}
        label={strings.checklistLabel}
        marks={marks}
      />
    );
  }

  return (
    <ProgressFrame
      held={held}
      stream={stream}
      times={times}
      nowMs={nowMs}
      ticking={ticking}
      clockFollowed={clockFollowed}
      progress={progress}
      phrasesOfChange={(previous, current) => guidedPhrases(previous, current, strings)}
      styleClassName={
        withIcons ? "mthds-guided-progress mthds-guided-progress--icons" : "mthds-guided-progress"
      }
      containerClassName={containerClassName}
      containerStyle={containerStyle}
      headerEnd={headerEnd}
      headExtra={
        chapters.length > 0 ? (
          <>
            <StageArc chapters={timed} strings={strings} />
            <StageTimes chapters={timed} strings={strings} />
          </>
        ) : null
      }
      strings={headlineStrings(progress, strings)}
    >
      {body}
      {progress.result && (
        <ResultLine result={progress.result} simulated={simulated} strings={strings} />
      )}
    </ProgressFrame>
  );
}
