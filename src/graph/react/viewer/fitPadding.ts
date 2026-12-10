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

/** How many screen pixels one layout pixel of the flow takes, on each axis. */
export interface ScreenScale {
  x: number;
  y: number;
}

/** A size in pixels. */
export interface BoxSize {
  width: number;
  height: number;
}

/**
 * How many screen pixels one layout pixel of the flow takes, on each axis: its
 * box on screen (`getBoundingClientRect`) over its layout size (`offsetWidth`
 * and `offsetHeight`), which differ when the host scales the viewer with a CSS
 * `transform`, on one axis alone (`scaleY(0.5)`) as well as on both.
 * ReactFlow fits in layout pixels, so a size measured on screen is divided by
 * the scale of its own axis first. 1 on an axis not laid out.
 */
export function screenScale(screen: BoxSize, layout: BoxSize): ScreenScale {
  const axis = (onScreen: number, laidOut: number): number =>
    laidOut > 0 && onScreen > 0 ? onScreen / laidOut : 1;
  return { x: axis(screen.width, layout.width), y: axis(screen.height, layout.height) };
}

/**
 * How far the toolbar reaches into the flow from the side it covers, its
 * margin from the edge included, measured from the two boxes on screen and
 * returned in the flow's layout pixels: a top or bottom bar's reach divided by
 * the vertical scale, a side bar's by the horizontal one (`screenScale`). Null
 * when there is no room to make for it: a toolbar not laid out, one that lies
 * wholly outside the flow (a detail panel can push a right-side bar off a
 * narrow canvas), or one reaching across the whole flow on that axis, which no
 * padding could clear.
 */
export function toolbarClearance(
  position: ToolbarPosition,
  toolbar: ScreenBox,
  flow: ScreenBox,
  scale: ScreenScale = { x: 1, y: 1 },
): ToolbarClearance | null {
  if (toolbar.right <= toolbar.left || toolbar.bottom <= toolbar.top) return null;
  const intersects =
    toolbar.left < flow.right &&
    toolbar.right > flow.left &&
    toolbar.top < flow.bottom &&
    toolbar.bottom > flow.top;
  if (!intersects) return null;
  const side = toolbarCoveredSide(position);
  const reach = {
    top: toolbar.bottom - flow.top,
    bottom: flow.bottom - toolbar.top,
    left: toolbar.right - flow.left,
    right: flow.right - toolbar.left,
  }[side];
  const vertical = side === "top" || side === "bottom";
  const length = vertical ? flow.bottom - flow.top : flow.right - flow.left;
  if (reach <= 0 || reach >= length) return null;
  const axisScale = vertical ? scale.y : scale.x;
  return { side, px: Math.ceil(reach / (axisScale > 0 ? axisScale : 1)) };
}

/** The pixels ReactFlow reads a fractional padding as, on one side of a view this long. */
export function fractionPx(fraction: number, length: number): number {
  return Math.floor((length - length / (1 + fraction)) * 0.5);
}

/**
 * What a fit is made over, so the toolbar's padding can be held to what it
 * leaves room for: the size of the drawing being fitted, in the chart's
 * coordinates, and the least zoom the fit may take.
 */
export interface FitFloor {
  bounds: { width: number; height: number };
  minZoom: number;
}

/**
 * The padding of a fit: `base` on every side, a fraction of the view as
 * ReactFlow reads a number, and on the side the toolbar covers, the toolbar's
 * reach plus a gap, in pixels, or `base` there when the view is large enough
 * for `base` to clear the toolbar already. The drawing is so fitted into the
 * part of the canvas the toolbar leaves free. With no toolbar, `base` alone.
 *
 * A drawing too long for the view even at the least zoom is drawn at that zoom,
 * centred, and ReactFlow then shifts it away from a side whose padding it does
 * not leave, past the opposite edge. So when `floor` says what is fitted, the
 * toolbar's side takes no more than the room the drawing leaves at the least
 * zoom beside the opposite side's `base`, and never less than `base`: the
 * toolbar's room is given up before any of the drawing is pushed out.
 */
export function fitPadding(
  clearance: ToolbarClearance | null,
  view: { width: number; height: number },
  base: number = FIT_PADDING,
  floor?: FitFloor,
): FitPadding {
  if (!clearance) return base;
  const vertical = clearance.side === "top" || clearance.side === "bottom";
  const length = vertical ? view.height : view.width;
  const basePx = fractionPx(base, length);
  let px = Math.max(clearance.px + TOOLBAR_FIT_GAP_PX, basePx);
  if (floor) {
    const drawn = (vertical ? floor.bounds.height : floor.bounds.width) * floor.minZoom;
    px = Math.max(basePx, Math.min(px, Math.floor(length - drawn - basePx)));
  }
  return { top: base, right: base, bottom: base, left: base, [clearance.side]: `${px}px` };
}
