// ─── A shorter flowchart: the simple style's flow length limit ──────────────
// A still picture of a method is scaled to the width it is given, so a long
// method is drawn too small to read. This shortens the simple style's drawing
// to a number of items one after the other along the flow, and no further than
// that. What it counts is the longest path through the drawn graph, the inputs
// and the result included, so the answer is the method's and not the drawing's:
// the same in every direction and at every width.
//
// It starts from the folds a fresh drawing opens with, and goes on in three
// rounds, each entered only when the one before did not get there: the plain
// steps, then those the method states key or high-stakes, then the decisions.
// In each round the open groups are folded first, the least interesting first,
// then neighbouring steps of a sequence are drawn as one. The method's root is
// folded only when nothing else is left. At the end, whatever turned out not to
// be needed is drawn again.
//
// Steps drawn as one are held by a sequence added to a copy of the spec and
// folded (`PlannedFlow.graphspec`), so every pass after this one draws them as
// it draws any folded group. Pure and React-free.

import type {
  DataflowAnalysis,
  GraphEdge,
  GraphNode,
  GraphSpec,
  GraphSpecNode,
} from "@graph/types";
import {
  BINDING_STEP_TYPE,
  EDGE_TYPE,
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_FRAME,
  NODE_TYPE_SIMPLE_JUNCTION,
  NODE_TYPE_SIMPLE_STEP,
  PIPE_BATCH_TYPE,
  PIPE_CONDITION_TYPE,
} from "@graph/types";
import type { GraphSpecNodeIoItem, PipeStatus } from "@graph/types";
import { buildGraph } from "@graph/graphBuilders";
import { applyFolds } from "@graph/graphFolds";
import { aggregateStatus, projectSimpleGraph, simpleDefaultFolds } from "./simpleStyle";
import { buildMethodMeaning, type MethodMeaning } from "./simple/meaning";
import type { PipeStage } from "./simple/vocabularies";

/** A shortened drawing: the spec to draw, and the controllers to fold in it. */
export interface PlannedFlow {
  /** The spec, with a sequence added around each run of steps drawn as one. */
  graphspec: GraphSpec;
  /** Every controller to fold, the added sequences and the style's own folds included. */
  folds: ReadonlySet<string>;
  /** The steps each added sequence holds, by the sequence's own code. */
  merged: ReadonlyMap<string, readonly MergedStep[]>;
}

/** A step drawn inside a merged card, by the code a host's statuses name it with. */
export interface MergedStep {
  code: string;
  /** The steps it holds when it is a controller, else empty. */
  holds: readonly MergedStep[];
  /** A decision's branches: not all of them run, so one with no status is not still to come. */
  alternatives: boolean;
}

/**
 * What an added sequence's id and code start with. Neither a producer's node id
 * nor a pipe code can hold it, so an added sequence never answers to one.
 */
export const MERGED_STEPS_PREFIX = "merged-steps:";

const SEQUENCE_TYPE = "PipeSequence";

// ─── Measuring ──────────────────────────────────────────────────────────────

/** The drawn graph reduced to what a path through it counts: its items and what follows what. */
interface FlowGraph {
  items: readonly string[];
  links: readonly (readonly [from: string, to: string])[];
}

/** The projected graph's items and links, each junction replaced by the arrows it joins. */
function flowGraphOf(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): FlowGraph {
  const junctions = new Set(
    nodes.filter((node) => node.type === NODE_TYPE_SIMPLE_JUNCTION).map((node) => node.id),
  );
  const items = nodes
    .filter((node) => node.type !== NODE_TYPE_SIMPLE_FRAME && !junctions.has(node.id))
    .map((node) => node.id);
  const outOf = new Map<string, string[]>();
  for (const edge of edges) {
    const targets = outOf.get(edge.source);
    if (targets) targets.push(edge.target);
    else outOf.set(edge.source, [edge.target]);
  }
  const reached = (id: string, seen: Set<string>): string[] =>
    (outOf.get(id) ?? []).flatMap((target) => {
      if (!junctions.has(target)) return [target];
      if (seen.has(target)) return [];
      seen.add(target);
      return reached(target, seen);
    });
  const links = items.flatMap((from) =>
    reached(from, new Set()).map((to): [string, string] => [from, to]),
  );
  return { items, links };
}

