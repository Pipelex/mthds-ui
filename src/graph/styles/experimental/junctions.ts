// ─── Bundling: a combined value's arrows meet before they part ───────────────
// Experimental flowchart branch only. When the branches of a parallel each
// send their part of one combined value to the same few readers, the drawing
// would cross every branch's arrow with every other's on the way. Instead, the
// arrows meet at a junction, one small node the layout places like any other,
// and leave it as one stream per reader. The same holds for any few values that
// travel together: several drawn nodes that each feed the same few readers, and
// nothing else, meet at a junction too (`bundleSharedReaders`). Pure and
// React-free.

import type { GraphEdge, GraphNode, GraphSpec } from "@graph/types";
import { NODE_TYPE_EXPERIMENTAL_JUNCTION } from "@graph/types";
import { humanizeIdentifier } from "@graph/styles/humanize";

/** The size of a junction, for the layout. */
export const JUNCTION_SIZE = { width: 14, height: 14 };

export interface ExperimentalJunction {
  /** The junction's node id. */
  id: string;
  /** The controller that combines the value, so the junction sits beside it. */
  combinedBy?: string;
  /** The drawn nodes its arrows join, for a junction no controller combines. */
  joins?: readonly string[];
}

/** What a junction node carries in `data.junction`. */
export interface JunctionMarks {
  onThread: boolean;
  /** The combined value's name, written beside the junction; none for shared readers. */
  label?: string;
}

/** The name a value goes by in the method: its first output item's name, in words. */
function valueName(graphspec: GraphSpec, digest: string): string | undefined {
  for (const node of graphspec.nodes) {
    const item = node.io?.outputs?.find((output) => output.digest === digest);
    if (item) return humanizeIdentifier(item.name);
  }
  return undefined;
}

function junctionNode(id: string, marks: JunctionMarks): GraphNode {
  return {
    id,
    type: NODE_TYPE_EXPERIMENTAL_JUNCTION,
    data: {
      isPipe: false,
      isStuff: false,
      labelText: "",
      layoutSize: { ...JUNCTION_SIZE },
      junction: marks,
    },
    position: { x: 0, y: 0 },
    selectable: false,
    draggable: false,
  };
}

export function junctionId(digest: string): string {
  return `junction:${digest}`;
}

/**
 * Route the arrows of each combined value through a junction, where at least
 * two drawn steps send their parts to at least two of the same readers. An
 * arrow that carries anything else, or bears a label, is left as it is.
 */
export function bundleCombinedValues(args: {
  graphspec: GraphSpec;
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Whether a drawn node is on the subject's thread. */
  onThread: (id: string) => boolean;
}): { nodes: GraphNode[]; edges: GraphEdge[]; junctions: ExperimentalJunction[] } {
  const combines = new Map<string, { controller: string; parts: Set<string> }>();
  for (const edge of args.graphspec.edges) {
    if (edge.kind !== "parallel_combine") continue;
    const whole = edge.target_stuff_digest;
    const part = edge.source_stuff_digest;
    if (!whole || !part) continue;
    const entry = combines.get(whole) ?? { controller: edge.target, parts: new Set<string>() };
    entry.parts.add(part);
    combines.set(whole, entry);
  }

  let edges = args.edges;
  const nodes = [...args.nodes];
  const junctions: ExperimentalJunction[] = [];
  for (const [whole, { controller, parts }] of combines) {
    const candidates = edges.filter(
      (edge) =>
        edge.label === undefined &&
        (edge.carries?.length ?? 0) > 0 &&
        // The projection names either the parts or the combined value itself.
        (edge.carries ?? []).every((digest) => digest === whole || parts.has(digest)),
    );
    const targetsBySource = new Map<string, Set<string>>();
    for (const edge of candidates) {
      const targets = targetsBySource.get(edge.source) ?? new Set<string>();
      targets.add(edge.target);
      targetsBySource.set(edge.source, targets);
    }
    if (targetsBySource.size < 2) continue;
    const [first, ...rest] = [...targetsBySource.values()];
    const common = [...first].filter((target) => rest.every((targets) => targets.has(target)));
    if (common.length < 2) continue;

    const id = junctionId(whole);
    const sources = [...targetsBySource.keys()];
    const replaced = candidates.filter((edge) => common.includes(edge.target));
    const replacedIds = new Set(replaced.map((edge) => edge.id));
    const into = sources.map((source): GraphEdge => {
      const own = replaced.filter((edge) => edge.source === source);
      const carries = [...new Set(own.flatMap((edge) => edge.carries ?? []))];
      const edge: GraphEdge = { ...own[0], id: `${source}->${id}`, target: id, carries };
      // An arrow into a junction has no head: it flows on.
      delete edge.markerEnd;
      delete edge.route;
      return edge;
    });
    const out = common.map((target): GraphEdge => {
      const sample = replaced.find((edge) => edge.target === target) as GraphEdge;
      const edge: GraphEdge = { ...sample, id: `${id}->${target}`, source: id, carries: [whole] };
      delete edge.route;
      return edge;
    });
    edges = [...edges.filter((edge) => !replacedIds.has(edge.id)), ...into, ...out];
    const label = valueName(args.graphspec, whole);
    nodes.push(
      junctionNode(id, { onThread: sources.some(args.onThread), ...(label ? { label } : {}) }),
    );
    junctions.push({ id, combinedBy: controller });
  }
  return { nodes, edges, junctions };
}

