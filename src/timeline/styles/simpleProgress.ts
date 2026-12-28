/**
 * The simple timeline style's projection: a progress snapshot, joined to the
 * method's pipe registry, as a checklist of lines in the method's own words.
 *
 * Pure and language-free. A line carries its kind, its state, its title as the
 * author wrote it (the pipe's `activity`, else its description), its counts, its outcome, its health and
 * how its step reads in the method as data, never a sentence: the React view words them through its strings table, and a host can
 * read the same lines to word progress elsewhere. It keys nothing on time, so
 * the view keeps every line it drew in place across snapshots and only the
 * durations move with the clock.
 */
import type { Problem } from "mthds/errors";
import type { OutcomeTone, PipeBlueprintUnion, PipeSequenceBlueprint } from "@graph/types";
import { humanizeInSentence } from "@graph/styles/humanize";
import {
  WORDING_SOURCE,
  branchOutcomeWords,
  conditionBranches,
  outcomeTone,
  outcomeWordsOf,
  type WordingSource,
} from "@graph/styles/methodWords";
import {
  DEGRADATION_REASON,
  INVOCATION_STATUS,
  RUN_PROGRESS_STATUS,
  isRunEnded,
  type BatchProgress,
  type InvocationStatus,
  type ProgressDegradation,
  type ProgressInvocation,
  type ProgressMode,
  type ProgressSnapshot,
  type RunProgressStatus,
} from "../progressSnapshot";
import { PATH_SEGMENT_KIND, invocationPathDepth } from "../invocationPath";
import {
  buildInvocationTree,
  failureTrailFrom,
  compareSiblings,
  isBatchNode,
  isItemNode,
  isOutcomeNode,
  type InvocationTreeNode,
} from "../invocationTree";
import {
  isPlumbingBatch,
  isPlumbingBranch,
  isPlumbingPipe,
  isPlumbingRef,
  joinBatch,
  joinedSequence,
  pipeOf,
  qualifyPipeCode,
  sequenceMatches,
  sequenceOf,
  stepNumberOf,
  stepsAfter,
  titleOf,
  type JoinedTitle,
  type NumberedStep,
  type TimelinePipeRegistry,
} from "./registryJoin";
import { readingAt, type MethodReadings, type StepReading } from "./methodReadings";

/** What a line stands for. */
export const SIMPLE_LINE_KIND = {
  /** An operator: one piece of work. */
  STEP: "step",
  /** A sequence, or a pipe of a type the style does not know that holds work of its own. */
  GROUP: "group",
  /** A parallel: work done at the same time. */
  TOGETHER: "together",
  /** A condition, followed by the outcome it took. */
  DECISION: "decision",
  /** A batch: one line for all its items, titled by its branch, with their counts. */
  FOR_EACH: "forEach",
  /** In an expanded batch, one step of its branch, its states counted across the items. */
  BRANCH_STEP: "branchStep",
  /** In a wide parallel, its finished branches folded into one line. */
  FINISHED: "finished",
  /** Past the indentation cap, the deepest work going on beneath a line. */
  NOW: "now",
} as const;

export type SimpleLineKind = (typeof SIMPLE_LINE_KIND)[keyof typeof SIMPLE_LINE_KIND];

/** Where a line's work stands. */
export const SIMPLE_LINE_STATE = {
  /** Not started: a step the method declares that the run has not reached, or a scheduled item. */
  UPCOMING: "upcoming",
  RUNNING: "running",
  DONE: "done",
  FAILED: "failed",
  /** Skipped: a successful end with no output of its own. */
  SKIPPED: "skipped",
  /** Canceled: it had not ended when the run ended. */
  STOPPED: "stopped",
  /** A step the method declares that its sequence, failed or canceled, never reached. */
  NOT_RUN: "notRun",
} as const;

export type SimpleLineState = (typeof SIMPLE_LINE_STATE)[keyof typeof SIMPLE_LINE_STATE];

/** Why the run itself carries a note under the headline. */
export const SIMPLE_RUN_NOTE_REASON = {
  /** The run status could not be read, so the progress may be out of date. */
  UNREACHABLE: "unreachable",
  /** The run is not making progress, at no invocation a line stands for. */
  STUCK: "stuck",
  /** A reason the style does not know: the degradation's own message tells it. */
  OTHER: "other",
} as const;

export type SimpleRunNoteReason =
  (typeof SIMPLE_RUN_NOTE_REASON)[keyof typeof SIMPLE_RUN_NOTE_REASON];

/** A parallel with more branches than this folds its finished branches into one line. */
export const DEFAULT_WIDE_PARALLEL_THRESHOLD = 5;

/**
 * The deepest a line is drawn at, the top being 0. A group at this depth draws
 * no line for its children: the deepest work going on beneath it is one "now"
 * line instead, so a method nested five levels deep still reads as a short list.
 */
export const SIMPLE_MAX_DEPTH = 2;

/**
 * On a decision, the outcome it took; on a branch of a condition that resolved
 * none, the outcome it stands for. Its words come from the condition's outcome
 * table in the registry (MTHDS, "Outcome Labels"), each `null` when the method
 * gives none: then the view words the key itself.
 */
export interface SimpleOutcome {
  /** The outcome map's key, decoded; `null` for the default outcome. */
  key: string | null;
  /** True when it is the condition's `selected_outcome`, false when read off the branch's path. */
  resolved: boolean;
  /**
   * The outcome's name for people ("Detailed check"). On a dry run's branch
   * that several outcomes share, the branch's name, as its arrow in the graph
   * reads ("Approve or Standard check").
   */
  label: string | null;
  /** What taking the outcome means, which the view shows under the line where there is room. */
  description: string | null;
  /**
   * The tone the outcome reads in, by the rule every view follows
   * (`outcomeTone`): the tone the method states, else neutral when it gives
   * the outcome a label, else `null`. A branch several outcomes share takes a
   * tone only when every one of them has one and they agree.
   */
  tone: OutcomeTone | null;
}

/** On a branch step of an expanded batch, how many items stand at each state of it. */
export interface SimpleItemTally {
  done: number;
  running: number;
  failed: number;
  skipped: number;
  stopped: number;
}

/**
 * What a line says of its health, from its own invocation and from the work it
 * stands for that no line of its own shows: inside a folded group, a batch's
 * items, or the steps past the indentation cap.
 */