interface FlowMeasure {
  /** The most items on one path; infinite when the links go round in a circle. */
  length: number;
  /** By how much the paths through each item pass the limit, summed: 0 once every path fits. */
  excess: number;
  /** The clusters on a path that passes the limit: shortening the flow means merging these. */
  overlong: ReadonlySet<string>;
}

/** Measure a graph whose items are drawn as their clusters. */
function measure(
  graph: FlowGraph,
  clusterOf: (item: string) => string,
  maxLength: number,
): FlowMeasure {
  const after = new Map<string, Set<string>>();
  const before = new Map<string, Set<string>>();
  for (const item of graph.items) {
    const cluster = clusterOf(item);
    if (!after.has(cluster)) {
      after.set(cluster, new Set());
      before.set(cluster, new Set());
    }
  }
  for (const [from, to] of graph.links) {
    const source = clusterOf(from);
    const target = clusterOf(to);
    if (source === target) continue;
    after.get(source)?.add(target);
    before.get(target)?.add(source);
  }
  // In the order the flow runs, so each cluster is reached after all it follows.
  const waiting = new Map([...before].map(([id, sources]) => [id, sources.size]));
  const order = [...waiting].filter(([, count]) => count === 0).map(([id]) => id);
  for (let index = 0; index < order.length; index++) {
    for (const next of after.get(order[index]) ?? []) {
      const left = (waiting.get(next) ?? 0) - 1;
      waiting.set(next, left);
      if (left === 0) order.push(next);
    }
  }
  if (order.length < after.size) {
    return { length: Infinity, excess: Infinity, overlong: new Set(after.keys()) };
  }
  const longest = (ids: readonly string[], neighbours: ReadonlyMap<string, Set<string>>) => {
    const lengths = new Map<string, number>();
    for (const id of ids) {
      const previous = [...(neighbours.get(id) ?? [])].map((other) => lengths.get(other) ?? 0);
      lengths.set(id, 1 + Math.max(0, ...previous));
    }
    return lengths;
  };
  const upTo = longest(order, before);
  const from = longest([...order].reverse(), after);
  let length = 0;
  let excess = 0;
  const overlong = new Set<string>();
  for (const id of order) {
    const through = (upTo.get(id) ?? 0) + (from.get(id) ?? 0) - 1;
    length = Math.max(length, through);
    excess += Math.max(0, through - maxLength);
    if (through > maxLength) overlong.add(id);
  }
  return { length, excess, overlong };
}

/**
 * The most items one after the other along the flow of a projected simple
 * graph: its inputs, steps, decisions and result, a step drawn as a dot
 * included since it takes its own place in the flow. A junction, where arrows
 * meet, and a frame are not items.
 */
export function simpleFlowLength(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): number {
  return measure(flowGraphOf(nodes, edges), (item) => item, Infinity).length;
}

// ─── Planning ───────────────────────────────────────────────────────────────

/** A run of a sequence's children, by their places in it, both ends included. */
interface ChildRun {
  start: number;
  end: number;
}

/** What is drawn together: the folded controllers, and each sequence's runs of children. */
interface FlowState {
  folds: ReadonlySet<string>;
  runs: ReadonlyMap<string, readonly ChildRun[]>;
}

/** How reluctantly a step is hidden: the round it may first be folded or merged in. */
const RELUCTANCE = { PLAIN: 1, STATED: 2, DECISION: 3 } as const;
const ROUNDS: readonly number[] = Object.values(RELUCTANCE);

/** What merging costs beyond the number of steps it hides: a stage boundary, a guessed key step. */
const STAGE_CHANGE_COST = 6;
const KEY_STEP_COST = 8;

