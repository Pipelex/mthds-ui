// ─── Bundling: a combined value's arrows meet before they part ───────────────
// Experimental flowchart branch only. When the branches of a parallel each
// send their part of one combined value to the same few readers, the drawing
// would cross every branch's arrow with every other's on the way. Instead, the
// arrows meet at a junction, one small node the layout places like any other,
// and leave it as one stream per reader. Pure and React-free.

import type { GraphEdge, GraphNode, GraphSpec } from "@graph/types";
import { NODE_TYPE_EXPERIMENTAL_JUNCTION } from "@graph/types";

/** The size of a junction, for the layout. */
export const JUNCTION_SIZE = { width: 14, height: 14 };

export interface ExperimentalJunction {
  /** The junction's node id. */
  id: string;
  /** The controller that combines the value, so the junction sits beside it. */
  combinedBy: string;
}

/** What a junction node carries in `data.junction`. */
export interface JunctionMarks {
  onThread: boolean;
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
    nodes.push({
      id,
      type: NODE_TYPE_EXPERIMENTAL_JUNCTION,
      data: {
        isPipe: false,
        isStuff: false,
        labelText: "",
        layoutSize: { ...JUNCTION_SIZE },
        junction: { onThread: sources.some(args.onThread) } satisfies JunctionMarks,
      },
      position: { x: 0, y: 0 },
      selectable: false,
      draggable: false,
    });
    junctions.push({ id, combinedBy: controller });
  }
  return { nodes, edges, junctions };
}
