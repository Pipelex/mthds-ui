import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MEANING_METHOD_DIRS } from "./styleTestUtils";

import type { GraphEdge, GraphNode } from "@graph/types";
import {
  EDGE_TYPE_SIMPLE_FLOW,
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_STEP,
} from "@graph/types";
import { applySimpleMarks, marksOf } from "@graph/styles/simple/simpleMarks";
import { simpleDecisionSize, simpleEdgeLabelSize } from "@graph/styles/simpleStyle";
import { buildMethodMeaning } from "@graph/styles/simple/meaning";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";

// What the marks pass lays onto projected nodes.

const spec = buildStaticGraphSpecFromToml(
  readFileSync(
    join(__dirname, "../../../../data/pipelines", MEANING_METHOD_DIRS.claim_triage, "bundle.mthds"),
    "utf8",
  ),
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
    type: NODE_TYPE_SIMPLE_STEP,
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
  return applySimpleMarks({ graphspec: spec, meaning, nodes: [node], edges: [] }).nodes[0];
}

describe("the simple marks", () => {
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
      type: NODE_TYPE_SIMPLE_DECISION,
      position: { x: 0, y: 0 },
      data: { simple: { kind: "decision", title: "x", status: "succeeded", graphMode: "static" } },
    } as unknown as GraphNode);
    const title = (node.data.simple as { title: string }).title;
    expect(title).toBe("What to do with the claim?");
    expect(marksOf(node.data)).toMatchObject({ kind: "decision", asks: true });
    expect(node.data.layoutSize).toEqual(simpleDecisionSize(title));
  });

  it("leaves a routed verdict's options to the decision", () => {
    const node = marked(stepNode(idOf("assess_coverage")));
    expect(marksOf(node.data)).toMatchObject({ kind: "step", verdict: null });
  });

  it("labels a decision's arrows with the verdict's options, once per branch", () => {
    const decision = idOf("answer_claim");
    const decisionNode = {
      id: decision,
      type: NODE_TYPE_SIMPLE_DECISION,
      position: { x: 0, y: 0 },
      data: { simple: { kind: "decision", title: "x", status: "succeeded", graphMode: "static" } },
    } as unknown as GraphNode;
    const arrow = (id: string, target: string, outcome: string): GraphEdge => ({
      id,
      type: EDGE_TYPE_SIMPLE_FLOW,
      source: decision,
      target,
      label: "Projected label",
      labelSize: { width: 1, height: 1 },
      labelStyle: { fill: "x" },
      outcomes: [outcome],
    });
    const { edges } = applySimpleMarks({
      graphspec: spec,
      meaning,
      nodes: [decisionNode],
      edges: [arrow("a", "t1", "approve"), arrow("b", "t2", "approve"), arrow("c", "t3", "deny")],
    });
    expect(edges.map((edge) => edge.label)).toEqual(["Approve", undefined, "Deny"]);
    expect(edges[0].labelSize).toEqual(simpleEdgeLabelSize("Approve"));
    expect(edges[1].labelSize).toBeUndefined();
    expect(edges.map((edge) => edge.style?.stroke)).toEqual([
      "var(--simple-tone-positive)",
      "var(--simple-tone-positive)",
      "var(--simple-tone-negative)",
    ]);
  });
});

describe("the AI mark", () => {
  it("is dropped when every drawn step calls a model", () => {
    const bug = buildStaticGraphSpecFromToml(
      readFileSync(
        join(
          __dirname,
          "../../../../data/pipelines",
          MEANING_METHOD_DIRS.bug_report_triage,
          "bundle.mthds",
        ),
        "utf8",
      ),
    ).spec;
    const bugMeaning = buildMethodMeaning(bug);
    const operators = Object.values(bugMeaning.steps).filter(
      (s) => !s.isGroup && s.stage.value !== "support",
    );
    expect(operators.every((s) => s.callsModel)).toBe(true);
    const { nodes } = applySimpleMarks({
      graphspec: bug,
      meaning: bugMeaning,
      nodes: operators.map((s) => stepNode(s.nodeId)),
      edges: [],
    });
    expect(nodes.every((node) => marksOf(node.data)?.kind === "step")).toBe(true);
    expect(nodes.some((node) => (marksOf(node.data) as { callsModel: boolean }).callsModel)).toBe(
      false,
    );
  });

  it("stays where some steps call a model and others do not", () => {
    const node = marked(stepNode(idOf("assess_coverage")));
    expect(marksOf(node.data)).toMatchObject({ kind: "step", callsModel: true });
  });
});