/** Project a spec with these controllers folded, as the viewer does before the layout. */
function drawn(graphspec: GraphSpec, analysis: DataflowAnalysis, folds: ReadonlySet<string>) {
  const { graphData } = buildGraph(graphspec, EDGE_TYPE.DEFAULT);
  const folded = applyFolds(graphData, analysis, graphspec, folds);
  return projectSimpleGraph({
    graphspec,
    nodes: folded.nodes,
    analysis: folded.analysis,
    rawAnalysis: analysis,
  });
}

/** The most words the titles on a merged card run to, as a step's description is cut at. */
const MERGED_TITLE_MAX_WORDS = 12;

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** A title after another in one sentence: its capital dropped, an acronym's kept. */
function insideSentence(title: string): string {
  return /^\p{Lu}(?:\p{Ll}|\s)/u.test(title) ? title[0].toLowerCase() + title.slice(1) : title;
}

class FlowPlanner {
  private readonly meaning: MethodMeaning;
  private readonly baseFolds: ReadonlySet<string>;
  private readonly graph: FlowGraph;
  private readonly specById: ReadonlyMap<string, GraphSpecNode>;
  private readonly tree: Readonly<Record<string, readonly string[]>>;
  /** The controllers holding each node, from the method's root down to its parent. */
  private readonly holders = new Map<string, readonly string[]>();
  /** Each child's place in the controller holding it. */
  private readonly places = new Map<string, number>();
  private readonly roots: readonly string[];
  /** The drawn steps and decisions each controller holds, at any depth. */
  private readonly drawnIn = new Map<string, string[]>();
  private readonly reluctances = new Map<string, number>();
  /**
   * The step each layout step is drawn as part of, while that step is drawn
   * itself: folded or merged away, it leaves the layout step a card of its own.
   */
  private readonly writers = new Map<string, string>();

  constructor(
    private readonly graphspec: GraphSpec,
    private readonly analysis: DataflowAnalysis,
    private readonly maxLength: number,
  ) {
    this.meaning = buildMethodMeaning(graphspec);
    this.baseFolds = simpleDefaultFolds(graphspec, analysis);
    this.specById = new Map(graphspec.nodes.map((node) => [node.id, node]));
    this.tree = analysis.containmentTree;
    this.roots = graphspec.nodes
      .filter((node) => !analysis.childNodeIds.has(node.id))
      .map((node) => node.id);
    const visit = (id: string, above: readonly string[]): void => {
      if (this.holders.has(id)) return;
      this.holders.set(id, above);
      (this.tree[id] ?? []).forEach((child, place) => {
        this.places.set(child, place);
        visit(child, [...above, id]);
      });
    };
    for (const root of this.roots) visit(root, []);

    const projection = drawn(graphspec, analysis, this.baseFolds);
    const steps = new Set(
      projection.nodes
        .filter(
          (node) => node.type === NODE_TYPE_SIMPLE_STEP || node.type === NODE_TYPE_SIMPLE_DECISION,
        )
        .map((node) => node.id),
    );
    for (const id of [...steps]) {
      const layout = this.meaning.steps[id]?.laidOutBy;
      if (!layout || steps.has(layout)) continue;
      if ((this.holders.get(layout) ?? []).some((holder) => this.baseFolds.has(holder))) continue;
      this.writers.set(layout, id);
      steps.add(layout);
    }
    this.graph = this.withLayoutSteps(flowGraphOf(projection.nodes, projection.edges));
    for (const id of steps) {
      this.reluctances.set(id, this.reluctanceOf(id));
      for (const holder of [...(this.holders.get(id) ?? []), id]) {
        const list = this.drawnIn.get(holder);
        if (list) list.push(id);
        else this.drawnIn.set(holder, [id]);
      }
    }
  }

  /**
   * The graph with each layout step after the step it is drawn as part of. The
   * layout step is the only reader of what its writer wrote, so every arrow out
   * of the pair is the layout step's.
   */
  private withLayoutSteps({ items, links }: FlowGraph): FlowGraph {
    const layoutOf = new Map([...this.writers].map(([layout, writer]) => [writer, layout]));
    return {
      items: [...items, ...this.writers.keys()],
      links: [
        ...links.map(([from, to]): [string, string] => [layoutOf.get(from) ?? from, to]),
        ...[...layoutOf].map(([writer, layout]): [string, string] => [writer, layout]),
      ],
    };
  }

