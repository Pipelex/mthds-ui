// ─── The experimental style's flowing arrows ────────────────────────────────
// Experimental flowchart branch only. The layout routes every arrow as an
// orthogonal polyline around the nodes in its way; drawn as it is, a fan of
// branches reads as a bus of right angles and hides the flow. This turns each
// sideways jog of a route into an S-curve that leaves and arrives along the
// flow, so a fan opens like a delta and a merge closes like one. Pure and
// React-free: the experimental edge component calls it with the fitted route.

import type { GraphPoint } from "@graph/types";

/** The axis the method flows along: down the page (`y`) or across it (`x`). */
export type FlowAxis = "x" | "y";

/**
 * How far along the flow an S-curve may reach on each side of its jog. The
 * layout keeps every horizontal run of a route this far from the nodes of the
 * layers around it (`elk.layered.spacing.edgeNodeBetweenLayers`), so a curve
 * kept within this band never crosses a node.
 */
export const FLOW_CURVE_REACH_PX = 30;

const EPSILON = 0.5;

/** The route's corners: its points with repeats and straight-through points removed. */
function corners(points: readonly GraphPoint[]): GraphPoint[] {
  const out: GraphPoint[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - point.x) < EPSILON && Math.abs(last.y - point.y) < EPSILON)
      continue;
    out.push(point);
    if (out.length >= 3) {
      const [a, b, c] = out.slice(-3);
      const straight =
        (Math.abs(a.x - b.x) < EPSILON && Math.abs(b.x - c.x) < EPSILON) ||
        (Math.abs(a.y - b.y) < EPSILON && Math.abs(b.y - c.y) < EPSILON);
      if (straight) out.splice(out.length - 2, 1);
    }
  }
  return out;
}

function along(axis: FlowAxis, p: GraphPoint): number {
  return axis === "y" ? p.y : p.x;
}

function across(axis: FlowAxis, p: GraphPoint): number {
  return axis === "y" ? p.x : p.y;
}

function point(axis: FlowAxis, flow: number, side: number): GraphPoint {
  return axis === "y" ? { x: side, y: flow } : { x: flow, y: side };
}

/** Whether a segment runs along the flow (it may still be a single point). */
function runsAlong(axis: FlowAxis, a: GraphPoint, b: GraphPoint): boolean {
  return Math.abs(across(axis, a) - across(axis, b)) < EPSILON;
}

/**
 * An SVG path through an orthogonal route, each sideways jog drawn as an
 * S-curve. A jog's curve reaches back along the run before it and on along
 * the run after it, by at most `reach`, and by at most half a run that a
 * neighbouring jog shares, so two curves never overlap. Null when the route is
 * not orthogonal or does not start and end along the flow, for the caller to
 * draw it another way.
 */
export function flowingRoutePath(
  points: readonly GraphPoint[],
  axis: FlowAxis,
  reach: number = FLOW_CURVE_REACH_PX,
): string | null {
  const route = corners(points);
  if (route.length < 2) return null;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    const orthogonal = Math.abs(a.x - b.x) < EPSILON || Math.abs(a.y - b.y) < EPSILON;
    if (!orthogonal) return null;
  }
  const last = route.length - 1;
  if (!runsAlong(axis, route[0], route[1]) || !runsAlong(axis, route[last - 1], route[last])) {
    return null;
  }

  const parts = [`M ${route[0].x},${route[0].y}`];
  // Segments alternate: along, across, along, ... so the jogs are the odd ones.
  for (let j = 1; j < last; j += 2) {
    const before = route[j - 1];
    const start = route[j];
    const end = route[j + 1];
    const after = route[j + 2];
    const runBefore = Math.abs(along(axis, start) - along(axis, before));
    const runAfter = Math.abs(along(axis, after) - along(axis, end));
    // The first and last runs belong to this jog alone; an inner run is shared.
    const roomBefore = j === 1 ? runBefore : runBefore / 2;
    const roomAfter = j + 2 === last ? runAfter : runAfter / 2;
    const sign = Math.sign(along(axis, after) - along(axis, end)) || 1;
    const backSign = Math.sign(along(axis, start) - along(axis, before)) || sign;
    const from = point(
      axis,
      along(axis, start) - backSign * Math.min(reach, roomBefore),
      across(axis, start),
    );
    const to = point(axis, along(axis, end) + sign * Math.min(reach, roomAfter), across(axis, end));
    const middle = (along(axis, from) + along(axis, to)) / 2;
    const c1 = point(axis, middle, across(axis, from));
    const c2 = point(axis, middle, across(axis, to));
    parts.push(`L ${from.x},${from.y}`, `C ${c1.x},${c1.y} ${c2.x},${c2.y} ${to.x},${to.y}`);
  }
  parts.push(`L ${route[last].x},${route[last].y}`);
  return parts.join(" ");
}
