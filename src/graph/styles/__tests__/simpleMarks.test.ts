import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MEANING_METHOD_DIRS, projectStyle } from "./styleTestUtils";

import type { GraphEdge, GraphNode } from "@graph/types";
import {
  EDGE_TYPE_SIMPLE_FLOW,
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_STEP,
} from "@graph/types";
import { applySimpleMarks, chipRows, marksOf } from "@graph/styles/simple/simpleMarks";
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

describe("verdict chips", () => {
  const WIDTH = 160;

  it("are sized by their labels, not their values", () => {
    const short = [
      { value: "a", label: "Go" },
      { value: "b", label: "Stop" },
    ];
    const long = [
      { value: "a", label: "Approve the whole claim as filed" },
      { value: "b", label: "Send it back to the adjuster" },
    ];
    expect(chipRows(short, WIDTH)).toBe(1);
    // The same values, labelled at length: each label takes a row of its own, or more.
    expect(chipRows(long, WIDTH)).toBeGreaterThanOrEqual(long.length);
  });

  it("fall back to the value, in words, when an option has no label", () => {
    expect(chipRows([{ value: "go" }, { value: "stop" }], WIDTH)).toBe(1);
    expect(
      chipRows([{ value: "send_back_to_the_adjuster_for_review" }, { value: "go" }], WIDTH),
    ).toBeGreaterThan(1);
  });

  it("give a label wider than the row a row for each of its lines", () => {
    const one = chipRows([{ value: "a", label: "Approve" }], WIDTH);
    const wrapped = chipRows(
      [{ value: "a", label: "Approve the claim in full and pay it out today without review" }],
      WIDTH,
    );
    expect(one).toBe(1);
    expect(wrapped).toBeGreaterThan(1);
  });

  it("make a step taller when its labels take more rows", () => {
    const bundle = (approve: string, deny: string) =>
      buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "judge"
[concept.Ruling]
description = "A ruling"
[concept.Ruling.structure]
call = { description = "The call", hints = { part = "verdict" }, choices = [{ value = "approve", label = "${approve}", tone = "positive" }, { value = "deny", label = "${deny}", tone = "negative" }] }
[pipe.judge]
type = "PipeLLM"
description = "Rules on the claim"
inputs = { claim = "Text" }
output = "Ruling"
prompt = "@claim"
`).spec;
    const heightOf = (spec: ReturnType<typeof bundle>) => {
      const node = projectStyle(spec, "simple").nodes.find(
        (candidate) => candidate.type === NODE_TYPE_SIMPLE_STEP,
      );
      if (!node?.data.layoutSize) throw new Error("no step drawn");
      return node.data.layoutSize.height;
    };
    const short = heightOf(bundle("Yes", "No"));
    const long = heightOf(
      bundle("Approve the whole claim as filed", "Deny the claim and write to the claimant"),
    );
    expect(long).toBeGreaterThan(short);
  });
});

describe("a decision's arrows in their tones", () => {
  const decided = buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "route"
[pipe.route]
type = "PipeCondition"
description = "Routes the claim"
inputs = { claim = "Text" }
output = "Text"
expression = "claim"
outcomes = { approve = { pipe = "pay", label = "Approve", tone = "positive" } }
default_outcome = { pipe = "refuse", label = "Refuse", tone = "negative" }
[pipe.pay]
type = "PipeLLM"
description = "Pays the claim"
inputs = { claim = "Text" }
output = "Text"
prompt = "@claim"
[pipe.refuse]
type = "PipeLLM"
description = "Refuses the claim"
inputs = { claim = "Text" }
output = "Text"
prompt = "@claim"
`).spec;
  const projected = projectStyle(decided, "simple");
  const nodeOf = (pipeCode: string) => {
    const node = decided.nodes.find((candidate) => candidate.pipe_code === pipeCode);
    if (!node) throw new Error(`no node for ${pipeCode}`);
    return node.id;
  };
  const arrowTo = (pipeCode: string) => {
    const edge = projected.edges.find(
      (candidate) => candidate.source === nodeOf("route") && candidate.target === nodeOf(pipeCode),
    );
    if (!edge) throw new Error(`no arrow to ${pipeCode}`);
    return edge;
  };

  it("colours a named outcome's branch by its tone", () => {
    expect(arrowTo("pay").style?.stroke).toBe("var(--simple-tone-positive)");
  });

  it("colours the branch carrying the default outcome by the default outcome's tone", () => {
    expect(arrowTo("refuse").outcomes).toContain(null);
    expect(arrowTo("refuse").style?.stroke).toBe("var(--simple-tone-negative)");
  });
});