  /** The plan, or null when the fresh drawing already fits or nothing shortens it. */
  plan(): PlannedFlow | null {
    const start: FlowState = { folds: this.baseFolds, runs: new Map() };
    let state = start;
    for (const round of ROUNDS) {
      for (let next: FlowState | null = state; next; next = this.shorten(state, round)) {
        state = next;
        if (this.measure(state).excess === 0) break;
      }
    }
    for (const root of this.roots) {
      if (this.measure(state).excess === 0) break;
      state = this.improving(state, this.withFold(state, root)) ?? state;
    }
    if (state === start) return null;
    return this.build(this.withoutNeedless(state));
  }

  private measure(state: FlowState): FlowMeasure {
    return measure(this.graph, (item) => this.clusterOf(state, item), this.maxLength);
  }

  /**
   * What an item is drawn as: itself, the outermost fold or run holding it, or,
   * for a layout step nothing holds, the writer it is drawn as part of.
   */
  private clusterOf(state: FlowState, item: string): string {
    const held = this.heldBy(state, item);
    const writer = held === item ? this.writers.get(item) : undefined;
    return writer !== undefined && this.heldBy(state, writer) === writer ? writer : held;
  }

  private heldBy(state: FlowState, item: string): string {
    const chain = [...(this.holders.get(item) ?? []), item];
    for (const [depth, id] of chain.entries()) {
      if (state.folds.has(id)) return id;
      const child = chain[depth + 1];
      if (child === undefined) break;
      const place = this.places.get(child) ?? -1;
      const run = state.runs.get(id)?.find(({ start, end }) => start <= place && place <= end);
      if (run) return `${id}#${run.start}`;
    }
    return item;
  }

  /** Whether a controller is drawn open: nothing folds it, and no run holds it. */
  private isOpen(state: FlowState, id: string): boolean {
    return !state.folds.has(id) && this.clusterOf(state, id) === id;
  }

  private reluctanceOf(id: string): number {
    const step = this.meaning.steps[id];
    if (!step) return RELUCTANCE.PLAIN;
    if (step.pipeType === PIPE_CONDITION_TYPE) return RELUCTANCE.DECISION;
    const statedKey = step.focus.value === "key" && step.focus.source.from === "hint";
    return statedKey || step.stakes.value === "high" ? RELUCTANCE.STATED : RELUCTANCE.PLAIN;
  }

  /** The most reluctant of the steps these nodes hold, and of the nodes themselves. */
  private reluctanceIn(ids: readonly string[]): number {
    return Math.max(
      ...ids.map((id) => this.reluctanceOf(id)),
      ...ids.flatMap((id) => this.drawnIn.get(id) ?? []).map((id) => this.reluctances.get(id) ?? 0),
    );
  }

  private withFold(state: FlowState, id: string): FlowState {
    return { ...state, folds: new Set([...state.folds, id]) };
  }

  private withRun(state: FlowState, sequence: string, run: ChildRun): FlowState {
    const others = (state.runs.get(sequence) ?? []).filter(
      ({ start, end }) => end < run.start || start > run.end,
    );
    return { ...state, runs: new Map([...state.runs, [sequence, [...others, run]]]) };
  }

  /** The state after a change when the change shortens the flow, else null. */
  private improving(state: FlowState, next: FlowState): FlowState | null {
    return this.measure(next).excess < this.measure(state).excess ? next : null;
  }

  /** One step shorter in a round: the first fold that helps, else the cheapest merge that does. */
  private shorten(state: FlowState, round: number): FlowState | null {
    for (const id of this.foldable(state, round)) {
      const next = this.improving(state, this.withFold(state, id));
      if (next) return next;
    }
    return this.merging(state, round);
  }

