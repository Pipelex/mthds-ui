import { describe, expect, it } from "vitest";
import type { GraphDirection } from "../types";
import { EDGE_TYPE } from "../types";
import { buildGraph } from "../graphBuilders";
import { buildElkGraph } from "../elkGraphBuilder";
import { makeMinimalSpec, makeNestedSpec } from "./testUtils";

/** Every leaf of an ELK graph, at any depth. */
function leaves(node: { children?: unknown[]; layoutOptions?: Record<string, string> }) {
  const found: { layoutOptions?: Record<string, string> }[] = [];
  const walk = (current: { children?: unknown[]; layoutOptions?: Record<string, string> }) => {
    const children = (current.children ?? []) as (typeof current)[];
    if (children.length === 0) found.push(current);
    for (const child of children) walk(child);
  };
  for (const child of (node.children ?? []) as (typeof node)[]) walk(child);
  return found;
}

describe("buildElkGraph: aligning a layer at its start", () => {
  const graphOf = (nested: boolean, direction: GraphDirection, alignLayerStart?: boolean) => {
    const spec = nested ? makeNestedSpec(2) : makeMinimalSpec(3);
    const { graphData, analysis } = buildGraph(spec, EDGE_TYPE.DEFAULT);
    return buildElkGraph(graphData.nodes, graphData.edges, spec, analysis, direction, {
      alignLayerStart,
    }).elkGraph;
  };

  it.each([
    ["TB", "TOP"],
    ["LR", "LEFT"],
    ["BT", "BOTTOM"],
    ["RL", "RIGHT"],
  ] as const)("aligns every leaf to the side the flow enters by, %s to %s", (direction, side) => {
    for (const nested of [false, true]) {
      const found = leaves(graphOf(nested, direction, true));
      expect(found.length).toBeGreaterThan(0);
      for (const leaf of found) expect(leaf.layoutOptions?.["elk.alignment"]).toBe(side);
    }
  });

  it("leaves the layers centred when the style does not ask", () => {
    for (const nested of [false, true]) {
      for (const leaf of leaves(graphOf(nested, "TB"))) {
        expect(leaf.layoutOptions?.["elk.alignment"]).toBeUndefined();
      }
    }
  });
});