export interface SimpleLineHealth {
  /**
   * The work is being tried again: the attempt it is on, the highest among the
   * hidden work it stands for. Never set once the work has ended: a recovered
   * invocation reads as done and nothing more.
   */
  retryAttempt: number | null;
  /**
   * On a line that counts items, a for-each line or a branch step, how many
   * items are being tried again there, the item itself or anything beneath it;
   * an opened for-each line counts only the items themselves, its branch steps
   * counting the rest. Such a line has no `retryAttempt`: each item has its own.
   */
  retryingItems: number;
  /** The run is stuck here, or in the hidden work this line stands for. */
  degradation: ProgressDegradation | null;
  /** On a line that counts items, how many items hold an invocation there where the run is stuck. */
  stuckItems: number;
  /**
   * On a failed line no drawn line beneath shows the failure of: the problem of
   * the failure that ended the work it stands for, when the snapshot carries
   * one. On a running line, that of the deepest failure within the work.
   */
  problem: Problem | null;
}

/** One line of the checklist. */
export interface SimpleProgressLine {
  /**
   * Stable across snapshots: the invocation's path, or for an upcoming line the
   * path its step will have, so a line keeps its place when its step starts.
   * A branch step's key is the batch's path, then a `*` segment standing for
   * every item, then the step's segment, or nothing more for the inner batch of
   * a batch that runs one directly; a folded line's is the path it folds
   * beneath followed by `#finished` or `#now`.
   */
  key: string;
  kind: SimpleLineKind;
  state: SimpleLineState;
  /** The pipe's `activity`, else its description, as a title, or its humanized code when the registry has neither. */
  title: string;
  /** Where the title came from. */
  titleSource: WordingSource;
  /** On a for-each line, the item's name in a sentence (`filing`), `null` when the registry does not name it. */
  forEachItem: string | null;
  outcome: SimpleOutcome | null;
  /**
   * On a for-each line, the snapshot's counts, `null` before it fans out; on a
   * branch step that is itself a batch, its items' counts summed across the
   * outer items.
   */
  counts: BatchProgress | null;
  /**
   * On a for-each line, how many of its items were skipped whole. The
   * contract's `done` counts them, so `done - skippedItems` is how many
   * finished their work.
   */
  skippedItems: number;
  /** On a branch step, how many items stand at each of its states. */
  tally: SimpleItemTally | null;
  /** On a finished line, how many branches it folds. */
  foldedCount: number | null;
  health: SimpleLineHealth | null;
  /**
   * The `pipe_ref` of the pipe it runs, reached or not: the batch's own on a
   * for-each line; `null` on a finished line, and on a batching step the run
   * has not reached, whose batch the method's registry does not name.
   */
  pipeRef: string | null;
  /** The invocation it stands for; `null` on an upcoming, branch-step or finished line. */
  invocation: ProgressInvocation | null;
  /**
   * How the step it stands for reads in the method (`MethodReadings`): its
   * stage, task, focus, stakes, file and place on the subject's thread, joined
   * by the line's path. A for-each line reads as its batch, the batch's hints
   * over its branch's step; a branch step as that step of the branch; a "now"
   * line as the step it names. `null` without readings, on a finished line, and
   * where the readings hold none for the step. The style draws nothing from it.
   */
  reading: StepReading | null;
  /** True when the reader can open or close it. */
  expandable: boolean;
  /** True when its children are drawn. */
  expanded: boolean;
  children: SimpleProgressLine[];
}

/** The run's own degradation, when no line carries it. */
export interface SimpleRunNote {
  reason: SimpleRunNoteReason;
  degradation: ProgressDegradation;
}

/** Where a failed run failed. */
export interface SimpleRunFailure {
  /** The top-level line holding the failure that ended the run, `null` when the entry pipe itself failed or nothing says where the run failed. */
  lineKey: string | null;
  /** The path of the invocation the run failed at (`failureTrailFrom`), never a failure the method went on from; `null` when the snapshot names none. */
  path: string | null;
  /** The problem that invocation failed with, or the nearest failed one above it that carries a problem. */
  problem: Problem | null;
  /** True when a drawn line shows that problem, so the headline need not. */
  shownOnLine: boolean;
}

/** A snapshot as the simple style draws it. */
export interface SimpleProgress {
  status: RunProgressStatus;
  mode: ProgressMode;
  /** Set when the run failed. */
  failure: SimpleRunFailure | null;
  runNote: SimpleRunNote | null;
  /**
   * The entry sequence, which no line stands for, being tried again: the
   * attempt it is on, while it runs. Any other entry pipe is a line, which
   * carries its own retry.
   */
  retryAttempt: number | null;
  /** The checklist's top-level lines. */
  lines: SimpleProgressLine[];
}

export interface SimpleProgressOptions {
  /**
   * The method's pipes, keyed by `pipe_ref`, of the version that ran. Without
   * it every line is titled by its humanized pipe code and no upcoming line is
   * drawn.
   */
  pipeRegistry?: TimelinePipeRegistry;
  /**
   * How the method reads (`methodReadingsOf`), built once per method: each line
   * carries its step's reading, joined by path. Without it every line's
   * `reading` is `null`; nothing else changes.
   */
  readings?: MethodReadings;
  /**
   * The `pipe_ref` of the run's entry pipe. A snapshot names it once the entry
   * pipe starts; before that, it is what lets a pending run list the steps it
   * will take.
   */
  entryPipeRef?: string;
  /** The lines the reader opened (`true`) or closed (`false`), by key. A line absent from it takes its default. */
  expanded?: Readonly<Record<string, boolean>>;
  /**
   * Whether a line the reader neither opened nor closed is open: `null` leaves
   * it to the default, open while its work is going on or has failed, and
   * closed for a batch. A style built on this projection decides here what
   * else stays open; without it every line takes the default.
   */
  opensByDefault?: (line: Pick<SimpleProgressLine, "kind" | "state" | "reading">) => boolean | null;
  /** A parallel with more branches than this folds its finished ones. Defaults to `DEFAULT_WIDE_PARALLEL_THRESHOLD`. */
  wideParallelThreshold?: number;
  /**
   * Draw the plumbing steps too: a PipeCompose, and a PipeFunc whose output is
   * no file (MTHDS, "What a Run Shows"). Off by default, since a person
   * following a run waits for none of them; a plumbing step that failed, is
   * being tried again or where the run is stuck is drawn either way.
   */
  showPlumbing?: boolean;
}

const STATE_OF_STATUS: Record<InvocationStatus, SimpleLineState> = {
  scheduled: SIMPLE_LINE_STATE.UPCOMING,
  running: SIMPLE_LINE_STATE.RUNNING,
  succeeded: SIMPLE_LINE_STATE.DONE,
  failed: SIMPLE_LINE_STATE.FAILED,
  skipped: SIMPLE_LINE_STATE.SKIPPED,
  canceled: SIMPLE_LINE_STATE.STOPPED,
};

