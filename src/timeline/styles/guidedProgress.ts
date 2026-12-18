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
 * A group's stage is read off the method's sites under its own. Readings given
 * by pipe name no site, so there the steps inside a group are those the run has
 * shown beneath it (`placedByRun`), and the arc holds only the stages of steps
 * the run has shown or the registry lists: nothing tells the order of the
 * others.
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
  type OutcomeTone,
  type PipeConditionBlueprint,
  type PipeSequenceBlueprint,
} from "@graph/types";
import {
  activityTitle,
  branchOutcomeWords,
  conditionBranches,
  outcomeTone,
  outcomeWordsOf,
} from "@graph/styles/methodWords";
import { OPEN_THRESHOLD, ownEntry } from "@graph/styles/simple/meaning";
import { PIPE_STAGES, type PipeStage } from "@graph/styles/simple/vocabularies";
import {
  SITE_ITEM_SEGMENT,
  readingAt,
  readingSite,
  standsAt,
  type InputReading,
  type MethodReadings,
  type OutputReading,
  type SiteReading,
  type StepReading,
} from "./methodReadings";
import {
  joinBatch,
  joinedSequence,
  pipeOf,
  titleOf,
  type TimelinePipeRegistry,
} from "./registryJoin";
import {
  SIMPLE_LINE_KIND,
  SIMPLE_LINE_STATE,
  buildSimpleProgress,
  lineStateOf,
  type SimpleLineKind,
  type SimpleLineState,
  type SimpleProgress,
  type SimpleProgressLine,
  type SimpleProgressOptions,
} from "./simpleProgress";
import {
  INVOCATION_STATUS,
  RUN_PROGRESS_STATUS,
  isRunEnded,
  type ProgressSnapshot,
  type RunProgressStatus,
} from "../progressSnapshot";
import { PATH_SEGMENT_KIND, parsePathSegment } from "../invocationPath";
import { buildInvocationTree, isBatchNode, type InvocationTreeNode } from "../invocationTree";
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
  /**
   * The key of each one the run reached, however it stands: a step inside a
   * batch is under way again at each item, and is news the first time only.
   */
  reached: string[];
  /** The one a failed run failed at: the deepest holding the run's failure, or `null` when that is in none. */
  failedAt: GuidedStep | null;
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
   * a line shows, so neither a closed line nor the cap on the depth silences one.
   */
  highStakes: GuidedHighStakes;
  about: GuidedAbout;
  /** `null` when the readings name no result. */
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
 * verdict, the stage of the steps inside it, which a step has none of. Support
 * labels none.
 */
function lineStage(line: SimpleProgressLine, readings: MethodReadings): PipeStage | null {
  const site = readingSite(line.key);
  // Where the run runs another pipe than the one the readings place there, as
  // when they are of another version, the steps under that pipe's site say
  // nothing of it.
  const placed = ownEntry(readings.sites, site);
  const isAnotherPipe = placed && line.invocation && !standsAt(placed, line.invocation);
  const stage = line.reading?.stage.value ?? (isAnotherPipe ? null : groupStage(site, readings));
  return stage === SUPPORT_STAGE ? null : stage;
}

/**
 * Readings given by pipe, set at the sites of the invocations a run has
 * started, so that a group reads as the steps the run has shown inside it: an
 * item of a batch still waiting for its turn says nothing yet. A batch read as
 * a stage of its own counts once, as that stage, and not again for what its
 * branch reads as. Readings that name sites of their own, a graph spec's, stay
 * as they are: they know the steps the run has not reached.
 */
