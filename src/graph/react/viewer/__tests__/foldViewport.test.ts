import { describe, expect, it } from "vitest";

import {
  FOLD_VIEW_MARGIN_PX,
  FOLD_VIEW_MIN_ZOOM,
  foldAnchorPoint,
  foldViewport,
  framedNodes,
} from "@graph/react/viewer/foldViewport";
import { NODE_TYPE_SIMPLE_BAND, NODE_TYPE_SIMPLE_STEP } from "@graph/types";

const view = { width: 1000, height: 800 };
const viewport = { x: 100, y: 50, zoom: 1 };

describe("framedNodes", () => {
  const nodes = [
    { id: "band", type: NODE_TYPE_SIMPLE_BAND },
    { id: "step", type: NODE_TYPE_SIMPLE_STEP },
  ];

  it("frames the stage bands with the steps while they are shown", () => {
    expect(framedNodes(nodes, true).map((node) => node.id)).toEqual(["band", "step"]);
  });

  it("leaves the stage bands out of the framing while they are hidden", () => {
    expect(framedNodes(nodes, false).map((node) => node.id)).toEqual(["step"]);
  });
});

describe("foldAnchorPoint", () => {
  const box = { x: 10, y: 20, width: 100, height: 40 };

  it("is the middle of the edge the group grows from, in each direction", () => {
    expect(foldAnchorPoint(box, "TB")).toEqual({ x: 60, y: 20 });
    expect(foldAnchorPoint(box, "BT")).toEqual({ x: 60, y: 60 });
    expect(foldAnchorPoint(box, "LR")).toEqual({ x: 10, y: 40 });
    expect(foldAnchorPoint(box, "RL")).toEqual({ x: 110, y: 40 });
  });
});

