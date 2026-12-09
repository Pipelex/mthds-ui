// Where the view goes when the reader folds or opens one group.
// No React and no ReactFlow instance, so the rule is tested on its own; the fit
// is ReactFlow's own pure `getViewportForBounds`.
//
// The view does not re-frame the whole chart, and it keeps its zoom. The group
// the reader clicked keeps its place on screen: the middle of the edge the
// group grows from, which is its top edge in a top-to-bottom chart, its left
// edge in a left-to-right one, and the opposite edges in the two reversed
// directions. Two guardrails follow: when the group, once redrawn, would spill
// past an edge of the view, the view pans just enough to bring it back; when it
// is larger than the view at the current zoom, the view zooms out to fit it,
// never in. "The view" is the part of the canvas the reader sees, so a caller
// with a detail panel over the canvas's right side passes the width it leaves.
// See docs/graph-styles.md, "What a fold does to the view".

import { getViewportForBounds } from "@xyflow/react";

import type { GraphDirection } from "@graph/types";
import { NODE_TYPE_SIMPLE_BAND } from "@graph/types";

/** A box in the chart's coordinates. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The flow's viewport: the chart's origin on screen, and the zoom. */
export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

/**
 * The nodes a re-framing fit reads the drawing's box from: every node, less
 * the simple style's stage bands while the reader has them hidden. A hidden
 * band is still in the viewer's nodes, filtered out only when drawn, and it
 * reaches past the steps on every side, so the view would frame empty room.
 */
export function framedNodes<T extends { type?: string }>(
  nodes: readonly T[],
  showStageBands: boolean,
): readonly T[] {
  return showStageBands ? nodes : nodes.filter((node) => node.type !== NODE_TYPE_SIMPLE_BAND);
}

/** The room kept between the group and the view's edges, in screen pixels. */
export const FOLD_VIEW_MARGIN_PX = 32;

/** The viewer's zoom floor, ReactFlow's `minZoom` on the interactive canvas. */
export const FOLD_VIEW_MIN_ZOOM = 0.1;

/**
 * Either a pan at the same zoom, or a fit onto the group's box at a zoom no
 * closer than before; both are the viewport to move to.
 */
export type FoldViewMove = { kind: "pan" | "fit"; viewport: Viewport };

/** The point of a box that stays put: the middle of the edge the group grows from. */
export function foldAnchorPoint(box: Box, direction: GraphDirection): { x: number; y: number } {
  switch (direction) {
    case "TB":
      return { x: box.x + box.width / 2, y: box.y };
    case "BT":
      return { x: box.x + box.width / 2, y: box.y + box.height };
    case "LR":
      return { x: box.x, y: box.y + box.height / 2 };
    case "RL":
      return { x: box.x + box.width, y: box.y + box.height / 2 };
  }
}

/**
 * The view after one group was folded or opened: `before` and `after` are the
 * group's box in the chart's coordinates, `viewport` the view as it stands when
 * the new layout is drawn, `view` the size of the part of the canvas the reader
 * sees, from the canvas's top left corner.
 *
 * A view no wider or taller than its two margins (a detail panel covering a
 * narrow canvas, say) leaves the guardrails nothing to fit into, so the view
 * keeps the anchor alone: the zoom stays and nothing is centred on an empty view.
 */
export function foldViewport(args: {
  before: Box;
  after: Box;
  viewport: Viewport;
  view: { width: number; height: number };
  direction: GraphDirection;
}): FoldViewMove {
  const { before, after, viewport, view, direction } = args;
  const margin = FOLD_VIEW_MARGIN_PX;
  const { zoom } = viewport;
  // Keep the anchor where it was on screen.
  const was = foldAnchorPoint(before, direction);
  const now = foldAnchorPoint(after, direction);
  let x = viewport.x + (was.x - now.x) * zoom;
  let y = viewport.y + (was.y - now.y) * zoom;
  const roomX = view.width - 2 * margin;
  const roomY = view.height - 2 * margin;
  if (roomX <= 0 || roomY <= 0) return { kind: "pan", viewport: { x, y, zoom } };
  // Too large to show whole at this zoom: zoom out onto the group, centred in
  // the view with the margin around it, and never closer than before.
  if (after.width * zoom > roomX || after.height * zoom > roomY) {
    const minZoom = Math.min(FOLD_VIEW_MIN_ZOOM, zoom);
    return {
      kind: "fit",
      viewport: getViewportForBounds(after, view.width, view.height, minZoom, zoom, `${margin}px`),
    };
  }
  // Then bring the group back inside the view, by as little as it takes.
  const left = after.x * zoom + x;
  const right = (after.x + after.width) * zoom + x;
  const top = after.y * zoom + y;
  const bottom = (after.y + after.height) * zoom + y;
  if (left < margin) x += margin - left;
  else if (right > view.width - margin) x -= right - (view.width - margin);
  if (top < margin) y += margin - top;
  else if (bottom > view.height - margin) y -= bottom - (view.height - margin);
  return { kind: "pan", viewport: { x, y, zoom } };
}