/**
 * A line's state from its invocation's status. A status this version does not
 * know is read from the invocation's moments rather than refused: ended, going
 * on, or not started.
 */
export function lineStateOf(invocation: ProgressInvocation): SimpleLineState {
  if (Object.hasOwn(STATE_OF_STATUS, invocation.status)) {
    return STATE_OF_STATUS[invocation.status];
  }
  if (invocation.ended_at) return SIMPLE_LINE_STATE.DONE;
  return invocation.started_at ? SIMPLE_LINE_STATE.RUNNING : SIMPLE_LINE_STATE.UPCOMING;
}

/** Whether a line's work is going on or in trouble, which keeps its children drawn. */
function isActiveState(state: SimpleLineState): boolean {
  return state === SIMPLE_LINE_STATE.RUNNING || state === SIMPLE_LINE_STATE.FAILED;
}

function kindOfNode(ctx: Context, node: InvocationTreeNode): SimpleLineKind {
  if (isBatchNode(node)) return SIMPLE_LINE_KIND.FOR_EACH;
  switch (node.invocation.pipe_type) {
    case "PipeSequence":
      return SIMPLE_LINE_KIND.GROUP;
    case "PipeParallel":
      return SIMPLE_LINE_KIND.TOGETHER;
    case "PipeCondition":
      return SIMPLE_LINE_KIND.DECISION;
    default:
      // A pipe whose only children are plumbing has nothing to show beneath it.
      return shownChildren(ctx, node).length > 0 ? SIMPLE_LINE_KIND.GROUP : SIMPLE_LINE_KIND.STEP;
  }
}

/** The kind of the line for a step the run has not reached, from the pipe the method declares there. */
function kindOfPipe(pipe: PipeBlueprintUnion | null, batching: boolean): SimpleLineKind {
  if (batching || pipe?.type === "PipeBatch") return SIMPLE_LINE_KIND.FOR_EACH;
  switch (pipe?.type) {
    case "PipeSequence":
      return SIMPLE_LINE_KIND.GROUP;
    case "PipeParallel":
      return SIMPLE_LINE_KIND.TOGETHER;
    case "PipeCondition":
      return SIMPLE_LINE_KIND.DECISION;
    default:
      return SIMPLE_LINE_KIND.STEP;
  }
}

function isRetrying(invocation: ProgressInvocation): boolean {
  return (
    invocation.status === INVOCATION_STATUS.RUNNING &&
    invocation.attempts !== undefined &&
    invocation.attempts > 1
  );
}

// ─── What hidden work says of its health ─────────────────────────────────────

interface HiddenHealth {
  retryAttempt: number | null;
  degradation: ProgressDegradation | null;
  /** The deepest failed invocation carrying a problem, with its depth: what a line whose work goes on says of it. */
  failure: { depth: number; problem: Problem } | null;
}

function emptyHidden(): HiddenHealth {
  return { retryAttempt: null, degradation: null, failure: null };
}

/** Adds one invocation's own annotations to what is gathered. */
function gather(into: HiddenHealth, invocation: ProgressInvocation): void {
  if (isRetrying(invocation)) {
    into.retryAttempt = Math.max(into.retryAttempt ?? 0, invocation.attempts ?? 0);
  }
  if (invocation.degradation && !into.degradation) into.degradation = invocation.degradation;
  const problem = invocation.last_failure?.problem;
  if (invocation.status === INVOCATION_STATUS.FAILED && problem) {
    const depth = invocationPathDepth(invocation.path);
    if (!into.failure || depth > into.failure.depth) into.failure = { depth, problem };
  }
}

/** The annotations of every invocation beneath a node, those of `skip`'s subtree left out. */
function gatherBeneath(
  node: InvocationTreeNode,
  skip: InvocationTreeNode | null = null,
  into: HiddenHealth = emptyHidden(),
): HiddenHealth {
  for (const child of node.children) {
    if (child === skip) continue;
    gather(into, child.invocation);
    gatherBeneath(child, skip, into);
  }
  return into;
}

function hasHealth(health: SimpleLineHealth): boolean {
  return (
    health.retryAttempt !== null ||
    health.retryingItems > 0 ||
    health.degradation !== null ||
    health.stuckItems > 0 ||
    health.problem !== null
  );
}

/** The problem a node failed with: that of the failure that ended it, or of the nearest failed node above that one, no higher than itself. */
function problemOf(node: InvocationTreeNode): Problem | null {
  for (const { invocation } of (failureTrailFrom(node) ?? []).reverse()) {
    const problem = invocation.last_failure?.problem;
    if (invocation.status === INVOCATION_STATUS.FAILED && problem) return problem;
  }
  return null;
}

/** Whether a drawn line already shows a failure: one that failed, or one carrying a problem. */
function showsFailure(lines: SimpleProgressLine[]): boolean {
  return lines.some(
    (line) => line.state === SIMPLE_LINE_STATE.FAILED || Boolean(line.health?.problem),
  );
}

/**
 * The nodes a line answers for with a problem: its own, or none when the lines
 * drawn beneath it say it already. A failed line's problem is said beneath only
 * by a line showing that very one, since a failure its method went on from may
 * be drawn there too.
 */
function answeringFor(
  node: InvocationTreeNode,
  state: SimpleLineState,
  beneath: SimpleProgressLine[],
): InvocationTreeNode[] {
  let said = showsFailure(beneath);
  if (state === SIMPLE_LINE_STATE.FAILED) {
    const problem = problemOf(node);
    said = false;
    walkLines(beneath, (line) => {
      said ||= problem !== null && line.health?.problem === problem;
    });
  }
  return said ? [] : [node];
}

/**
 * A line's health: its own invocation's annotations, then what the hidden work
 * it stands for says. A retry shows only while the line runs. A problem shows on
 * a failed line, and on a running one whose hidden work failed, as a batch's
 * does while its other items go on, and only when the line is given the `nodes`
 * it stands for: none, when a drawn line beneath shows the failure itself.
 */
function healthOf(
  state: SimpleLineState,
  own: ProgressInvocation | null,
  hidden: HiddenHealth | null,
  nodes: readonly InvocationTreeNode[],
  items: { retrying: number; stuck: number } = { retrying: 0, stuck: 0 },
): SimpleLineHealth | null {
  const running = state === SIMPLE_LINE_STATE.RUNNING;
  let retryAttempt: number | null = null;
  if (running) {
    if (own && isRetrying(own)) retryAttempt = own.attempts ?? null;
    else if (hidden?.retryAttempt) retryAttempt = hidden.retryAttempt;
  }
  let problem: Problem | null = null;
  if (state === SIMPLE_LINE_STATE.FAILED) {
    for (const node of nodes) problem ??= problemOf(node);
  } else if (nodes.length > 0 && running) {
    // A running line's own `last_failure` is an earlier attempt's, which its retry reads for.
    problem = hidden?.failure?.problem ?? null;
  }
  const health: SimpleLineHealth = {
    retryAttempt,
    retryingItems: running ? items.retrying : 0,
    degradation: own?.degradation ?? hidden?.degradation ?? null,
    stuckItems: items.stuck,
    problem,
  };
  return hasHealth(health) ? health : null;
}

