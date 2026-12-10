// What the simple style's detail panel says about the node or the arrow a
// reader opened, as data: the panel's view draws it, and nothing here is a
// sentence. The rule is the canvas's own: only what the method declares, in
// the words its author wrote, so every title comes from the helpers the
// projection titles its nodes with, and a value is named exactly as the canvas
// names it.
//
// Pure and React-free, like the projection it reads.

import type { Problem } from "mthds/errors";
import type {
  AudioStepFacts,
  ConceptInfo,
  FoldToggleOptions,
  GraphEdge,
  GraphNode,
  GraphSpec,
  GraphSpecNode,
  GraphSpecNodeIoItem,
  OutcomeTone,
  PipeConditionBlueprint,
  PipeStatus,
  StepCategory,
} from "@graph/types";
import {
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_FRAME,
  NODE_TYPE_SIMPLE_JUNCTION,
  NODE_TYPE_SIMPLE_STEP,
  NODE_TYPE_SIMPLE_TERMINAL,
  isPluralMultiplicity,
  specStatusesAreARun,
} from "@graph/types";
import { audioStepFacts } from "@graph/audioSteps";
import { getPipeBlueprint, resolveConceptRef, resolveNodeBlueprint } from "@graph/graphAnalysis";
import { makePipeRef, parsePipeRef } from "@graph/pipeRefs";
import { findStuffByDigest } from "@graph/stuffLookup";
import type { StuffLocation } from "@graph/stuffLookup";
import { humanizeIdentifier, stripDomain } from "./humanize";
import {
  branchOutcomeWords,
  conditionBranches,
  methodStepWording,
  sameOutcomes,
  type OutcomeKey,
} from "./methodWords";
import { STORED_VALUE_REFERENCE_MEMBERS, isStoredValueConcept } from "./nativeConcepts";
import { aggregateStatus, simpleValueTitle } from "./simpleStyle";
import { buildMethodMeaning } from "./simple/meaning";
import { answerLabel } from "./simple/simpleMarks";
import type { SimpleValueFlow } from "./simpleStyle";

// ─── The model ──────────────────────────────────────────────────────────────

/** Which of the simple style's shapes a link points at. */
export type SimpleLinkKind = "step" | "decision" | "frame" | "input" | "output";

/** A drawn node the panel names and lets the reader go to. */
export interface SimpleNodeLink {
  nodeId: string;
  title: string;
  kind: SimpleLinkKind;
}

/** A value as the panel shows it: named as the canvas names it, with where it comes from and goes. */
export interface SimpleValue {
  digest: string;
  title: string;
  /** The concept's plain name, when it says something the title does not. */
  subtitle?: string;
  /** The concept's authored description. */
  description?: string;
  isList: boolean;
  /** The drawn nodes it comes from: the steps that wrote it, or the method input it is. */
  from: SimpleNodeLink[];
  /** The drawn nodes that read it, the method's final output included. */
  to: SimpleNodeLink[];
  /**
   * Where the spec holds it, for drawing the value itself: the richest copy and
   * the pipe that produced it, which the result panel's descriptors are keyed by.
   */
  location: StuffLocation | null;
}

/** How the runs of a node drawn once for several stand, by status. */
export interface SimpleRunTally {
  total: number;
  byStatus: Partial<Record<PipeStatus, number>>;
}

/**
 * What the panel says of a node's run; absent in a static graph, which ran
 * nothing, and in a dry run's, which mocked every output, unless a host's
 * `statusMap` gave the node a run's status.
 */
export interface SimpleRunSummary {
  /** The status the canvas shows, the worst of its runs for a node drawn once for several. */
  status: PipeStatus;
  /** How many runs the node stands for: more than one for a step a batch ran once per item. */
  runs: number;
  /** Seconds, for a node drawn for one run that recorded its time. */
  durationSeconds?: number;
  /**
   * For a node drawn once for several runs, a step a batch ran once per item:
   * how many there were and how they stand.
   */
  tally?: SimpleRunTally;
}

