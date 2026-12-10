// The simple style: a flowchart of what the method means, for a reader who
// does not write methods. A projection of the same GraphSpec the detailed
// style draws, in two layers.
//
// This file is the first layer, the projection, which decides what is drawn:
//
// - every operator is a step;
// - the method's inputs and its final outputs are the only data drawn as nodes;
//   every other value becomes the arrows from the step that produced it to each
//   step that reads it;
// - a condition is a decision whose arrows carry its outcomes;
// - a batch runs "for each" item: its branch is drawn once, in a frame when it
//   has several steps, as one marked step when it has one;
// - sequences and parallels have no frame: the arrows are the order, and
//   parallel branches are side by side because nothing joins them until a step
//   reads both;
// - a binding step is plumbing: the arrow passes through it, unless it failed,
//   when it is a step, so a run that stopped there shows where;
// - a folded controller is one step, saying how many it holds, and looks like
//   what it holds.
//
// The second layer says how each piece is drawn, from what the method means:
// the meaning model (`simple/meaning.ts`) answers, for every step, value and
// group, what it is, from the method's own facts or a guess (docs/graph-styles.md,
// "What the simple style draws" and its guess tables), and the marks pass
// (`simple/simpleMarks.ts`) lays those answers onto the projected nodes and
// arrows. Then the junctions (`simple/junctions.ts`) join the arrows of one
// value; after the layout, the stage bands (`simple/stageBands.ts`) are read
// off the laid-out steps and two unrelated arrows sharing a line are moved
// apart (`simple/sharedRuns.ts`).
//
// Pure and React-free. It runs on the dataflow graph after the folds, so the
// fold machinery stays the detailed style's, and its output feeds the same
// ELK layout through each node's fixed `layoutSize`.

import type {
  DataflowAnalysis,
  FoldToggleOptions,
  GraphEdge,
  GraphNode,
  GraphSpec,
  GraphSpecNode,
  GraphSpecNodeIoItem,
  NodePipeType,
  PipeControllerType,
  PipeStatus,
  SimpleNodePayload,
  SimpleTitleFit,
  StepCategory,
} from "@graph/types";
import {
  ARROW_CLOSED_MARKER,
  BINDING_STEP_TYPE,
  EDGE_TYPE_SIMPLE_FLOW,
  NODE_TYPE_PIPE_CARD,
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_FRAME,
  NODE_TYPE_SIMPLE_STEP,
  NODE_TYPE_SIMPLE_TERMINAL,
  STEP_CATEGORY,
  graphSpecMode,
  isPluralMultiplicity,
  isStuffNodeId,
  stuffNodeId,
} from "@graph/types";
import { getPipeBlueprint, resolveConceptRef } from "@graph/graphAnalysis";
import { makePipeRef, parsePipeRef } from "@graph/pipeRefs";
import { buildControllerNodes, sortParentsFirst } from "@graph/graphControllers";
import type { ControllerRect } from "@graph/graphControllers";
import {
  conceptPlainName,
  humanizeIdentifier,
  humanizeInSentence,
  isGenericConcept,
} from "@graph/styles/humanize";
import {
  conditionBranches,
  methodOwnWording,
  methodStepWording,
  outcomeArrowLabel,
  outcomeKeysFromTag,
  type OutcomeKey,
} from "@graph/styles/methodWords";
import { estimateWrap, textWidthPx, type WrapEstimate } from "@graph/styles/textMetrics";
import { NATIVE_DOMAIN } from "@graph/styles/nativeConcepts";
import { applySimpleMarks } from "./simple/simpleMarks";
import { bundleCombinedValues, bundleSharedReaders } from "./simple/junctions";
import { stageBands } from "./simple/stageBands";
import { separateSharedRuns } from "./simple/sharedRuns";
import { buildMethodMeaning } from "./simple/meaning";

// ─── Metrics (keep in sync with SimpleStyle.css) ────────────────────────────
// The layout sizes every node before the DOM exists, so these mirror the
// stylesheet: box widths, paddings, font sizes and line heights.

export const SIMPLE_STEP_WIDTH = 160;
/**
 * The wider box a step takes when its title fits it whole at full size and
 * not the narrow one: one step of width, not a box per title, so a column of
 * steps keeps its rhythm.
 */
export const SIMPLE_STEP_WIDE_WIDTH = 200;
const STEP_PADDING_X = 12;
const STEP_PADDING_Y = 10;
const STEP_BORDER = 1.5;
/** The header row: its icons are `ICON_PX.header` (`simple/simpleMarks.ts`). */
const STEP_HEADER_HEIGHT = 20;
const STEP_GAP = 6;
/**
 * The ways a step title may be set, in order of preference: a title takes the
 * first it fits whole in. Full size in the narrow box, then in the wide one,
 * then smaller type back in the narrow box, with more lines at each size down,
 * so a long description is read rather than cut. Smaller type stays narrow
 * because the drawing's width is what fit view scales by: a left-to-right
 * method of wide boxes would shrink every title on the canvas, not only the
 * long one. The last is the floor: a title too long even for it is set there
 * all the same and cut with an ellipsis, its full text in a tooltip and in the
 * detail panel. The drawing sets each title from the fit its payload carries,
 * so the stylesheet holds no copy of these.
 */
export const SIMPLE_STEP_TITLE_FITS: readonly SimpleTitleFit[] = [
  { boxWidth: SIMPLE_STEP_WIDTH, fontPx: 15, lineHeightPx: 20, maxLines: 3 },
  { boxWidth: SIMPLE_STEP_WIDE_WIDTH, fontPx: 15, lineHeightPx: 20, maxLines: 3 },
  { boxWidth: SIMPLE_STEP_WIDTH, fontPx: 13, lineHeightPx: 17, maxLines: 5 },
  { boxWidth: SIMPLE_STEP_WIDTH, fontPx: 12, lineHeightPx: 16, maxLines: 7 },
];
const STEP_MARKER_HEIGHT = 18;
const STEP_INNER_HEIGHT = 22;

// An arrow's label: an outcome of a decision.
const EDGE_LABEL_FONT_PX = 11;
const EDGE_LABEL_LINE_HEIGHT = 13;
const EDGE_LABEL_PADDING: readonly [number, number] = [5, 3];

export const SIMPLE_TERMINAL_WIDTH = 124;
const TERMINAL_PADDING_X = 12;
const TERMINAL_PADDING_TOP = 10;
/** The wave at the foot of the document shape. */
const TERMINAL_PADDING_BOTTOM = 16;
const TERMINAL_TITLE_FONT_PX = 13;
const TERMINAL_TITLE_LINE_HEIGHT = 17;
const TERMINAL_TITLE_MAX_LINES = 2;
const TERMINAL_SUBTITLE_HEIGHT = 17;
const TERMINAL_MIN_HEIGHT = 52;

/**
 * The widths a decision diamond may take, narrowest first: it takes the first
 * at which its text fits in `DECISION_TITLE_MAX_LINES`, so a long question
 * widens the diamond rather than losing its end.
 */
export const SIMPLE_DECISION_WIDTHS: readonly number[] = [188, 220, 252, 284];
const DECISION_TITLE_FONT_PX = 13;
const DECISION_TITLE_LINE_HEIGHT = 16;
const DECISION_TITLE_MAX_LINES = 3;
/**
 * The share of a diamond's width its text may use. A centered rectangle fits
 * in a rhombus when its width and height shares sum to at most one, so the
 * text block's height share is what remains, minus a margin.
 */
const DECISION_TEXT_WIDTH_SHARE = 0.56;
const DECISION_TEXT_HEIGHT_SHARE = 0.4;
const DECISION_MIN_HEIGHT = 84;

/**
 * Room kept free at the end of every line the layout wraps text for: the
 * browser breaks a line the moment it overflows, and a fraction of a pixel of
 * rounding must not cost a title its last line.
 */
const WRAP_SLACK_PX = 2;

