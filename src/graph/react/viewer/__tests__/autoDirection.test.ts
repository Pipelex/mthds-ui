import { getViewportForBounds } from "@xyflow/react";
import { describe, expect, it } from "vitest";

import { GRAPH_DIRECTION, GRAPH_DIRECTION_AUTO, type GraphDirectionChoice } from "@graph/types";
import {
  AUTO_DIRECTION_FALLBACK,
  AUTO_DIRECTION_TIE_TOLERANCE,
  chooseAutoDirection,
  directionMenuOptions,
  fittedZoom,
  provisionalDirection,
} from "../autoDirection";

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;

describe("chooseAutoDirection", () => {
  it.each([
    ["top-down when its fit draws the nodes larger", 0.5, 0.8, GRAPH_DIRECTION.TB],
    ["left-right when its fit draws the nodes larger", 0.9, 0.4, GRAPH_DIRECTION.LR],
    ["left-right on an exact tie", 0.7, 0.7, GRAPH_DIRECTION.LR],
  ])("keeps %s", (_case, leftRight, topDown, direction) => {
    expect(chooseAutoDirection(leftRight, topDown)).toBe(direction);
  });

  it("keeps left-right when both fits reach the zoom ceiling", () => {
    // A tall canvas, where the top-down drawing would be drawn larger were it not for the ceiling.
    const canvas = { width: 800, height: 1800 };
    const zoomOf = (width: number, height: number) =>
      fittedZoom({ x: 0, y: 0, width, height }, canvas, 0.1, MIN_ZOOM, MAX_ZOOM);
    const leftRight = zoomOf(200, 40);
    const topDown = zoomOf(40, 200);
    expect([leftRight, topDown]).toEqual([MAX_ZOOM, MAX_ZOOM]);
    expect(chooseAutoDirection(leftRight, topDown)).toBe(GRAPH_DIRECTION.LR);
  });

  it("reads two fits within the tolerance as a tie", () => {
    const leftRight = 0.5;
    const justWithin = leftRight * (1 + AUTO_DIRECTION_TIE_TOLERANCE / 2);
    const justPast = leftRight * (1 + AUTO_DIRECTION_TIE_TOLERANCE * 2);
    expect(chooseAutoDirection(leftRight, justWithin)).toBe(GRAPH_DIRECTION.LR);
    expect(chooseAutoDirection(leftRight, justPast)).toBe(GRAPH_DIRECTION.TB);
  });

  it("falls back to left-right when either fit could not be measured", () => {
    expect(chooseAutoDirection(null, 0.8)).toBe(AUTO_DIRECTION_FALLBACK);
    expect(chooseAutoDirection(0.8, null)).toBe(AUTO_DIRECTION_FALLBACK);
    expect(chooseAutoDirection(null, null)).toBe(GRAPH_DIRECTION.LR);
  });
});

describe("fittedZoom", () => {
  // A long chain: wide and short laid out left to right, narrow and tall top-down.
  const leftRight = { x: 0, y: 0, width: 2000, height: 200 };
  const topDown = { x: 0, y: 0, width: 200, height: 2000 };

  it("is ReactFlow's own fit zoom", () => {
    const canvas = { width: 800, height: 600 };
    expect(fittedZoom(leftRight, canvas, 0.1, MIN_ZOOM, MAX_ZOOM)).toBe(
      getViewportForBounds(leftRight, 800, 600, MIN_ZOOM, MAX_ZOOM, 0.1).zoom,
    );
  });

  it("makes a long chain top-down in a narrow, tall canvas", () => {
    const canvas = { width: 400, height: 900 };
    const choice = chooseAutoDirection(
      fittedZoom(leftRight, canvas, 0.1, MIN_ZOOM, MAX_ZOOM),
      fittedZoom(topDown, canvas, 0.1, MIN_ZOOM, MAX_ZOOM),
    );
    expect(choice).toBe(GRAPH_DIRECTION.TB);
  });

  it("makes the same chain left-right in a wide, short canvas", () => {
    const canvas = { width: 1400, height: 500 };
    const choice = chooseAutoDirection(
      fittedZoom(leftRight, canvas, 0.1, MIN_ZOOM, MAX_ZOOM),
      fittedZoom(topDown, canvas, 0.1, MIN_ZOOM, MAX_ZOOM),
    );
    expect(choice).toBe(GRAPH_DIRECTION.LR);
  });

  it("counts the toolbar's room, given as per-side padding", () => {
    const canvas = { width: 800, height: 600 };
    const plain = fittedZoom(topDown, canvas, 0.1, MIN_ZOOM, MAX_ZOOM);
    const withToolbar = fittedZoom(
      topDown,
      canvas,
      { top: "120px", right: 0.1, bottom: 0.1, left: 0.1 },
      MIN_ZOOM,
      MAX_ZOOM,
    );
    expect(withToolbar).not.toBeNull();
    expect(withToolbar!).toBeLessThan(plain!);
  });

  it("is null for an empty drawing or a canvas with no size", () => {
    expect(fittedZoom(null, { width: 800, height: 600 }, 0.1, MIN_ZOOM, MAX_ZOOM)).toBeNull();
    expect(
      fittedZoom({ x: 0, y: 0, width: 0, height: 10 }, { width: 800, height: 600 }, 0.1, 0.1, 2),
    ).toBeNull();
    expect(fittedZoom(leftRight, { width: 0, height: 0 }, 0.1, MIN_ZOOM, MAX_ZOOM)).toBeNull();
  });
});

describe("directionMenuOptions", () => {
  const { TB, LR, BT, RL } = GRAPH_DIRECTION;
  const THREE: GraphDirectionChoice[] = [GRAPH_DIRECTION_AUTO, TB, LR];

  it("offers Automatic, Top-down and Left-right, whichever is chosen", () => {
    for (const choice of THREE) {
      expect(directionMenuOptions(choice, GRAPH_DIRECTION_AUTO)).toEqual(THREE);
    }
  });

  it("adds a host's bottom-up or right-to-left start, and keeps it after a pick", () => {
    expect(directionMenuOptions(BT, BT)).toEqual([...THREE, BT]);
    expect(directionMenuOptions(TB, RL)).toEqual([...THREE, RL]);
  });

  it("always offers the current choice, even once the host opens graphs another way", () => {
    expect(directionMenuOptions(BT, GRAPH_DIRECTION_AUTO)).toEqual([...THREE, BT]);
  });
});

describe("provisionalDirection", () => {
  it("draws Automatic left to right until it is decided", () => {
    expect(provisionalDirection(GRAPH_DIRECTION_AUTO)).toBe(GRAPH_DIRECTION.LR);
  });

  it("draws a picked direction as it is", () => {
    expect(provisionalDirection(GRAPH_DIRECTION.TB)).toBe(GRAPH_DIRECTION.TB);
    expect(provisionalDirection(GRAPH_DIRECTION.RL)).toBe(GRAPH_DIRECTION.RL);
  });
});