  /**
   * Whether a controller sits in a batch. A batch's branch is drawn once for
   * all its items, so an open batch is folded whole rather than item by item.
   */
  private inBatch(id: string): boolean {
    return (this.holders.get(id) ?? []).some(
      (holder) => this.specById.get(holder)?.pipe_type === PIPE_BATCH_TYPE,
    );
  }

  /** The open groups a round may fold, the least interesting first, then the smallest. */
  private foldable(state: FlowState, round: number): string[] {
    const interest = (id: string) => this.meaning.groups[id]?.interest ?? 0;
    const size = (id: string) => this.drawnIn.get(id)?.length ?? 0;
    return [...this.analysis.controllerNodeIds]
      .filter(
        (id) =>
          !this.roots.includes(id) &&
          size(id) > 1 &&
          !this.inBatch(id) &&
          this.isOpen(state, id) &&
          this.reluctanceIn([id]) <= round,
      )
      .sort((a, b) => interest(a) - interest(b) || size(a) - size(b));
  }

  /**
   * The state after the cheapest merge that shortens the flow: two or more
   * consecutive children of an open sequence, a run already merged standing as
   * one child. The shortest runs are tried first, so three are drawn as one
   * only where no two would help, as when the middle one reads nothing of the
   * first, and a long method costs no more than its pairs. A run starts and
   * ends on a path that is too long, since one that does not is no better than
   * the shorter run within it. A child that draws nothing, such as a binding
   * step, goes with its neighbours. A run that is a sequence's whole content is
   * left to the sequence's own fold.
   */
  private merging(state: FlowState, round: number): FlowState | null {
    const { overlong } = this.measure(state);
    const isOverlong = (ids: readonly string[]) =>
      ids
        .flatMap((id) => this.drawnIn.get(id) ?? [])
        .some((id) => overlong.has(this.clusterOf(state, id)));
    const sequences = [...this.analysis.controllerNodeIds]
      .filter(
        (id) =>
          this.specById.get(id)?.pipe_type === SEQUENCE_TYPE &&
          !this.inBatch(id) &&
          this.isOpen(state, id),
      )
      .map((sequence) => ({
        sequence,
        units: this.unitsOf(state, sequence).map((unit) => {
          const children = this.childrenIn(sequence, unit);
          return {
            ...unit,
            allowed: this.reluctanceIn(children) <= round,
            overlong: isOverlong(children),
          };
        }),
      }));
    const longest = Math.max(0, ...sequences.map(({ units }) => units.length - 1));
    for (let count = 2; count <= longest; count++) {
      const candidates = sequences.flatMap(({ sequence, units }) =>
        units.slice(0, units.length - count + 1).flatMap((first, index) => {
          const last = units[index + count - 1];
          if (count === units.length || !first.overlong || !last.overlong) return [];
          if (!units.slice(index, index + count).every((unit) => unit.allowed)) return [];
          const run = { start: first.start, end: last.end };
          return [{ sequence, run, cost: this.mergeCost(this.childrenIn(sequence, run)) }];
        }),
      );
      for (const { sequence, run } of candidates.sort((a, b) => a.cost - b.cost)) {
        const next = this.improving(state, this.withRun(state, sequence, run));
        if (next) return next;
      }
    }
    return null;
  }

  private childrenIn(sequence: string, run: ChildRun): readonly string[] {
    return (this.tree[sequence] ?? []).slice(run.start, run.end + 1);
  }

  /** A sequence's children as they are drawn, in order: its runs, and each other child drawing something. */
  private unitsOf(state: FlowState, sequence: string): ChildRun[] {
    const runs = state.runs.get(sequence) ?? [];
    const alone = (this.tree[sequence] ?? []).flatMap((child, place) =>
      this.drawnIn.has(child) && !runs.some(({ start, end }) => start <= place && place <= end)
        ? [{ start: place, end: place }]
        : [],
    );
    return [...runs, ...alone].sort((a, b) => a.start - b.start);
  }