function placedByRun(readings: MethodReadings, snapshot: ProgressSnapshot): MethodReadings {
  if (Object.keys(readings.sites).length > 0) return readings;
  const sites: Record<string, SiteReading> = {};
  // The snapshot lists a batch before its items.
  for (const invocation of snapshot.invocations) {
    const reading = readingAt(readings, invocation);
    if (!reading || invocation.status === INVOCATION_STATUS.SCHEDULED) continue;
    const site = readingSite(invocation.path);
    const batch = site.endsWith("/item") ? site.slice(0, -"/item".length) : null;
    const batchReading = batch === null ? undefined : ownEntry(sites, batch);
    sites[site] = {
      pipeRef: invocation.pipe_ref,
      pipeType: invocation.pipe_type,
      step: batchReading && batchReading.reading.stage.value !== null ? batchReading.step : site,
      reading,
    };
  }
  return { ...readings, sites };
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
  const stages = lines.map((line) => lineStage(line, readings));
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
 * started, and for a stopped chapter: a canceled step records no end, and a
 * run canceled between two steps did not finish the stage.
 */
export function chapterTimeMs(chapter: GuidedChapter, nowMs: number | null): number | null {
  if (chapter.state === SIMPLE_LINE_STATE.STOPPED) return null;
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

/** The lines that stand for a group whose steps the checklist draws beneath it, a batch aside. */
const GROUP_KINDS: ReadonlySet<SimpleLineKind> = new Set([
  SIMPLE_LINE_KIND.GROUP,
  SIMPLE_LINE_KIND.TOGETHER,
  SIMPLE_LINE_KIND.DECISION,
]);

/**
 * Whether the method's focus keeps a line open: a finished group the flowchart
 * opens on a fresh graph because its focus states so, or because its interest
 * score reaches the threshold (`OPEN_THRESHOLD`), as one that reached a verdict
 * does. Readings given by pipe say nothing of what a group holds, so there a
 * group stays open when its own focus reads as key. The flowchart also opens a
 * small group of little interest inside an open one, which costs a drawing
 * nothing; a checklist folds it once done, so that what stays open stands out.
 * Any other line takes the simple style's default. A batch does too: it is one
 * line for all its items, closed while they run, and ending says nothing more
 * of them.
 */
export function staysOpen(
  line: Pick<SimpleProgressLine, "kind" | "state" | "reading">,
): boolean | null {
  if (!line.reading || line.state !== SIMPLE_LINE_STATE.DONE || !GROUP_KINDS.has(line.kind)) {
    return null;
  }
  const { group, focus } = line.reading;
  if (!group) return focus.value === "key" && focus.source.from === "host" ? true : null;
  if (!group.open.value) return null;
  return group.open.source.from === "hint" || group.interest >= OPEN_THRESHOLD ? true : null;
}

// ─── Stakes ──────────────────────────────────────────────────────────────────

function isHighStakes(reading: StepReading | null): boolean {
  return reading?.stakes.value === "high";
}

/** Whether the method has any high-stakes step, so that the runs of a method with none are not searched. */
function hasHighStakes(readings: MethodReadings): boolean {
  return (
    Object.values(readings.sites).some((site) => isHighStakes(site.reading)) ||
    Object.values(readings.pipes).some(isHighStakes)
  );
}

/** A high-stakes invocation of a run. */
interface HighStakesNode extends GuidedStep {
  state: SimpleLineState;
}

/** The key of the line standing for an invocation: its path, a batch's items written as the one segment their line has. */
function lineKeyOf(path: string): string {
  return path
    .split("/")
    .map((segment) =>
      parsePathSegment(segment).kind === PATH_SEGMENT_KIND.ITEM ? SITE_ITEM_SEGMENT : segment,
    )
    .join("/");
}

/**
 * Every high-stakes invocation the run reached, in tree order. Read off the
 * invocations rather than off the lines, which say less than the run: a group
 * the reader closed, the cap on the depth and a batch's one line for all its
 * items each leave steps out. The one step of a batch's branch, where the batch
 * reads as that step, is the batch's own step and counts once, as the batch.
 */
function highStakesNodes(
  snapshot: ProgressSnapshot,
  readings: MethodReadings,
  registry: TimelinePipeRegistry | undefined,
): HighStakesNode[] {
  const found: HighStakesNode[] = [];
  const visit = (
    node: InvocationTreeNode,
    parentSequence: PipeSequenceBlueprint | null,
    stepsAround: readonly string[],
  ) => {
    const invocation = node.invocation;
    const step = ownEntry(readings.sites, readingSite(invocation.path))?.step ?? invocation.path;
    if (isHighStakes(readingAt(readings, invocation)) && !stepsAround.includes(step)) {
      const title = isBatchNode(node)
        ? joinBatch(registry, node, parentSequence).title
        : titleOf(registry, invocation.pipe_ref, invocation.pipe_code);
      found.push({
        key: lineKeyOf(invocation.path),
        title: title.title,
        state: lineStateOf(invocation),
      });
    }
    const sequence = joinedSequence(registry, node);
    for (const child of node.children) visit(child, sequence, [...stepsAround, step]);
  };
  for (const root of buildInvocationTree(snapshot)) visit(root, null, []);
  return found;
}

/**
 * The high-stakes steps in a state, each once however many items of a batch
 * are in it, and the deepest of a nest of them, since it says where the stakes
 * are.
 */
function stepsIn(nodes: readonly HighStakesNode[], state: SimpleLineState): GuidedStep[] {
  const steps = new Map<string, GuidedStep>();
  for (const node of nodes) {
    if (node.state === state) steps.set(node.key, { key: node.key, title: node.title });
  }
  const all = [...steps.values()];
  return all.filter((step) => !all.some((other) => other.key.startsWith(`${step.key}/`)));
}

function highStakesOf(
  snapshot: ProgressSnapshot,
  options: GuidedProgressOptions,
  failure: SimpleProgress["failure"],
): GuidedHighStakes {
  if (!options.readings || !hasHighStakes(options.readings)) {
    return { running: [], failed: [], reached: [], failedAt: null };
  }
  const nodes = highStakesNodes(snapshot, options.readings, options.pipeRegistry);
  const failureKey = failure?.path == null ? null : lineKeyOf(failure.path);
  // In tree order a step comes before the steps inside it, so the last is the deepest.
  const failedAt =
    nodes
      .filter(
        ({ key, state }) =>
          state === SIMPLE_LINE_STATE.FAILED &&
          failureKey !== null &&
          (failureKey === key || failureKey.startsWith(`${key}/`)),
      )
      .at(-1) ?? null;
  return {
    running: isRunEnded(snapshot.status) ? [] : stepsIn(nodes, SIMPLE_LINE_STATE.RUNNING),
    failed: stepsIn(nodes, SIMPLE_LINE_STATE.FAILED),
    reached: [
      ...new Set(
        nodes.filter(({ state }) => state !== SIMPLE_LINE_STATE.UPCOMING).map(({ key }) => key),
      ),
    ],
    failedAt: failedAt && { key: failedAt.key, title: failedAt.title },
  };
}

// ─── Decisions ───────────────────────────────────────────────────────────────

/**
 * A condition whose outcomes carry the words they read in: its own, and where
 * it gives none, for a condition routing on a verdict, those of the verdict
 * option the outcome is taken on, as the flowchart's arrows read. Worded
 * before the outcomes are grouped by what they lead to, so a branch several
 * outcomes share says each of them.
 */
function wordedCondition(
  condition: PipeConditionBlueprint,
  answers: StepReading["answers"],
): PipeConditionBlueprint {
  const words = { ...condition.outcome_words };
  for (const key of Object.keys(condition.outcome_map)) {
    const option = ownEntry(answers, key);
    if (!option) continue;
    const own = outcomeWordsOf(condition, key);
    words[key] = {
      label: own?.label ?? option.label,
      description: own?.description ?? option.description,
      tone: own?.tone ?? (isOutcomeTone(option.tone) ? option.tone : null),
    };
  }
  return { ...condition, outcome_words: words };
}

/** The condition a decision's line runs, worded, when the registry holds it. */
function conditionOf(
  line: SimpleProgressLine,
  pipeRegistry: TimelinePipeRegistry | undefined,
): PipeConditionBlueprint | null {
  if (line.kind !== SIMPLE_LINE_KIND.DECISION || line.pipeRef === null) return null;
  const condition = pipeOf(pipeRegistry, line.pipeRef);
  if (condition?.type !== "PipeCondition") return null;
  return wordedCondition(condition, line.reading?.answers ?? {});
}

/**
 * The ways a decision not taken yet can go, one per pipe its outcomes lead to
 * (`conditionBranches`), in the words of its condition (`wordedCondition`). A
 * default outcome that only fails the run is left out, beside another outcome
 * leading to `fail` too: it guards the decision, and is no way it can go.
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
  if (!ahead || line.outcome?.resolved || line.children.length > 0) return [];
  const worded = conditionOf(line, pipeRegistry);
  if (!worded) return [];
  const condition = worded.default_outcome === "fail" ? { ...worded, default_outcome: "" } : worded;
  return conditionBranches(condition).map(({ target, outcomes, label }) => ({
    target,
    label,
    ...branchOutcomeWords(condition, outcomes),
  }));
}

/**
 * The lines with each outcome a decision took in the words it was foreseen in,
 * those of the verdict option it was taken on where its condition gives none.
 */
function withVerdictWords(
  lines: SimpleProgressLine[],
  pipeRegistry: TimelinePipeRegistry | undefined,
): SimpleProgressLine[] {
  return lines.map((line) => {
    const children =
      line.children.length > 0 ? withVerdictWords(line.children, pipeRegistry) : line.children;
    const outcome = line.outcome;
    const words = outcome?.resolved
      ? outcomeWordsOf(conditionOf(line, pipeRegistry), outcome.key)
      : null;
    if (!outcome || !words) return { ...line, children };
    const { label, description } = words;
    return {
      ...line,
      children,
      outcome: { ...outcome, label, description, tone: outcomeTone(words) },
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
  if (!readings?.output) return null;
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
    chapters: guidedChapters(
      lines,
      options.readings && placedByRun(options.readings, snapshot),
      progress.status,
    ),
    highStakes: highStakesOf(snapshot, options, progress.failure),
    about: {
      activity:
        entryPipeRef === null ? null : activityTitle(pipeOf(options.pipeRegistry, entryPipeRef)),
      subject: options.readings?.subject ?? null,
    },
    result: resultOf(progress, options.readings),
  };
}
