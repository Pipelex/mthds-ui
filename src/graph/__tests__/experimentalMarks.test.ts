import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { GraphNode } from "@graph/types";
import { NODE_TYPE_EXPERIMENTAL_DECISION, NODE_TYPE_EXPERIMENTAL_STEP } from "@graph/types";
import { applyExperimentalMarks, marksOf } from "@graph/styles/experimental/experimentalMarks";
import { simpleDecisionSize } from "@graph/styles/experimental/experimentalStyle";
import { buildMethodMeaning } from "@graph/styles/experimental/meaning";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";

// Spike (experimental branch only): what the marks pass lays onto projected nodes.

const spec = buildStaticGraphSpecFromToml(
  readFileSync(join(__dirname, "../../../data/experimental/claim_triage/bundle.mthds"), "utf8"),
).spec;
const meaning = buildMethodMeaning(spec);
const idOf = (pipeCode: string) => {
  const node = spec.nodes.find((candidate) => candidate.pipe_code === pipeCode);
  if (!node) throw new Error(`no node for ${pipeCode}`);
  return node.id;
};

function stepNode(id: string, extra: Record<string, unknown> = {}): GraphNode {
  return {
    id,
    type: NODE_TYPE_EXPERIMENTAL_STEP,
    position: { x: 0, y: 0 },
    data: {
      simple: {
        kind: "step",
        title: "Projected title",
        titleFit: { fontPx: 14, lineHeightPx: 18, maxLines: 3 },
        category: "ai",
        status: "succeeded",
        graphMode: "static",
        ...extra,
      },
    },
  } as unknown as GraphNode;
}

function marked(node: GraphNode): GraphNode {
  return applyExperimentalMarks({ graphspec: spec, meaning, nodes: [node], edges: [] }).nodes[0];
}

describe("the experimental marks", () => {
  it("draws a support step as a dot", () => {
    const node = marked(stepNode(idOf("read_policy")));
    expect(marksOf(node.data)).toMatchObject({ kind: "step", dot: true });
  });

  it.each([
    ["it failed", { status: "failed" }],
    ["it repeats", { forEach: "For each photo" }],
    ["it holds steps", { innerStepCount: 2 }],
  ])("keeps a support step's card when %s", (_why, extra) => {
    const node = marked(stepNode(idOf("read_policy"), extra));
    expect(marksOf(node.data)).toMatchObject({ kind: "step", dot: false });
  });

  it("sizes a decision for the title it draws", () => {
    const id = idOf("answer_claim");
    const node = marked({
      id,
      type: NODE_TYPE_EXPERIMENTAL_DECISION,
      position: { x: 0, y: 0 },
      data: { simple: { kind: "decision", title: "x", status: "succeeded", graphMode: "static" } },
    } as unknown as GraphNode);
    const title = (node.data.simple as { title: string }).title;
    expect(title).toBe(meaning.steps[id].title.text);
    expect(node.data.layoutSize).toEqual(simpleDecisionSize(title));
  });
});
