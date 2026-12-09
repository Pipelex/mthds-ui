import { getViewportForBounds } from "@xyflow/react";
import { describe, expect, it } from "vitest";

import { TOOLBAR_POSITION, type ToolbarPosition } from "@graph/types";
import {
  FIT_PADDING,
  TOOLBAR_FIT_GAP_PX,
  fitPadding,
  fractionPx,
  toolbarClearance,
  toolbarCoveredSide,
} from "../fitPadding";

/**
 * Every fit the viewer makes leaves room for the toolbar it overlays: the
 * padding on the toolbar's side is the toolbar's reach into the flow plus a
 * gap. Checked here through ReactFlow's own fit arithmetic, on the canvases
 * where the toolbar was seen covering the drawing: a page's, a phone's and an
 * inline explorer about 300 pixels tall.
 */

const FLOW = { left: 0, top: 0, right: 1280, bottom: 900 };
/** A one-row toolbar at the top right, 15 pixels from the edges, as ReactFlow's panel sits. */
const TOP_RIGHT_BAR = { left: 1000, top: 15, right: 1265, bottom: 51 };

describe("toolbarCoveredSide", () => {
  it.each([
    [TOOLBAR_POSITION.TOP_LEFT, "top"],
    [TOOLBAR_POSITION.TOP_CENTER, "top"],
    [TOOLBAR_POSITION.TOP_RIGHT, "top"],
    [TOOLBAR_POSITION.BOTTOM_LEFT, "bottom"],
    [TOOLBAR_POSITION.BOTTOM_CENTER, "bottom"],
    [TOOLBAR_POSITION.BOTTOM_RIGHT, "bottom"],
    [TOOLBAR_POSITION.CENTER_LEFT, "left"],
    [TOOLBAR_POSITION.CENTER_RIGHT, "right"],
  ] as [ToolbarPosition, string][])("%s covers the %s", (position, side) => {
    expect(toolbarCoveredSide(position)).toBe(side);
  });
});

describe("toolbarClearance", () => {
  it("measures a top bar from the flow's top edge, its margin included", () => {
    expect(toolbarClearance(TOOLBAR_POSITION.TOP_RIGHT, TOP_RIGHT_BAR, FLOW)).toEqual({
      side: "top",
      px: 51,
    });
  });

  it("measures a bottom bar and a side bar from their own edges", () => {
    expect(
      toolbarClearance(
        TOOLBAR_POSITION.BOTTOM_CENTER,
        { left: 500, top: 849, right: 780, bottom: 885 },
        FLOW,
      ),
    ).toEqual({ side: "bottom", px: 51 });
    expect(
      toolbarClearance(
        TOOLBAR_POSITION.CENTER_LEFT,
        { left: 15, top: 300, right: 51, bottom: 600 },
        FLOW,
      ),
    ).toEqual({ side: "left", px: 51 });
    expect(
      toolbarClearance(
        TOOLBAR_POSITION.CENTER_RIGHT,
        { left: 1229, top: 300, right: 1265, bottom: 600 },
        FLOW,
      ),
    ).toEqual({ side: "right", px: 51 });
  });

  it("measures a flow that does not start at the page's corner", () => {
    const flow = { left: 200, top: 120, right: 575, bottom: 420 };
    const bar = { left: 300, top: 135, right: 560, bottom: 207 };
    expect(toolbarClearance(TOOLBAR_POSITION.TOP_RIGHT, bar, flow)).toEqual({
      side: "top",
      px: 87,
    });
  });

  it("is null for a toolbar not laid out", () => {
    expect(
      toolbarClearance(TOOLBAR_POSITION.TOP_RIGHT, { left: 0, top: 0, right: 0, bottom: 0 }, FLOW),
    ).toBeNull();
  });
});

describe("fitPadding", () => {
  it("is the base fraction alone with no toolbar", () => {
    expect(fitPadding(null, { width: 1280, height: 900 })).toBe(FIT_PADDING);
  });

  it("gives the toolbar's side its reach and a gap, in pixels, the other sides the base", () => {
    expect(fitPadding({ side: "top", px: 87 }, { width: 375, height: 300 })).toEqual({
      top: `${87 + TOOLBAR_FIT_GAP_PX}px`,
      right: FIT_PADDING,
      bottom: FIT_PADDING,
      left: FIT_PADDING,
    });
    expect(fitPadding({ side: "left", px: 51 }, { width: 375, height: 300 }, 0.4)).toMatchObject({
      left: `${51 + TOOLBAR_FIT_GAP_PX}px`,
      top: 0.4,
    });
  });

  it("keeps the base on the toolbar's side when the base alone clears it", () => {
    const view = { width: 4000, height: 3000 };
    expect(fitPadding({ side: "top", px: 51 }, view)).toMatchObject({
      top: `${fractionPx(FIT_PADDING, view.height)}px`,
    });
  });

  // A tall method: fitted by its height, its top edge is where the toolbar is.
  const drawing = { x: 0, y: 0, width: 600, height: 1800 };

  it.each([
    ["a page at 1280 by 900", { width: 1280, height: 900 }, 51],
    ["a phone at 375 wide, the toolbar on two rows", { width: 375, height: 640 }, 87],
    ["an inline explorer about 300 tall", { width: 900, height: 300 }, 51],
  ])("on %s, the fitted drawing starts below the toolbar", (_name, view, reach) => {
    const before = getViewportForBounds(drawing, view.width, view.height, 0.05, 2, FIT_PADDING);
    expect(before.y).toBeLessThan(reach);
    const padding = fitPadding({ side: "top", px: reach }, view);
    const after = getViewportForBounds(drawing, view.width, view.height, 0.05, 2, padding);
    expect(after.y + drawing.y * after.zoom).toBeGreaterThanOrEqual(reach + TOOLBAR_FIT_GAP_PX - 1);
    // and still ends inside the view.
    expect(after.y + (drawing.y + drawing.height) * after.zoom).toBeLessThanOrEqual(view.height);
  });
});
