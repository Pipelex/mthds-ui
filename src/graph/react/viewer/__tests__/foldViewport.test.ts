import { describe, expect, it } from "vitest";

import {
  FOLD_VIEW_MARGIN_PX,
  foldAnchorPoint,
  foldViewport,
} from "@graph/react/viewer/foldViewport";

const view = { width: 1000, height: 800 };
const viewport = { x: 100, y: 50, zoom: 1 };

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
  it("keeps the top middle of the group in place in a vertical chart", () => {
    // Opened, the group's top middle moved 40 to the right and it grew downward.
    const move = foldViewport({
      before: { x: 300, y: 400, width: 160, height: 100 },
      after: { x: 250, y: 400, width: 340, height: 250 },
      viewport,
      view,
      direction: "TB",
    });
    expect(move).toEqual({ kind: "pan", viewport: { x: 100 - 40, y: 50, zoom: 1 } });
  });

  it("keeps the anchor in place when a group folds and shrinks", () => {
    const move = foldViewport({
      before: { x: 250, y: 400, width: 340, height: 250 },
      after: { x: 300, y: 400, width: 160, height: 100 },
      viewport,
      view,
      direction: "TB",
    });
    expect(move).toEqual({ kind: "pan", viewport: { x: 100 + 40, y: 50, zoom: 1 } });
  });

  it("keeps the left middle in place in a horizontal chart", () => {
    const move = foldViewport({
      before: { x: 300, y: 300, width: 160, height: 100 },
      after: { x: 320, y: 250, width: 300, height: 200 },
      viewport,
      view,
      direction: "LR",
    });
    expect(move).toEqual({ kind: "pan", viewport: { x: 100 - 20, y: 50, zoom: 1 } });
  });

  it("keeps the bottom middle in place in a bottom-to-top chart", () => {
    // The group grew upward from its bottom edge, which stayed where it was.
    const move = foldViewport({
      before: { x: 300, y: 300, width: 160, height: 100 },
      after: { x: 300, y: 200, width: 160, height: 200 },
      viewport,
      view,
      direction: "BT",
    });
    expect(move).toEqual({ kind: "pan", viewport });
  });

  it("keeps the right middle in place in a right-to-left chart", () => {
    const move = foldViewport({
      before: { x: 300, y: 300, width: 160, height: 100 },
      after: { x: 200, y: 300, width: 260, height: 100 },
      viewport,
      view,
      direction: "RL",
    });
    expect(move).toEqual({ kind: "pan", viewport });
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

  it("pans by as little as it takes when the group would spill past the bottom edge", () => {
    // Anchored, the group's bottom would sit at 50 + 600 + 300 = 950, past 800 - 32.
    const move = foldViewport({
      before: { x: 300, y: 600, width: 160, height: 100 },
      after: { x: 300, y: 600, width: 160, height: 300 },
      viewport,
      view,
      direction: "TB",
    });
    expect(move).toEqual({
      kind: "pan",
      viewport: { x: 100, y: 50 - (950 - (800 - FOLD_VIEW_MARGIN_PX)), zoom: 1 },
    });
  });

  it("pans by as little as it takes when the group would spill past the left edge", () => {
    // Anchored, the group's left edge would sit at -100 + 100 = 0, inside the margin.
    const move = foldViewport({
      before: { x: 0, y: 100, width: 100, height: 100 },
      after: { x: -100, y: 100, width: 300, height: 100 },
      viewport,
      view,
      direction: "TB",
    });
    expect(move).toEqual({
      kind: "pan",
      viewport: { x: 100 + FOLD_VIEW_MARGIN_PX, y: 50, zoom: 1 },
    });
  });

  it("honours a margin of its own", () => {
    const move = foldViewport({
      before: { x: 0, y: 100, width: 100, height: 100 },
      after: { x: -100, y: 100, width: 300, height: 100 },
      viewport,
      view,
      direction: "TB",
      margin: 0,
    });
    expect(move).toEqual({ kind: "pan", viewport });
  });

  it("zooms out onto the group when it is taller than the view", () => {
    const after = { x: 0, y: 0, width: 400, height: 900 };
    const move = foldViewport({
      before: { x: 0, y: 0, width: 160, height: 100 },
      after,
      viewport,
      view,
      direction: "TB",
    });
    expect(move).toEqual({ kind: "fit", box: after });
  });

  it("zooms out onto the group when it is wider than the view", () => {
    const after = { x: 0, y: 0, width: 1000, height: 100 };
    const move = foldViewport({
      before: { x: 0, y: 0, width: 160, height: 100 },
      after,
      viewport,
      view,
      direction: "LR",
    });
    expect(move).toEqual({ kind: "fit", box: after });
  });
});