/** The width a step's title wraps at in a box of a width: inside its border and padding. */
function stepTitleWidth(boxWidth: number): number {
  return boxWidth - 2 * (STEP_PADDING_X + STEP_BORDER) - WRAP_SLACK_PX;
}
const TERMINAL_TITLE_WIDTH = SIMPLE_TERMINAL_WIDTH - 2 * TERMINAL_PADDING_X - WRAP_SLACK_PX;

function decisionTextWidth(diamondWidth: number): number {
  return Math.floor(diamondWidth * DECISION_TEXT_WIDTH_SHARE) - WRAP_SLACK_PX;
}

// ─── Step categories ────────────────────────────────────────────────────────

/**
 * The category each card class reads as. Exhaustive over `NodePipeType`, so a
 * new pipe class must say what it is. A binding step is drawn only when it
 * failed, as the field it was picking.
 */
export const STEP_CATEGORY_BY_PIPE_TYPE: Record<NodePipeType, StepCategory> = {
  PipeLLM: STEP_CATEGORY.AI,
  PipeStructure: STEP_CATEGORY.AI,
  PipeJudge: STEP_CATEGORY.JUDGE,
  PipeExtract: STEP_CATEGORY.EXTRACT,
  PipeImgGen: STEP_CATEGORY.IMAGE,
  PipeSearch: STEP_CATEGORY.SEARCH,
  PipeFunc: STEP_CATEGORY.CODE,
  PipeCompose: STEP_CATEGORY.TEMPLATE,
  PipeDocGen: STEP_CATEGORY.DOCUMENT,
  PipeTranscribe: STEP_CATEGORY.TRANSCRIPTION,
  PipeSpeechGen: STEP_CATEGORY.SPEECH,
  PipeSignature: STEP_CATEGORY.PLANNED,
  PipeSequence: STEP_CATEGORY.STEPS,
  PipeParallel: STEP_CATEGORY.PARALLEL,
  PipeCondition: STEP_CATEGORY.DECISION,
  PipeBatch: STEP_CATEGORY.REPEAT,
  BindingStep: STEP_CATEGORY.PICK,
};

/** The plain word each category is shown with. */
export const STEP_CATEGORY_WORDS: Record<StepCategory, string> = {
  ai: "AI",
  extract: "Extract",
  image: "Image",
  search: "Search",
  code: "Code",
  template: "Template",
  document: "Document",
  judge: "Judge",
  transcription: "Transcription",
  speech: "Speech",
  planned: "To build",
  steps: "Steps",
  parallel: "Side by side",
  decision: "Decision",
  repeat: "For each",
  pick: "Pick",
};

// ─── Sizes ──────────────────────────────────────────────────────────────────

/**
 * The fit a step title is set at: the first of `SIMPLE_STEP_TITLE_FITS` it
 * fits whole in, or the floor, where it is cut.
 */
export function simpleTitleFit(title: string): { fit: SimpleTitleFit; wrap: WrapEstimate } {
  for (const fit of SIMPLE_STEP_TITLE_FITS) {
    const wrap = simpleTitleWrap(title, fit);
    if (!wrap.clamped) return { fit, wrap };
  }
  const floor = SIMPLE_STEP_TITLE_FITS[SIMPLE_STEP_TITLE_FITS.length - 1];
  return { fit: floor, wrap: simpleTitleWrap(title, floor) };
}

/** The size of a step box for its title's fit and its markers. */
export function simpleStepSize(
  title: string,
  options: { forEach?: boolean; innerSteps?: boolean } = {},
): { width: number; height: number } {
  const { fit, wrap } = simpleTitleFit(title);
  let height =
    2 * STEP_PADDING_Y +
    STEP_HEADER_HEIGHT +
    STEP_GAP +
    Math.max(1, wrap.drawnLines) * fit.lineHeightPx;
  if (options.forEach) height += STEP_GAP + STEP_MARKER_HEIGHT;
  if (options.innerSteps) height += STEP_GAP + STEP_INNER_HEIGHT;
  return { width: fit.boxWidth, height: Math.ceil(height + 2 * STEP_BORDER) };
}

/** The size of an input or output's document shape. */
export function simpleTerminalSize(
  title: string,
  hasSubtitle: boolean,
): { width: number; height: number } {
  const wrap = estimateWrap(
    title,
    TERMINAL_TITLE_WIDTH,
    TERMINAL_TITLE_FONT_PX,
    TERMINAL_TITLE_MAX_LINES,
  );
  const height =
    TERMINAL_PADDING_TOP +
    Math.max(1, wrap.drawnLines) * TERMINAL_TITLE_LINE_HEIGHT +
    (hasSubtitle ? TERMINAL_SUBTITLE_HEIGHT : 0) +
    TERMINAL_PADDING_BOTTOM;
  return { width: SIMPLE_TERMINAL_WIDTH, height: Math.max(TERMINAL_MIN_HEIGHT, height) };
}

/**
 * The size of a decision diamond for its text: the narrowest of
 * `SIMPLE_DECISION_WIDTHS` its text fits in, and the height that keeps the
 * text block inside the rhombus.
 */
export function simpleDecisionSize(title: string): { width: number; height: number } {
  let width = SIMPLE_DECISION_WIDTHS[0];
  let wrap = estimateWrap(
    title,
    decisionTextWidth(width),
    DECISION_TITLE_FONT_PX,
    DECISION_TITLE_MAX_LINES,
  );
  for (const candidate of SIMPLE_DECISION_WIDTHS.slice(1)) {
    if (!wrap.clamped) break;
    width = candidate;
    wrap = estimateWrap(
      title,
      decisionTextWidth(width),
      DECISION_TITLE_FONT_PX,
      DECISION_TITLE_MAX_LINES,
    );
  }
  const textHeight = Math.max(1, wrap.drawnLines) * DECISION_TITLE_LINE_HEIGHT;
  const height = Math.max(DECISION_MIN_HEIGHT, Math.ceil(textHeight / DECISION_TEXT_HEIGHT_SHARE));
  return { width, height };
}

/**
 * How a step title wraps at a fit: what the readability rubric checks, at the
 * fit the step is drawn at.
 */
export function simpleTitleWrap(title: string, fit: SimpleTitleFit): WrapEstimate {
  return estimateWrap(title, stepTitleWidth(fit.boxWidth), fit.fontPx, fit.maxLines);
}

// ─── Status ─────────────────────────────────────────────────────────────────

/** Worst first: the status a set of runs of one step shows. */
const STATUS_PRECEDENCE: readonly PipeStatus[] = [
  "failed",
  "running",
  "scheduled",
  "canceled",
  "skipped",
  "succeeded",
];

/** The status a step drawn once stands for when it ran several times (once per batch item). */
export function aggregateStatus(statuses: readonly PipeStatus[]): PipeStatus | undefined {
  for (const status of STATUS_PRECEDENCE) {
    if (statuses.includes(status)) return status;
  }
  return undefined;
}

// ─── The projection ─────────────────────────────────────────────────────────

export interface SimpleProjectionInput {
  graphspec: GraphSpec;
  /** The dataflow graph after the folds: what the detailed style would lay out. */
  nodes: GraphNode[];
  /** The analysis after the folds (a folded controller is one producer and consumer). */
  analysis: DataflowAnalysis;
  /** The analysis before the folds: the full containment, which a fold hides. */
  rawAnalysis: DataflowAnalysis;
}

