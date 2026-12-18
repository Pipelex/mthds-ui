/**
 * How a method reads, as the run timeline joins it to a snapshot.
 *
 * The flowchart's simple style reads a method through its meaning model
 * (`buildMethodMeaning`): each step's stage, task, focus and stakes, whether it
 * calls a model, whether it lies on the subject's thread, the file it produces,
 * and how interesting each group is. A timeline style can draw the same, so a
 * run and its method read as one product. The model is keyed by the graph's
 * node ids and a snapshot by invocation paths; this module is the bridge.
 *
 * `methodReadingsOf` builds the readings once per method, as plain data: each
 * step's reading by its **site**, the place in the method a step stands at,
 * which is an invocation path with every batch item written `*`, so every item
 * of a batch reads as the one branch the method declares. `readingAt` joins one
 * invocation to its reading by its path, never by `pipe_ref` alone, since one
 * pipe used at two sites can read differently at each: it writes the main
 * output at one and not at the other, it reads the subject at one and a
 * reference at the other, or a batch's own hints win over it at one. Only where
 * the readings name no site for the path does the join fall back to the pipe,
 * and then only to a pipe that reads alike at every site the method uses it.
 *
 * The projections (`buildSimpleProgress`, `buildTimelineRows`) carry the
 * reading on each line and row and draw nothing from it: a style that draws
 * the meaning reads it there. `MethodReadings` is data, so another source of
 * readings can be handed to the projections in place of this one.
 */
import type { GraphSpec, GraphSpecNode } from "@graph/types";
import { isStaticGraphSpec, PIPE_BATCH_TYPE } from "@graph/types";
import { pipeRefOf } from "@graph/stuffLookup";
import { resolveNodeBlueprint } from "@graph/graphAnalysis";
import {
  batchReadsAsOneStep,
  buildMethodMeaning,
  containsIndexOf,
  speakingStep,
  type ContainsIndex,
  type MeaningSource,
  type MethodMeaning,
  type Sourced,
} from "@graph/styles/simple/meaning";
import type {
  FileFormat,
  PipeFocus,
  PipeStage,
  PipeStakes,
  PipeTask,
  RoleWord,
} from "@graph/styles/simple/vocabularies";
import { PATH_SEGMENT_KIND, parsePathSegment, splitInvocationPath } from "../invocationPath";
import { contractStepNumbers, qualifyPipeCode } from "./registryJoin";

export type {
  FileFormat,
  PipeFocus,
  PipeStage,
  PipeStakes,
  PipeTask,
  RoleWord,
} from "@graph/styles/simple/vocabularies";

/** Where a reading comes from: the method's own hint, or a guess and the rule that made it. */
export type ReadingSource = MeaningSource;

/** One answer of a reading, with where it comes from. */
export type SourcedReading<T> = Sourced<T>;

/** What the flowchart makes of a group: how interesting it is, and whether it opens on a fresh graph. */
export interface GroupReading {
  /** The interest score, from what the group holds: a verdict, a decision, a key step, a file. */
  interest: number;
  /** Whether the flowchart draws it open on a fresh graph, stated by its focus or guessed from its interest. */
  open: SourcedReading<boolean>;
}

/**
 * How one step of the method reads: what part it plays and how much it asks
 * for the eye. A batch read as one step reads as its branch's step with the
 * batch's own hints laid over it, as the flowchart draws it.
 */
export interface StepReading {
  /** The part of the method's arc it belongs to; `null` for a group or a condition routing on no verdict. */
  stage: SourcedReading<PipeStage | null>;
  /** What kind of work it does; `null` when the pipe type already says it. */
  task: SourcedReading<PipeTask | null>;
  /** How much it asks for the eye. */
  focus: SourcedReading<PipeFocus>;
  /** `high` when the method says a mistake there costs much; never guessed. */
  stakes: SourcedReading<PipeStakes | null>;
  /** Whether it calls an AI model, from its pipe type. */
  callsModel: boolean;
  /** Whether it lies on the subject's thread: it reads the subject input or a value derived from it. */
  onThread: boolean;
  /** The file it produces, by format, when it produces one. */
  fileOut: FileFormat | null;
  /** On a group, what the flowchart makes of it; `null` on a step. */
  group: GroupReading | null;
}