/**
 * Route the arrows of drawn nodes that feed exactly the same readers, at least
 * two nodes and at least two readers, through a junction: the values travel
 * together, so they are drawn together, and the layout no longer crosses each
 * source's arrows with the others'. A labelled arrow, an arrow of a decision,
 * and an arrow into or out of a junction are left as they are, and so is a
 * node that also feeds any other reader, since its arrows do not all travel
 * with the rest.
 */
export function bundleSharedReaders(args: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  onThread: (id: string) => boolean;
}): { nodes: GraphNode[]; edges: GraphEdge[]; junctions: ExperimentalJunction[] } {
  const isJunction = (id: string) => id.startsWith("junction:");
  const plain = (edge: GraphEdge) =>
    edge.label === undefined &&
    (edge.outcomes?.length ?? 0) === 0 &&
    !isJunction(edge.source) &&
    !isJunction(edge.target);
  const targetsBySource = new Map<string, Set<string>>();
  const tainted = new Set<string>();
  for (const edge of args.edges) {
    if (!plain(edge)) {
      tainted.add(edge.source);
      continue;
    }
    const targets = targetsBySource.get(edge.source) ?? new Set<string>();
    targets.add(edge.target);
    targetsBySource.set(edge.source, targets);
  }
  const groups = new Map<string, string[]>();
  for (const [source, targets] of targetsBySource) {
    if (tainted.has(source) || targets.size < 2) continue;
    const key = [...targets].sort().join("|");
    groups.set(key, [...(groups.get(key) ?? []), source]);
  }

  let edges = args.edges;
  const nodes = [...args.nodes];
  const junctions: ExperimentalJunction[] = [];
  for (const [key, sources] of groups) {
    if (sources.length < 2) continue;
    const targets = key.split("|");
    // A reader that reads one source's output also from another is not joined:
    // a target fed by a source of the group can only be read by the group.
    if (targets.some((target) => sources.includes(target))) continue;
    const id = `junction:shared:${key}`;
    const sourceSet = new Set(sources);
    const replaced = edges.filter((edge) => sourceSet.has(edge.source) && plain(edge));
    const replacedIds = new Set(replaced.map((edge) => edge.id));
    const into = sources.map((source): GraphEdge => {
      const own = replaced.filter((edge) => edge.source === source);
      const carries = [...new Set(own.flatMap((edge) => edge.carries ?? []))];
      const edge: GraphEdge = { ...own[0], id: `${source}->${id}`, target: id, carries };
      delete edge.markerEnd;
      delete edge.route;
      return edge;
    });
    const out = targets.map((target): GraphEdge => {
      const toTarget = replaced.filter((edge) => edge.target === target);
      // The thread's arrow leads, so the stream keeps the subject's colour.
      const sample = toTarget.find((edge) => args.onThread(edge.source)) ?? toTarget[0];
      const carries = [...new Set(toTarget.flatMap((edge) => edge.carries ?? []))];
      const edge: GraphEdge = { ...sample, id: `${id}->${target}`, source: id, carries };
      delete edge.route;
      return edge;
    });
    edges = [...edges.filter((edge) => !replacedIds.has(edge.id)), ...into, ...out];
    nodes.push(junctionNode(id, { onThread: sources.some(args.onThread) }));
    junctions.push({ id, joins: [...sources, ...targets] });
  }
  return { nodes, edges, junctions };
}