// ─── The projection ──────────────────────────────────────────────────────────

interface Context {
  registry: TimelinePipeRegistry | undefined;
  readings: MethodReadings | undefined;
  expanded: Readonly<Record<string, boolean>>;
  opensByDefault: SimpleProgressOptions["opensByDefault"];
  wideParallelThreshold: number;
  showPlumbing: boolean;
}

/** Whether an invocation failed, is being tried again or is where the run is stuck. */
function inTrouble(invocation: ProgressInvocation): boolean {
  return (
    invocation.status === INVOCATION_STATUS.FAILED ||
    isRetrying(invocation) ||
    invocation.degradation !== undefined
  );
}

/** Whether a node or anything beneath it is in trouble (`inTrouble`). */
function troubleAtOrBeneath(node: InvocationTreeNode): boolean {
  return inTrouble(node.invocation) || node.children.some(troubleAtOrBeneath);
}

/**
 * Whether an invocation is plumbing the checklist leaves out: a step that only
 * reshapes data, or a batch over such a step that states no `activity` of its
 * own (`isPlumbingBatch`), read against the sequence `parent`
 * stands for. It is drawn when it is in trouble, a batch when any of its items
 * is, since a failure, a retry or a stuck run must show where it is.
 */
function hidesAsPlumbing(
  ctx: Context,
  node: InvocationTreeNode,
  parent: InvocationTreeNode | null,
): boolean {
  if (ctx.showPlumbing) return false;
  const invocation = node.invocation;
  if (isBatchNode(node)) {
    const parentSequence =
      parent?.invocation.pipe_type === "PipeSequence" ? joinedSequence(ctx.registry, parent) : null;
    return isPlumbingBatch(ctx.registry, node, parentSequence) && !troubleAtOrBeneath(node);
  }
  if (!isPlumbingRef(ctx.registry, invocation.pipe_ref, invocation.pipe_type)) return false;
  return !inTrouble(invocation);
}

/**
 * Whether a step the run has not reached is plumbing, by the pipe the registry
 * declares there; a batching step by the pipe it batches (`isPlumbingBranch`).
 */
function isPlumbingUpcoming(ctx: Context, step: NumberedStep): boolean {
  if (ctx.showPlumbing) return false;
  if (step.spec.batch_params) return isPlumbingBranch(ctx.registry, step.pipeRef);
  const pipe = pipeOf(ctx.registry, step.pipeRef);
  return pipe !== null && isPlumbingPipe(ctx.registry, pipe.type, pipe);
}

/** The children of a node the checklist draws a line for: every one but the plumbing it leaves out. */
function shownChildren(ctx: Context, node: InvocationTreeNode): InvocationTreeNode[] {
  return node.children.filter((child) => !hidesAsPlumbing(ctx, child, node));
}

/**
 * The words a condition's registry entry gives one of its outcomes, as a line
 * carries them, each read by the rule the graph's panels follow. The outcome a
 * condition took is that one outcome. A dry run's branch stands for every
 * outcome leading to its pipe, and the runtime names its group after the first
 * of them, so a branch several outcomes share reads as the whole branch: the
 * label its arrow carries in the graph ("Approve or Standard check",
 * `conditionBranches`), and a tone only when every outcome in it has one and
 * they agree (`branchOutcomeWords`).
 */
function outcomeOf(
  ctx: Context,
  conditionRef: string | undefined,
  key: string | null,
  resolved: boolean,
): SimpleOutcome {
  const condition = conditionRef ? pipeOf(ctx.registry, conditionRef) : null;
  const branch =
    !resolved && condition?.type === "PipeCondition"
      ? conditionBranches(condition).find(({ outcomes }) => outcomes[0] === key)
      : undefined;
  if (branch && branch.outcomes.length > 1) {
    const { description, tone } = branchOutcomeWords(condition, branch.outcomes);
    return { key, resolved, label: branch.label, description, tone };
  }
  const words = outcomeWordsOf(condition, key);
  return {
    key,
    resolved,
    label: words?.label ?? null,
    description: words?.description ?? null,
    tone: outcomeTone(words),
  };
}

function blankLine(
  key: string,
  kind: SimpleLineKind,
  state: SimpleLineState,
  title: JoinedTitle,
): SimpleProgressLine {
  return {
    key,
    kind,
    state,
    title: title.title,
    titleSource: title.source,
    forEachItem: null,
    outcome: null,
    counts: null,
    skippedItems: 0,
    tally: null,
    foldedCount: null,
    health: null,
    pipeRef: null,
    invocation: null,
    reading: null,
    expandable: false,
    expanded: false,
    children: [],
  };
}

/**
 * Whether a line is open: as the reader left it, else as the style asks
 * (`opensByDefault`), else by the simple style's own default.
 */
function isOpen(ctx: Context, line: SimpleProgressLine, byDefault: boolean): boolean {
  return ctx.expanded[line.key] ?? ctx.opensByDefault?.(line) ?? byDefault;
}

/** The line for a step of a running sequence that the run has not reached yet. */
function upcomingLine(ctx: Context, sequencePath: string, step: NumberedStep): SimpleProgressLine {
  const pipe = pipeOf(ctx.registry, step.pipeRef);
  const batching = Boolean(step.spec.batch_params);
  const line = blankLine(
    `${sequencePath}/step_${step.number}`,
    kindOfPipe(pipe, batching),
    SIMPLE_LINE_STATE.UPCOMING,
    titleOf(ctx.registry, step.pipeRef),
  );
  const itemName = step.spec.batch_params?.input_item_stuff_name;
  if (batching && itemName) line.forEachItem = humanizeInSentence(itemName);
  line.pipeRef = batching ? null : step.pipeRef;
  // A batching step runs the batch the runtime makes for it, which reads as the
  // batch, its own hints winning over its branch's. The step names only the
  // pipe it batches, and a batch's reading is not its branch's, so it reads at
  // its site alone: never the branch pipe's reading, which lacks the batch's.
  line.reading = readingAt(ctx.readings, {
    path: line.key,
    pipe_ref: line.pipeRef,
    pipe_type: batching ? "PipeBatch" : (pipe?.type ?? ""),
  });
  return line;
}