/** How one input of the method reads. */
export interface InputReading {
  name: string;
  /** What part it plays in the job. */
  role: SourcedReading<RoleWord>;
  /** What the value is (`scan`, `prose`…), from the input's hints or its concept's. */
  intent: string | null;
  /** The file formats it takes, when it is a file. */
  fileFormats: FileFormat[] | null;
}

/** A step's reading at its site, with the pipe the method runs there. */
export interface SiteReading {
  /** The `pipe_ref` the method runs at the site. */
  pipeRef: string;
  /** Its pipe type. */
  pipeType: string;
  /**
   * The step of the method the reading stands for, by its graph node id. One
   * step can stand at several sites, and they all name it: an outcome several
   * condition keys route to stands at one site per key, and a batch read as
   * one step stands at its own site and at its branch's `…/*`. A count of the
   * method's steps counts each `step` once.
   */
  step: string;
  reading: StepReading;
}

/** How a method reads, as the timeline's projections join it to a snapshot. */
export interface MethodReadings {
  /** Each step's reading by its site (`readingSite`), when the source names sites. */
  sites: Readonly<Record<string, SiteReading>>;
  /**
   * Each pipe's reading by `pipe_ref`, for a pipe that reads alike at every
   * site the method uses it: what the join falls back to where no site is
   * named. A pipe that reads differently at two sites has no entry.
   */
  pipes: Readonly<Record<string, StepReading>>;
  /** The method's inputs, in the order it lists them. */
  inputs: InputReading[];
  /** The input the method is about: the first one whose role is `subject`, or `null`. */
  subject: InputReading | null;
}

/** Readings with nothing in them: every line and row reads `null`. */
export const NO_METHOD_READINGS: MethodReadings = Object.freeze({
  sites: Object.freeze({}),
  pipes: Object.freeze({}),
  inputs: [],
  subject: null,
});

/** The segment every item of a batch is written as in a site, and a static graph's batch branch. */
export const SITE_ITEM_SEGMENT = "*";

/** The segment the static builder gives a batch's one representative branch. */
const STATIC_BATCH_BRANCH_SEGMENT = "batch_branch";

const OUTCOME_PREFIX = "outcome_";
const STATIC_STEP_SEGMENT = /^step_([1-9][0-9]*)$/;

/** An outcome group's segment as a site writes it: its key, raw, percent-encoded once. */
function outcomeSiteSegment(key: string): string {
  return `${OUTCOME_PREFIX}${encodeURIComponent(key)}`;
}

/**
 * One segment of an invocation path as a site writes it: an item as `*`, and
 * an outcome group by its key, decoded from the path and encoded again, so a
 * runtime's encoding and a site's always meet. A `*` already there stays.
 */
function siteSegment(raw: string): string {
  if (raw === SITE_ITEM_SEGMENT) return SITE_ITEM_SEGMENT;
  const segment = parsePathSegment(raw);
  if (segment.kind === PATH_SEGMENT_KIND.ITEM) return SITE_ITEM_SEGMENT;
  if (segment.kind === PATH_SEGMENT_KIND.OUTCOME) return outcomeSiteSegment(segment.key);
  return raw;
}

/**
 * The site of an invocation path: the path with every item segment written
 * `*`, so `filings.review/step_3/item_2/step_1` and `…/item_5/step_1` are one
 * site, the first step of the batch's branch. A key that already writes an
 * item as `*`, as a branch step's line does, is its own site.
 */
export function readingSite(path: string): string {
  const { root, segments } = splitInvocationPath(path);
  return [root, ...segments.map(siteSegment)].join("/");
}

function toReading(
  meaning: MethodMeaning,
  contains: ContainsIndex,
  id: string,
): StepReading | null {
  const step = speakingStep(meaning, contains, id);
  if (!step) return null;
  const group = meaning.groups[id];
  return {
    stage: step.stage,
    task: step.task,
    focus: step.focus,
    stakes: step.stakes,
    callsModel: step.callsModel,
    onThread: step.onThread,
    // A writer the flowchart draws with the layout step that prints what it
    // wrote carries that file only to be drawn as the pair: the layout step
    // produces it, and only the layout step claims it here.
    fileOut: step.laidOutBy !== null ? null : step.fileOut,
    group: group ? { interest: group.interest, open: group.open } : null,
  };
}

function sameSource(a: ReadingSource, b: ReadingSource): boolean {
  return a.from === b.from && (a.from === "hint" || (b.from === "guess" && a.rule === b.rule));
}

