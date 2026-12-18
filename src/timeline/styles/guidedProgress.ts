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
 * The readings also say what else the style shows: which finished groups stay
 * open (`staysOpen`), the high-stakes steps under way or failed, what the run
 * is about, the outcomes a decision may still take (`foreseenOutcomes`), how
 * long each stage took (`chapterTimeMs`) and the method's result. Each is
 * absent where the method gives nothing to read it from.
 *
 * Pure and language-free: a chapter carries its stage and its state, never a
 * word of ours, so the view words it through its strings table.
 */
import {
  isOutcomeTone,
  type ChoiceOptionWords,
  type OutcomeTone,
  type PipeBlueprintUnion,
} from "@graph/types";
import {
  activityTitle,
  branchOutcomeWords,
  conditionBranches,
  outcomeWordsOf,
  type OutcomeKey,
} from "@graph/styles/methodWords";
import { OPEN_THRESHOLD, ownEntry } from "@graph/styles/simple/meaning";
import { PIPE_STAGES, type PipeStage } from "@graph/styles/simple/vocabularies";
import {
  readingSite,
  type InputReading,
  type MethodReadings,
  type OutputReading,
  type StepReading,
} from "./methodReadings";
import { pipeOf, type TimelinePipeRegistry } from "./registryJoin";
import {
  SIMPLE_LINE_KIND,
  SIMPLE_LINE_STATE,
  buildSimpleProgress,
  type SimpleLineState,
  type SimpleProgress,
  type SimpleProgressLine,
  type SimpleProgressOptions,
} from "./simpleProgress";
import {
  RUN_PROGRESS_STATUS,
  isRunEnded,
  type ProgressSnapshot,
  type RunProgressStatus,
} from "../progressSnapshot";
import { invocationTimes } from "../timelineTime";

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

/** A step the style names by itself, by the key its line has when it is drawn. */
export interface GuidedStep {
  key: string;
  title: string;
}

/** The method's high-stakes steps that ask for the reader's eye now. */
export interface GuidedHighStakes {
  /** Those under way, in the order the checklist draws them. */
  running: GuidedStep[];
  /** Those that failed, in the same order. */
  failed: GuidedStep[];
}

/** What the run is about, for the headline while it goes on. */
export interface GuidedAbout {
  /** The entry pipe's `activity`, its author's words for the person waiting on the run; `null` when it states none. */
  activity: string | null;
  /** The input the method is about, or `null` when the readings name none. */
  subject: InputReading | null;
}

/** The method's result, on the checklist's last line. */
export interface GuidedResult extends OutputReading {
  /** Done once the run succeeded, never run once it ended otherwise, and upcoming until then. */
  state: SimpleLineState;
}

/** A way a decision not taken yet can go. */
export interface GuidedOutcome {
  /** What it leads to, unique among the decision's outcomes: a pipe, or `fail` or `continue`. */
  target: string;
  /** The outcome's name for people, as its arrow reads in the flowchart. */
  label: string;
  /** What taking it means, when the method says. */
  description: string | null;
  /** The tone it reads in, or `null` when nothing gives it one. */
  tone: OutcomeTone | null;
}

/** A snapshot as the guided style draws it: the simple style's projection, its lines as chapters, and what the readings add. */
export interface GuidedProgress extends SimpleProgress {
  /**
   * The top-level lines grouped by stage, in the order of the arc; empty when
   * the lines read as fewer than two stages, and then the view draws `lines`
   * as the simple style does. Every top-level line is in exactly one chapter.
   */
  chapters: GuidedChapter[];
  /**
   * The high-stakes steps under way and failed, wherever they are: a step
   * inside a group the reader closed, or inside a batch, counts as well as one
   * a line shows, so closing a line silences nothing.
   */
  highStakes: GuidedHighStakes;
  about: GuidedAbout;
  /** `null` when there is no line, or the readings name no result. */
  result: GuidedResult | null;
}

/**
 * What the guided style takes: the simple style's options, but for the rule of
 * what stays open, which is its own (`staysOpen`).
 */
export type GuidedProgressOptions = Omit<SimpleProgressOptions, "opensByDefault">;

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
 * How long a chapter took, or has been going: from the first start among its
 * lines to their last end, or to the reading clock while the run is in it, the
 * moments between two of its steps counted. `null` when none of its lines
 * started, and when one was stopped, since a canceled step records no end, so
 * how long its stage took is not known.
 */
