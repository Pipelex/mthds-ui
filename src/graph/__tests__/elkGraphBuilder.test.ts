import { describe, expect, it } from "vitest";
import type { GraphDirection } from "../types";
import { EDGE_TYPE } from "../types";
import { buildGraph } from "../graphBuilders";
import { buildElkGraph } from "../elkGraphBuilder";
import { makeMinimalSpec, makeNestedSpec } from "./testUtils";

type ElkLike = { children?: unknown[]; layoutOptions?: Record<string, string> };

/** Every node of an ELK graph below its root, at any depth: the leaves and the compound nodes. */
function descendants(node: ElkLike, which: "leaves" | "compounds") {
  const found: ElkLike[] = [];
  const walk = (current: ElkLike) => {
    const children = (current.children ?? []) as ElkLike[];
    if ((children.length === 0) === (which === "leaves")) found.push(current);
    for (const child of children) walk(child);
  };
  for (const child of (node.children ?? []) as ElkLike[]) walk(child);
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
  ] as const)(
    "aligns every leaf and every group to the side the flow enters by, %s to %s",
    (direction, side) => {
      for (const nested of [false, true]) {
        const found = descendants(graphOf(nested, direction, true), "leaves");
        expect(found.length).toBeGreaterThan(0);
        for (const leaf of found) expect(leaf.layoutOptions?.["elk.alignment"]).toBe(side);
      }
      const groups = descendants(graphOf(true, direction, true), "compounds");
      expect(groups.length).toBeGreaterThan(0);
      for (const group of groups) expect(group.layoutOptions?.["elk.alignment"]).toBe(side);
    },
  );

  it("leaves the layers centred when the style does not ask", () => {
    for (const nested of [false, true]) {
      const graph = graphOf(nested, "TB");
      for (const node of [...descendants(graph, "leaves"), ...descendants(graph, "compounds")]) {
        expect(node.layoutOptions?.["elk.alignment"]).toBeUndefined();
      }
    }
  });
});