export interface SimpleProjection {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /**
   * The analysis the layout and the frames read: the "for each" frames are its
   * only controllers, holding the nodes drawn inside them, and it names no
   * producer or consumer, since every value the style draws is a method input
   * or a final output and sits outside every frame.
   */
  analysis: DataflowAnalysis;
  /** Each spec node the style does not draw, mapped to the drawn node that stands for it. */
  standIns: ReadonlyMap<string, string>;
  /**
   * Where each value goes among the drawn nodes, by digest: the steps, the
   * decisions or the method input it comes from, and the ones that read it, a
   * binding passing it through to its own readers. What the detail panel says
   * of a value the canvas draws only as arrows.
   */
  valueFlows: ReadonlyMap<string, SimpleValueFlow>;
  /**
   * Every run each drawn node stands for, by the drawn node's id, itself
   * included: one for a step outside a batch, one per item for a step a batch
   * ran once per item. A node drawn for one run maps to itself alone.
   */
  runs: ReadonlyMap<string, readonly string[]>;
  /**
   * The runs of the steps each drawn node is drawn with besides its own, by the
   * drawn node's id: a writing step absorbs the layout step that prints what it
   * wrote, and the two are one box. They are not more runs of the box, so they
   * never count as such, but how the box stands, and why it failed, is theirs
   * as much as its own. A node that absorbs nothing has no entry.
   */
  absorbedRuns: ReadonlyMap<string, readonly string[]>;
}

/** Where one value goes among the nodes the simple style draws. */
export interface SimpleValueFlow {
  /** The drawn nodes it comes from: the steps that wrote it, or the method input it is. */
  from: readonly string[];
  /** The drawn nodes that read it: steps, decisions, or the final output it is. */
  to: readonly string[];
}