function sameAnswer<T>(a: SourcedReading<T>, b: SourcedReading<T>): boolean {
  return a.value === b.value && sameSource(a.source, b.source);
}

/** Whether two readings say the same, each answer from the same source. */
export function readAlike(a: StepReading, b: StepReading): boolean {
  return (
    sameAnswer(a.stage, b.stage) &&
    sameAnswer(a.task, b.task) &&
    sameAnswer(a.focus, b.focus) &&
    sameAnswer(a.stakes, b.stakes) &&
    a.callsModel === b.callsModel &&
    a.onThread === b.onThread &&
    a.fileOut === b.fileOut &&
    (a.group === null) === (b.group === null) &&
    (a.group === null ||
      (b.group !== null &&
        a.group.interest === b.group.interest &&
        sameAnswer(a.group.open, b.group.open)))
  );
}

/**
 * The segments one child of a static graph stands at under its parent, as a
 * run's invocation path would write them; none for a child no invocation
 * stands for. The static builder writes a child's id as its parent's followed
 * by its own segment, after the invocation path grammar, but in three places
 * it is not the run's path, and each is mapped here:
 *
 * - a batch's one representative branch is `batch_branch`, every item `*`;
 * - a sequence's children are numbered over every entry of its steps, the
 *   binding a dotted `batch_over` makes included, where the progress contract
 *   gives that binding no number (`contractStepNumbers`), so each number is
 *   mapped to the contract's and the binding stands at none;
 * - an outcome group several keys route to is named after the first of them
 *   in the order a JavaScript object lists its keys, integer-like ones first,
 *   where a run names it after the first in the method's own order, so the
 *   group stands at the segment of every key routing to its pipe.
 */
function childSiteSegments(
  spec: GraphSpec,
  parent: GraphSpecNode | undefined,
  raw: string,
): string[] {
  if (raw === STATIC_BATCH_BRANCH_SEGMENT) return [SITE_ITEM_SEGMENT];
  const pipe = parent ? resolveNodeBlueprint(spec, parent) : undefined;
  const step = STATIC_STEP_SEGMENT.exec(raw);
  if (step && pipe?.type === "PipeSequence" && Array.isArray(pipe.sequential_sub_pipes)) {
    const number = contractStepNumbers(pipe)[Number.parseInt(step[1], 10) - 1];
    return number === undefined ? [raw] : number === null ? [] : [`step_${number}`];
  }
  if (raw.startsWith(OUTCOME_PREFIX)) {
    const key = raw.slice(OUTCOME_PREFIX.length);
    if (pipe?.type !== "PipeCondition" || !Object.hasOwn(pipe.outcome_map, key)) {
      return [outcomeSiteSegment(key)];
    }
    const target = qualifyPipeCode(pipe.outcome_map[key], pipe.domain_code);
    return Object.entries(pipe.outcome_map)
      .filter(([, each]) => qualifyPipeCode(each, pipe.domain_code) === target)
      .map(([each]) => outcomeSiteSegment(each));
  }
  return [raw];
}

/**
 * The sites of each node of a static graph, read off the tree of its
 * `contains` edges from the root, whose id is the entry pipe's `pipe_ref`.
 * A child's own segment is the part of its id past its parent's, so a raw
 * outcome key holding a `/` stays one segment, and is mapped to the run's
 * (`childSiteSegments`). A node may stand at several sites, an outcome group
 * at one per key routing to it, and at none, a dotted `batch_over`'s binding.
 */
function staticSites(spec: GraphSpec, rootId: string): Map<string, string[]> {
  const children = new Map<string, string[]>();
  for (const edge of spec.edges) {
    if (edge.kind !== "contains") continue;
    const list = children.get(edge.source);
    if (list) list.push(edge.target);
    else children.set(edge.source, [edge.target]);
  }
  const nodes = new Map(spec.nodes.map((node) => [node.id, node]));
  const sites = new Map<string, string[]>([[rootId, [rootId]]]);
  const visit = (id: string, parentSites: string[]) => {
    for (const child of children.get(id) ?? []) {
      if (sites.has(child) || !child.startsWith(`${id}/`)) continue;
      const segments = childSiteSegments(spec, nodes.get(id), child.slice(id.length + 1));
      const childSites = parentSites.flatMap((site) =>
        segments.map((segment) => `${site}/${segment}`),
      );
      sites.set(child, childSites);
      visit(child, childSites);
    }
  };
  visit(rootId, [rootId]);
  return sites;
}