export function chapterTimeMs(chapter: GuidedChapter, nowMs: number | null): number | null {
  let startMs: number | null = null;
  let endMs: number | null = null;
  let goingOn = chapter.state === SIMPLE_LINE_STATE.RUNNING;
  for (const line of chapter.lines) {
    if (!line.invocation) continue;
    const times = invocationTimes(line.invocation);
    if (times.startedMs === null) continue;
    startMs = startMs === null ? times.startedMs : Math.min(startMs, times.startedMs);
    if (times.endedMs !== null) {
      endMs = endMs === null ? times.endedMs : Math.max(endMs, times.endedMs);
    } else if (line.state === SIMPLE_LINE_STATE.RUNNING) goingOn = true;
    else return null;
  }
  if (startMs === null) return null;
  if (goingOn) {
    if (nowMs === null) return null;
    endMs = Math.max(endMs ?? nowMs, nowMs);
  }
  return endMs === null ? null : Math.max(0, endMs - startMs);
}

// ─── What stays open ─────────────────────────────────────────────────────────

/**
 * Whether the method's focus keeps a line open: a finished group the flowchart
 * opens on a fresh graph because its focus states so, or because its interest
 * score reaches the threshold (`OPEN_THRESHOLD`), as one that reached a verdict
 * does. The flowchart also opens a small group of little interest inside an
 * open one, which costs a drawing nothing; a checklist folds it once done, so
 * that what stays open stands out. Any other line takes the simple style's
 * default. A batch does too: it is one line for all its items, closed while
 * they run, and ending says nothing more of them.
 */
export function staysOpen(
  line: Pick<SimpleProgressLine, "kind" | "state" | "reading">,
): boolean | null {
  const group = line.reading?.group;
  const finishedGroup =
    line.state === SIMPLE_LINE_STATE.DONE && line.kind !== SIMPLE_LINE_KIND.FOR_EACH;
  if (!group || !finishedGroup || !group.open.value) return null;
  return group.open.source.from === "hint" || group.interest >= OPEN_THRESHOLD ? true : null;
}

// ─── Stakes ──────────────────────────────────────────────────────────────────

function isHighStakes(reading: StepReading | null): boolean {
  return reading?.stakes.value === "high";
}

/** Whether the method has any high-stakes step, so that a method with none is projected once. */
function hasHighStakes(readings: MethodReadings): boolean {
  return (
    Object.values(readings.sites).some((site) => isHighStakes(site.reading)) ||
    Object.values(readings.pipes).some(isHighStakes)
  );
}

/**
 * The high-stakes lines in a state, in drawing order: the deepest of a nest of
 * them, since it says where the stakes are, except that a batch stands for its
 * items.
 */
function highStakesIn(lines: readonly SimpleProgressLine[], state: SimpleLineState): GuidedStep[] {
  return lines.flatMap((line) => {
    const own = line.state === state && isHighStakes(line.reading);
    if (own && line.kind === SIMPLE_LINE_KIND.FOR_EACH)
      return [{ key: line.key, title: line.title }];
    const inside = highStakesIn(line.children, state);
    return inside.length === 0 && own ? [{ key: line.key, title: line.title }] : inside;
  });
}

function highStakesOf(
  snapshot: ProgressSnapshot,
  options: GuidedProgressOptions,
): GuidedHighStakes {
  if (!options.readings || !hasHighStakes(options.readings)) return { running: [], failed: [] };
  // Read off the checklist with every line open, so what the reader closed,
  // or a batch holds, is seen too.
  const { lines } = buildSimpleProgress(snapshot, {
    ...options,
    expanded: undefined,
    opensByDefault: () => true,
  });
  return {
    running: highStakesIn(lines, SIMPLE_LINE_STATE.RUNNING),
    failed: highStakesIn(lines, SIMPLE_LINE_STATE.FAILED),
  };
}

/** The high-stakes step a failed run failed in: the first that failed at or beneath the line holding its failure. */
export function failedHighStakes(progress: GuidedProgress): GuidedStep | null {
  const key = progress.failure?.lineKey ?? null;
  if (key === null) return null;
  return (
    progress.highStakes.failed.find((step) => step.key === key || step.key.startsWith(`${key}/`)) ??
    null
  );
}

// ─── Decisions ───────────────────────────────────────────────────────────────

/** The tone the method states for one outcome: its own, else that of the verdict option it is taken on. */
function statedTone(
  condition: PipeBlueprintUnion | null,
  key: OutcomeKey,
  option: ChoiceOptionWords | undefined,
): OutcomeTone | null {
  const own = outcomeWordsOf(condition, key)?.tone;
  if (own) return own;
  return isOutcomeTone(option?.tone) ? option.tone : null;
}

/**
 * The ways a decision not taken yet can go, one per pipe its outcomes lead to
 * (`conditionBranches`): the words and the tone its outcome table gives each,
 * else, for a condition routing on a verdict, those of the verdict option it
 * is taken on, as the flowchart's arrows read. A branch several outcomes share
 * takes a tone only when all of them agree on it. A default outcome that only
 * fails the run is left out: it guards the decision, and is no way it can go.
 *
 * Empty on any other line, on a decision that took its outcome or whose
 * branches are drawn beneath it, and without the registry's condition.
 */
