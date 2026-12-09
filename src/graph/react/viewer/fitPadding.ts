// The padding every fit the viewer makes leaves around the drawing, with room
// for the toolbar it overlays. Pure, so it is tested without a browser; the
// viewer measures the toolbar and the flow and hands their boxes here.

import type { FitViewOptions } from "@xyflow/react";

import { TOOLBAR_POSITION, type ToolbarPosition } from "@graph/types";

/** The padding ReactFlow takes: a fraction of the view, pixels, or one of either per side. */
export type FitPadding = NonNullable<FitViewOptions["padding"]>;

/** The viewer's fit padding, a fraction of the view on every side, as ReactFlow reads a number. */
export const FIT_PADDING = 0.1;

/** The space kept between the toolbar and the drawing it is fitted beside, in pixels. */
export const TOOLBAR_FIT_GAP_PX = 8;

/** A box on screen, as `getBoundingClientRect` gives it. */
export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The side of the flow a toolbar covers, and how far into the flow it reaches from that side, in pixels. */
export interface ToolbarClearance {
  side: "top" | "bottom" | "left" | "right";
  px: number;
}

/**
 * The side of the flow a toolbar at this anchor covers: a horizontal bar its
 * top or bottom, whichever it is anchored to, the vertical bar of
 * `center-left` or `center-right` its side.
 */
export function toolbarCoveredSide(position: ToolbarPosition): ToolbarClearance["side"] {
  switch (position) {
    case TOOLBAR_POSITION.TOP_LEFT:
    case TOOLBAR_POSITION.TOP_CENTER:
    case TOOLBAR_POSITION.TOP_RIGHT:
      return "top";
    case TOOLBAR_POSITION.BOTTOM_LEFT:
    case TOOLBAR_POSITION.BOTTOM_CENTER:
    case TOOLBAR_POSITION.BOTTOM_RIGHT:
      return "bottom";
    case TOOLBAR_POSITION.CENTER_LEFT:
      return "left";
    case TOOLBAR_POSITION.CENTER_RIGHT:
      return "right";
  }
}

/**
 * How far the toolbar reaches into the flow from the side it covers, its
 * margin from the edge included, measured from the two boxes on screen; null
 * when it reaches nothing (a toolbar not laid out, or outside the flow).
 */
export function toolbarClearance(
  position: ToolbarPosition,
  toolbar: ScreenBox,
  flow: ScreenBox,
): ToolbarClearance | null {
  if (toolbar.right <= toolbar.left || toolbar.bottom <= toolbar.top) return null;
  const side = toolbarCoveredSide(position);
  const reach = {
    top: toolbar.bottom - flow.top,
    bottom: flow.bottom - toolbar.top,
    left: toolbar.right - flow.left,
    right: flow.right - toolbar.left,
  }[side];
  return reach > 0 ? { side, px: Math.ceil(reach) } : null;
}

/** The pixels ReactFlow reads a fractional padding as, on one side of a view this long. */
export function fractionPx(fraction: number, length: number): number {
  return Math.floor((length - length / (1 + fraction)) * 0.5);
}

/**
 * The padding of a fit: `base` on every side, a fraction of the view as
 * ReactFlow reads a number, and on the side the toolbar covers, the toolbar's
 * reach plus a gap, in pixels, or `base` there when the view is large enough
 * for `base` to clear the toolbar already. The drawing is so fitted into the
 * part of the canvas the toolbar leaves free. With no toolbar, `base` alone.
 */
export function fitPadding(
  clearance: ToolbarClearance | null,
  view: { width: number; height: number },
  base: number = FIT_PADDING,
): FitPadding {
  if (!clearance) return base;
  const length = clearance.side === "top" || clearance.side === "bottom" ? view.height : view.width;
  const px = Math.max(clearance.px + TOOLBAR_FIT_GAP_PX, fractionPx(base, length));
  return { top: base, right: base, bottom: base, left: base, [clearance.side]: `${px}px` };
}
