// ─── A method's default readings, from the mthds package ─────────────────────
// The MTHDS standard defines what a method reads as where its intent hints are
// silent: each step's stage, task, focus and stakes, each method input's role,
// each value's standing and the subject's thread ("Default Readings", standard
// 13.0.0). The `mthds` package implements those rules once, reading the
// method's `.mthds` texts (`mthds/readings`), and this module is how a graph
// carries them: `withDefaultReadings` reads them onto a spec as its `readings`,
// and `readingsJoin` joins them to the spec's nodes and values, so the
// flowchart and the run timeline present the standard's readings and restate
// none of its rules (docs/graph-styles.md, "The meaning the simple style draws").
//
// A reading is addressed by the standard's site path (`domain.code/step_2/item`)
// and a value by its address (`input:<name>`, `<site path>:<name>`). A static
// graph's node ids and digests follow the same grammar but for three segments,
// which the join maps. A run's graph names its nodes opaquely, but records the
// invocation path of each node that runs a pipe, which maps onto its site
// (`siteOfRunPath`); a node recorded without one is joined through every site
// its pipe runs at, and reads a key only where those sites agree, as the
// standard reads a pipe.

import {
  defaultReadings,
  encodeOutcomeKey,
  siteOfInvocation,
  type MethodReadings,
  type MthdsBundleText,
  type Reading,
  type ReadingSource,
  type StepReadings,
} from "mthds/readings";

import type { GraphSpec, GraphSpecNode, PipeSequenceBlueprint, SequenceStepSpec } from "./types";
import { BINDING_STEP_TYPE, PIPE_BATCH_TYPE, isBindingStepSpec, isStaticGraphSpec } from "./types";
import { resolveNodeBlueprint } from "./graphAnalysis";
import { makePipeRef } from "./pipeRefs";
import { pipeRefOf } from "./stuffLookup";

/** A method's default readings, as the `mthds` package computes them (`mthds/readings`). */
export type DefaultReadings = MethodReadings;
export type {
  InputReadings as DefaultInputReadings,
  MthdsBundleText,
  Reading as DefaultReading,
  ReadingSource as DefaultReadingSource,
  SiteReadings as DefaultSiteReadings,
  StepReadings as DefaultStepReadings,
  ValueReadings as DefaultValueReadings,
} from "mthds/readings";

// ─── Reading them onto a spec ────────────────────────────────────────────────

/** The `contains` parent of each node, the first edge into it winning. */
function containsParents(spec: GraphSpec): Map<string, string> {
  const parent = new Map<string, string>();
  for (const edge of spec.edges) {
    if (edge.kind === "contains" && !parent.has(edge.target)) parent.set(edge.target, edge.source);
  }
  return parent;
}

/** The spec's root: the first node no `contains` edge leads into. */
function rootNode(spec: GraphSpec): GraphSpecNode | undefined {
  const parent = containsParents(spec);
  return spec.nodes.find((node) => !parent.has(node.id));
}

/**
 * The pipe a spec runs from, as `domain.code`: its root node's pipe, else the
 * main pipe its `pipeline_ref` names. `undefined` when it names neither.
 */
export function specMainPipe(spec: GraphSpec): string | undefined {
  const root = rootNode(spec);
  const rootRef = root ? pipeRefOf(root) : undefined;
  if (rootRef) return rootRef;
  const main = spec.pipeline_ref?.main_pipe;
  if (!main) return undefined;
  const domain = spec.pipeline_ref?.domain;
  return main.includes(".") || !domain ? main : makePipeRef(domain, main);
}

/**
 * The spec with the method's default readings read onto it as `readings`:
 * `defaultReadings` over the method's `.mthds` texts, from the pipe the spec
 * runs from (`specMainPipe`) unless `mainPipe` names another. The entry is
 * always passed as the spec states it: the pipe it runs, or `null` for a spec
 * that names none, so the readings never fall back to an entry the texts or a
 * manifest name in the spec's place. A walk too large for the standard's
 * bounds stops early and says so in a `readings-truncated` diagnostic; the
 * sites it did not reach give no reading and the graph is drawn all the same. A static graph
 * built from the texts carries them already; a host drawing a run's graph, or
 * any spec built without the texts, hands them over here so the simple style
 * and the run timeline can present the method's meaning. The texts must be
 * the method the spec was built from: a reading is joined to a node by where
 * it stands in that method.
 */
