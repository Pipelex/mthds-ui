// How a fold moves: the one duration and the one curve that both the steps'
// glide in `graph-core.css` and the view's own move follow, so the clicked
// group stays put on screen while it glides (docs/graph-styles.md, "What a fold
// does to the view"). No React, so the curve, the clock the view follows and
// the node order a glide needs are tested on their own.

/** How long a fold's glide and the view's move take. */
export const FOLD_MOTION_MS = 400;

/**
 * How long the fold's classes stay on: the glide (`FOLD_MOTION_MS`), the new
 * steps' fade (1.25 times it) and the arrows' fade (1.5 times it) all end by then.
 */
export const FOLD_MOTION_LIFETIME_MS = FOLD_MOTION_MS * 1.5;

/** The glide's curve as CSS `cubic-bezier` control points: CSS's own `ease`. */
export const FOLD_MOTION_CURVE = [0.25, 0.1, 0.25, 1] as const;

/** The curve as the stylesheet reads it, through `--graph-fold-motion-ease`. */
export const FOLD_MOTION_CSS_EASE = `cubic-bezier(${FOLD_MOTION_CURVE.join(", ")})`;

/**
 * A CSS `cubic-bezier(x1, y1, x2, y2)` timing function as a function of time,
 * for ReactFlow's `ease`: the curve runs from (0, 0) to (1, 1), so the time
 * `t` is the curve's x, solved by Newton's method with a bisection fallback,
 * and the progress is its y.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const curveX = (s: number) => ((ax * s + bx) * s + cx) * s;
  const curveY = (s: number) => ((ay * s + by) * s + cy) * s;
  const slopeX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  const solve = (x: number): number => {
    let s = x;
    for (let i = 0; i < 8; i += 1) {
      const error = curveX(s) - x;
      if (Math.abs(error) < 1e-7) return s;
      const slope = slopeX(s);
      if (Math.abs(slope) < 1e-6) break;
      s -= error / slope;
    }
    let low = 0;
    let high = 1;
    s = x;
    for (let i = 0; i < 40 && high - low > 1e-7; i += 1) {
      if (curveX(s) < x) low = s;
      else high = s;
      s = (low + high) / 2;
    }
    return s;
  };
  return (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : curveY(solve(t)));
}

/** The glide's curve as a function of time, for the view's move. */
export const foldMotionEase = cubicBezier(...FOLD_MOTION_CURVE);

/**
 * The glide's curve on the steps' own clock, for the view's move: the progress
 * `foldMotionEase` gives after the time `elapsed()` reads, the time a step's
 * CSS transition has played, over `durationMs`. d3, which moves ReactFlow's
 * view, counts its time from the call, while the browser starts the steps'
 * transitions a frame or two later and on its own clock; following a step's
 * transition keeps the view in step with the steps. d3's own time `t` still
 * ends the move (at 1), and stands in while no transition can be read.
 */
export function foldMotionEaseFollowing(
  elapsed: () => number | null,
  durationMs: number = FOLD_MOTION_MS,
): (t: number) => number {
  return (t: number) => {
    if (t >= 1) return 1;
    const played = elapsed();
    if (played === null) return foldMotionEase(t);
    return foldMotionEase(Math.min(1, Math.max(0, played / durationMs)));
  };
}

/**
 * A rebuild's nodes in the order ReactFlow already draws them: the nodes it
 * keeps in their previous order, then the new ones in theirs, each parent still
 * ahead of its children, as ReactFlow requires.
 *
 * React draws ReactFlow's nodes as a keyed list, so a node whose place in the
 * list changes is taken out of the page and put back, and an element put back
 * has no previous style to glide from: it jumps. A fold reorders the nodes
 * (a group's children are listed after it, a folded card among the steps), so
 * without this most steps would jump rather than glide.
 */
export function keepDrawnOrder<T extends { id: string; parentId?: string }>(
  previous: readonly { id: string }[],
  next: readonly T[],
): T[] {
  const drawnAt = new Map(previous.map((node, index) => [node.id, index]));
  const kept = next.filter((node) => drawnAt.has(node.id));
  kept.sort((a, b) => (drawnAt.get(a.id) ?? 0) - (drawnAt.get(b.id) ?? 0));
  const ordered = [...kept, ...next.filter((node) => !drawnAt.has(node.id))];
  // A node whose parent is listed later waits for it.
  const listed = new Set(next.map((node) => node.id));
  const placed = new Set<string>();
  const waiting = new Map<string, T[]>();
  const result: T[] = [];
  const place = (node: T) => {
    result.push(node);
    placed.add(node.id);
    const children = waiting.get(node.id);
    if (!children) return;
    waiting.delete(node.id);
    for (const child of children) place(child);
  };
  for (const node of ordered) {
    const parent = node.parentId;
    if (parent !== undefined && listed.has(parent) && !placed.has(parent)) {
      waiting.set(parent, [...(waiting.get(parent) ?? []), node]);
    } else place(node);
  }
  // Only a malformed parent chain (a cycle) leaves any waiting.
  for (const children of waiting.values()) result.push(...children);
  return result;
}
