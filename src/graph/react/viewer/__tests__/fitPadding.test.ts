import { getViewportForBounds } from "@xyflow/react";
import { describe, expect, it } from "vitest";

import { TOOLBAR_POSITION, type ToolbarPosition } from "@graph/types";
import {
  FIT_PADDING,
  TOOLBAR_FIT_GAP_PX,
  fitPadding,
  fractionPx,
  screenScale,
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

  it("is null for a toolbar wholly outside the flow", () => {
    // A detail panel pushed a right-side bar off a 360-pixel canvas.
    const flow = { left: 0, top: 0, right: 360, bottom: 640 };
    expect(
      toolbarClearance(
        TOOLBAR_POSITION.CENTER_RIGHT,
        { left: -79, top: 200, right: -35, bottom: 440 },
        flow,
      ),
    ).toBeNull();
    expect(
      toolbarClearance(
        TOOLBAR_POSITION.TOP_RIGHT,
        { left: 400, top: 15, right: 600, bottom: 51 },
        flow,
      ),
    ).toBeNull();
  });

  it("is null for a toolbar reaching across the whole flow on its axis", () => {
    const flow = { left: 0, top: 0, right: 360, bottom: 640 };
    // Partly off the left edge, so from the right edge it reaches past the left one.
    expect(
      toolbarClearance(
        TOOLBAR_POSITION.CENTER_RIGHT,
        { left: -20, top: 200, right: 24, bottom: 440 },
        flow,
      ),
    ).toBeNull();
    expect(
      toolbarClearance(
        TOOLBAR_POSITION.TOP_LEFT,
        { left: 15, top: 0, right: 300, bottom: 640 },
        flow,
      ),
    ).toBeNull();
  });

  it("measures a toolbar partly outside the flow up to the flow's edge", () => {
    const flow = { left: 0, top: 0, right: 360, bottom: 640 };
    expect(
      toolbarClearance(
        TOOLBAR_POSITION.CENTER_RIGHT,
        { left: 330, top: 200, right: 374, bottom: 440 },
        flow,
      ),
    ).toEqual({ side: "right", px: 30 });
  });

  it("returns the reach in layout pixels when the host scales the viewer", () => {
    // The viewer drawn at half size: 51 screen pixels are 102 layout ones.
    const flow = { left: 0, top: 0, right: 640, bottom: 450 };
    const bar = { left: 500, top: 7.5, right: 632.5, bottom: 51 };
    expect(toolbarClearance(TOOLBAR_POSITION.TOP_RIGHT, bar, flow, 0.5)).toEqual({
      side: "top",
      px: 102,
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

describe("screenScale", () => {
  it("is the flow's box on screen over its layout size", () => {
    expect(screenScale(640, 1280)).toBe(0.5);
    expect(screenScale(1280, 1280)).toBe(1);
  });

  it("is 1 for a flow not laid out", () => {
    expect(screenScale(0, 0)).toBe(1);
    expect(screenScale(640, 0)).toBe(1);
  });

  it("puts a fold's fit back in the canvas under a scale", () => {
    // A 1280 by 900 flow drawn at half size: fitted in its layout size, the
    // drawing fills it; fitted in its box on screen, it would fill a quarter.
    const box = { width: 640, height: 450 };
    const scale = screenScale(box.width, 1280);
    const drawing = { x: 0, y: 0, width: 1200, height: 800 };
    const fit = getViewportForBounds(
      drawing,
      box.width / scale,
      box.height / scale,
      0.1,
      2,
      FIT_PADDING,
    );
    expect(drawing.width * fit.zoom).toBeGreaterThan(1000);
  });
});

describe("fitPadding at the zoom floor", () => {
  const MIN_ZOOM = 0.1;
  const view = { width: 800, height: 300 };
  // So tall that even at the least zoom it takes 275 of the view's 300 pixels.
  const drawing = { x: 0, y: 0, width: 400, height: 2750 };
  const span = (padding: ReturnType<typeof fitPadding>) => {
    const vp = getViewportForBounds(drawing, view.width, view.height, MIN_ZOOM, 2, padding);
    return { top: vp.y, bottom: vp.y + drawing.height * vp.zoom };
  };

  it("pushes the drawing off the far edge when the toolbar's room is not held", () => {
    const { bottom } = span(fitPadding({ side: "top", px: 59 }, view));
    expect(bottom).toBeGreaterThan(view.height);
  });

  it("keeps a drawing that fits at the least zoom inside the canvas", () => {
    const padding = fitPadding({ side: "top", px: 59 }, view, FIT_PADDING, {
      bounds: drawing,
      minZoom: MIN_ZOOM,
    });
    expect(padding).toMatchObject({ top: `${fractionPx(FIT_PADDING, view.height)}px` });
    const { top, bottom } = span(padding);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(bottom).toBeLessThanOrEqual(view.height);
  });

  it("gives the toolbar the room the drawing leaves at the least zoom", () => {
    // 2000 tall: 200 pixels at the least zoom, leaving 100, less the bottom's base.
    const shorter = { x: 0, y: 0, width: 400, height: 2000 };
    const padding = fitPadding({ side: "top", px: 80 }, view, FIT_PADDING, {
      bounds: shorter,
      minZoom: MIN_ZOOM,
    });
    const room = view.height - shorter.height * MIN_ZOOM - fractionPx(FIT_PADDING, view.height);
    expect(padding).toMatchObject({ top: `${room}px` });
    const vp = getViewportForBounds(shorter, view.width, view.height, MIN_ZOOM, 2, padding);
    expect(vp.y).toBeGreaterThanOrEqual(room - 1);
    expect(vp.y + shorter.height * vp.zoom).toBeLessThanOrEqual(view.height);
  });

  it("leaves the toolbar's full room when the drawing fits above the floor", () => {
    const small = { x: 0, y: 0, width: 400, height: 600 };
    expect(
      fitPadding({ side: "top", px: 59 }, view, FIT_PADDING, { bounds: small, minZoom: MIN_ZOOM }),
    ).toMatchObject({ top: `${59 + TOOLBAR_FIT_GAP_PX}px` });
  });

  it("holds a side bar to the width the drawing leaves", () => {
    const wide = { x: 0, y: 0, width: 7500, height: 100 };
    const padding = fitPadding({ side: "right", px: 59 }, view, FIT_PADDING, {
      bounds: wide,
      minZoom: MIN_ZOOM,
    });
    const vp = getViewportForBounds(wide, view.width, view.height, MIN_ZOOM, 2, padding);
    expect(vp.x).toBeGreaterThanOrEqual(0);
    expect(vp.x + wide.width * vp.zoom).toBeLessThanOrEqual(view.width);
  });
});