export function withDefaultReadings(
  spec: GraphSpec,
  bundles: readonly MthdsBundleText[],
  mainPipe?: string | null,
): GraphSpec {
  const main = mainPipe !== undefined ? mainPipe : (specMainPipe(spec) ?? null);
  return { ...spec, readings: defaultReadings({ bundles, mainPipe: main }) };
}

// ─── Sequence step numbers ───────────────────────────────────────────────────

/**
 * Whether a sequence's step spec takes a step number. Every step its author
 * wrote does, a binding step included; the binding the runtime writes for a
 * dotted `batch_over` (`is_dotted_batch_over`) is no step of the author's and
 * takes none, so the batching step it was written for keeps its own (MTHDS,
 * "Site Paths").
 */
export function takesStepNumber(spec: SequenceStepSpec): boolean {
  return !(isBindingStepSpec(spec) && spec.is_dotted_batch_over === true);
}

/**
 * The step number each entry of a sequence's `sequential_sub_pipes` takes, by
 * index: counted from 1 over every step its author wrote, a binding step
 * included, and `null` for the binding the runtime writes for a dotted
 * `batch_over`. An entry the static builder kept after skipping an invalid one
 * records its authored position (`authored_index`) and is numbered by it. A
 * site path and a run's invocation path number steps this way; a static
 * graph's node ids number every entry kept, and map onto them through it.
 */
export function contractStepNumbers(sequence: PipeSequenceBlueprint): (number | null)[] {
  let number = 0;
  return sequence.sequential_sub_pipes.map((spec) => {
    if (!takesStepNumber(spec)) return null;
    number = typeof spec.authored_index === "number" ? spec.authored_index + 1 : number + 1;
    return number;
  });
}

// ─── The join ────────────────────────────────────────────────────────────────

/** The segment a static graph gives a batch's one representative branch. */
const STATIC_BATCH_BRANCH_SEGMENT = "batch_branch";
/** The segment a site path gives the site at which a batch runs the pipe it batches. */
const SITE_ITEM_SEGMENT = "item";
const OUTCOME_PREFIX = "outcome_";
const STATIC_STEP_SEGMENT = /^step_([1-9][0-9]*)$/;
const STATIC_BRANCH_SEGMENT = /^branch_([1-9][0-9]*)$/;

/**
 * The name a run's binding node stores its value under: the `result` its
 * execution data records, else the name of the one value it wrote; `null`
 * when it records neither.
 */
function bindingResultOf(node: GraphSpecNode): string | null {
  const result = node.execution_data?.result;
  if (typeof result === "string" && result !== "") return result;
  return node.io.outputs.length === 1 ? node.io.outputs[0].name : null;
}

/** Where one child of a static graph stands under its parent, as site-path segments. */
interface ChildSegments {
  /** The segments it may stand at; none for a node no site stands for. */
  at: string[];
  /** The segments the values it makes are addressed under, when not those it stands at. */
  valuesAt?: string[];
}

/**
 * The site-path segments one child of a static graph may stand at under its
 * parent: the static builder writes a child's id as its parent's followed by a
 * segment of its own, after the site path grammar but for three:
 *
 * - a batch's one representative branch is `batch_branch`, the site `item`;
 * - a sequence's children are numbered over every entry of its steps, the
 *   binding a dotted `batch_over` makes included, which takes no number
 *   (`contractStepNumbers`), so it stands at no site, and the list it binds is
 *   a value of the batching step that follows it, as the standard addresses it;
 * - an outcome group several keys route to is named after its first key in
 *   the order a JavaScript object lists keys, integer-like ones first, and
 *   unencoded, where a site path names it by its first key in the method's
 *   own order, percent-encoded: the group may stand at the segment of every
 *   key routing to its pipe, and the caller keeps the one the readings name.
 */
