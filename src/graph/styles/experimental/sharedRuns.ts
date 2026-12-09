// ─── Separating arrows that would share a line ──────────────────────────────
// Experimental flowchart branch only. The layout can route two unrelated
// arrows down the same line for a stretch: in the NDA redline, the arrow from
// "Counterparty" to "Put the cover note together" ran on top of the one from
// "Put the brief together" to "Decide whether to sign", so the two read as one
// branch that splits, and the drawing claimed a flow the method does not have.
// Arrows that share a source or a target may meet on purpose (a fan, a merge,
// a junction); any other two never share a line. This pass finds each run two
// such arrows share and moves one of them aside, keeping the route orthogonal.
// Pure and React-free.

import type { GraphEdge, GraphNode, GraphPoint } from "@graph/types";
import type { FlowAxis } from "./flowPath";

/** How far apart two arrows are drawn once separated. */
export const SHARED_RUN_GAP_PX = 16;

/** Below this, two parallel runs are one line. */
const SAME_LINE_PX = 2;
/** A shared stretch shorter than this is a crossing, not a run. */
const MIN_SHARED_PX = 6;
/** How close to a node a moved run may pass. */
const NODE_CLEARANCE_PX = 6;
/** Enough passes for every overlap a layout produces; each pass moves at least one run. */
const MAX_PASSES = 8;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function along(axis: FlowAxis, p: GraphPoint): number {
  return axis === "y" ? p.y : p.x;
}

function across(axis: FlowAxis, p: GraphPoint): number {
  return axis === "y" ? p.x : p.y;
}

function withAcross(axis: FlowAxis, p: GraphPoint, value: number): GraphPoint {
  return axis === "y" ? { x: value, y: p.y } : { x: p.x, y: value };
}

/** A run of a route along the flow: the segment from `points[index]` to `points[index + 1]`. */
interface Run {
  edge: number;
  index: number;
  across: number;
  from: number;
  to: number;
}

function runsOf(axis: FlowAxis, edge: number, points: readonly GraphPoint[]): Run[] {
  const runs: Run[] = [];
  for (let index = 0; index + 1 < points.length; index += 1) {
    const a = points[index];
    const b = points[index + 1];
    if (Math.abs(across(axis, a) - across(axis, b)) > 0.5) continue;
    const [from, to] = [along(axis, a), along(axis, b)].sort((x, y) => x - y);
    if (to - from < MIN_SHARED_PX) continue;
    runs.push({ edge, index, across: across(axis, a), from, to });
  }
  return runs;
}

function sharedLength(a: Run, b: Run): number {
  if (Math.abs(a.across - b.across) > SAME_LINE_PX) return 0;
  return Math.min(a.to, b.to) - Math.max(a.from, b.from);
}

/** A run can move when it is neither the first nor the last segment, which end at the ports. */
function movable(run: Run, points: readonly GraphPoint[]): boolean {
  return run.index > 0 && run.index + 2 < points.length;
}

/** A node's box: the layout records the size it laid the node out at. */
function boxOf(node: GraphNode): Box | null {
  const { _estimatedWidth: width, _estimatedHeight: height } = node.data;
  if (typeof width !== "number" || typeof height !== "number") return null;
  return {
    left: node.position.x,
    top: node.position.y,
    right: node.position.x + width,
    bottom: node.position.y + height,
  };
}

function hitsNode(axis: FlowAxis, run: Run, value: number, boxes: readonly Box[]): boolean {
  return boxes.some((box) => {
    const [crossLow, crossHigh, alongLow, alongHigh] =
      axis === "y"
        ? [box.left, box.right, box.top, box.bottom]
        : [box.top, box.bottom, box.left, box.right];
    return (
      value > crossLow - NODE_CLEARANCE_PX &&
      value < crossHigh + NODE_CLEARANCE_PX &&
      run.to > alongLow &&
      run.from < alongHigh
    );
  });
}

/**
 * The edges with every run that two unrelated arrows shared moved aside by
 * `SHARED_RUN_GAP_PX`, towards the side the moved route comes from when that
 * side is clear of nodes and of other arrows. A run that cannot move (it ends
 * at a port on both arrows) stays where the layout put it.
 */
export function separateSharedRuns(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
  axis: FlowAxis,
): GraphEdge[] {
  const routes = edges.map((edge) => edge.route?.points.map((p) => ({ ...p })) ?? null);
  const boxes = nodes.map(boxOf).filter((box): box is Box => box !== null);
  const related = (i: number, j: number) =>
    edges[i].source === edges[j].source || edges[i].target === edges[j].target;
  const stuck = new Set<string>();
  let moved = false;

  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const runs = routes.flatMap((points, edge) => (points ? runsOf(axis, edge, points) : []));
    const clash = findClash(runs, related, routes, stuck);
    if (!clash) break;
    const { run } = clash;
    const points = routes[run.edge] as GraphPoint[];
    const before = across(axis, points[run.index - 1]);
    const after = across(axis, points[run.index + 2]);
    const lean = Math.sign(before + after - 2 * run.across) || -1;
    const others = runs.filter((other) => other.edge !== run.edge);
    const clear = (value: number) =>
      !hitsNode(axis, run, value, boxes) &&
      !others.some((other) => sharedLength({ ...run, across: value }, other) > 0);
    const target = [
      run.across + lean * SHARED_RUN_GAP_PX,
      run.across - lean * SHARED_RUN_GAP_PX,
    ].find(clear);
    if (target === undefined) {
      stuck.add(`${run.edge}:${run.index}`);
      continue;
    }
    points[run.index] = withAcross(axis, points[run.index], target);
    points[run.index + 1] = withAcross(axis, points[run.index + 1], target);
    moved = true;
  }

  if (!moved) return [...edges];
  return edges.map((edge, index) => {
    const points = routes[index];
    return points && edge.route ? { ...edge, route: { ...edge.route, points } } : edge;
  });
}

/** The first run two unrelated arrows share, as the run to move; none when the drawing is clean. */
function findClash(
  runs: readonly Run[],
  related: (i: number, j: number) => boolean,
  routes: readonly (GraphPoint[] | null)[],
  stuck: ReadonlySet<string>,
): { run: Run } | null {
  for (const [position, a] of runs.entries()) {
    for (const b of runs.slice(position + 1)) {
      if (a.edge === b.edge || related(a.edge, b.edge)) continue;
      if (sharedLength(a, b) < MIN_SHARED_PX) continue;
      const candidates = [b, a].filter(
        (run) =>
          movable(run, routes[run.edge] as GraphPoint[]) && !stuck.has(`${run.edge}:${run.index}`),
      );
      if (candidates.length > 0) return { run: candidates[0] };
    }
  }
  return null;
}