/** The outcome a branch of a condition stands for, when its condition's line does not already say it. */
function branchOutcome(
  ctx: Context,
  node: InvocationTreeNode,
  parent: InvocationTreeNode | null,
): SimpleOutcome | null {
  if (!isOutcomeNode(node)) return null;
  // A resolved condition ran one outcome group, and its own line says which.
  // Several groups under a resolution contradict that; each keeps its path's name.
  if (parent?.invocation.condition && parent.children.filter(isOutcomeNode).length === 1) {
    return null;
  }
  const segment = node.segment;
  return outcomeOf(
    ctx,
    parent?.invocation.pipe_ref,
    segment?.kind === PATH_SEGMENT_KIND.OUTCOME ? segment.key : null,
    false,
  );
}

/**
 * The deepest invocation beneath a node in a state, the first in tree order
 * among the deepest.
 */
function deepestBeneath(
  ctx: Context,
  node: InvocationTreeNode,
  state: SimpleLineState,
): InvocationTreeNode | null {
  let found: InvocationTreeNode | null = null;
  let foundDepth = -1;
  const visit = (current: InvocationTreeNode) => {
    for (const child of current.children) {
      if (lineStateOf(child.invocation) === state && !hidesAsPlumbing(ctx, child, current)) {
        const depth = invocationPathDepth(child.invocation.path);
        if (depth > foundDepth) {
          found = child;
          foundDepth = depth;
        }
      }
      visit(child);
    }
  };
  visit(node);
  return found;
}

/** Past the indentation cap: the one line naming the deepest work going on, or failed, beneath a group. */
function nowLine(
  ctx: Context,
  node: InvocationTreeNode,
): {
  line: SimpleProgressLine;
  target: InvocationTreeNode;
} | null {
  // Under a failed group, work still going on beside the failure is about to
  // be canceled, so the failure that ended the group is what the line names.
  const running = deepestBeneath(ctx, node, SIMPLE_LINE_STATE.RUNNING);
  const target =
    lineStateOf(node.invocation) === SIMPLE_LINE_STATE.FAILED
      ? (failureTrailFrom(node)?.slice(1).at(-1) ?? running)
      : (running ?? deepestBeneath(ctx, node, SIMPLE_LINE_STATE.FAILED));
  if (!target) return null;
  const invocation = target.invocation;
  const state = lineStateOf(invocation);
  const line = blankLine(
    `${node.invocation.path}#now`,
    SIMPLE_LINE_KIND.NOW,
    state,
    titleOf(ctx.registry, invocation.pipe_ref, invocation.pipe_code),
  );
  line.pipeRef = invocation.pipe_ref;
  line.invocation = invocation;
  line.reading = readingAt(ctx.readings, invocation);
  line.health = healthOf(state, invocation, gatherBeneath(target), [target]);
  return { line, target };
}

function emptyTally(): SimpleItemTally {
  return { done: 0, running: 0, failed: 0, skipped: 0, stopped: 0 };
}

function addToTally(tally: SimpleItemTally, state: SimpleLineState): void {
  if (state === SIMPLE_LINE_STATE.DONE) tally.done += 1;
  else if (state === SIMPLE_LINE_STATE.RUNNING) tally.running += 1;
  else if (state === SIMPLE_LINE_STATE.FAILED) tally.failed += 1;
  else if (state === SIMPLE_LINE_STATE.SKIPPED) tally.skipped += 1;
  else if (state === SIMPLE_LINE_STATE.STOPPED) tally.stopped += 1;
}

function sumCounts(invocations: ProgressInvocation[]): BatchProgress | null {
  const batches = invocations.map((each) => each.batch).filter((each) => each !== undefined);
  if (batches.length === 0) return null;
  return batches.reduce(
    (sum, each) => ({
      total: sum.total + each.total,
      done: sum.done + each.done,
      running: sum.running + each.running,
      failed: sum.failed + each.failed,
    }),
    { total: 0, done: 0, running: 0, failed: 0 },
  );
}

/**
 * The steps of an expanded batch's branch, each counted across the items: one
 * line per step its items reached, ordered by number, then, while the batch
 * runs and the registry declares its branch as a sequence, one per step no item
 * has reached yet. A branch that is itself a batch is one step, the inner batch,
 * its counts summed across the items. Never a line per item.
 */