function parentMap(
  containmentTree: Readonly<Record<string, readonly string[]>>,
): Record<string, string> {
  const parentOf: Record<string, string> = {};
  for (const [ctrlId, children] of Object.entries(containmentTree)) {
    for (const child of children) parentOf[child] = ctrlId;
  }
  return parentOf;
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

/**
 * Which node of a run stands in for which: a batch runs its branch once per
 * item, and the flowchart draws each step of it once. Two runs are the same
 * step when the same pipes lead to them from the top of the method, a pipe
 * known by its full reference so that two domains' pipes of one code stay two
 * steps, siblings outside a batch told apart by their order among calls to the
 * same pipe and the items of a batch not told apart at all. The run that shows
 * the step best stands in for the others, the first in containment order among
 * equals, so a first item that skipped a step, leaving it nothing to show, or
 * whose loop ran over an empty list, does not hide the items that ran it. A
 * static spec draws each batch's branch once, so nothing in it stands in for
 * anything.
 *
 * `drawability` ranks a run: 0 when it cannot be drawn, higher the more of the
 * step it shows. `representativeOf` holds only the runs another stands in for;
 * `order` is every node in containment order, parents first.
 */
function batchRepresentatives(
  graphspec: GraphSpec,
  analysis: DataflowAnalysis,
  drawability: (id: string) => number,
): { representativeOf: Map<string, string>; order: string[] } {
  const specById = new Map(graphspec.nodes.map((n) => [n.id, n]));
  const runsWithPath = new Map<string, string[]>();
  const representativeOf = new Map<string, string>();
  const order: string[] = [];

  function visit(ids: readonly string[], parentPath: string, inBatch: boolean): void {
    const seen = new Map<string, number>();
    for (const id of ids) {
      const spec = specById.get(id);
      const pipe = spec ? stepIdentity(spec) : id;
      const occurrence = seen.get(pipe) ?? 0;
      seen.set(pipe, occurrence + 1);
      const path = `${parentPath}/${pipe}#${inBatch ? "*" : occurrence}`;
      const runs = runsWithPath.get(path);
      if (runs) runs.push(id);
      else runsWithPath.set(path, [id]);
      order.push(id);
      visit(analysis.containmentTree[id] ?? [], path, spec?.pipe_type === "PipeBatch");
    }
  }
  visit(
    graphspec.nodes.filter((n) => !analysis.childNodeIds.has(n.id)).map((n) => n.id),
    "",
    false,
  );
  for (const runs of runsWithPath.values()) {
    if (runs.length < 2) continue;
    const best = Math.max(...runs.map(drawability));
    const representative = runs.find((id) => drawability(id) === best) ?? runs[0];
    for (const id of runs) if (id !== representative) representativeOf.set(id, representative);
  }
  return { representativeOf, order };
}

/**
 * What makes two runs the same step: the node's kind and the pipe it calls, by
 * its full reference where the spec gives a domain, or a binding's path.
 */
function stepIdentity(spec: GraphSpecNode): string {
  const ref =
    spec.domain_code && spec.pipe_code
      ? makePipeRef(spec.domain_code, spec.pipe_code)
      : (spec.pipe_code ?? spec.pipe_type);
  return `${spec.kind}:${ref}`;
}

/** "For each page": an item name inside a sentence, keeping an acronym's capitals. */
function forEachLabel(itemName: string): string {
  return `For each ${humanizeInSentence(itemName)}`;
}

/**
 * Whether a concept is one the standard defines (`Text`, `Image`, …), as the
 * spec's concept registry records it, which says what kind of value something
 * is without saying what it is.
 */
/**
 * Whether a condition branch's target, as `conditionBranches` resolves it, is
 * the pipe a branch node runs. A pipe of the method is matched on its domain
 * and its code. A dependency's pipe (`alias->domain.code`) is matched on its
 * code and the domain a graph names its node by: the alias in a static graph,
 * the dependency's own domain in a run's, which a bare `alias->code` does not
 * say, so its code alone stands then. A node with no domain is matched on its
 * code; the caller refuses a node more than one branch answers.
 */
function isBranchTarget(target: string, node: GraphSpecNode): boolean {
  if (!node.pipe_code) return false;
  const arrow = target.indexOf("->");
  const parsed = parsePipeRef(arrow === -1 ? target : target.slice(target.lastIndexOf("->") + 2));
  if (!parsed || parsed.pipeCode !== node.pipe_code) return false;
  if (node.domain_code === undefined) return true;
  if (arrow === -1) return parsed.domainPath === node.domain_code;
  return (
    node.domain_code === target.slice(0, arrow) ||
    parsed.domainPath === null ||
    parsed.domainPath === node.domain_code
  );
}

/**
 * Whether a static graph's outcome tag (`no_fit | default`) names exactly
 * these outcomes, the default outcome spelled `default` there; read against
 * the blueprint's outcomes, so an outcome the method names `default` matches
 * the tag as well as the default outcome does.
 */
function tagNamesOutcomes(tag: string, outcomes: readonly OutcomeKey[]): boolean {
  const spelled = outcomes.map((key) => key ?? "default").sort();
  const named = tag
    .split("|")
    .map((key) => key.trim())
    .filter((key) => key.length > 0)
    .sort();
  return spelled.length === named.length && spelled.every((key, index) => key === named[index]);
}

function isBuiltInConcept(graphspec: GraphSpec, conceptRef: string): boolean {
  const info = resolveConceptRef(graphspec, conceptRef);
  if (info) return info.domain_code === NATIVE_DOMAIN;
  return conceptRef.startsWith(`${NATIVE_DOMAIN}.`) || isGenericConcept(conceptRef);
}

/**
 * What the simple style calls a value, on the canvas and in the detail panel
 * alike. A value is named by its variable, with its concept's plain name beneath
 * when that says more. The method's final output is named by its concept when
 * the author defined it ("Bid summary"), and like any other value when the
 * concept is built in, since a shape reading "Text" says nothing.
 */
export function simpleValueTitle(
  graphspec: GraphSpec,
  item: Pick<GraphSpecNodeIoItem, "name" | "concept">,
  role: "input" | "output",
): { title: string; subtitle?: string } {
  const concept = item.concept;
  if (role === "output" && concept && !isBuiltInConcept(graphspec, concept)) {
    return { title: conceptPlainName(concept) };
  }
  const title = humanizeIdentifier(item.name);
  const plain = concept ? conceptPlainName(concept) : undefined;
  return plain && plain.toLowerCase() !== title.toLowerCase()
    ? { title, subtitle: plain }
    : { title };
}

/**
 * Project the folded dataflow graph into the simple style's nodes and edges.
 * Node ids stay the GraphSpec's — a step keeps its pipe node's id and a method
 * input or final output keeps its stuff node's — so selection, the detail
 * panel, run status and validation decorations find them as in any style.
 */
export function projectSimpleGraph(input: SimpleProjectionInput): SimpleProjection {
  const { graphspec, nodes, analysis, rawAnalysis } = input;
  const graphMode = graphSpecMode(graphspec);
  const specById = new Map<string, GraphSpecNode>(graphspec.nodes.map((n) => [n.id, n]));

  const cards = new Map<string, GraphNode>();
  for (const node of nodes) {
    if (node.type === NODE_TYPE_PIPE_CARD) cards.set(node.id, node);
  }
  const liveControllers = analysis.controllerNodeIds;
  const pipeTypeOf = (id: string): string | undefined => specById.get(id)?.pipe_type;

  // ── A run draws a batch's branch once per item; the flowchart draws it once.
  // Every run of a step stands in for the run of the same step that shows it
  // best, and only that run is drawn. A step only a later item reached, such as
  // the branch of a decision the first item did not take, is drawn too, where
  // its first run sits. A run shows its step fully when it is drawn with what
  // it holds: an operator, a folded step, or a controller the folds left open.
  // A controller run that held nothing, such as a loop over an empty list, is
  // drawn empty, so it stands in only where no run held anything. A controller
  // hidden inside a fold cannot be drawn at all.
  const { representativeOf, order } = batchRepresentatives(graphspec, rawAnalysis, (id) => {
    if (liveControllers.has(id)) return 2;
    const card = cards.get(id);
    if (!card) return 0;
    return card.data.isController !== true && specById.get(id)?.kind === "controller" ? 1 : 2;
  });
  const repOf = (id: string): string => representativeOf.get(id) ?? id;
  // The containment the flowchart draws: a later run's own steps hang from the
  // run drawn for what holds them.
  const parentOf: Record<string, string> = {};
  for (const [id, parent] of Object.entries(parentMap(rawAnalysis.containmentTree))) {
    parentOf[id] = repOf(parent);
  }
  // A fold hides what it holds in every item. Where the run drawn for a step is
  // folded and a later item's run of it is not, as after a fold of that run
  // alone, the later run's steps hang from the folded step and are drawn as it.
  const foldedAbove = new Map<string, string>();
  for (const id of order) {
    for (let current = parentOf[id]; current; current = parentOf[current]) {
      if (cards.get(current)?.data.isController === true) {
        foldedAbove.set(id, current);
        break;
      }
    }
  }
  /** The drawn node a run of the spec is drawn as. */
  const drawnAs = (id: string): string => foldedAbove.get(id) ?? repOf(id);
  const hidden = new Set([...representativeOf.keys(), ...foldedAbove.keys()]);
  const childrenOf: Record<string, string[]> = {};
  for (const id of order) {
    const parent = parentOf[id];
    if (parent && !hidden.has(id)) (childrenOf[parent] ??= []).push(id);
  }

  function isInside(id: string, ancestorId: string): boolean {
    let current = parentOf[id];
    while (current) {
      if (current === ancestorId) return true;
      current = parentOf[current];
    }
    return false;
  }

  // A batch's branch is the run drawn for its first item's: a later item's
  // when the first one's has nothing to show.
  const batchBranch: Record<string, string> = {};
  for (const ctrlId of liveControllers) {
    if (hidden.has(ctrlId) || pipeTypeOf(ctrlId) !== "PipeBatch") continue;
    const first = analysis.containmentTree[ctrlId]?.[0];
    if (first) batchBranch[ctrlId] = repOf(first);
  }

  const decisions = [...liveControllers].filter(
    (id) => !hidden.has(id) && pipeTypeOf(id) === "PipeCondition",
  );
  const decisionSet = new Set(decisions);
  // A batch whose branch is a sub-method gets a frame; one whose branch is a
  // single step marks that step instead.
  const frameSet = new Set(
    Object.entries(batchBranch)
      .filter(([batchId, branchId]) => !hidden.has(batchId) && liveControllers.has(branchId))
      .map(([batchId]) => batchId),
  );
  const markedSteps: Record<string, string> = {};
  for (const [batchId, branchId] of Object.entries(batchBranch)) {
    if (!hidden.has(batchId) && cards.has(branchId)) markedSteps[branchId] = batchId;
  }

  const runStatuses = new Map<string, PipeStatus[]>();
  const runIds = new Map<string, string[]>();
  for (const spec of graphspec.nodes) {
    const rep = repOf(spec.id);
    const statuses = runStatuses.get(rep);
    if (statuses) statuses.push(spec.status);
    else runStatuses.set(rep, [spec.status]);
    const ids = runIds.get(rep);
    if (ids) ids.push(spec.id);
    else runIds.set(rep, [spec.id]);
  }

  /** A node's status; one drawn once for every batch item stands for all of its runs. */
  function stepStatus(spec: GraphSpecNode): PipeStatus {
    return aggregateStatus(runStatuses.get(spec.id) ?? []) ?? spec.status;
  }

  // A binding step is plumbing, drawn only when it failed: the run stopped
  // there, and the step is where a reader finds the error.
  const drawnSteps = [...cards.values()].filter(
    (card) =>
      !hidden.has(card.id) &&
      (card.data.pipeType !== BINDING_STEP_TYPE ||
        aggregateStatus(runStatuses.get(card.id) ?? []) === "failed"),
  );
  const drawnStepIds = new Set(drawnSteps.map((card) => card.id));

  // ── The method's inputs and final outputs: the root pipes' io. Where a spec
  // has several roots, a value one root writes and another reads passes
  // between them, and is neither.
  const roots = graphspec.nodes.filter(
    (n) =>
      !rawAnalysis.childNodeIds.has(n.id) && (n.kind === "controller" || n.kind === "operator"),
  );
  const rootReads = new Set(roots.flatMap((r) => r.io.inputs.map((item) => item.digest)));
  const rootWrites = new Set(roots.flatMap((r) => r.io.outputs.map((item) => item.digest)));
  const inputItems = new Map<string, GraphSpecNodeIoItem>();
  const outputItems = new Map<string, GraphSpecNodeIoItem>();
  for (const root of roots) {
    for (const item of root.io.inputs) {
      if (!item.digest || inputItems.has(item.digest) || rootWrites.has(item.digest)) continue;
      inputItems.set(item.digest, item);
    }
  }
  for (const root of roots) {
    for (const item of root.io.outputs) {
      if (!item.digest || inputItems.has(item.digest) || outputItems.has(item.digest)) continue;
      if (rootReads.has(item.digest)) continue;
      outputItems.set(item.digest, item);
    }
  }

  // ── Where each value comes from, among the nodes drawn.
  // A value no step writes is combined from others: a parallel's combined
  // output, a batch's list of results, or the item a batch hands one branch.
  // Indexed once, since a batch run has one such value per item.
  const combinedFrom = new Map<string, string[]>();
  // The other way: the values each value is combined into.
  const combinedInto = new Map<string, string[]>();
  for (const edge of graphspec.edges) {
    const from = edge.source_stuff_digest;
    const into = edge.target_stuff_digest;
    if (!from || !into || from === into) continue;
    if (
      edge.kind !== "parallel_combine" &&
      edge.kind !== "batch_aggregate" &&
      edge.kind !== "batch_item"
    ) {
      continue;
    }
    const list = combinedFrom.get(into);
    if (list) list.push(from);
    else combinedFrom.set(into, [from]);
    const intos = combinedInto.get(from);
    if (intos) intos.push(into);
    else combinedInto.set(from, [into]);
  }
  const sourceMemo = new Map<string, string[]>();
  function sourcesOf(digest: string, visiting: Set<string> = new Set()): string[] {
    const memo = sourceMemo.get(digest);
    if (memo) return memo;
    if (inputItems.has(digest)) return [stuffNodeId(digest)];
    if (visiting.has(digest)) return [];
    visiting.add(digest);
    const found: string[] = [];
    const producers = analysis.stuffProducers[digest] ?? [];
    for (const producerId of producers) {
      const card = cards.get(drawnAs(producerId));
      if (!card) continue;
      if (card.data.pipeType === BINDING_STEP_TYPE && !drawnStepIds.has(card.id)) {
        // A binding passes its root through under a new name.
        for (const item of specById.get(producerId)?.io.inputs ?? []) {
          if (item.digest) found.push(...sourcesOf(item.digest, visiting));
        }
      } else {
        found.push(card.id);
      }
    }
    if (producers.length === 0) {
      for (const from of combinedFrom.get(digest) ?? []) found.push(...sourcesOf(from, visiting));
    }
    visiting.delete(digest);
    const result = unique(found);
    sourceMemo.set(digest, result);
    return result;
  }

  // ── Decisions: the outcome each of their branches is taken on.
  function branchOf(decisionId: string, nodeId: string): string {
    let current = nodeId;
    while (parentOf[current] && parentOf[current] !== decisionId) current = parentOf[current];
    return current;
  }

  /**
   * The outcomes a decision's branch is taken on, and its arrow's label. Read
   * off the condition's blueprint when the spec has it (`conditionBranches`,
   * which tells the default outcome from one the method names `default`, and
   * keeps two branches from reading alike): the one branch whose fully
   * resolved target is the branch's own pipe, and whose outcomes agree with
   * the outcome a static graph tags the branch with, when it tags one. When no
   * branch, or more than one, answers, the outcome is read off that tag, or
   * the label of the edge that contains the branch, in the words the
   * blueprint gives its outcomes.
   */
  function outcomeFor(
    decisionId: string,
    branchId: string,
  ): { label: string; outcomes: OutcomeKey[] } | undefined {
    const branch = specById.get(branchId);
    const decision = specById.get(decisionId);
    const blueprint =
      decision?.domain_code && decision.pipe_code
        ? getPipeBlueprint(graphspec, makePipeRef(decision.domain_code, decision.pipe_code))
        : undefined;
    const condition = blueprint?.type === "PipeCondition" ? blueprint : null;
    const tagged =
      branch?.tags?.outcome ??
      graphspec.edges.find(
        (e) =>
          e.kind === "contains" &&
          repOf(e.source) === decisionId &&
          e.target === branchId &&
          e.label,
      )?.label;
    if (condition && branch) {
      const answering = conditionBranches(condition).filter(
        ({ target, outcomes }) =>
          isBranchTarget(target, branch) && (!tagged || tagNamesOutcomes(tagged, outcomes)),
      );
      if (answering.length === 1) {
        return { label: answering[0].label, outcomes: answering[0].outcomes };
      }
    }
    if (!tagged) return undefined;
    const outcomes = outcomeKeysFromTag(tagged);
    return outcomes.length > 0
      ? { label: outcomeArrowLabel(outcomes, condition), outcomes }
      : undefined;
  }

  function decisionsAbove(nodeId: string): string[] {
    const chain: string[] = [];
    let current = parentOf[nodeId];
    while (current) {
      if (decisionSet.has(current)) chain.unshift(current);
      current = parentOf[current];
    }
    return chain;
  }

  // ── Edges.
  const edges = new Map<string, GraphEdge>();
  let edgeCount = 0;
  /**
   * Join two nodes by an arrow, once, and record the value it carries: an
   * arrow joining the same two nodes again carries one more value, unless the
   * value is a later batch item's copy of one it already carries (`newOnly`).
   */
  function addEdge(source: string, target: string, digest?: string, newOnly = false): void {
    if (source === target) return;
    const key = `${source}->${target}`;
    let edge = edges.get(key);
    if (edge && newOnly) return;
    if (!edge) {
      const outcome = decisionSet.has(source)
        ? outcomeFor(source, branchOf(source, target))
        : undefined;
      edge = simpleEdge(`simple_edge_${edgeCount++}`, source, target, outcome?.label);
      if (outcome) edge.outcomes = outcome.outcomes;
      edges.set(key, edge);
    }
    if (digest && !edge.carries?.includes(digest)) edge.carries = [...(edge.carries ?? []), digest];
  }

  /**
   * Draw the arrows that bring a value from its sources to a node. Where the
   * node sits in a decision's branch and the value comes from outside that
   * decision, the value goes to the decision, and the decision's arrow, labelled
   * with the branch's outcome, goes on — decision by decision, outermost first.
   */
  function route(
    sources: readonly string[],
    target: string,
    digest: string,
    newOnly = false,
  ): void {
    let froms = [...sources];
    for (const decisionId of decisionsAbove(target)) {
      const outside = froms.filter((s) => !isInside(s, decisionId));
      if (outside.length === 0) continue;
      for (const source of outside) addEdge(source, decisionId, digest, newOnly);
      froms = [decisionId, ...froms.filter((s) => isInside(s, decisionId))];
    }
    for (const source of froms) addEdge(source, target, digest, newOnly);
  }

  const danglingInputs = new Map<string, GraphSpecNodeIoItem>();
  function sourcesOrDangling(digest: string): string[] {
    const sources = sourcesOf(digest);
    if (sources.length > 0) return sources;
    // A value read with no step drawn behind it is shown as an input of its
    // own rather than left hanging.
    const entry = analysis.stuffRegistry[digest];
    if (!entry) return [];
    danglingInputs.set(digest, {
      name: entry.name,
      digest,
      ...(entry.concept !== undefined ? { concept: entry.concept } : {}),
      ...(entry.multiplicity !== undefined ? { multiplicity: entry.multiplicity } : {}),
    });
    return [stuffNodeId(digest)];
  }

  // A later run reads its own item's values, which come from the same steps as
  // the first run's, so it only adds an arrow where its item went another way.
  // A value with nothing drawn behind it is shown once, for the first run.
  const laterReads: [digest: string, readerId: string][] = [];
  function routeRead(digest: string, readerId: string): void {
    const target = drawnAs(readerId);
    if (target === readerId) route(sourcesOrDangling(digest), target, digest);
    else laterReads.push([digest, readerId]);
  }
  for (const [digest, consumers] of Object.entries(analysis.stuffConsumers)) {
    for (const consumerId of consumers) {
      if (drawnStepIds.has(drawnAs(consumerId))) routeRead(digest, consumerId);
    }
  }
  for (const conditionId of liveControllers) {
    if (!decisionSet.has(drawnAs(conditionId))) continue;
    for (const item of specById.get(conditionId)?.io.inputs ?? []) {
      if (item.digest) routeRead(item.digest, conditionId);
    }
  }
  // The arrow carries the values the run drawn reads, which are the ones the
  // panel shows; a later run's copy rides only an arrow of its own. The drawn
  // runs' reads all go first, because the spec's order is not the items'
  // order: a concurrent batch numbers its runs by when each started.
  for (const [digest, readerId] of laterReads) {
    route(sourcesOf(digest), drawnAs(readerId), digest, true);
  }
  for (const digest of outputItems.keys()) {
    for (const source of sourcesOf(digest)) addEdge(source, stuffNodeId(digest), digest);
  }

  // A decision's arrow goes to the first steps of a branch only. A later step
  // of the branch that also reads a value from before the decision is reached
  // through the steps before it, so a second arrow with the same outcome would
  // say the branch is taken twice.
  for (const [key, edge] of [...edges]) {
    if (!decisionSet.has(edge.source)) continue;
    const branchId = branchOf(edge.source, edge.target);
    const followsInBranch = [...edges.values()].some(
      (other) =>
        other.target === edge.target &&
        other.source !== edge.source &&
        isInside(other.source, branchId),
    );
    if (followsInBranch) edges.delete(key);
  }

  // Every branch a decision can take gets its arrow, even one that reads
  // nothing from before the decision.
  function firstDrawnIn(id: string): string | undefined {
    if (drawnStepIds.has(id) || decisionSet.has(id)) return id;
    for (const child of childrenOf[id] ?? []) {
      const found = firstDrawnIn(child);
      if (found) return found;
    }
    return undefined;
  }
  for (const decisionId of decisions) {
    for (const branchId of childrenOf[decisionId] ?? []) {
      const reached = [...edges.values()].some(
        (e) => e.source === decisionId && (e.target === branchId || isInside(e.target, branchId)),
      );
      const entry = reached ? undefined : firstDrawnIn(branchId);
      if (entry) addEdge(decisionId, entry);
    }
  }

  // ── Nodes, in the spec's order: inputs, then steps and decisions, then outputs.
  const simpleNodes: GraphNode[] = [];

  function terminalNode(item: GraphSpecNodeIoItem, kind: "input" | "output"): GraphNode {
    const digest = item.digest as string;
    const isList = isPluralMultiplicity(item.multiplicity);
    const { title, subtitle } = simpleValueTitle(graphspec, item, kind);
    const simple: SimpleNodePayload = { kind, title, isList, ...(subtitle ? { subtitle } : {}) };
    return {
      id: stuffNodeId(digest),
      type: NODE_TYPE_SIMPLE_TERMINAL,
      data: {
        isPipe: false,
        isStuff: true,
        labelText: title,
        stuffRole: kind,
        stuffDigest: digest,
        graphMode,
        simple,
        layoutSize: simpleTerminalSize(title, subtitle !== undefined),
      },
      position: { x: 0, y: 0 },
    };
  }

  for (const item of [...inputItems.values(), ...danglingInputs.values()]) {
    simpleNodes.push(terminalNode(item, "input"));
  }

  /**
   * The name of the item a batch hands its branch: the blueprint's, unless it
   * is unwritten yet, else the name the branch reads its item under, else the
   * item's own.
   */
  function itemName(batchId: string): string | undefined {
    const batch = specById.get(batchId);
    if (batch?.domain_code && batch.pipe_code) {
      const blueprint = getPipeBlueprint(
        graphspec,
        makePipeRef(batch.domain_code, batch.pipe_code),
      );
      if (blueprint?.type === "PipeBatch" && blueprint.batch_params.input_item_stuff_name) {
        return blueprint.batch_params.input_item_stuff_name;
      }
    }
    // The branch drawn may be a later item's run, so the items of every run of
    // the batch are looked for, not only the first run's.
    const runsOfBatch = new Set([batchId]);
    for (const [id, representative] of representativeOf) {
      if (representative === batchId) runsOfBatch.add(id);
    }
    const itemEdges = graphspec.edges.filter(
      (e) => e.kind === "batch_item" && runsOfBatch.has(e.source) && e.target_stuff_digest,
    );
    const itemDigests = new Set(itemEdges.map((e) => e.target_stuff_digest));
    const branchId = batchBranch[batchId] ?? rawAnalysis.containmentTree[batchId]?.[0];
    const branch = branchId ? specById.get(branchId) : undefined;
    const read = branch?.io.inputs.find((i) => itemDigests.has(i.digest));
    if (read?.name) return read.name;
    const firstItem = itemEdges.find((e) => e.source === batchId) ?? itemEdges[0];
    return firstItem?.target_stuff_digest
      ? analysis.stuffRegistry[firstItem.target_stuff_digest]?.name || undefined
      : undefined;
  }

  function stepsInside(id: string): number {
    const spec = specById.get(id);
    const children = rawAnalysis.containmentTree[id] ?? [];
    if (children.length === 0) return spec && spec.kind === "operator" ? 1 : 0;
    const counted = spec?.pipe_type === "PipeBatch" ? children.slice(0, 1) : children;
    return counted.reduce((sum, child) => sum + stepsInside(child), 0);
  }

  /**
   * What a step box says: its `action`, else its `activity`, else its
   * description (MTHDS, "What a Step Does"). A batch is worded by its own
   * words when it states them, which word the whole batch: on its folded step, and on the one step
   * of its branch it is drawn as; without one, either reads as its branch. The
   * marks pass words the box again from the meaning model by the same rule
   * (`speakingStep` in `simple/simpleMarks.ts`), so the two agree. A
   * binding step, drawn only when it failed, names the field it was picking,
   * the last segment of its path, since its description is the runtime's own
   * sentence about names.
   */
  function stepTitle(spec: GraphSpecNode, folded: boolean): string {
    if (spec.pipe_type === BINDING_STEP_TYPE) {
      return humanizeIdentifier(spec.pipe_code?.split(".").pop() ?? "");
    }
    const markingBatch = markedSteps[spec.id] ? specById.get(markedSteps[spec.id]) : undefined;
    const batchWords = methodOwnWording(markingBatch)?.title;
    if (batchWords) return batchWords;
    let source = spec;
    if (folded && spec.pipe_type === "PipeBatch" && !methodOwnWording(spec)) {
      const branch = specById.get(rawAnalysis.containmentTree[spec.id]?.[0] ?? "");
      if (branch) source = branch;
    }
    return methodStepWording(source, source.pipe_code ?? "").title;
  }

  const stepById = new Map(drawnSteps.map((card) => [card.id, card]));
  for (const spec of graphspec.nodes) {
    const card = stepById.get(spec.id);
    if (card) {
      const folded = card.data.isController === true;
      const pipeType: NodePipeType = spec.pipe_type;
      const title = stepTitle(spec, folded);
      const markerBatch =
        markedSteps[spec.id] ?? (folded && pipeType === "PipeBatch" ? spec.id : undefined);
      const markerItem = markerBatch ? itemName(markerBatch) : undefined;
      const forEach = markerBatch ? forEachLabel(markerItem || "item") : undefined;
      const innerStepCount = folded ? stepsInside(spec.id) : undefined;
      const onExpand = card.data.pipeCardData?.onExpand;
      const simple: SimpleNodePayload = {
        kind: "step",
        title,
        titleFit: simpleTitleFit(title).fit,
        category: STEP_CATEGORY_BY_PIPE_TYPE[pipeType],
        status: stepStatus(spec),
        ...(graphMode !== undefined ? { graphMode } : {}),
        ...(forEach ? { forEach } : {}),
        ...(innerStepCount !== undefined ? { innerStepCount } : {}),
        ...(onExpand ? { onExpand } : {}),
      };
      simpleNodes.push({
        id: spec.id,
        type: NODE_TYPE_SIMPLE_STEP,
        data: {
          nodeData: spec,
          isPipe: !folded,
          isStuff: false,
          isController: folded,
          labelText: title,
          pipeCode: spec.pipe_code,
          pipeType: spec.pipe_type,
          graphMode,
          simple,
          layoutSize: simpleStepSize(title, {
            forEach: forEach !== undefined,
            innerSteps: innerStepCount !== undefined,
          }),
        },
        position: { x: 0, y: 0 },
      });
      continue;
    }
    if (decisionSet.has(spec.id)) {
      const title = methodStepWording(spec, spec.pipe_code ?? "").title;
      simpleNodes.push({
        id: spec.id,
        type: NODE_TYPE_SIMPLE_DECISION,
        data: {
          nodeData: spec,
          isPipe: false,
          isStuff: false,
          isController: true,
          labelText: title,
          pipeCode: spec.pipe_code,
          pipeType: spec.pipe_type,
          graphMode,
          simple: {
            kind: "decision",
            title,
            status: stepStatus(spec),
            ...(graphMode !== undefined ? { graphMode } : {}),
          },
          layoutSize: simpleDecisionSize(title),
        },
        position: { x: 0, y: 0 },
      });
    }
  }

  for (const item of outputItems.values()) {
    simpleNodes.push(terminalNode(item, "output"));
  }

  // ── The frames: each "for each" batch holds the nodes drawn in its branch.
  const nearestFrame = (id: string): string | undefined => {
    let current = parentOf[id];
    while (current) {
      if (frameSet.has(current)) return current;
      current = parentOf[current];
    }
    return undefined;
  };
  const containmentTree: Record<string, string[]> = {};
  for (const frameId of frameSet) containmentTree[frameId] = [];
  for (const node of simpleNodes) {
    const frameId = node.data.isStuff ? undefined : nearestFrame(node.id);
    if (frameId) containmentTree[frameId].push(node.id);
  }
  for (const frameId of frameSet) {
    const outer = nearestFrame(frameId);
    if (outer) containmentTree[outer].push(frameId);
  }
  const childNodeIds = new Set(Object.values(containmentTree).flat());

  // Each frame is carried as a placeholder holding what it says, which the
  // frame pass turns into the positioned group once the layout has sized it.
  for (const frameId of frameSet) {
    const spec = specById.get(frameId);
    if (!spec) continue;
    // A batch that words itself is titled so; else its frame says "for each".
    const title = methodOwnWording(spec)?.title ?? forEachLabel(itemName(frameId) || "item");
    simpleNodes.push({
      id: frameId,
      type: NODE_TYPE_SIMPLE_FRAME,
      data: {
        nodeData: spec,
        isPipe: false,
        isStuff: false,
        isController: true,
        labelText: title,
        pipeCode: spec.pipe_code,
        pipeType: spec.pipe_type,
        graphMode,
        simple: {
          kind: "frame",
          title,
          status: stepStatus(spec),
          ...(graphMode !== undefined ? { graphMode } : {}),
        },
      },
      position: { x: 0, y: 0 },
    });
  }

  // ── What stands for a node the flowchart does not draw, so that a validation
  // issue pinned to it still badges a drawn node: a later item's run stands for
  // the run drawn, or for the folded step it is drawn as, a batch of one step
  // for its marked step, a binding step for
  // the first drawn node that reads its result (or, when nothing does, for what
  // stands for the sub-method holding it), and a sub-method drawn as its steps
  // for the first of them.
  const drawnIds = new Set(simpleNodes.map((n) => n.id));
  const standIns = new Map<string, string>();
  const resolving = new Set<string>();
  function standIn(id: string): string | undefined {
    if (drawnIds.has(id)) return id;
    if (standIns.has(id)) return standIns.get(id);
    if (resolving.has(id)) return undefined;
    resolving.add(id);
    let found: string | undefined;
    const representative = foldedAbove.get(id) ?? representativeOf.get(id);
    const branch = batchBranch[id];
    if (representative) {
      found = standIn(representative);
    } else if (branch && markedSteps[branch] === id) {
      found = standIn(branch);
    } else if (pipeTypeOf(id) === BINDING_STEP_TYPE) {
      for (const item of specById.get(id)?.io.outputs ?? []) {
        if (!item.digest) continue;
        for (const reader of rawAnalysis.stuffConsumers[item.digest] ?? []) {
          found ??= standIn(reader);
        }
        if (!found && drawnIds.has(stuffNodeId(item.digest))) found = stuffNodeId(item.digest);
        if (found) break;
      }
      // A result nothing reads: what stands for the sub-method holding it.
      const parent = parentOf[id];
      if (!found && parent) found = standIn(parent);
    } else {
      for (const child of childrenOf[id] ?? []) {
        found = standIn(child);
        if (found) break;
      }
    }
    resolving.delete(id);
    if (found) standIns.set(id, found);
    return found;
  }
  for (const spec of graphspec.nodes) standIn(spec.id);

  // ── Where each value goes, for the detail panel: the arrows say it for the
  // values they carry, but a reader of a step's panel wants every reader of what
  // it produced, not only the ones an arrow is left drawn to.
  const decisionReads = new Map<string, string[]>();
  for (const conditionId of liveControllers) {
    const drawn = drawnAs(conditionId);
    if (!decisionSet.has(drawn)) continue;
    for (const item of specById.get(conditionId)?.io.inputs ?? []) {
      if (!item.digest) continue;
      const readers = decisionReads.get(item.digest);
      if (readers) readers.push(drawn);
      else decisionReads.set(item.digest, [drawn]);
    }
  }
  function readersOf(digest: string, visiting: Set<string> = new Set()): string[] {
    if (visiting.has(digest)) return [];
    visiting.add(digest);
    const found: string[] = [];
    for (const consumerId of analysis.stuffConsumers[digest] ?? []) {
      const drawn = drawnAs(consumerId);
      if (drawnStepIds.has(drawn)) {
        found.push(drawn);
        continue;
      }
      // A binding not drawn hands what it picked on under a new name.
      if (cards.get(drawn)?.data.pipeType === BINDING_STEP_TYPE) {
        for (const item of specById.get(consumerId)?.io.outputs ?? []) {
          if (item.digest) found.push(...readersOf(item.digest, visiting));
        }
      }
    }
    found.push(...(decisionReads.get(digest) ?? []));
    // A value combined into another, such as the list a batch hands out item by
    // item, is read by whatever reads what it is combined into.
    for (const into of combinedInto.get(digest) ?? []) {
      found.push(...readersOf(into, visiting));
    }
    if (outputItems.has(digest)) found.push(stuffNodeId(digest));
    visiting.delete(digest);
    return unique(found);
  }
  const valueFlows = new Map<string, SimpleValueFlow>();
  for (const digest of Object.keys(analysis.stuffRegistry)) {
    // A value read with no step drawn behind it is drawn as an input of its own.
    const from = danglingInputs.has(digest)
      ? [stuffNodeId(digest)]
      : sourcesOf(digest).filter((id) => drawnIds.has(id));
    const to = readersOf(digest).filter((id) => drawnIds.has(id) && !from.includes(id));
    if (from.length > 0 || to.length > 0) valueFlows.set(digest, { from, to });
  }
  const runs = new Map<string, readonly string[]>();
  for (const id of drawnIds) runs.set(id, runIds.get(id) ?? [id]);
  const absorbedRuns = new Map<string, readonly string[]>();

  // The meaning model's marks, laid onto what the projection drew.
  const meaning = buildMethodMeaning(graphspec);
  const marked = applySimpleMarks({
    graphspec,
    meaning,
    nodes: simpleNodes,
    edges: [...edges.values()],
  });
  // A layout step drawn as part of its writer: whatever pointed at it points at the writer.
  const absorbedInto = (id: string) => marked.absorbed.get(id) ?? id;
  if (marked.absorbed.size > 0) {
    for (const [id, standIn] of standIns) standIns.set(id, absorbedInto(standIn));
    for (const [digest, flow] of valueFlows) {
      valueFlows.set(digest, {
        from: unique(flow.from.map(absorbedInto)),
        to: unique(flow.to.map(absorbedInto)).filter(
          (id) => !flow.from.map(absorbedInto).includes(id),
        ),
      });
    }
    for (const [layout, writer] of marked.absorbed) {
      standIns.set(layout, writer);
      absorbedRuns.set(writer, [
        ...(absorbedRuns.get(writer) ?? []),
        ...(runs.get(layout) ?? [layout]),
      ]);
      runs.delete(layout);
    }
    for (const children of Object.values(containmentTree)) {
      const kept = children.filter((id) => !marked.absorbed.has(id));
      children.splice(0, children.length, ...kept);
    }
    for (const id of marked.absorbed.keys()) childNodeIds.delete(id);
    // The host learns them from the drawn step itself, as it learns the rest
    // of what the step says: its `onNodeSelect` receives the step's data.
    marked.nodes.forEach((node, index) => {
      const absorbed = absorbedRuns.get(node.id);
      const simple = node.data.simple;
      if (!absorbed || simple?.kind !== "step") return;
      marked.nodes[index] = { ...node, data: { ...node.data, simple: { ...simple, absorbed } } };
    });
  }
  // A value combined from several branches and read by several steps meets at a junction.
  const onThread = new Map(
    marked.nodes.map((node) => [
      node.id,
      (node.data.marks as { onThread?: boolean } | undefined)?.onThread === true,
    ]),
  );
  const thread = {
    onThread: (id: string) => onThread.get(id) ?? false,
    threadValue: (digest: string) => meaning.thread.has(digest),
  };
  const bundled = bundleCombinedValues({
    graphspec,
    nodes: marked.nodes,
    edges: marked.edges,
    ...thread,
  });
  const shared = bundleSharedReaders({
    nodes: bundled.nodes,
    edges: bundled.edges,
    ...thread,
  });
  // The frames around a drawn node, innermost first; a value sits in none.
  const framesAround = (id: string): string[] => {
    if (isStuffNodeId(id)) return [];
    const frames: string[] = [];
    let frame = frameSet.has(id) ? id : nearestFrame(id);
    while (frame) {
      frames.push(frame);
      frame = nearestFrame(frame);
    }
    return frames;
  };
  for (const junction of [...bundled.junctions, ...shared.junctions]) {
    // Beside the controller combining the value, in the frame that holds it;
    // else in the innermost frame holding every node its arrows join.
    let frameId: string | undefined;
    if (junction.combinedBy) frameId = nearestFrame(junction.combinedBy);
    else if (junction.joins && junction.joins.length > 0) {
      const [first, ...rest] = junction.joins.map(framesAround);
      frameId = first.find((frame) => rest.every((frames) => frames.includes(frame)));
    }
    if (frameId) {
      containmentTree[frameId].push(junction.id);
      childNodeIds.add(junction.id);
    }
  }

  return {
    nodes: shared.nodes,
    edges: shared.edges,
    standIns,
    valueFlows,
    runs,
    absorbedRuns,
    analysis: {
      stuffRegistry: analysis.stuffRegistry,
      stuffProducers: {},
      stuffConsumers: {},
      controllerNodeIds: frameSet,
      childNodeIds,
      containmentTree,
    },
  };
}

/**
 * The size an arrow label is drawn at, background included, so the layout
 * reserves room for it: the text at `EDGE_LABEL_FONT_PX`, padded by
 * `EDGE_LABEL_PADDING`.
 */
export function simpleEdgeLabelSize(label: string): { width: number; height: number } {
  const [padX, padY] = EDGE_LABEL_PADDING;
  return {
    width: Math.ceil(textWidthPx(label, EDGE_LABEL_FONT_PX)) + 2 * padX,
    height: EDGE_LABEL_LINE_HEIGHT + 2 * padY,
  };
}

// The simple style draws every arrow along the layout's route, whatever curve
// the host picked for the detailed style, with each jog of the route curved
// (`EDGE_TYPE_SIMPLE_FLOW`): a flowchart's arrows go around the steps between
// their ends, never through them.
/** A plain arrow's colour: the style's own neutral, falling back to the host's edge colour. */
const SIMPLE_EDGE_STROKE = "var(--simple-edge, var(--color-edge))";

function simpleEdge(
  id: string,
  source: string,
  target: string,
  label: string | undefined,
): GraphEdge {
  const edge: GraphEdge = {
    id,
    source,
    target,
    type: EDGE_TYPE_SIMPLE_FLOW,
    animated: false,
    style: { stroke: SIMPLE_EDGE_STROKE, strokeWidth: 1.5 },
    markerEnd: { type: ARROW_CLOSED_MARKER, color: SIMPLE_EDGE_STROKE },
  };
  if (label) {
    edge.label = label;
    edge.labelStyle = {
      fontSize: `${EDGE_LABEL_FONT_PX}px`,
      fontFamily: "var(--font-sans)",
      fontWeight: 600,
      // A decision's outcome in the neutral tone until the marks pass gives
      // the outcomes that state a tone theirs: one that states none is never
      // drawn in a tone's colour, the decision's amber included.
      fill: "var(--simple-tone-neutral)",
    };
    // A variable rather than the surface colour itself, so the still
    // presentation can drop the backing (`SimpleStyle.css`): an inline fill
    // beats any stylesheet rule.
    edge.labelBgStyle = { fill: "var(--simple-edge-label-bg, var(--color-bg))", fillOpacity: 0.92 };
    edge.labelBgPadding = [...EDGE_LABEL_PADDING];
    edge.labelBgBorderRadius = 4;
    edge.labelSize = simpleEdgeLabelSize(label);
  }
  return edge;
}

/**
 * The controllers the simple style folds when a graph is first
 * drawn: every sequence, parallel and batch the meaning model leaves closed
 * (`meaning.ts`, "Unfolding by interest"), at any depth. A condition is never
 * folded. The host's own fold mode still applies on top.
 */
export function simpleDefaultFolds(
  graphspec: GraphSpec,
  rawAnalysis: DataflowAnalysis,
): Set<string> {
  const meaning = buildMethodMeaning(graphspec);
  const foldable: ReadonlySet<string> = new Set<PipeControllerType>([
    "PipeSequence",
    "PipeParallel",
    "PipeBatch",
  ]);
  const folded = new Set<string>();
  for (const ctrlId of rawAnalysis.controllerNodeIds) {
    const group = meaning.groups[ctrlId];
    const step = meaning.steps[ctrlId];
    if (group && step && foldable.has(step.pipeType) && !group.open.value) folded.add(ctrlId);
  }
  return folded;
}

/**
 * Wrap the laid-out nodes in the simple style's "for each" frames: the group
 * nodes are built by the same pass that builds the detailed style's controller
 * groups, at the positions and sizes the layout gave them, and take what they
 * say from the projection's placeholders. Mutates the content nodes' `parentId`
 * and positions as that pass does, so callers pass a copy of the layout.
 */
export function applySimpleFrames(args: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  graphspec: GraphSpec;
  analysis: DataflowAnalysis;
  controllerPositions?: Record<string, ControllerRect>;
  onToggleFold?: (controllerId: string, options?: FoldToggleOptions) => void;
}): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const { nodes, graphspec, analysis, controllerPositions, onToggleFold } = args;
  const placeholders = new Map<string, GraphNode>();
  const content: GraphNode[] = [];
  for (const node of nodes) {
    if (node.type === NODE_TYPE_SIMPLE_FRAME) placeholders.set(node.id, node);
    else content.push(node);
  }
  // The stage bands, read off the laid-out steps before the frames make their positions relative.
  const side = content[0]?.sourcePosition;
  const axis = side === "left" || side === "right" ? "x" : "y";
  // A node's arrows leave by the side the flow runs toward: bottom to top
  // leaves by the top, right to left by the left.
  const reversed = side === "top" || side === "left";
  const banded = stageBands(content, axis, reversed);
  // Two unrelated arrows the layout ran down one line are moved apart.
  const edges = separateSharedRuns(content, args.edges, axis);
  const bands = banded.bands;
  // A step in a band of another stage says its own stage on its card.
  for (const [index, node] of content.entries()) {
    const stray = banded.strays.get(node.id);
    if (stray) content[index] = { ...node, data: { ...node.data, stageStray: stray } };
  }
  if (analysis.controllerNodeIds.size === 0) return { nodes: [...bands, ...content], edges };
  const groups = buildControllerNodes(graphspec, analysis, content, controllerPositions);
  const frames = groups.map((group): GraphNode => {
    const placeholder = placeholders.get(group.id);
    const id = group.id;
    const simple = placeholder?.data.simple;
    const withFold =
      simple?.kind === "frame" && onToggleFold
        ? { ...simple, onFold: (options?: FoldToggleOptions) => onToggleFold(id, options) }
        : simple;
    return {
      ...group,
      type: NODE_TYPE_SIMPLE_FRAME,
      data: { ...(placeholder?.data ?? group.data), simple: withFold },
    };
  });
  return { nodes: [...bands, ...sortParentsFirst([...frames, ...content])], edges };
}