function childSegments(
  spec: GraphSpec,
  parent: GraphSpecNode | undefined,
  raw: string,
): ChildSegments {
  if (raw === STATIC_BATCH_BRANCH_SEGMENT) return { at: [SITE_ITEM_SEGMENT] };
  const pipe = parent ? resolveNodeBlueprint(spec, parent) : undefined;
  const step = STATIC_STEP_SEGMENT.exec(raw);
  if (step && pipe?.type === "PipeSequence" && Array.isArray(pipe.sequential_sub_pipes)) {
    const numbers = contractStepNumbers(pipe);
    const index = Number.parseInt(step[1], 10) - 1;
    const number = numbers[index];
    if (number === undefined) return { at: [raw] };
    if (number !== null) return { at: [`step_${number}`] };
    const batching = numbers[index + 1];
    return { at: [], valuesAt: typeof batching === "number" ? [`step_${batching}`] : [] };
  }
  const branch = STATIC_BRANCH_SEGMENT.exec(raw);
  if (branch && pipe?.type === "PipeParallel" && Array.isArray(pipe.parallel_sub_pipes)) {
    const authored = pipe.parallel_sub_pipes[Number.parseInt(branch[1], 10) - 1]?.authored_index;
    return { at: [typeof authored === "number" ? `branch_${authored + 1}` : raw] };
  }
  if (raw.startsWith(OUTCOME_PREFIX)) {
    const key = raw.slice(OUTCOME_PREFIX.length);
    if (pipe?.type !== "PipeCondition" || !Object.hasOwn(pipe.outcome_map, key)) {
      return { at: [`${OUTCOME_PREFIX}${encodeOutcomeKey(key)}`] };
    }
    const qualified = (ref: string) =>
      ref.includes(".") || pipe.domain_code === "" ? ref : `${pipe.domain_code}.${ref}`;
    const target = qualified(pipe.outcome_map[key]);
    return {
      at: Object.entries(pipe.outcome_map)
        .filter(([, each]) => qualified(each) === target)
        .map(([each]) => `${OUTCOME_PREFIX}${encodeOutcomeKey(each)}`),
    };
  }
  return { at: [raw] };
}

/** Where each node of a static graph stands, and where the values it makes are addressed. */
interface StaticSites {
  sites: Map<string, string[]>;
  valueSites: Map<string, string[]>;
}

/**
 * The site each node of a static graph stands at, read off the tree of its
 * `contains` edges from the root, whose id is the main pipe's `domain.code`.
 * A child's own segment is the part of its id past its parent's, so a raw
 * outcome key holding a `/` stays one segment. A node whose id does not
 * extend its parent's, such as the sequence a still picture adds around steps
 * drawn as one (`flowLength.ts`), stands at no site and is passed through: its
 * children are read under the node above it.
 */
function staticNodeSites(spec: GraphSpec, readings: DefaultReadings): StaticSites {
  const sites = new Map<string, string[]>();
  const valueSites = new Map<string, string[]>();
  const root = rootNode(spec);
  if (!root || readings.mainPipe === null || root.id !== readings.mainPipe) {
    return { sites, valueSites };
  }
  const children = new Map<string, string[]>();
  for (const edge of spec.edges) {
    if (edge.kind !== "contains") continue;
    const list = children.get(edge.source);
    if (list) list.push(edge.target);
    else children.set(edge.source, [edge.target]);
  }
  const nodes = new Map(spec.nodes.map((node) => [node.id, node]));
  const known = (site: string) => Object.hasOwn(readings.sites, site);
  sites.set(root.id, known(root.id) ? [root.id] : []);
  const visit = (id: string, above: string, aboveSites: readonly string[]) => {
    for (const child of children.get(id) ?? []) {
      if (sites.has(child)) continue;
      if (!child.startsWith(`${above}/`)) {
        sites.set(child, []);
        visit(child, above, aboveSites);
        continue;
      }
      const segments = childSegments(spec, nodes.get(above), child.slice(above.length + 1));
      const under = (list: readonly string[]) =>
        aboveSites.flatMap((site) => list.map((segment) => `${site}/${segment}`)).filter(known);
      const childSites = under(segments.at);
      sites.set(child, childSites);
      if (segments.valuesAt) valueSites.set(child, under(segments.valuesAt));
      visit(child, child, childSites);
    }
  };
  visit(root.id, root.id, sites.get(root.id) ?? []);
  return { sites, valueSites };
}

/**
 * The site a run's invocation path stands at, as the standard maps it
 * (`siteOfInvocation`): every `item_<n>` written `item`, and an outcome
 * group's key decoded and encoded again as a site path encodes it, so a
 * runtime's encoding and the readings' always meet.
 */