export function foreseenOutcomes(
  line: SimpleProgressLine,
  pipeRegistry: TimelinePipeRegistry | undefined,
): GuidedOutcome[] {
  const ahead =
    line.state === SIMPLE_LINE_STATE.UPCOMING || line.state === SIMPLE_LINE_STATE.RUNNING;
  if (line.kind !== SIMPLE_LINE_KIND.DECISION || !ahead) return [];
  if (line.outcome?.resolved || line.children.length > 0 || line.pipeRef === null) return [];
  const condition = pipeOf(pipeRegistry, line.pipeRef);
  if (condition?.type !== "PipeCondition") return [];
  const optionOf = (key: OutcomeKey) =>
    key === null ? undefined : ownEntry(line.reading?.answers, key);
  return conditionBranches(condition)
    .filter(({ target, outcomes }) => target !== "fail" || outcomes.some((key) => key !== null))
    .map(({ target, outcomes, label }) => {
      const words = branchOutcomeWords(condition, outcomes);
      const sole = outcomes.length === 1 ? optionOf(outcomes[0]) : undefined;
      const ownLabel = outcomes.some((key) => outcomeWordsOf(condition, key)?.label);
      const tones = outcomes.map((key) => statedTone(condition, key, optionOf(key)));
      const agreed = tones.every((tone) => tone === tones[0]) ? (tones[0] ?? null) : null;
      return {
        target,
        label: ownLabel ? label : (sole?.label ?? label),
        description: words.description ?? sole?.description ?? null,
        tone: agreed ?? words.tone,
      };
    });
}

/**
 * The lines with each outcome a decision took in the words and tone it was
 * foreseen in: an outcome the condition gives no label or tone takes those of
 * the verdict option it was taken on, when the condition routes on a verdict.
 */
function withVerdictWords(
  lines: SimpleProgressLine[],
  pipeRegistry: TimelinePipeRegistry | undefined,
): SimpleProgressLine[] {
  return lines.map((line) => {
    const children =
      line.children.length > 0 ? withVerdictWords(line.children, pipeRegistry) : line.children;
    const outcome = line.outcome;
    const option =
      line.kind === SIMPLE_LINE_KIND.DECISION && outcome?.resolved && outcome.key !== null
        ? ownEntry(line.reading?.answers, outcome.key)
        : undefined;
    if (!outcome || !option) return { ...line, children };
    const condition = line.pipeRef === null ? null : pipeOf(pipeRegistry, line.pipeRef);
    return {
      ...line,
      children,
      outcome: {
        ...outcome,
        label: outcome.label ?? option.label ?? null,
        description: outcome.description ?? option.description ?? null,
        tone: statedTone(condition, outcome.key, option) ?? outcome.tone,
      },
    };
  });
}

// ─── The projection ──────────────────────────────────────────────────────────

/** The run's entry pipe, as the snapshot names it once it starts, and the host before that. */
function entryPipeOf(snapshot: ProgressSnapshot, options: GuidedProgressOptions): string | null {
  const root = snapshot.invocations.find((invocation) => !invocation.path.includes("/"));
  return root?.pipe_ref ?? options.entryPipeRef ?? null;
}

function resultOf(
  progress: SimpleProgress,
  readings: MethodReadings | undefined,
): GuidedResult | null {
  if (!readings?.output || progress.lines.length === 0) return null;
  let state: SimpleLineState = SIMPLE_LINE_STATE.UPCOMING;
  if (progress.status === RUN_PROGRESS_STATUS.SUCCEEDED) state = SIMPLE_LINE_STATE.DONE;
  else if (isRunEnded(progress.status)) state = SIMPLE_LINE_STATE.NOT_RUN;
  return { ...readings.output, state };
}

/**
 * A snapshot as the guided style draws it: `buildSimpleProgress` with the same
 * options and the finished groups the method's focus keeps open
 * (`staysOpen`), a verdict's words on the outcomes taken on it, and, from what
 * `readings` say of the method, its top-level lines as chapters of the
 * method's arc, its high-stakes steps, its subject and its result.
 */
export function buildGuidedProgress(
  snapshot: ProgressSnapshot,
  options: GuidedProgressOptions = {},
): GuidedProgress {
  const progress = buildSimpleProgress(snapshot, { ...options, opensByDefault: staysOpen });
  const lines = withVerdictWords(progress.lines, options.pipeRegistry);
  const entryPipeRef = entryPipeOf(snapshot, options);
  return {
    ...progress,
    lines,
    chapters: guidedChapters(lines, options.readings, progress.status),
    highStakes: highStakesOf(snapshot, options),
    about: {
      activity:
        entryPipeRef === null ? null : activityTitle(pipeOf(options.pipeRegistry, entryPipeRef)),
      subject: options.readings?.subject ?? null,
    },
    result: resultOf(progress, options.readings),
  };
}