function branchStepLines(
  ctx: Context,
  batchNode: InvocationTreeNode,
  branchRef: string | null,
  batchState: SimpleLineState,
): SimpleProgressLine[] {
  const items = batchNode.children.filter(isItemNode);
  const itemsByPath = new Map(items.map((item) => [item.invocation.path, item]));
  // A step expects the items that reached it, and the ones that still may: the
  // items going on or not started, those the snapshot does not hold yet
  // included. An item that ended before it, skipped whole or failed at an
  // earlier step, never will, so a step is done once every other item passed it.
  const unseen = Math.max(0, (batchNode.invocation.batch?.total ?? 0) - items.length);
  const pending = items.filter((item) => {
    const itemState = lineStateOf(item.invocation);
    return itemState === SIMPLE_LINE_STATE.RUNNING || itemState === SIMPLE_LINE_STATE.UPCOMING;
  });
  // An item that runs a batch directly holds that batch's own items rather than
  // steps, so the items themselves are the one step.
  const nested = items.some((item) => item.children.some(isItemNode));
  const bySegment = new Map<string, InvocationTreeNode[]>();
  if (!nested) {
    for (const item of items) {
      for (const child of item.children) {
        const raw = child.segment?.raw ?? child.invocation.path;
        const group = bySegment.get(raw);
        if (group) group.push(child);
        else bySegment.set(raw, [child]);
      }
    }
  }
  // A branch step that is plumbing is left out, unless one of its items is in trouble there.
  const groups = (
    nested ? [items] : [...bySegment.values()].sort((a, b) => compareSiblings(a[0], b[0]))
  ).filter(
    (group) =>
      !group.every((node) =>
        hidesAsPlumbing(ctx, node, itemsByPath.get(node.parentPath ?? "") ?? null),
      ),
  );

  const lines = groups.map((group) => {
    const first = group[0].invocation;
    const tally = emptyTally();
    const hidden = emptyHidden();
    let retrying = 0;
    let stuck = 0;
    let skippedItems = 0;
    for (const node of group) {
      addToTally(tally, lineStateOf(node.invocation));
      gather(hidden, node.invocation);
      gatherBeneath(node, null, hidden);
      const trouble = troubleWithin(node);
      if (trouble.retrying) retrying += 1;
      if (trouble.stuck) stuck += 1;
      skippedItems += skippedItemsOf(node);
    }
    // A branch that is a condition runs each outcome's group only for the items
    // that took it, so of the pending items a group expects only those that
    // have not decided yet.
    const holders = new Set(group.map((node) => node.parentPath));
    const outcome = isOutcomeNode(group[0]);
    const mayStillReach = nested
      ? 0
      : pending.filter(
          (item) =>
            !holders.has(item.invocation.path) && !(outcome && item.children.some(isOutcomeNode)),
        ).length;
    const groupExpected = group.length + mayStillReach + unseen;
    let state: SimpleLineState;
    if (tally.running > 0) state = SIMPLE_LINE_STATE.RUNNING;
    else if (tally.failed > 0) state = SIMPLE_LINE_STATE.FAILED;
    else if (tally.done + tally.skipped >= groupExpected) state = SIMPLE_LINE_STATE.DONE;
    else if (batchState === SIMPLE_LINE_STATE.RUNNING) state = SIMPLE_LINE_STATE.RUNNING;
    else state = SIMPLE_LINE_STATE.STOPPED;
    // The inner batch of a nested one runs as the items themselves, so it stands at their place.
    const everyItem = `${batchNode.invocation.path}/*`;
    const line = blankLine(
      nested ? everyItem : `${everyItem}/${group[0].segment?.raw ?? first.pipe_code}`,
      SIMPLE_LINE_KIND.BRANCH_STEP,
      state,
      titleOf(ctx.registry, first.pipe_ref, first.pipe_code),
    );
    line.pipeRef = first.pipe_ref;
    line.tally = tally;
    line.reading = readingAt(ctx.readings, first);
    line.counts = sumCounts(group.map((node) => node.invocation));
    line.skippedItems = line.counts ? skippedItems : 0;
    // Counted across the items rather than given an attempt: each item has its own.
    line.health = healthOf(state, null, { ...hidden, retryAttempt: null }, group, {
      retrying,
      stuck,
    });
    return line;
  });

  const branch = branchRef ? sequenceOf(ctx.registry, branchRef) : null;
  if (
    branch &&
    batchState === SIMPLE_LINE_STATE.RUNNING &&
    items.every((item) => sequenceMatches(branch, item))
  ) {
    let reached = 0;
    for (const item of items) {
      for (const child of item.children) reached = Math.max(reached, stepNumberOf(child) ?? 0);
    }
    for (const step of stepsAfter(branch, reached)) {
      if (isPlumbingUpcoming(ctx, step)) continue;
      const line = upcomingLine(ctx, `${batchNode.invocation.path}/*`, step);
      line.kind = SIMPLE_LINE_KIND.BRANCH_STEP;
      line.tally = emptyTally();
      lines.push(line);
    }
  }
  return lines;
}

/** Whether an invocation is being tried again, and whether the run is stuck there. */
interface Trouble {
  retrying: boolean;
  stuck: boolean;
}

function troubleOf(invocation: ProgressInvocation): Trouble {
  return { retrying: isRetrying(invocation), stuck: invocation.degradation !== undefined };
}

/** The trouble a node holds, itself or beneath it, in one walk. */
function troubleWithin(
  node: InvocationTreeNode,
  into: Trouble = troubleOf(node.invocation),
): Trouble {
  for (const child of node.children) {
    if (into.retrying && into.stuck) break;
    const own = troubleOf(child.invocation);
    into.retrying ||= own.retrying;
    into.stuck ||= own.stuck;
    troubleWithin(child, into);
  }
  return into;
}

/** How many of a batch node's items were skipped whole. */
function skippedItemsOf(node: InvocationTreeNode): number {
  return node.children.filter(
    (child) => isItemNode(child) && lineStateOf(child.invocation) === SIMPLE_LINE_STATE.SKIPPED,
  ).length;
}

/** A batch's one line: titled by its branch, with its counts, and its items' trouble as notes. */
function forEachLine(
  ctx: Context,
  node: InvocationTreeNode,
  depth: number,
  parentSequence: PipeSequenceBlueprint | null,
): SimpleProgressLine {
  const invocation = node.invocation;
  const state = lineStateOf(invocation);
  const joined = joinBatch(ctx.registry, node, parentSequence);
  const line = blankLine(invocation.path, SIMPLE_LINE_KIND.FOR_EACH, state, joined.title);
  line.pipeRef = invocation.pipe_ref;
  line.invocation = invocation;
  line.reading = readingAt(ctx.readings, invocation);
  line.forEachItem = joined.itemName;
  line.counts = invocation.batch ?? null;
  line.skippedItems = skippedItemsOf(node);

  const items = node.children.filter(isItemNode);
  // Opening the line must draw something: before its items fan out, or once it
  // ended without any, a batch has no step to show.
  const steps = depth < SIMPLE_MAX_DEPTH ? branchStepLines(ctx, node, joined.branchRef, state) : [];
  line.expandable = steps.length > 0;
  line.expanded = line.expandable && isOpen(ctx, line, false);
  if (line.expanded) line.children = steps;

  // Opened, the branch steps show what goes on inside the items, so the line
  // keeps only the trouble of the items themselves.
  const hidden = emptyHidden();
  if (line.expanded) for (const item of items) gather(hidden, item.invocation);
  else gatherBeneath(node, null, hidden);
  // The items' retries are counted rather than given an attempt: each item has its own.
  hidden.retryAttempt = null;
  const trouble = items.map((item) =>
    line.expanded ? troubleOf(item.invocation) : troubleWithin(item),
  );
  const stuck = trouble.filter((each) => each.stuck);
  const retrying = trouble.filter((each) => each.retrying);
  line.health = healthOf(state, invocation, hidden, answeringFor(node, state, line.children), {
    retrying: retrying.length,
    stuck: stuck.length,
  });
  return line;
}

/** A node's sequence as the registry declares it, and the steps of it the run has not reached and a line stands for. */
interface UnreachedSteps {
  sequence: PipeSequenceBlueprint | null;
  steps: NumberedStep[];
  /** The sequence failed or was canceled, so its steps were never run rather than upcoming. */
  ended: boolean;
}

/** The steps a sequence has not reached: listed while it runs, and once it failed or was canceled. */
function unreachedSteps(
  ctx: Context,
  node: InvocationTreeNode,
  state: SimpleLineState,
): UnreachedSteps {
  const sequence =
    node.invocation.pipe_type === "PipeSequence" ? joinedSequence(ctx.registry, node) : null;
  const ended = state === SIMPLE_LINE_STATE.FAILED || state === SIMPLE_LINE_STATE.STOPPED;
  if (!sequence || !(state === SIMPLE_LINE_STATE.RUNNING || ended)) {
    return { sequence, steps: [], ended };
  }
  const reached = Math.max(0, ...node.children.map((child) => stepNumberOf(child) ?? 0));
  const steps = stepsAfter(sequence, reached).filter((step) => !isPlumbingUpcoming(ctx, step));
  return { sequence, steps, ended };
}

