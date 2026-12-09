import { describe, expect, it } from "vitest";

import { foldViewport } from "@graph/react/viewer/foldViewport";

const view = { width: 1000, height: 800 };
const viewport = { x: 100, y: 50, zoom: 1 };

describe("foldViewport", () => {
  it("keeps the top middle of the group in place in a vertical chart", () => {
    // Opened, the group moved 40 to the right and grew downward and sideways.
    const move = foldViewport({
      before: { x: 300, y: 400, width: 160, height: 100 },
      after: { x: 250, y: 400, width: 340, height: 250 },
      viewport,
      view,
      direction: "TB",
    });
    expect(move).toEqual({ kind: "pan", viewport: { x: 100 - 40, y: 50, zoom: 1 } });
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

  it("pans by as little as it takes when the group would spill past an edge", () => {
    // Anchored, the group's bottom would sit at 50 + 600 + 300 = 950, past 800 - 32.
    const move = foldViewport({
      before: { x: 300, y: 600, width: 160, height: 100 },
      after: { x: 300, y: 600, width: 160, height: 300 },
      viewport,
      view,
      direction: "TB",
    });
    expect(move).toEqual({ kind: "pan", viewport: { x: 100, y: 50 - (950 - 768), zoom: 1 } });
  });

  it("zooms out onto the group when it is larger than the view", () => {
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
});