describe("foldViewport", () => {
  it.each([
    {
      // Opened, the group's top middle moved 40 to the right and it grew downward.
      name: "keeps the top middle of the group in place in a vertical chart",
      direction: "TB",
      before: { x: 300, y: 400, width: 160, height: 100 },
      after: { x: 250, y: 400, width: 340, height: 250 },
      expected: { x: 100 - 40, y: 50, zoom: 1 },
    },
    {
      name: "keeps the anchor in place when a group folds and shrinks",
      direction: "TB",
      before: { x: 250, y: 400, width: 340, height: 250 },
      after: { x: 300, y: 400, width: 160, height: 100 },
      expected: { x: 100 + 40, y: 50, zoom: 1 },
    },
    {
      name: "keeps the left middle in place in a horizontal chart",
      direction: "LR",
      before: { x: 300, y: 300, width: 160, height: 100 },
      after: { x: 320, y: 250, width: 300, height: 200 },
      expected: { x: 100 - 20, y: 50, zoom: 1 },
    },
    {
      // The group grew upward from its bottom edge, which stayed where it was.
      name: "keeps the bottom middle in place in a bottom-to-top chart",
      direction: "BT",
      before: { x: 300, y: 300, width: 160, height: 100 },
      after: { x: 300, y: 200, width: 160, height: 200 },
      expected: viewport,
    },
    {
      name: "keeps the right middle in place in a right-to-left chart",
      direction: "RL",
      before: { x: 300, y: 300, width: 160, height: 100 },
      after: { x: 200, y: 300, width: 260, height: 100 },
      expected: viewport,
    },
    {
      // Anchored, the group's bottom would sit at 50 + 600 + 300 = 950, past 800 - 32.
      name: "pans by as little as it takes when the group would spill past the bottom edge",
      direction: "TB",
      before: { x: 300, y: 600, width: 160, height: 100 },
      after: { x: 300, y: 600, width: 160, height: 300 },
      expected: { x: 100, y: 50 - (950 - (800 - FOLD_VIEW_MARGIN_PX)), zoom: 1 },
    },
    {
      // Anchored, the group's left edge would sit at -100 + 100 = 0, inside the margin.
      name: "pans by as little as it takes when the group would spill past the left edge",
      direction: "TB",
      before: { x: 0, y: 100, width: 100, height: 100 },
      after: { x: -100, y: 100, width: 300, height: 100 },
      expected: { x: 100 + FOLD_VIEW_MARGIN_PX, y: 50, zoom: 1 },
    },
  ] as const)("$name", ({ direction, before, after, expected }) => {
    expect(foldViewport({ before, after, viewport, view, direction })).toEqual({
      kind: "pan",
      viewport: expected,
    });
  });

  it("keeps the zoom and scales the pan by it", () => {
    // The anchor moved 80 to the left in the chart, 40 on screen at half zoom.
    const move = foldViewport({
      before: { x: 300, y: 400, width: 160, height: 100 },
      after: { x: 200, y: 400, width: 200, height: 100 },
      viewport: { x: 100, y: 50, zoom: 0.5 },
      view,
      direction: "TB",
    });
    expect(move).toEqual({ kind: "pan", viewport: { x: 140, y: 50, zoom: 0.5 } });
  });

  it.each([
    // A detail panel covering the whole of a narrow canvas leaves no view.
    { name: "an empty view", view: { width: 0, height: 800 } },
    // Exactly the two margins: no room left between them.
    {
      name: "a view no taller than its margins",
      view: { width: 1000, height: 2 * FOLD_VIEW_MARGIN_PX },
    },
  ])("keeps the anchor alone, at the same zoom, in $name", ({ view: seen }) => {
    // The group outgrows any view and spills past every edge: no fit and no
    // pan back inside, only the anchor kept (its top middle moved 40 right).
    const move = foldViewport({
      before: { x: 300, y: 400, width: 160, height: 100 },
      after: { x: -1000, y: 400, width: 2840, height: 5000 },
      viewport,
      view: seen,
      direction: "TB",
    });
    expect(move).toEqual({ kind: "pan", viewport: { x: 100 - 40, y: 50, zoom: 1 } });
  });

  it.each([
    {
      name: "zooms out onto the group when it is taller than the view",
      direction: "TB",
      after: { x: 0, y: 0, width: 400, height: 900 },
      viewport,
      view,
      zoom: (800 - 2 * FOLD_VIEW_MARGIN_PX) / 900,
    },
    {
      name: "zooms out onto the group when it is wider than the view",
      direction: "LR",
      after: { x: 0, y: 0, width: 1000, height: 100 },
      viewport,
      view,
      zoom: (1000 - 2 * FOLD_VIEW_MARGIN_PX) / 1000,
    },
    {
      // A detail panel covers the right 380 px: the group fits the 620 px left
      // of it, not the whole canvas, and so never sits behind the panel.
      name: "fits the part of the canvas the reader sees",
      direction: "LR",
      after: { x: 200, y: 100, width: 600, height: 100 },
      viewport,
      view: { width: 620, height: 800 },
      zoom: (620 - 2 * FOLD_VIEW_MARGIN_PX) / 600,
    },
    {
      // Already zoomed out, the group still outgrows the view: zoom out further.
      name: "zooms out from a zoom below one",
      direction: "TB",
      after: { x: 0, y: 0, width: 2000, height: 100 },
      viewport: { x: 0, y: 0, zoom: 0.5 },
      view,
      zoom: (1000 - 2 * FOLD_VIEW_MARGIN_PX) / 2000,
    },
    {
      // A group too large for the zoom floor stops at the floor.
      name: "stops at the viewer's zoom floor",
      direction: "TB",
      after: { x: 0, y: 0, width: 100000, height: 100 },
      viewport,
      view,
      zoom: FOLD_VIEW_MIN_ZOOM,
    },
  ] as const)("$name", ({ direction, after, viewport: from, view: seen, zoom }) => {
    const move = foldViewport({
      before: { x: 0, y: 0, width: 160, height: 100 },
      after,
      viewport: from,
      view: seen,
      direction,
    });
    expect(move.kind).toBe("fit");
    expect(move.viewport.zoom).toBeCloseTo(zoom, 9);
    // Never closer than before.
    expect(move.viewport.zoom).toBeLessThanOrEqual(from.zoom);
    // Centred in the view, and inside its margin whenever the floor allows.
    const { x, y, zoom: z } = move.viewport;
    expect(x + (after.x + after.width / 2) * z).toBeCloseTo(seen.width / 2, 6);
    expect(y + (after.y + after.height / 2) * z).toBeCloseTo(seen.height / 2, 6);
    if (z > FOLD_VIEW_MIN_ZOOM) {
      expect(x + after.x * z).toBeGreaterThanOrEqual(FOLD_VIEW_MARGIN_PX - 1e-6);
      expect(x + (after.x + after.width) * z).toBeLessThanOrEqual(
        seen.width - FOLD_VIEW_MARGIN_PX + 1e-6,
      );
      expect(y + after.y * z).toBeGreaterThanOrEqual(FOLD_VIEW_MARGIN_PX - 1e-6);
      expect(y + (after.y + after.height) * z).toBeLessThanOrEqual(
        seen.height - FOLD_VIEW_MARGIN_PX + 1e-6,
      );
    }
  });
});