  /** What a merge hides: its steps, each change of stage among them, each step guessed key. */
  private mergeCost(children: readonly string[]): number {
    const ids = children.flatMap((child) => this.drawnIn.get(child) ?? []);
    const steps = ids.map((id) => this.meaning.steps[id]).filter(Boolean);
    const stages = new Set<PipeStage>();
    for (const { stage } of steps) {
      if (stage.value && stage.value !== "support") stages.add(stage.value);
    }
    const keys = steps.filter((step) => step.focus.value === "key").length;
    return ids.length + STAGE_CHANGE_COST * Math.max(0, stages.size - 1) + KEY_STEP_COST * keys;
  }

  /** Draw again whatever the flow fits without, the last hidden first. */
  private withoutNeedless(state: FlowState): FlowState {
    let kept = state;
    const limit = this.measure(state).excess;
    const added = [...state.folds].filter((id) => !this.baseFolds.has(id)).reverse();
    for (const id of added) {
      const next = { ...kept, folds: new Set([...kept.folds].filter((fold) => fold !== id)) };
      if (this.measure(next).excess <= limit) kept = next;
    }
    for (const [sequence, runs] of state.runs) {
      for (const run of runs) {
        const others = (kept.runs.get(sequence) ?? []).filter((other) => other !== run);
        const next = { ...kept, runs: new Map([...kept.runs, [sequence, others]]) };
        if (this.measure(next).excess <= limit) kept = next;
      }
    }
    return kept;
  }

  // ── The spec that draws the plan ──

  private build(state: FlowState): PlannedFlow {
    const folds = new Set(state.folds);
    const merged = new Map<string, readonly MergedStep[]>();
    let { nodes, edges } = this.graphspec;
    for (const [sequence, runs] of state.runs) {
      if (!this.isOpen(state, sequence)) continue;
      for (const run of runs) {
        const children = this.childrenIn(sequence, run);
        const group = this.groupNode(children);
        const members = new Set(children);
        folds.add(group.id);
        merged.set(group.pipe_code ?? group.id, this.mergedSteps(children));
        // Before its first step, so what is read in the spec's order meets it there.
        const first = nodes.findIndex((node) => members.has(node.id));
        nodes = [...nodes.slice(0, first), group, ...nodes.slice(first)];
        // The group takes its first step's place in the sequence, and holds the steps in their order.
        edges = edges.flatMap((edge) => {
          if (edge.kind !== "contains" || edge.source !== sequence || !members.has(edge.target)) {
            return [edge];
          }
          const held = { ...edge, source: group.id };
          return edge.target === children[0]
            ? [
                { id: `${group.id}:held`, source: sequence, target: group.id, kind: edge.kind },
                held,
              ]
            : [held];
        });
      }
    }
    return { graphspec: { ...this.graphspec, nodes, edges }, folds, merged };
  }

  /** Steps by the codes a host's statuses use. A binding step runs no pipe, so no status is its own. */
  private mergedSteps(ids: readonly string[]): MergedStep[] {
    return ids.flatMap((id) => {
      const spec = this.specById.get(id);
      if (!spec?.pipe_code || spec.pipe_type === BINDING_STEP_TYPE) return [];
      return [
        {
          code: spec.pipe_code,
          holds: this.mergedSteps(this.tree[id] ?? []),
          alternatives: spec.pipe_type === PIPE_CONDITION_TYPE,
        },
      ];
    });
  }

  /** The sequence added around a run of steps. */
  private groupNode(children: readonly string[]): GraphSpecNode {
    const specs = children.flatMap((child) => this.specById.get(child) ?? []);
    const id = `${MERGED_STEPS_PREFIX}${children[0]}`;
    const title = this.groupTitle(children);
    return {
      id,
      kind: "controller",
      pipe_code: id,
      pipe_type: SEQUENCE_TYPE,
      description: title,
      action: title,
      // Its steps', since a sequence's steps may come from another domain than its own.
      domain_code: specs[0].domain_code,
      status: aggregateStatus(specs.map((spec) => spec.status)) ?? specs[0].status,
      io: this.groupIo(children),
    };
  }