export function siteOfRunPath(path: string): string {
  return siteOfInvocation(path)
    .split("/")
    .map((segment) => {
      if (!segment.startsWith(OUTCOME_PREFIX)) return segment;
      const raw = segment.slice(OUTCOME_PREFIX.length);
      let key = raw;
      try {
        key = decodeURIComponent(raw);
      } catch {
        // A stray `%` is the key's own character.
      }
      return `${OUTCOME_PREFIX}${encodeOutcomeKey(key)}`;
    })
    .join("/");
}

/** Whether two sources are the same: the same hint stated, or the same rule derived. */
function sameSource(a: ReadingSource, b: ReadingSource): boolean {
  if (a.from === "stated")
    return b.from === "stated" && a.pipe === b.pipe && a.concept === b.concept;
  return b.from === "derived" && a.rule === b.rule && a.input === b.input;
}

/** The reading every one of `readings` gives, value and source alike, or `null` when they differ or there are none. */
export function sharedReading<T>(readings: readonly Reading<T>[]): Reading<T> | null {
  const [first, ...rest] = readings;
  if (first === undefined) return null;
  return rest.every((each) => each.value === first.value && sameSource(each.source, first.source))
    ? first
    : null;
}

/** The four step keys, each the reading the given sites share, or `null` where they differ. */
export type SharedStepReadings = { [K in keyof StepReadings]: StepReadings[K] | null };

function sharedStepReadings(all: readonly StepReadings[]): SharedStepReadings | null {
  if (all.length === 0) return null;
  return {
    stage: sharedReading(all.map((each) => each.stage)),
    task: sharedReading(all.map((each) => each.task)),
    focus: sharedReading(all.map((each) => each.focus)),
    stakes: sharedReading(all.map((each) => each.stakes)),
  };
}

/** How a spec's nodes and values meet its default readings. */
export interface ReadingsJoin {
  readings: DefaultReadings;
  /**
   * The sites a node stands at: in a static graph the one it is drawn for (or
   * none, for a node no site stands for); in a run's graph the site of the
   * invocation path it records, else every site its pipe runs at, since its
   * node ids name no place in the method.
   */
  sitesOf(nodeId: string): readonly string[];
  /** A node's stage, task, focus and stakes, each shared by its sites; `null` when it stands at none. */
  stepOf(nodeId: string): SharedStepReadings | null;
  /** A batch node read as one step (MTHDS, "A Batch Read as One Step"), shared by its sites; `null` otherwise. */
  asOneStepOf(nodeId: string): SharedStepReadings | null;
  /** Whether every site a node stands at is on the subject's thread; `null` when it stands at none. */
  onThreadOf(nodeId: string): boolean | null;
  /** The readings of the value a digest holds, when the join finds one address for it. */
  valueOf(digest: string): DefaultReadings["values"][string] | null;
}

/**
 * Join a spec to the default readings it carries, or `null` when it carries
 * none. Built once per spec by the flowchart's meaning model, which the run
 * timeline reads too.
 */