/**
 * What a step is asked to do, in its author's words: an AI step's prompt, a
 * judge's question, an image step's description, a search's query, the text a
 * speech step speaks. The view heads it by `category`.
 */
export interface SimpleInstructions {
  category: StepCategory;
  text: string;
}

/**
 * An outcome that leads to no step: `fail` stops the method with a failure,
 * `continue` goes on past the decision without running a branch.
 */
export type SimpleOutcomeEnd = "fail" | "continue";

/** One way a decision can go. */
export interface SimpleOutcome {
  /**
   * What the outcome leads to, the branch's identity: the pipe's full
   * reference, or `fail` or `continue`. Unique among a decision's rows, so a
   * view keys a row by it, never by its label.
   */
  target: string;
  /** The outcomes the row stands for: keys of the outcome map, `null` for the default outcome. */
  outcomes: OutcomeKey[];
  /**
   * The outcome in plain words, as its arrow says it: its label when the method
   * gives one ("Detailed check"), else "Needs review", "Yes", "Otherwise".
   * Presentation only (`conditionBranches`).
   */
  label: string;
  /** What taking the outcome means, when the condition's outcome table says. */
  description?: string;
  /** How the row reads, by `sharedOutcomeTone`: set only when every outcome in it has a tone and they agree. */
  tone?: OutcomeTone;
  /** The step it leads to, by the registry's title, drawn or not; empty when `ends` is set. */
  leadsToTitle: string;
  /** Set when the outcome leads to no step, which the canvas draws no arrow for. */
  ends?: SimpleOutcomeEnd;
  /** The drawn node its arrow goes to, when it is drawn. */
  leadsTo?: SimpleNodeLink;
  /**
   * In a run: how many of the decision's runs took it, out of `runs`. Absent in
   * a static graph and in a dry run, which resolves no condition, and for an
   * outcome that `ends`, which leaves no branch to read it off.
   */
  taken?: number;
}

interface SimpleNodeDetailBase {
  nodeId: string;
  title: string;
  /** The spec node the panel's technical fold shows. */
  specNode: GraphSpecNode;
  run?: SimpleRunSummary;
  /**
   * Why it failed, first in the panel: for a node drawn once for several runs,
   * the problem of the first run that failed, which need not be the drawn one.
   */
  problem?: Problem;
}

export interface SimpleStepDetail extends SimpleNodeDetailBase {
  kind: "step";
  category: StepCategory;
  uses: SimpleValue[];
  produces: SimpleValue[];
  instructions?: SimpleInstructions;
  /**
   * What matters about an audio step beyond what it is asked: a speech step's
   * voice, the one a run spoke with when it records one, a transcription step's
   * speakers and language (`audioStepFacts`).
   */
  audio?: AudioStepFacts;
  /** "For each page", when a batch runs the step once per item. */
  forEach?: string;
  /** For a folded sub-method: the titles of the steps it holds, and how to unfold it. */
  inner?: {
    count: number;
    steps: string[];
    onExpand?: (options?: FoldToggleOptions) => void;
  };
}

export interface SimpleDecisionDetail extends SimpleNodeDetailBase {
  kind: "decision";
  uses: SimpleValue[];
  outcomes: SimpleOutcome[];
  /** How many times the decision was made: more than one inside a batch. */
  runs: number;
}

export interface SimpleFrameDetail extends SimpleNodeDetailBase {
  kind: "frame";
  /** The list it repeats over. */
  over?: SimpleValue;
  /** The drawn nodes it repeats, in drawing order. */
  steps: SimpleNodeLink[];
  /** In a run: how the items stand. */
  items?: SimpleRunTally;
}

export interface SimpleValueDetail {
  kind: "value";
  nodeId: string;
  role: "input" | "output";
  value: SimpleValue;
  /** What the value's concept holds, field by field, in plain words. */
  fields: { title: string; description?: string }[];
}