/**
 * The lines for a node's children, and for a sequence the steps it has not
 * reached: upcoming while it runs, never run once it failed or was canceled.
 */
function childLines(
  ctx: Context,
  node: InvocationTreeNode,
  depth: number,
  state: SimpleLineState,
  unreached: UnreachedSteps = unreachedSteps(ctx, node, state),
): SimpleProgressLine[] {
  let lines = shownChildren(ctx, node).map((child) =>
    lineOf(ctx, child, node, depth, unreached.sequence),
  );
  for (const step of unreached.steps) {
    const line = upcomingLine(ctx, node.invocation.path, step);
    if (unreached.ended) line.state = SIMPLE_LINE_STATE.NOT_RUN;
    lines.push(line);
  }
  if (
    node.invocation.pipe_type === "PipeParallel" &&
    shownBranchCount(ctx, node) > ctx.wideParallelThreshold
  ) {
    lines = foldFinished(ctx, node, lines);
  }
  return lines;
}

/**
 * How many branches of a parallel the checklist shows: those it draws, or,
 * while some have not started, the count the run reports less the branches
 * that are plumbing, the more of the started ones it hid and the ones the
 * registry declares.
 */
function shownBranchCount(ctx: Context, node: InvocationTreeNode): number {
  const shown = shownChildren(ctx, node).length;
  const reported = node.invocation.branch_count;
  if (reported === undefined) return shown;
  const parallel = pipeOf(ctx.registry, node.invocation.pipe_ref);
  const declaredPlumbing =
    ctx.showPlumbing ||
    parallel?.type !== "PipeParallel" ||
    !Array.isArray(parallel.parallel_sub_pipes)
      ? 0
      : parallel.parallel_sub_pipes.filter((sub) => {
          const ref = qualifyPipeCode(sub.pipe_code, parallel.domain_code);
          if (sub.batch_params) return isPlumbingBranch(ctx.registry, ref);
          const pipe = pipeOf(ctx.registry, ref);
          return pipe !== null && isPlumbingPipe(ctx.registry, pipe.type, pipe);
        }).length;
  const hidden = Math.max(node.children.length - shown, declaredPlumbing);
  return Math.max(shown, reported - hidden);
}

/**
 * In a wide parallel, its finished branches folded into one line where the
 * first of them stood. A finished branch the reader opened stays its own line,
 * open, so what they opened does not vanish when it ends.
 */
function foldFinished(
  ctx: Context,
  node: InvocationTreeNode,
  lines: SimpleProgressLine[],
): SimpleProgressLine[] {
  // A branch only the style keeps open folds: the parallel is wide whatever its branches hold.
  const openedByReader = (line: SimpleProgressLine) =>
    line.expanded && ctx.expanded[line.key] === true;
  const finished = lines.filter(
    (line) => line.state === SIMPLE_LINE_STATE.DONE && !openedByReader(line),
  );
  if (finished.length < 2) return lines;
  const folded = blankLine(
    `${node.invocation.path}#finished`,
    SIMPLE_LINE_KIND.FINISHED,
    SIMPLE_LINE_STATE.DONE,
    { title: "", source: WORDING_SOURCE.CODE },
  );
  folded.foldedCount = finished.length;
  const kept: SimpleProgressLine[] = [];
  const folding = new Set(finished);
  for (const line of lines) {
    if (!folding.has(line)) kept.push(line);
    else if (line === finished[0]) kept.push(folded);
  }
  return kept;
}

/** One invocation's line, with what it draws beneath it. */
function lineOf(
  ctx: Context,
  node: InvocationTreeNode,
  parent: InvocationTreeNode | null,
  depth: number,
  parentSequence: PipeSequenceBlueprint | null,
): SimpleProgressLine {
  const kind = kindOfNode(ctx, node);
  if (kind === SIMPLE_LINE_KIND.FOR_EACH) {
    const line = forEachLine(ctx, node, depth, parentSequence);
    line.outcome = branchOutcome(ctx, node, parent);
    return line;
  }
  const invocation = node.invocation;
  const state = lineStateOf(invocation);
  const line = blankLine(
    invocation.path,
    kind,
    state,
    titleOf(ctx.registry, invocation.pipe_ref, invocation.pipe_code),
  );
  line.pipeRef = invocation.pipe_ref;
  line.invocation = invocation;
  line.reading = readingAt(ctx.readings, invocation);
  line.outcome =
    kind === SIMPLE_LINE_KIND.DECISION && invocation.condition
      ? outcomeOf(ctx, invocation.pipe_ref, invocation.condition.selected_outcome, true)
      : branchOutcome(ctx, node, parent);

  if (kind === SIMPLE_LINE_KIND.STEP) {
    line.health = healthOf(state, invocation, gatherBeneath(node), [node]);
    return line;
  }

  if (depth >= SIMPLE_MAX_DEPTH) {
    // Past the cap, the work beneath is one line naming the deepest of it going on.
    const now = isActiveState(state) ? nowLine(ctx, node) : null;
    line.expandable = now !== null;
    line.expanded = now !== null && (ctx.expanded[line.key] ?? true);
    const shown = line.expanded ? now : null;
    if (shown) line.children = [shown.line];
    const problemShownBeneath = Boolean(shown?.line.health?.problem);
    line.health = healthOf(
      state,
      invocation,
      gatherBeneath(node, shown?.target ?? null),
      problemShownBeneath ? [] : [node],
    );
    return line;
  }

  // Its children's lines are built only when drawn: a folded group needs to
  // know only that it has some.
  const unreached = unreachedSteps(ctx, node, state);
  line.expandable = shownChildren(ctx, node).length > 0 || unreached.steps.length > 0;
  line.expanded = line.expandable && isOpen(ctx, line, isActiveState(state));
  if (line.expanded) {
    const children = childLines(ctx, node, depth + 1, state, unreached);
    line.children = children;
    line.health = healthOf(state, invocation, null, answeringFor(node, state, children));
  } else {
    line.health = healthOf(state, invocation, gatherBeneath(node), [node]);
  }
  return line;
}

