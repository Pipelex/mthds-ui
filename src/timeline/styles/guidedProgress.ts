/**
 * The guided timeline style's projection: the simple style's checklist, read
 * through the method's meaning and laid out by the method's stages.
 *
 * It is built on `buildSimpleProgress`, so its lines are the simple style's,
 * with the same titles, states, counts and health, and each carries its
 * step's `reading`. The guided style groups the top-level lines into
 * **chapters**, one per stage of the method's arc ("Intake", "Analysis",
 * "Judgment", "Delivery"), by the rule the flowchart draws its stage bands by
 * (`stageBands`): each line takes its step's stage, a group's being the stage
 * most of the steps inside it are in; a line with no stage, or in the support
 * stage, joins the chapter before it, or the first chapter; and the chapters
 * only move forward along the arc, so a line whose stage comes earlier than
 * the chapter it follows joins that chapter. The chapters are therefore one
 * arc, each stage at most once, which the view draws in the head.
 *
 * Without readings, or when the lines read as fewer than two stages, there are
 * no chapters and the style draws the simple style's lines as they are: one
 * chapter says nothing, as one band says nothing in the flowchart.
 *
 * Pure and language-free: a chapter carries its stage and its state, never a
 * word, so the view words it through its strings table.
 */
import { PIPE_STAGES, type PipeStage } from "@graph/styles/simple/vocabularies";
import { readingSite, type MethodReadings, type StepReading } from "./methodReadings";
import {
  SIMPLE_LINE_STATE,
  buildSimpleProgress,
  type SimpleLineState,
  type SimpleProgress,
  type SimpleProgressLine,
  type SimpleProgressOptions,
} from "./simpleProgress";
import {
  RUN_PROGRESS_STATUS,
  type ProgressSnapshot,
  type RunProgressStatus,
} from "../progressSnapshot";

/** The stage that labels no chapter, as it labels no band: a chapter of it would relabel every chapter after it. */
const SUPPORT_STAGE: PipeStage = "support";

/** A step on the subject's thread counts this much when a group's stage is read off the steps inside it. */
const ON_THREAD_WEIGHT = 2;

/** One stage of the method's arc, with the top-level lines it holds. */
export interface GuidedChapter {
  /** Stable across snapshots, since a stage is at most one chapter: `stage:<stage>`. */
  key: string;
  stage: PipeStage;
  /**
   * Where the chapter's work stands, read off its lines: failed when one
   * failed, running when one runs or when some are done and others still to
   * come, done when every one is done or skipped, upcoming when none started,
   * stopped when the run ended inside it, with one stopped or some ended and
   * the others never run, and never run when none ran. While the run runs and
   * is between two stages, the first stage still to come after a finished one
   * is running: it is the one the run is about to start.
   */
  state: SimpleLineState;
  lines: SimpleProgressLine[];
}

/** A snapshot as the guided style draws it: the simple style's projection, and its lines as chapters. */
export interface GuidedProgress extends SimpleProgress {
  /**
   * The top-level lines grouped by stage, in the order of the arc; empty when
   * the lines read as fewer than two stages, and then the view draws `lines`
   * as the simple style does. Every top-level line is in exactly one chapter.
   */
  chapters: GuidedChapter[];
}

/**
 * The stage a group stands for: the stage most of the steps inside it are in,
 * by their sites under the group's, a step on the subject's thread counting
 * double and support counting for none, ties going to the earlier stage of the
 * arc. Each step counts once however many sites it stands at: an outcome
 * several keys route to, or a batch read as one step and its branch's step.
 * `null` when no step inside it has a stage, or the readings name no site.
 */
function groupStage(site: string, readings: MethodReadings): PipeStage | null {
  const prefix = `${site}/`;
  const weights = new Map<PipeStage, number>();
  const counted = new Set<string>();
  for (const [each, { step, reading }] of Object.entries(readings.sites)) {
    if (!each.startsWith(prefix) || counted.has(step)) continue;
    counted.add(step);
    const stage = reading.stage.value;
    if (stage === null || stage === SUPPORT_STAGE) continue;
    const weight = reading.onThread ? ON_THREAD_WEIGHT : 1;
    weights.set(stage, (weights.get(stage) ?? 0) + weight);
  }
  let best: PipeStage | null = null;
  let bestWeight = 0;
  for (const stage of PIPE_STAGES) {
    const weight = weights.get(stage) ?? 0;
    if (weight > bestWeight) [best, bestWeight] = [stage, weight];
  }
  return best;
}

/**
 * The stage a top-level line labels a chapter with: its step's own, or for a
 * group read as no stage, a sequence, a parallel or a decision routing on no
 * verdict, the stage of the steps inside it. Support labels none.
 */