export interface SimpleArrowDetail {
  kind: "arrow";
  edgeId: string;
  /**
   * The drawn nodes the arrow comes from and goes to. One each for an arrow
   * between two of them; an arrow into or out of a junction, where arrows
   * that travel together meet, names the nodes behind the junction instead:
   * every reader it leads to, or every node that feeds it.
   */
  from: SimpleNodeLink[];
  to: SimpleNodeLink[];
  /**
   * The outcome it stands for, when it leaves a decision, as the canvas words
   * its branch: said by every arrow of the branch, though the canvas labels
   * only one of them.
   */
  outcome?: string;
  values: SimpleValue[];
}

/** What the simple style's panel shows, discriminated on `kind`. */
export type SimpleDetail =
  | SimpleStepDetail
  | SimpleDecisionDetail
  | SimpleFrameDetail
  | SimpleValueDetail
  | SimpleArrowDetail;

/**
 * What the panel was opened on: a node, by its id, or an arrow, by its two ends,
 * which name one arrow of a drawing however it was numbered.
 */
export type SimpleDetailTarget =
  | { kind: "node"; id: string }
  | { kind: "arrow"; source: string; target: string };

export interface SimpleDetailInput {
  graphspec: GraphSpec;
  /**
   * The nodes the simple style drew, as the canvas holds them: the payload's
   * status is the one the canvas shows, a host's `statusMap` included.
   */
  nodes: readonly Pick<GraphNode, "id" | "type" | "data">[];
  edges: readonly Pick<GraphEdge, "id" | "source" | "target" | "label" | "carries" | "outcomes">[];
  /** The projection's value flows (`SimpleProjection.valueFlows`). */
  valueFlows: ReadonlyMap<string, SimpleValueFlow>;
  /** The projection's runs (`SimpleProjection.runs`). */
  runs: ReadonlyMap<string, readonly string[]>;
  /**
   * The runs of the steps each drawn node is drawn with besides its own
   * (`SimpleProjection.absorbedRuns`): never counted as its runs, but how it
   * stands and why it failed are theirs too. None when absent.
   */
  absorbedRuns?: ReadonlyMap<string, readonly string[]>;
  /**
   * What each "for each" frame holds, by the frame's id: the projection's
   * `analysis.containmentTree`, whose only controllers are its frames.
   */
  frameContents: Readonly<Record<string, readonly string[]>>;
}

// ─── Building it ────────────────────────────────────────────────────────────

/**
 * What the panel says about a node or an arrow of the simple style, or null
 * when the target is not one the style drew.
 */
