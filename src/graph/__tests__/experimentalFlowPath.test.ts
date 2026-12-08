import { describe, expect, it } from "vitest";

import { FLOW_CURVE_REACH_PX, flowingRoutePath } from "@graph/styles/experimental/flowPath";

// Spike (experimental branch only): the experimental style's flowing arrows.

describe("flowingRoutePath", () => {
  it("draws a straight route as a line", () => {
    expect(
      flowingRoutePath(
        [
          { x: 10, y: 0 },
          { x: 10, y: 50 },
          { x: 10, y: 100 },
        ],
        "y",
      ),
    ).toBe("M 10,0 L 10,100");
  });

  it("turns a sideways jog into an S-curve leaving and arriving along the flow", () => {
    const path = flowingRoutePath(
      [
        { x: 0, y: 0 },
        { x: 0, y: 20 },
        { x: 200, y: 20 },
        { x: 200, y: 120 },
      ],
      "y",
    );
    // The curve reaches back the whole first run (20) and on by the reach (30).
    expect(path).toBe("M 0,0 L 0,0 C 0,25 200,25 200,50 L 200,120");
  });

  it("shares an inner run between the jogs on either side of it", () => {
    const path = flowingRoutePath(
      [
        { x: 0, y: 0 },
        { x: 0, y: 100 },
        { x: 50, y: 100 },
        { x: 50, y: 140 },
        { x: 120, y: 140 },
        { x: 120, y: 240 },
      ],
      "y",
    );
    // The inner run is 40 long: each jog takes at most half of it.
    expect(path).toBe(
      `M 0,0 L 0,${100 - FLOW_CURVE_REACH_PX} C 0,${(70 + 120) / 2} 50,${(70 + 120) / 2} 50,120` +
        ` L 50,120 C 50,${(120 + 170) / 2} 120,${(120 + 170) / 2} 120,170 L 120,240`,
    );
  });

  it("follows the flow across the page", () => {
    const path = flowingRoutePath(
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 80 },
        { x: 120, y: 80 },
      ],
      "x",
    );
    expect(path).toBe("M 0,0 L 10,0 C 40,0 40,80 70,80 L 120,80");
  });

  it("drops repeated and straight-through points", () => {
    expect(
      flowingRoutePath(
        [
          { x: 0, y: 0 },
          { x: 0, y: 0 },
          { x: 0, y: 30 },
          { x: 0, y: 60 },
        ],
        "y",
      ),
    ).toBe("M 0,0 L 0,60");
  });

  it.each([
    [
      "a diagonal segment",
      [
        { x: 0, y: 0 },
        { x: 30, y: 40 },
      ],
    ],
    [
      "a route leaving sideways",
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 80 },
      ],
    ],
    ["a single point", [{ x: 0, y: 0 }]],
  ])("is null for %s", (_why, points) => {
    expect(flowingRoutePath(points, "y")).toBeNull();
  });
});