/** Before the entry pipe starts: the steps it will take, from the registry. */
function previewLines(ctx: Context, entryPipeRef: string): SimpleProgressLine[] {
  const sequence = sequenceOf(ctx.registry, entryPipeRef);
  if (sequence) {
    return stepsAfter(sequence, 0)
      .filter((step) => !isPlumbingUpcoming(ctx, step))
      .map((step) => upcomingLine(ctx, entryPipeRef, step));
  }
  const pipe = pipeOf(ctx.registry, entryPipeRef);
  if (!pipe) return [];
  const line = blankLine(
    entryPipeRef,
    kindOfPipe(pipe, false),
    SIMPLE_LINE_STATE.UPCOMING,
    titleOf(ctx.registry, entryPipeRef),
  );
  line.pipeRef = entryPipeRef;
  line.reading = readingAt(ctx.readings, {
    path: entryPipeRef,
    pipe_ref: entryPipeRef,
    pipe_type: pipe.type,
  });
  return [line];
}

function walkLines(lines: SimpleProgressLine[], visit: (line: SimpleProgressLine) => void): void {
  for (const line of lines) {
    visit(line);
    walkLines(line.children, visit);
  }
}

/**
 * Where a failed run failed, searched for from its first invocation down
 * (`failureTrailFrom`), and the top-level line holding it. A line shows the
 * problem the same search finds from its own node, so the two agree.
 */
function failureOf(
  status: RunProgressStatus,
  roots: InvocationTreeNode[],
  lines: SimpleProgressLine[],
): SimpleRunFailure | null {
  if (status !== RUN_PROGRESS_STATUS.FAILED) return null;
  const [first] = roots;
  const path = (first && failureTrailFrom(first)?.at(-1)?.invocation.path) ?? null;
  const top =
    path === null
      ? undefined
      : lines.find(
          (line) => line.invocation && (path === line.key || path.startsWith(`${line.key}/`)),
        );
  const problem = first ? problemOf(first) : null;
  let shownOnLine = false;
  walkLines(lines, (line) => {
    if (problem && line.health?.problem === problem) shownOnLine = true;
  });
  return { lineKey: top?.key ?? null, path, problem, shownOnLine };
}

/** The run's own degradation, when the run reads degraded and no line carries the assessment. */
function runNoteOf(snapshot: ProgressSnapshot, lines: SimpleProgressLine[]): SimpleRunNote | null {
  const degradation = snapshot.degradation;
  if (!degradation) return null;
  if (degradation.reason === DEGRADATION_REASON.STATUS_UNAVAILABLE) {
    return { reason: SIMPLE_RUN_NOTE_REASON.UNREACHABLE, degradation };
  }
  if (degradation.reason === DEGRADATION_REASON.WORKFLOW_TASK_FAILING) {
    let carried = false;
    walkLines(lines, (line) => {
      if (line.health?.degradation) carried = true;
    });
    return carried ? null : { reason: SIMPLE_RUN_NOTE_REASON.STUCK, degradation };
  }
  return { reason: SIMPLE_RUN_NOTE_REASON.OTHER, degradation };
}

/**
 * The checklist the simple style draws for a snapshot.
 *
 * When the entry pipe is a sequence it has no line of its own: its steps are
 * the top-level lines, followed while it runs by the steps the registry
 * declares that the run has not reached. Any other entry pipe is a top-level
 * line itself. A batch is one line, never a line per item. A group's children
 * are drawn while its work is going on or has failed, and folded once it has
 * ended, unless `expanded` or `opensByDefault` says otherwise; past `SIMPLE_MAX_DEPTH` the work
 * beneath a group is one "now" line. A wide parallel folds its finished
 * branches into one line. Annotations of work no line shows are shown on the
 * nearest drawn line.
 *
 * A line is titled by its pipe's `activity`, else its description, else its
 * humanized code, and a decision's outcome carries the words its outcome table
 * gives it. Plumbing (`isPlumbingStep`: a PipeCompose, a binding step, a
 * PipeFunc that writes no file) has no line unless it failed, is retrying or is
 * stuck, or `showPlumbing` asks for every step. With `readings`, each line
 * carries how its step reads in the method (`reading`), joined by its path;
 * the lines drawn, their titles and their order do not depend on it.
 *
 * Pure, and a function of its arguments alone.
 */
export function buildSimpleProgress(
  snapshot: ProgressSnapshot,
  options: SimpleProgressOptions = {},
): SimpleProgress {
  const ctx: Context = {
    registry: options.pipeRegistry,
    readings: options.readings,
    expanded: options.expanded ?? {},
    opensByDefault: options.opensByDefault,
    wideParallelThreshold: options.wideParallelThreshold ?? DEFAULT_WIDE_PARALLEL_THRESHOLD,
    showPlumbing: options.showPlumbing ?? false,
  };
  const roots = buildInvocationTree(snapshot);
  let lines: SimpleProgressLine[];
  let retryAttempt: number | null = null;
  if (roots.length === 0) {
    lines =
      options.entryPipeRef && !isRunEnded(snapshot.status)
        ? previewLines(ctx, options.entryPipeRef)
        : [];
  } else if (roots.length === 1 && roots[0].invocation.pipe_type === "PipeSequence") {
    const root = roots[0].invocation;
    lines = childLines(ctx, roots[0], 0, lineStateOf(root));
    if (isRetrying(root)) retryAttempt = root.attempts ?? null;
  } else {
    lines = roots.map((root) => lineOf(ctx, root, null, 0, null));
  }
  return {
    status: snapshot.status,
    mode: snapshot.mode,
    failure: failureOf(snapshot.status, roots, lines),
    runNote: runNoteOf(snapshot, lines),
    retryAttempt,
    lines,
  };
}

/**
 * What changed between two readings of one run that a reader who cannot see
 * the checklist is told: the top-level lines that ended or started, and
 * whether the run ended. Titles come in drawing order.
 */
export interface SimpleProgressChange {
  done: string[];
  failed: string[];
  started: string[];
  runEnded: boolean;
}

/**
 * The change from one projection of a run to the next. A top-level line counts
 * once, when it reaches its state: a line that was already done is not done
 * again, and opening or closing a group changes nothing.
 */
export function simpleProgressChanges(
  previous: SimpleProgress,
  current: SimpleProgress,
): SimpleProgressChange {
  const before = new Map(previous.lines.map((line) => [line.key, line.state]));
  const change: SimpleProgressChange = {
    done: [],
    failed: [],
    started: [],
    runEnded: !isRunEnded(previous.status) && isRunEnded(current.status),
  };
  for (const line of current.lines) {
    if (before.get(line.key) === line.state) continue;
    if (line.state === SIMPLE_LINE_STATE.DONE) change.done.push(line.title);
    else if (line.state === SIMPLE_LINE_STATE.FAILED) change.failed.push(line.title);
    else if (line.state === SIMPLE_LINE_STATE.RUNNING) change.started.push(line.title);
  }
  return change;
}