export function buildSimpleNodeDetail(
  input: SimpleDetailInput,
  target: SimpleDetailTarget,
): SimpleDetail | null {
  const { graphspec, nodes, edges, valueFlows, runs, frameContents } = input;
  const absorbedRuns = input.absorbedRuns ?? new Map<string, readonly string[]>();
  const specById = new Map(graphspec.nodes.map((n) => [n.id, n]));
  const childrenOf = childrenIndex(graphspec);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  // A static graph ran nothing and a dry run mocked every output, so neither's
  // own statuses are a run's; a host's `statusMap` entry still is.
  const specRan = specStatusesAreARun(graphspec.meta?.mode);
  const finalOutputs = new Set(
    nodes
      .filter((n) => n.type === NODE_TYPE_SIMPLE_TERMINAL && n.data.stuffRole === "output")
      .map((n) => n.data.stuffDigest)
      .filter((digest): digest is string => digest !== undefined),
  );

  function link(nodeId: string): SimpleNodeLink | null {
    const node = nodeById.get(nodeId);
    if (!node) return null;
    return { nodeId, title: node.data.simple?.title ?? node.data.labelText, kind: linkKind(node) };
  }
  const links = (ids: readonly string[]): SimpleNodeLink[] =>
    ids.map(link).filter((l): l is SimpleNodeLink => l !== null);

  /** A value as the panel shows it, opened from `selfId`, which its links leave out. */
  function value(
    item: Pick<GraphSpecNodeIoItem, "name" | "concept" | "multiplicity" | "digest">,
    selfId?: string,
  ) {
    const digest = item.digest ?? "";
    const others = (ids: readonly string[]) => links(ids.filter((id) => id !== selfId));
    const { title, subtitle } = simpleValueTitle(
      graphspec,
      item,
      finalOutputs.has(digest) ? "output" : "input",
    );
    const description = item.concept
      ? resolveConceptRef(graphspec, item.concept)?.description?.trim()
      : undefined;
    const flow = digest ? valueFlows.get(digest) : undefined;
    const result: SimpleValue = {
      digest,
      title,
      isList: isPluralMultiplicity(item.multiplicity),
      from: others(flow?.from ?? []),
      to: others(flow?.to ?? []),
      location: digest ? findStuffByDigest(graphspec, digest) : null,
    };
    if (subtitle) result.subtitle = subtitle;
    if (description) result.description = description;
    return result;
  }
  const valueOfDigest = (digest: string, selfId?: string): SimpleValue | null => {
    const location = findStuffByDigest(graphspec, digest);
    return location ? value(location.item, selfId) : null;
  };

  const specsOf = (ids: readonly string[]): GraphSpecNode[] =>
    ids.map((id) => specById.get(id)).filter((n): n is GraphSpecNode => n !== undefined);
  const runSpecs = (nodeId: string): GraphSpecNode[] => specsOf(runs.get(nodeId) ?? [nodeId]);
  /** The runs of the steps drawn as part of the node, such as the layout step a writer absorbs. */
  const absorbedSpecs = (nodeId: string): GraphSpecNode[] =>
    specsOf(absorbedRuns.get(nodeId) ?? []);

  /**
   * `status` is how the node's own runs stand; the summary's status is the
   * worst of it and of the steps drawn as part of the node, so a layout step
   * that failed to print shows its writer failed. The count and the tally are
   * the node's own runs alone.
   */
  function runSummary(
    node: Pick<GraphNode, "id" | "data">,
    status: PipeStatus,
  ): SimpleRunSummary | undefined {
    const nodeId = node.id;
    const simple = node.data.simple;
    const overlaid = simple !== undefined && "status" in simple && simple.statusOverlaid === true;
    if (!specRan && !overlaid) return undefined;
    const ids = runs.get(nodeId) ?? [nodeId];
    // On a dry run's graph only the host's status is a run's: the spec's
    // statuses and timings, which a tally or a duration would read, are mocks.
    if (!specRan) return { status, runs: ids.length };
    const absorbed = absorbedSpecs(nodeId).map((n) => n.status);
    const summary: SimpleRunSummary = {
      status: aggregateStatus([status, ...absorbed]) ?? status,
      runs: ids.length,
    };
    if (ids.length > 1) {
      const statuses = runSpecs(nodeId).map((n) => n.status);
      // A host's `statusMap` sets one status per pipe code, so once it says
      // something other than the runs do, a count of the runs would contradict
      // the status shown beside it, and it cannot be told how each run went.
      if (aggregateStatus(statuses) === status) summary.tally = tallyOf(statuses);
    } else if (!overlaid) {
      // A host's status is not the spec's run, so the run's time is not its.
      const duration = specById.get(nodeId)?.timing?.duration;
      if (typeof duration === "number") summary.durationSeconds = duration;
    }
    return summary;
  }

  function base(node: Pick<GraphNode, "id" | "data">, spec: GraphSpecNode, title: string) {
    const status = statusOf(node, spec);
    const detail: SimpleNodeDetailBase = { nodeId: node.id, title, specNode: spec };
    const run = runSummary(node, status);
    if (run) detail.run = run;
    // The drawn run first, then the others it stands for: a batch item that
    // failed is not necessarily the one drawn; then the steps drawn as part of it.
    const problem =
      spec.error ??
      runSpecs(node.id).find((n) => n.error)?.error ??
      absorbedSpecs(node.id).find((n) => n.error)?.error;
    if (problem) detail.problem = problem;
    return detail;
  }

  /**
   * What a step's box hands out. A box drawn with the layout step that prints
   * what it wrote hands out the layout step's files, not what it wrote for
   * them, which no longer leaves the box: the writer's values that only the
   * layout step read are left out, and the layout step's outputs, the runs
   * of it that read the drawn writer's values, are added.
   */
  function producedBy(nodeId: string, spec: GraphSpecNode): GraphSpecNodeIoItem[] {
    const own = spec.io.outputs;
    const written = new Set(own.map((item) => item.digest).filter((d) => d !== undefined));
    const layouts = absorbedSpecs(nodeId).filter((layout) =>
      layout.io.inputs.some((item) => item.digest !== undefined && written.has(item.digest)),
    );
    if (layouts.length === 0) return own;
    const laidOut = new Set(
      layouts.flatMap((layout) => layout.io.inputs.map((item) => item.digest)),
    );
    const leaves = (item: GraphSpecNodeIoItem) => {
      const digest = item.digest;
      if (!digest || !laidOut.has(digest)) return true;
      return finalOutputs.has(digest) || (valueFlows.get(digest)?.to.length ?? 0) > 0;
    };
    return [...own.filter(leaves), ...layouts.flatMap((layout) => layout.io.outputs)];
  }

  /**
   * The drawn nodes at one end of an arrow: the node itself, or, for a
   * junction, which draws nothing a reader can open, the nodes behind it on
   * that side, so the panel names the steps the values really travel between.
   */
  function endsAt(nodeId: string, side: "from" | "to", seen: Set<string> = new Set()): string[] {
    if (nodeById.get(nodeId)?.type !== NODE_TYPE_SIMPLE_JUNCTION) return [nodeId];
    if (seen.has(nodeId)) return [];
    seen.add(nodeId);
    return side === "from"
      ? edges.filter((e) => e.target === nodeId).flatMap((e) => endsAt(e.source, side, seen))
      : edges.filter((e) => e.source === nodeId).flatMap((e) => endsAt(e.target, side, seen));
  }

  /**
   * The outcome a decision's arrow stands for, read off the outcomes it is
   * taken on, never off its label, which the canvas draws on one arrow of a
   * branch alone: the verdict option it answers, as the canvas words it, else
   * the branch's words. An arrow that leaves no decision keeps its label.
   */
  function arrowOutcome(edge: Pick<GraphEdge, "source" | "label" | "outcomes">) {
    const keys = edge.outcomes ?? [];
    const decision = specById.get(edge.source);
    if (keys.length === 0 || nodeById.get(edge.source)?.type !== NODE_TYPE_SIMPLE_DECISION) {
      return edge.label || undefined;
    }
    const answer = answerLabel(buildMethodMeaning(graphspec), edge);
    if (answer) return answer;
    const blueprint = decision ? resolveNodeBlueprint(graphspec, decision) : null;
    const branch =
      blueprint?.type === "PipeCondition"
        ? conditionBranches(blueprint).find((b) => sameOutcomes(b.outcomes, keys))
        : undefined;
    return branch?.label ?? (edge.label || undefined);
  }

  if (target.kind === "arrow") {
    const edge = edges.find((e) => e.source === target.source && e.target === target.target);
    if (!edge) return null;
    const from = links(unique(endsAt(edge.source, "from")));
    const to = links(unique(endsAt(edge.target, "to")));
    if (from.length === 0 || to.length === 0) return null;
    const detail: SimpleArrowDetail = {
      kind: "arrow",
      edgeId: edge.id,
      from,
      to,
      values: (edge.carries ?? [])
        .map((digest) => valueOfDigest(digest))
        .filter((v): v is SimpleValue => v !== null),
    };
    const outcome = arrowOutcome(edge);
    if (outcome) detail.outcome = outcome;
    return detail;
  }

  const node = nodeById.get(target.id);
  if (!node) return null;
  const simple = node.data.simple;

  if (node.type === NODE_TYPE_SIMPLE_TERMINAL) {
    const digest = node.data.stuffDigest;
    const located = digest ? valueOfDigest(digest, node.id) : null;
    if (!located) return null;
    const role = node.data.stuffRole === "output" ? "output" : "input";
    const conceptRef = located.location?.item.concept;
    const concept = conceptRef ? resolveConceptRef(graphspec, conceptRef) : undefined;
    return {
      kind: "value",
      nodeId: node.id,
      role,
      value: located,
      fields: concept ? conceptFields(graphspec, concept) : [],
    };
  }

  const spec = specById.get(node.id);
  if (!spec) return null;

  if (node.type === NODE_TYPE_SIMPLE_STEP && simple?.kind === "step") {
    const detail: SimpleStepDetail = {
      ...base(node, spec, simple.title),
      kind: "step",
      category: simple.category,
      uses: spec.io.inputs.map((item) => value(item, node.id)),
      produces: producedBy(node.id, spec).map((item) => value(item, node.id)),
    };
    // A folded sub-method is described by what it holds, not by a prompt.
    if (simple.innerStepCount !== undefined) {
      detail.inner = {
        count: simple.innerStepCount,
        steps: stepTitlesInside(specById, childrenOf, spec.id),
        ...(simple.onExpand ? { onExpand: simple.onExpand } : {}),
      };
    } else {
      const instructions = instructionsOf(graphspec, spec, simple.category);
      if (instructions) detail.instructions = instructions;
      // A run's recorded voice wins over the method's; a static or dry graph's
      // execution data is no run's, as the detailed panel holds too.
      const runData = specRan ? spec.execution_data : undefined;
      const audio = audioStepFacts(resolveNodeBlueprint(graphspec, spec), runData);
      if (audio) detail.audio = audio;
    }
    if (simple.forEach) detail.forEach = simple.forEach;
    return detail;
  }

  if (node.type === NODE_TYPE_SIMPLE_DECISION && simple?.kind === "decision") {
    const decisionRuns = runSpecs(node.id);
    return {
      ...base(node, spec, simple.title),
      kind: "decision",
      uses: spec.io.inputs.map((item) => value(item, node.id)),
      outcomes: decisionOutcomes(graphspec, spec, decisionRuns, {
        resolved: specRan,
        edges: edges.filter((e) => e.source === node.id),
        link,
        specById,
        childrenOf,
      }),
      runs: decisionRuns.length,
    };
  }

  if (node.type === NODE_TYPE_SIMPLE_FRAME && simple?.kind === "frame") {
    const detail: SimpleFrameDetail = {
      ...base(node, spec, simple.title),
      kind: "frame",
      steps: links(frameContents[node.id] ?? []),
    };
    const listName = batchListName(graphspec, spec);
    const list = listName ? spec.io.inputs.find((item) => item.name === listName) : undefined;
    if (list) detail.over = value(list, node.id);
    // A host's status is not the spec's run, so the trace's item counts are not its.
    if (specRan && !simple.statusOverlaid) {
      const items = (runs.get(node.id) ?? [node.id]).flatMap((id) =>
        childrenOf(id).map((child) => specById.get(child)?.status),
      );
      if (items.length > 0) detail.items = tallyOf(items);
    }
    return detail;
  }

  return null;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

function linkKind(node: Pick<GraphNode, "type" | "data">): SimpleLinkKind {
  switch (node.type) {
    case NODE_TYPE_SIMPLE_TERMINAL:
      return node.data.stuffRole === "output" ? "output" : "input";
    case NODE_TYPE_SIMPLE_DECISION:
      return "decision";
    case NODE_TYPE_SIMPLE_FRAME:
      return "frame";
    default:
      return "step";
  }
}

/** The status the canvas shows for a node: its payload's, else the spec's. */
function statusOf(node: Pick<GraphNode, "data">, spec: GraphSpecNode): PipeStatus {
  const simple = node.data.simple;
  return simple && "status" in simple ? simple.status : spec.status;
}

function tallyOf(statuses: readonly (PipeStatus | undefined)[]): SimpleRunTally {
  const byStatus: Partial<Record<PipeStatus, number>> = {};
  let total = 0;
  for (const status of statuses) {
    if (!status) continue;
    total += 1;
    byStatus[status] = (byStatus[status] ?? 0) + 1;
  }
  return { total, byStatus };
}

/** A node's direct children in the spec's containment, indexed once per build. */
type ChildrenOf = (id: string) => readonly string[];

function childrenIndex(graphspec: GraphSpec): ChildrenOf {
  const children = new Map<string, string[]>();
  for (const edge of graphspec.edges) {
    if (edge.kind !== "contains") continue;
    const list = children.get(edge.source);
    if (list) list.push(edge.target);
    else children.set(edge.source, [edge.target]);
  }
  return (id) => children.get(id) ?? [];
}

/**
 * The titles of the steps a folded sub-method holds, in order: its operators,
 * a batch's branch counted once, as the canvas counts them.
 */
function stepTitlesInside(
  specById: ReadonlyMap<string, GraphSpecNode>,
  childrenOf: ChildrenOf,
  id: string,
): string[] {
  const titles: string[] = [];
  const visit = (nodeId: string) => {
    const spec = specById.get(nodeId);
    const children = childrenOf(nodeId);
    if (children.length === 0) {
      if (spec?.kind === "operator") {
        titles.push(methodStepWording(spec, spec.pipe_code ?? "").title);
      }
      return;
    }
    for (const child of spec?.pipe_type === "PipeBatch" ? children.slice(0, 1) : children) {
      visit(child);
    }
  };
  visit(id);
  return titles;
}

/** What a step is asked, in the author's words, for the categories that ask anything. */
function instructionsOf(
  graphspec: GraphSpec,
  spec: GraphSpecNode,
  category: StepCategory,
): SimpleInstructions | undefined {
  const blueprint = resolveNodeBlueprint(graphspec, spec);
  if (!blueprint) return undefined;
  let text: string | null | undefined;
  switch (blueprint.type) {
    case "PipeLLM":
      text = blueprint.llm_prompt_spec.prompt_blueprint?.template;
      break;
    case "PipeJudge":
      text = blueprint.judgment_question.instructions;
      break;
    case "PipeImgGen":
      text = blueprint.img_gen_prompt_blueprint.prompt_blueprint?.template;
      break;
    case "PipeSearch":
      text = blueprint.prompt_blueprint.template;
      break;
    case "PipeSpeechGen":
      text = blueprint.text;
      break;
    default:
      return undefined;
  }
  const trimmed = text?.trim();
  return trimmed ? { category, text: trimmed } : undefined;
}

/** The name of the list a batch repeats over, as its blueprint declares it. */
function batchListName(graphspec: GraphSpec, spec: GraphSpecNode): string | undefined {
  const blueprint = resolveNodeBlueprint(graphspec, spec);
  return blueprint?.type === "PipeBatch" ? blueprint.batch_params.input_list_stuff_name : undefined;
}

/**
 * Each way a decision can go, from its blueprint, one row per branch: the
 * outcomes that lead to the same pipe are one row, labelled as the canvas
 * labels its arrow ("No fit or otherwise"). In a resolved run, each row says how
 * many of the decision's runs took it, read off which branches ran.
 */
function decisionOutcomes(
  graphspec: GraphSpec,
  decision: GraphSpecNode,
  decisionRuns: readonly GraphSpecNode[],
  context: {
    resolved: boolean;
    edges: readonly Pick<GraphEdge, "target" | "outcomes">[];
    link: (nodeId: string) => SimpleNodeLink | null;
    specById: ReadonlyMap<string, GraphSpecNode>;
    childrenOf: ChildrenOf;
  },
): SimpleOutcome[] {
  if (!decision.domain_code || !decision.pipe_code) return [];
  const blueprint = getPipeBlueprint(
    graphspec,
    makePipeRef(decision.domain_code, decision.pipe_code),
  );
  if (blueprint?.type !== "PipeCondition") return [];
  const domain = decision.domain_code;

  const { specById, childrenOf } = context;

  const ranIn = (ref: string, run: GraphSpecNode): boolean =>
    childrenOf(run.id).some((childId) => {
      const child = specById.get(childId);
      if (!child?.pipe_code) return false;
      const childRef = makePipeRef(child.domain_code ?? domain, child.pipe_code);
      return childRef === ref && child.status !== "skipped" && child.status !== "scheduled";
    });

  return conditionBranches(blueprint).map(({ target, outcomes, label }) => {
    const words = outcomeWords(blueprint, outcomes);
    if (isOutcomeEnd(target))
      return { target, outcomes, label, leadsToTitle: "", ends: target, ...words };
    const branch = getPipeBlueprint(graphspec, target);
    const parsed = parsePipeRef(target);
    const code = parsed?.pipeCode ?? stripDomain(target);
    const row: SimpleOutcome = {
      target,
      outcomes,
      label,
      leadsToTitle: methodStepWording(branch, code).title,
      ...words,
    };
    // The arrow is found by the outcomes it is taken on, never by its label,
    // which two branches' words could share.
    const edge = context.edges.find((e) => e.outcomes && sameOutcomes(e.outcomes, outcomes));
    const leadsTo = edge ? context.link(edge.target) : null;
    if (leadsTo) row.leadsTo = leadsTo;
    if (context.resolved) row.taken = decisionRuns.filter((run) => ranIn(target, run)).length;
    return row;
  });
}

/**
 * The description and tone of a row's outcomes, when the condition's outcome
 * tables give them (`branchOutcomeWords`): a row standing for several
 * outcomes takes a description only when exactly one of them has one, and a
 * tone only when every outcome in it has one and they agree, since one row
 * cannot say two things.
 */
function outcomeWords(
  blueprint: PipeConditionBlueprint,
  outcomes: readonly OutcomeKey[],
): Pick<SimpleOutcome, "description" | "tone"> {
  const { description, tone } = branchOutcomeWords(blueprint, outcomes);
  const result: Pick<SimpleOutcome, "description" | "tone"> = {};
  if (description) result.description = description;
  if (tone) result.tone = tone;
  return result;
}

/** Whether a decision's outcome names no pipe: the method fails, or carries on past it. */
function isOutcomeEnd(pipeRef: string): pipeRef is SimpleOutcomeEnd {
  return pipeRef === "fail" || pipeRef === "continue";
}

/**
 * A concept's fields in plain words, from its JSON schema. A text is described
 * as a text: a native whose value may live in storage (`Text`, `Markdown`,
 * `Html`, `JSON`), or a concept refining one, leaves out the members of its
 * stored form (`url`, `size`, `mime_type`, `preview`), which say how the
 * runtime carries the value rather than what it is. Every other concept lists
 * all its fields, a method's own field called `url` included.
 */
function conceptFields(
  graphspec: GraphSpec,
  concept: ConceptInfo,
): { title: string; description?: string }[] {
  const properties = concept.json_schema?.properties as
    | Record<string, Record<string, unknown>>
    | undefined;
  if (!properties) return [];
  const storedValue = isStoredValueConcept(graphspec, concept);
  const entries = Object.entries(properties).filter(
    ([name]) => !(storedValue && STORED_VALUE_REFERENCE_MEMBERS.has(name)),
  );
  return entries.map(([name, field]) => {
    const description =
      typeof field.description === "string" ? field.description.trim() : undefined;
    return description
      ? { title: humanizeIdentifier(name), description }
      : { title: humanizeIdentifier(name) };
  });
}
