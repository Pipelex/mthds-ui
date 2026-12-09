// Where the view goes when the reader folds or opens one group.
// Pure: no React, no ReactFlow instance, so the rule is tested on its own.
//
// The view does not re-frame the whole chart, and it keeps its zoom. The group
// the reader clicked keeps its place on screen: the middle of the edge the
// group grows from, which is its top edge in a top-to-bottom chart, its left
// edge in a left-to-right one, and the opposite edges in the two reversed
// directions. Two guardrails follow: when the group, once redrawn, would spill
// past an edge of the view, the view pans just enough to bring it back; when it
// is larger than the view at the current zoom, the view zooms out to fit it.
// See docs/graph-styles.md, "What a fold does to the view".

import type { GraphDirection } from "@graph/types";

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

/** The room kept between the group and the view's edges, in screen pixels. */
export const FOLD_VIEW_MARGIN_PX = 32;

/** Either a pan at the same zoom, or a fit onto the group's box. */
export type FoldViewMove = { kind: "pan"; viewport: Viewport } | { kind: "fit"; box: Box };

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
 * group's box in the chart's coordinates, `viewport` the view before the fold,
 * `view` the size of the view on screen.
 */
export function foldViewport(args: {
  before: Box;
  after: Box;
  viewport: Viewport;
  view: { width: number; height: number };
  direction: GraphDirection;
  margin?: number;
}): FoldViewMove {
  const { before, after, viewport, view, direction } = args;
  const margin = args.margin ?? FOLD_VIEW_MARGIN_PX;
  const { zoom } = viewport;
  // Too large to show whole at this zoom: zoom out onto the group.
  if (
    after.width * zoom > view.width - 2 * margin ||
    after.height * zoom > view.height - 2 * margin
  ) {
    return { kind: "fit", box: after };
  }
  // Keep the anchor where it was on screen.
  const was = foldAnchorPoint(before, direction);
  const now = foldAnchorPoint(after, direction);
  let x = viewport.x + (was.x - now.x) * zoom;
  let y = viewport.y + (was.y - now.y) * zoom;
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