  /**
   * What a merged card says: its steps' own titles, in order, as many as fit
   * whole; the card says how many steps it holds, so the ones left out are
   * counted there. A layout step beside its writer is not named, as it is not
   * when the two are drawn as one step.
   */
  private groupTitle(children: readonly string[]): string {
    const ids = children.flatMap((child) => this.drawnIn.get(child) ?? []);
    const titles = ids
      .filter((id) => !ids.includes(this.writers.get(id) ?? ""))
      .map((id) => this.meaning.steps[id]?.title.text ?? "")
      .filter((title) => title.length > 0);
    return titles.reduce((text, title) => {
      const next = `${text}, ${insideSentence(title)}`;
      return wordCount(next) <= MERGED_TITLE_MAX_WORDS ? next : text;
    }, titles.shift() ?? "");
  }

  /** What a run of steps reads from outside itself, and what it hands on. */
  private groupIo(children: readonly string[]): GraphSpecNode["io"] {
    const members = new Set(children);
    const isInside = (id: string) =>
      members.has(id) || (this.holders.get(id) ?? []).some((holder) => members.has(holder));
    const inside = this.graphspec.nodes.filter((node) => isInside(node.id));
    const written = new Set(inside.flatMap((node) => node.io.outputs.map((item) => item.digest)));
    const wanted = new Set<string | undefined>();
    for (const node of this.graphspec.nodes) {
      if (isInside(node.id)) continue;
      for (const item of [...node.io.inputs, ...node.io.outputs]) wanted.add(item.digest);
    }
    for (const edge of this.graphspec.edges) {
      if (edge.source_stuff_digest && !isInside(edge.source)) wanted.add(edge.source_stuff_digest);
    }
    const once = (items: readonly GraphSpecNodeIoItem[]) => {
      const seen = new Set<string>();
      return items.filter((item) => {
        if (!item.digest || seen.has(item.digest)) return false;
        seen.add(item.digest);
        return true;
      });
    };
    return {
      inputs: once(inside.flatMap((node) => node.io.inputs)).filter(
        (item) => !written.has(item.digest),
      ),
      outputs: once(inside.flatMap((node) => node.io.outputs)).filter((item) =>
        wanted.has(item.digest),
      ),
    };
  }
}

/**
 * Shorten the simple style's drawing of a method to at most `maxLength` items
 * one after the other along its flow, or as near as folding the whole method
 * brings it. Null when the fresh drawing already fits, or when the limit is not
 * a number of at least one: there is then nothing to change.
 */
export function shortenSimpleFlow(graphspec: GraphSpec, maxLength: number): PlannedFlow | null {
  if (!(maxLength >= 1)) return null;
  const { analysis } = buildGraph(graphspec, EDGE_TYPE.DEFAULT);
  if (!analysis || analysis.controllerNodeIds.size === 0) return null;
  return new FlowPlanner(graphspec, analysis, maxLength).plan();
}

/**
 * A host's statuses with one for each merged card: the worst of those its steps
 * were given, a step with none yet being still to come. A controller in the card
 * that the host gave no status has the worst of what it holds, so a host that
 * reports only the steps doing the work is read the same. A card none of whose
 * steps has a status is given none.
 */
export function withMergedStatuses(
  statusMap: Record<string, PipeStatus> | undefined,
  merged: PlannedFlow["merged"] | undefined,
): Record<string, PipeStatus> | undefined {
  if (!statusMap || !merged || merged.size === 0) return statusMap;
  const next = { ...statusMap };
  const worst = (steps: readonly MergedStep[], alternatives: boolean): PipeStatus | undefined => {
    const known = steps.map(({ code, holds, alternatives: oneOf }) =>
      Object.hasOwn(statusMap, code) ? statusMap[code] : worst(holds, oneOf),
    );
    if (known.every((status) => status === undefined)) return undefined;
    return aggregateStatus(
      known.flatMap((status) => status ?? (alternatives ? [] : ["scheduled" as const])),
    );
  };
  for (const [code, steps] of merged) {
    const status = worst(steps, false);
    if (status) next[code] = status;
  }
  return next;
}