/**
 * The node whose step a node's reading stands for: the outermost batch it is
 * folded into, as the one step of that batch's branch, or else itself.
 */
function stepOf(meaning: MethodMeaning, contains: ContainsIndex, id: string): string {
  let step = id;
  let parent = contains.parentOf.get(step);
  while (parent !== undefined && batchReadsAsOneStep(meaning, contains, parent)) {
    step = parent;
    parent = contains.parentOf.get(step);
  }
  return step;
}

/**
 * How a method reads, from its graph spec, built once per method and handed to
 * every projection of its runs.
 *
 * Every step of the spec is read through the meaning model; a batch, and the
 * one step of a batch's branch, read as the flowchart draws them, the batch's
 * own hints winning over its inner step's (`speakingStep`). A static spec
 * (`meta.mode` `"static"`), whose node ids follow the invocation path grammar,
 * names each step's site; a run's graph spec names none, its node ids being
 * opaque, so its steps are joined by pipe alone, where the pipe reads alike
 * everywhere. The spec must be the method of the version that ran, since an
 * invocation path is stable only within one version.
 */
export function methodReadingsOf(spec: GraphSpec): MethodReadings {
  const meaning = buildMethodMeaning(spec);
  const sites: Record<string, SiteReading> = {};
  const pipes: Record<string, StepReading> = {};
  const ambiguous = new Set<string>();
  const contains = containsIndexOf(spec);
  const siteOf =
    isStaticGraphSpec(spec) && meaning.rootId ? staticSites(spec, meaning.rootId) : null;
  for (const node of spec.nodes) {
    const pipeRef = pipeRefOf(node);
    if (!pipeRef) continue;
    const reading = toReading(meaning, contains, node.id);
    if (!reading) continue;
    const step = stepOf(meaning, contains, node.id);
    for (const site of siteOf?.get(node.id) ?? []) {
      sites[site] = { pipeRef, pipeType: node.pipe_type, step, reading };
    }
    if (ambiguous.has(pipeRef)) continue;
    const known = Object.hasOwn(pipes, pipeRef) ? pipes[pipeRef] : undefined;
    if (known === undefined) pipes[pipeRef] = reading;
    else if (!readAlike(known, reading)) {
      ambiguous.add(pipeRef);
      delete pipes[pipeRef];
    }
  }
  const inputs: InputReading[] = meaning.inputs.map((input) => ({
    name: input.name,
    role: input.role,
    intent: input.intent,
    fileFormats: input.fileFormats,
  }));
  return {
    sites,
    pipes,
    inputs,
    subject: inputs.find((input) => input.role.value === "subject") ?? null,
  };
}

/** What `readingAt` joins: an invocation, or a step the run has not reached, by the path it will have. */
export interface ReadingTarget {
  /** Its invocation path, or a line's key that writes a batch's items as `*`. */
  path: string;
  /**
   * The pipe that runs there, or `null` when it cannot be told: a batching
   * step the run has not reached, whose batch the method's registry does not
   * name. Then only the reading at its site is taken, never one by pipe.
   */
  pipe_ref: string | null;
  /** Its pipe type, an open string. */
  pipe_type: string;
}

function isBatchType(pipeType: string): boolean {
  return pipeType === PIPE_BATCH_TYPE;
}

/**
 * The reading of an invocation, joined by its path: the reading at its site,
 * when the method runs the same pipe there, or two batches, which a run names
 * after its own synthetic batch pipe; else the reading of its pipe, when the
 * pipe reads alike wherever the method uses it; else `null`, never a guess
 * between two sites. A target whose pipe cannot be told reads at its site
 * alone.
 */
export function readingAt(
  readings: MethodReadings | undefined,
  target: ReadingTarget,
): StepReading | null {
  if (!readings) return null;
  const site = readingSite(target.path);
  const atSite = Object.hasOwn(readings.sites, site) ? readings.sites[site] : undefined;
  if (
    atSite &&
    (atSite.pipeRef === target.pipe_ref ||
      (isBatchType(atSite.pipeType) && isBatchType(target.pipe_type)))
  ) {
    return atSite.reading;
  }
  const pipeRef = target.pipe_ref;
  return pipeRef !== null && Object.hasOwn(readings.pipes, pipeRef)
    ? readings.pipes[pipeRef]
    : null;
}