function lineStage(
  line: SimpleProgressLine,
  reading: StepReading | null,
  readings: MethodReadings,
): PipeStage | null {
  if (!reading) return null;
  const stage =
    reading.stage.value ?? (reading.group ? groupStage(readingSite(line.key), readings) : null);
  return stage === SUPPORT_STAGE ? null : stage;
}

const ENDED_WELL: ReadonlySet<SimpleLineState> = new Set([
  SIMPLE_LINE_STATE.DONE,
  SIMPLE_LINE_STATE.SKIPPED,
]);

/** Where a chapter stands, from the states of its lines. */
export function chapterState(lines: readonly SimpleProgressLine[]): SimpleLineState {
  const states = lines.map((line) => line.state);
  const some = (state: SimpleLineState) => states.includes(state);
  const every = (state: SimpleLineState) => states.every((each) => each === state);
  if (some(SIMPLE_LINE_STATE.FAILED)) return SIMPLE_LINE_STATE.FAILED;
  if (some(SIMPLE_LINE_STATE.RUNNING)) return SIMPLE_LINE_STATE.RUNNING;
  if (every(SIMPLE_LINE_STATE.SKIPPED)) return SIMPLE_LINE_STATE.SKIPPED;
  if (states.every((state) => ENDED_WELL.has(state))) return SIMPLE_LINE_STATE.DONE;
  if (every(SIMPLE_LINE_STATE.UPCOMING)) return SIMPLE_LINE_STATE.UPCOMING;
  if (some(SIMPLE_LINE_STATE.STOPPED)) return SIMPLE_LINE_STATE.STOPPED;
  if (some(SIMPLE_LINE_STATE.NOT_RUN)) {
    // Some ended and the others never ran: the run entered the stage and
    // ended inside it, which is a stop, not a stage it never reached.
    return states.some((state) => ENDED_WELL.has(state))
      ? SIMPLE_LINE_STATE.STOPPED
      : SIMPLE_LINE_STATE.NOT_RUN;
  }
  // Some done and the others still to come: the run is between two of its steps.
  return SIMPLE_LINE_STATE.RUNNING;
}

/**
 * The chapters with the stage the run is in marked, while it runs and is
 * between two stages: no chapter runs, so the first one still to come after a
 * finished one is where the run is, the stage it is about to start. Every
 * other chapter, and every chapter of a run not running, stays as it is.
 */
function withCurrentChapter(
  chapters: GuidedChapter[],
  status: RunProgressStatus | undefined,
): GuidedChapter[] {
  if (status !== RUN_PROGRESS_STATUS.RUNNING) return chapters;
  if (chapters.some((chapter) => chapter.state === SIMPLE_LINE_STATE.RUNNING)) return chapters;
  const next = chapters.findIndex(
    (chapter, index) =>
      index > 0 &&
      chapter.state === SIMPLE_LINE_STATE.UPCOMING &&
      ENDED_WELL.has(chapters[index - 1].state),
  );
  if (next < 0) return chapters;
  return chapters.map((chapter, index) =>
    index === next ? { ...chapter, state: SIMPLE_LINE_STATE.RUNNING } : chapter,
  );
}

/**
 * The top-level lines as chapters of the method's arc, by the flowchart's
 * stage band rule (see the module comment). None when they read as fewer
 * than two stages. Given the run's `status`, a running run between two stages
 * has the stage it is about to start marked as running.
 */
export function guidedChapters(
  lines: readonly SimpleProgressLine[],
  readings: MethodReadings | undefined,
  status?: RunProgressStatus,
): GuidedChapter[] {
  if (!readings || lines.length === 0) return [];
  const stages = lines.map((line) => lineStage(line, line.reading, readings));
  const first = stages.find((stage) => stage !== null);
  if (!first) return [];
  let carried: PipeStage = first;
  const chapters: { stage: PipeStage; lines: SimpleProgressLine[] }[] = [];
  lines.forEach((line, index) => {
    const stage = stages[index];
    if (stage && PIPE_STAGES.indexOf(stage) > PIPE_STAGES.indexOf(carried)) carried = stage;
    const last = chapters[chapters.length - 1];
    if (last && last.stage === carried) last.lines.push(line);
    else chapters.push({ stage: carried, lines: [line] });
  });
  if (chapters.length < 2) return [];
  return withCurrentChapter(
    chapters.map(({ stage, lines: held }) => ({
      key: `stage:${stage}`,
      stage,
      state: chapterState(held),
      lines: held,
    })),
    status,
  );
}

/**
 * A snapshot as the guided style draws it: `buildSimpleProgress` with the same
 * options, and its top-level lines as chapters of the method's arc when
 * `readings` say how the method reads.
 */
export function buildGuidedProgress(
  snapshot: ProgressSnapshot,
  options: SimpleProgressOptions = {},
): GuidedProgress {
  const progress = buildSimpleProgress(snapshot, options);
  return {
    ...progress,
    chapters: guidedChapters(progress.lines, options.readings, progress.status),
  };
}