export function readingsJoin(spec: GraphSpec): ReadingsJoin | null {
  const readings = spec.readings;
  if (!readings) return null;
  const isStatic = isStaticGraphSpec(spec);
  const staticJoin = isStatic ? staticNodeSites(spec, readings) : null;
  const staticSites = staticJoin?.sites ?? null;
  const nodes = new Map(spec.nodes.map((node) => [node.id, node]));
  const childrenOf = new Map<string, string[]>();
  const parentOf = new Map<string, string>();
  for (const edge of spec.edges) {
    if (edge.kind !== "contains") continue;
    childrenOf.set(edge.source, [...(childrenOf.get(edge.source) ?? []), edge.target]);
    parentOf.set(edge.target, edge.source);
  }
  const pipeSites = (ref: string | undefined): string[] =>
    ref !== undefined && Object.hasOwn(readings.pipes, ref)
      ? readings.pipes[ref].sites.filter((site) => Object.hasOwn(readings.sites, site))
      : [];
  const runSites = (nodeId: string): string[] => {
    const node = nodes.get(nodeId);
    if (!node) return [];
    // A run that names each node's invocation joins it to its one site.
    if (typeof node.path === "string" && node.path !== "") {
      const site = siteOfRunPath(node.path);
      return Object.hasOwn(readings.sites, site) ? [site] : [];
    }
    // A run records no path for a binding step: an authored one stands at the
    // binding site of its sequence's sites that writes its result. The binding
    // a dotted `batch_over` makes binds a private name no site writes, so it
    // stands at none, as no step of the author's.
    if (node.pipe_type === BINDING_STEP_TYPE) {
      const parent = parentOf.get(nodeId);
      const result = bindingResultOf(node);
      if (parent === undefined || result === null) return [];
      return sitesOf(parent).flatMap((above) =>
        Object.values(readings.sites)
          .filter(
            (site) =>
              site.parent === above &&
              site.pipeType === BINDING_STEP_TYPE &&
              site.writes.includes(`${site.path}:${result}`),
          )
          .map((site) => site.path),
      );
    }
    const ref = pipeRefOf(node);
    if (ref !== undefined && Object.hasOwn(readings.pipes, ref)) return pipeSites(ref);
    // A run names a batch written on a step after a pipe of its own, which the
    // method does not declare: it stands where the pipe it batches stands, one
    // segment up from that pipe's `item` site.
    if (node.pipe_type !== PIPE_BATCH_TYPE) return [];
    const batched = new Set<string>();
    for (const child of childrenOf.get(nodeId) ?? []) {
      const childNode = nodes.get(child);
      for (const site of pipeSites(childNode ? pipeRefOf(childNode) : undefined)) {
        if (site.endsWith(`/${SITE_ITEM_SEGMENT}`)) {
          batched.add(site.slice(0, -SITE_ITEM_SEGMENT.length - 1));
        }
      }
    }
    return [...batched].filter((site) => Object.hasOwn(readings.sites, site));
  };
  // A site stands for a node only where it runs the node's pipe: its pipe type
  // is the node's, and its pipe the node's pipe ref, or none where the method
  // names no pipe (a binding step, a batch written on a step). Readings read
  // off other texts, or a site path a lenient walk numbered otherwise, then
  // give no reading rather than another step's.
  const runsNode = (nodeId: string, site: string): boolean => {
    const node = nodes.get(nodeId);
    const reading = readings.sites[site];
    return (
      node !== undefined &&
      reading.pipeType === node.pipe_type &&
      (reading.pipe === null || reading.pipe === pipeRefOf(node))
    );
  };
  const sitesById = new Map<string, string[]>();
  const sitesOf = (nodeId: string): readonly string[] => {
    const known = sitesById.get(nodeId);
    if (known) return known;
    const candidates = staticSites ? (staticSites.get(nodeId) ?? []) : runSites(nodeId);
    const found = candidates.filter((site) => runsNode(nodeId, site));
    sitesById.set(nodeId, found);
    return found;
  };
  const siteReadings = (nodeId: string) => sitesOf(nodeId).map((site) => readings.sites[site]);

  // Each digest's address. A static graph's digest is its maker's node id
  // followed by `:` and the value's name, or `:item:` and an item's, so the
  // node id is mapped to its site. A run's digests are opaque: a value is
  // found by the name its makers store it under, at their sites, and through
  // `input:<name>` for a method input.
  const addressOfDigest = new Map<string, string[]>();
  const addAddress = (digest: string, address: string) => {
    if (!Object.hasOwn(readings.values, address)) return;
    const known = addressOfDigest.get(digest) ?? [];
    if (!known.includes(address)) addressOfDigest.set(digest, [...known, address]);
  };
  const root = rootNode(spec);
  // A method input the graph gives no digest is keyed `input:<name>`, as the
  // meaning model keys it, so it keeps its standing and its thread.
  for (const item of root?.io.inputs ?? []) {
    addAddress(item.digest ?? `input:${item.name}`, `input:${item.name}`);
  }
  if (staticJoin) {
    const digests = new Set<string>();
    for (const node of spec.nodes) {
      for (const item of [...node.io.inputs, ...node.io.outputs]) {
        if (item.digest) digests.add(item.digest);
      }
    }
    for (const digest of digests) {
      if (addressOfDigest.has(digest)) continue;
      // The longest node id the digest starts with, followed by `:`. A batch
      // names its item `<batch>:<item name>`, where the standard writes
      // `<batch site>:item:<item name>`, so that form is tried after the first.
      for (let at = digest.lastIndexOf(":"); at > 0; at = digest.lastIndexOf(":", at - 1)) {
        const maker = digest.slice(0, at);
        const sites = staticJoin.valueSites.get(maker) ?? staticJoin.sites.get(maker);
        if (sites === undefined) continue;
        const name = digest.slice(at + 1);
        for (const site of sites) {
          addAddress(digest, `${site}:${name}`);
          if (!addressOfDigest.has(digest)) addAddress(digest, `${site}:item:${name}`);
          // A condition whose outcome groups run one pipe makes no value of its
          // own: its output is the value that pipe makes, below its site.
          if (!addressOfDigest.has(digest)) {
            const below = Object.values(readings.values).filter(
              (value) =>
                value.name === name &&
                value.makers.length > 0 &&
                value.makers.every((maker) => maker.startsWith(`${site}/`)),
            );
            if (below.length === 1) addAddress(digest, below[0].address);
          }
        }
        break;
      }
    }
  } else {
    // A value is found where its makers stand, under the name they store it
    // under: a condition's output is made at its branches' sites, under the
    // name the branches give it.
    const madeAt = new Map<string, DefaultReadings["values"][string][]>();
    for (const value of Object.values(readings.values)) {
      for (const maker of value.makers) madeAt.set(maker, [...(madeAt.get(maker) ?? []), value]);
    }
    for (const node of spec.nodes) {
      for (const item of node.io.outputs) {
        if (!item.digest) continue;
        for (const site of sitesOf(node.id)) {
          addAddress(item.digest, `${site}:${item.name}`);
          for (const value of madeAt.get(site) ?? []) {
            if (value.name === item.name) addAddress(item.digest, value.address);
          }
        }
      }
    }
    // A batch item has no maker: it is the value a `batch_item` edge hands the
    // branch, read under the name the branch's input gives it.
    for (const edge of spec.edges) {
      const digest = edge.target_stuff_digest;
      if (edge.kind !== "batch_item" || !digest) continue;
      const item = nodes.get(edge.target)?.io.inputs.find((input) => input.digest === digest);
      if (!item) continue;
      for (const site of sitesOf(edge.source)) addAddress(digest, `${site}:item:${item.name}`);
    }
  }
  // A value still unfound is read off what its maker's sites write, which the
  // readings name as the standard does, whatever the graph names it: a
  // parallel's combined value is `combined` whatever `combined_output` the
  // method gives it, and a condition's output is named after its first
  // outcome group's result, whichever branch the graph names it after.
  for (const node of spec.nodes) {
    for (const item of node.io.outputs) {
      if (!item.digest || addressOfDigest.has(item.digest)) continue;
      const written = [...new Set(sitesOf(node.id).flatMap((site) => readings.sites[site].writes))];
      const named = written.filter((address) => readings.values[address]?.name === item.name);
      const chosen = written.length === 1 ? written : named;
      if (chosen.length === 1) addAddress(item.digest, chosen[0]);
    }
  }

  return {
    readings,
    sitesOf,
    stepOf: (nodeId) => sharedStepReadings(siteReadings(nodeId)),
    asOneStepOf: (nodeId) => {
      const all = siteReadings(nodeId);
      const asOne = all.flatMap((site) => (site.asOneStep ? [site.asOneStep] : []));
      return asOne.length === all.length ? sharedStepReadings(asOne) : null;
    },
    onThreadOf: (nodeId) => {
      const all = siteReadings(nodeId);
      if (all.length === 0) return null;
      const first = all[0].onThread;
      return all.every((site) => site.onThread === first) ? first : null;
    },
    valueOf: (digest) => {
      // A run holds the value a condition returns under the same digest as the
      // value its branch made: the outermost one is the value that stands for
      // the others, as a static graph renames the branch's output onto it.
      const all = (addressOfDigest.get(digest) ?? []).map((address) => readings.values[address]);
      const depth = (value: { makers: string[] }) =>
        Math.min(...value.makers.map((maker) => maker.split("/").length), Infinity);
      const outermost = Math.min(...all.map(depth), Infinity);
      const values = all.filter((value) => depth(value) === outermost);
      const [first] = values;
      if (first === undefined) return null;
      const standing = sharedReading(values.map((value) => value.standing));
      const onThread = values.every((value) => value.onThread === first.onThread);
      return standing && onThread ? first : null;
    },
  };
}
