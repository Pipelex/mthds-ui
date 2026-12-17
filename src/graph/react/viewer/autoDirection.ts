// The Automatic direction and the Direction button's three states, pure, so the
// choice is tested without a browser. The viewer lays the graph out both ways,
// measures each drawing and its canvas, and hands the two fitted zooms here.
// See docs/graph-toolbar.md, "Direction".

import { getViewportForBounds } from "@xyflow/react";

import {
  GRAPH_DIRECTION,
  GRAPH_DIRECTION_AUTO,
  type GraphDirection,
  type GraphDirectionChoice,
} from "@graph/types";
import type { FitPadding } from "./fitPadding";

/**
 * How much larger, as a fraction, the top-down fit must draw the nodes for the
 * Automatic direction to take it: two fits closer than this are a tie, and a
 * tie keeps left to right. It keeps rounding in the measures from deciding.
 */
export const AUTO_DIRECTION_TIE_TOLERANCE = 0.01;

/** The direction Automatic falls back on: a tie, or a canvas it cannot measure. */
export const AUTO_DIRECTION_FALLBACK: GraphDirection = GRAPH_DIRECTION.LR;

/** A drawing's box, in the chart's coordinates. */
export interface DrawingBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The zoom a fit of `bounds` into a canvas of `width` by `height` reaches, as
 * ReactFlow's own fit computes it, held between the canvas's zoom floor and
 * ceiling. Null when there is nothing to measure: an empty drawing, or a
 * canvas with no size (one drawn out of sight).
 */
export function fittedZoom(
  bounds: DrawingBounds | null,
  canvas: { width: number; height: number },
  padding: FitPadding,
  minZoom: number,
  maxZoom: number,
): number | null {
  if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;
  if (canvas.width <= 0 || canvas.height <= 0) return null;
  return getViewportForBounds(bounds, canvas.width, canvas.height, minZoom, maxZoom, padding).zoom;
}

/**
 * The direction Automatic keeps, from the zoom each direction's fit reaches:
 * top to bottom when it draws the nodes larger by more than the tolerance,
 * left to right otherwise, and left to right when either could not be measured.
 */
export function chooseAutoDirection(
  leftRightZoom: number | null,
  topDownZoom: number | null,
): GraphDirection {
  if (leftRightZoom === null || topDownZoom === null) return AUTO_DIRECTION_FALLBACK;
  return topDownZoom > leftRightZoom * (1 + AUTO_DIRECTION_TIE_TOLERANCE)
    ? GRAPH_DIRECTION.TB
    : GRAPH_DIRECTION.LR;
}

/**
 * The state the Direction button moves to from `current`: Automatic, then
 * Top-down, then Left-right, then Automatic again. A host's bottom-up or
 * right-to-left start moves on as its top-down or left-to-right twin would.
 */
export function nextDirectionChoice(current: GraphDirectionChoice): GraphDirectionChoice {
  switch (current) {
    case GRAPH_DIRECTION_AUTO:
      return GRAPH_DIRECTION.TB;
    case GRAPH_DIRECTION.TB:
    case GRAPH_DIRECTION.BT:
      return GRAPH_DIRECTION.LR;
    case GRAPH_DIRECTION.LR:
    case GRAPH_DIRECTION.RL:
      return GRAPH_DIRECTION_AUTO;
    default: {
      const _exhaustive: never = current;
      return _exhaustive;
    }
  }
}

/**
 * The direction a choice draws in before anything is measured: the choice
 * itself, or for Automatic the fallback, which a still drawing keeps (it has
 * no canvas height to compare the two fits in).
 */
export function provisionalDirection(choice: GraphDirectionChoice): GraphDirection {
  return choice === GRAPH_DIRECTION_AUTO ? AUTO_DIRECTION_FALLBACK : choice;
}
