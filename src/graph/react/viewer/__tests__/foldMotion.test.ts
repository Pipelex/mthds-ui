import { describe, expect, it } from "vitest";

import {
  FOLD_MOTION_CSS_EASE,
  FOLD_MOTION_CURVE,
  cubicBezier,
  foldMotionEase,
  foldMotionEaseFollowing,
  keepDrawnOrder,
} from "@graph/react/viewer/foldMotion";

describe("cubicBezier", () => {
  it("runs from 0 to 1 and stays there outside the curve", () => {
    const ease = cubicBezier(0.42, 0, 0.58, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(-0.5)).toBe(0);
    expect(ease(1.5)).toBe(1);
  });

  it("is the identity for a straight curve", () => {
    const linear = cubicBezier(0, 0, 1, 1);
    for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) expect(linear(t)).toBeCloseTo(t, 6);
  });

  it("is symmetric for a symmetric curve", () => {
    const easeInOut = cubicBezier(0.42, 0, 0.58, 1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 6);
    for (const t of [0.1, 0.3]) expect(easeInOut(t) + easeInOut(1 - t)).toBeCloseTo(1, 6);
  });

  it("never runs backwards", () => {
    let previous = 0;
    for (let i = 1; i <= 100; i += 1) {
      const value = foldMotionEase(i / 100);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });
});

describe("the fold's curve", () => {
  it("is CSS's ease, written once for the stylesheet and the view", () => {
    expect(FOLD_MOTION_CURVE).toEqual([0.25, 0.1, 0.25, 1]);
    expect(FOLD_MOTION_CSS_EASE).toBe("cubic-bezier(0.25, 0.1, 0.25, 1)");
    // CSS's ease is about 80% of the way at half its time.
    expect(foldMotionEase(0.5)).toBeCloseTo(0.8024, 3);
  });
});

describe("foldMotionEaseFollowing", () => {
  it("follows the time the step's transition has played, not the time it is given", () => {
    let played = 200;
    const ease = foldMotionEaseFollowing(() => played, 400);
    // Halfway through the steps' glide, whatever d3's own time says.
    expect(ease(0.1)).toBeCloseTo(foldMotionEase(0.5), 9);
    played = 100;
    expect(ease(0.9)).toBeCloseTo(foldMotionEase(0.25), 9);
  });

  it("holds at the start while the transition waits and at the end past it", () => {
    let played = 0;
    const ease = foldMotionEaseFollowing(() => played, 400);
    expect(ease(0.2)).toBe(0);
    played = 600;
    expect(ease(0.8)).toBe(1);
  });

  it("ends the move when d3's time does", () => {
    expect(foldMotionEaseFollowing(() => 0, 400)(1)).toBe(1);
  });

  it("falls back on d3's time while no transition can be read", () => {
    const ease = foldMotionEaseFollowing(() => null, 400);
    expect(ease(0.5)).toBeCloseTo(foldMotionEase(0.5), 9);
  });
});

describe("keepDrawnOrder", () => {
  const ids = (nodes: readonly { id: string }[]) => nodes.map((node) => node.id);

  it("keeps the nodes already drawn in their order and lists the new ones after", () => {
    const previous = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const next = [{ id: "new1" }, { id: "c" }, { id: "a" }, { id: "new2" }];
    expect(ids(keepDrawnOrder(previous, next))).toEqual(["a", "c", "new1", "new2"]);
  });

  it("drops the nodes no longer drawn and keeps every node it is given", () => {
    const previous = [{ id: "a" }, { id: "gone" }, { id: "b" }];
    const next = [{ id: "b" }, { id: "a" }];
    expect(ids(keepDrawnOrder(previous, next))).toEqual(["a", "b"]);
  });

  it("keeps a parent ahead of its children when the old order would not", () => {
    // `child` was drawn before `group`, which now frames it.
    const previous = [{ id: "child" }, { id: "group" }];
    const next = [{ id: "group" }, { id: "child", parentId: "group" }];
    expect(ids(keepDrawnOrder(previous, next))).toEqual(["group", "child"]);
  });

  it("places a new group's new children after it, nested", () => {
    const previous = [{ id: "root" }, { id: "step" }];
    const next = [
      { id: "root" },
      { id: "inner", parentId: "group" },
      { id: "group", parentId: "root" },
      { id: "leaf", parentId: "inner" },
      { id: "step", parentId: "root" },
    ];
    const ordered = ids(keepDrawnOrder(previous, next));
    expect(ordered).toEqual(["root", "step", "group", "inner", "leaf"]);
  });

  it("leaves a parent it is not given to ReactFlow's warning", () => {
    const next = [{ id: "orphan", parentId: "missing" }];
    expect(ids(keepDrawnOrder([], next))).toEqual(["orphan"]);
  });

  it("returns an empty list for no nodes", () => {
    expect(keepDrawnOrder([{ id: "a" }], [])).toEqual([]);
  });
});
