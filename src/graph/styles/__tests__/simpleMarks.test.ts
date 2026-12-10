import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MEANING_METHOD_DIRS, projectStyle } from "./styleTestUtils";

import type { GraphEdge, GraphNode, GraphSpec } from "@graph/types";
import {
  EDGE_TYPE_SIMPLE_FLOW,
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_STEP,
} from "@graph/types";
import { applySimpleMarks, chipRows, DOT_SIZE, marksOf } from "@graph/styles/simple/simpleMarks";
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

  it("keeps the label of each branch, though two branches' options share their words", () => {
    const decision = idOf("answer_claim");
    const twin = structuredClone(meaning);
    const answers = twin.steps[decision].answers;
    for (const key of ["approve", "deny"]) answers[key] = { ...answers[key], label: "Same words" };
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
      outcomes: [outcome],
    });
    const { edges } = applySimpleMarks({
      graphspec: spec,
      meaning: twin,
      nodes: [decisionNode],
      edges: [arrow("a", "t1", "approve"), arrow("b", "t2", "approve"), arrow("c", "t3", "deny")],
    });
    expect(edges.map((edge) => edge.label)).toEqual(["Same words", undefined, "Same words"]);
  });

  it("answers no outcome whose key an object's prototype holds", () => {
    const decision = idOf("answer_claim");
    const decisionNode = {
      id: decision,
      type: NODE_TYPE_SIMPLE_DECISION,
      position: { x: 0, y: 0 },
      data: { simple: { kind: "decision", title: "x", status: "succeeded", graphMode: "static" } },
    } as unknown as GraphNode;
    const { edges } = applySimpleMarks({
      graphspec: spec,
      meaning,
      nodes: [decisionNode],
      edges: [
        {
          id: "a",
          type: EDGE_TYPE_SIMPLE_FLOW,
          source: decision,
          target: "t1",
          label: "Projected label",
          outcomes: ["constructor"],
        },
      ],
    });
    expect(edges[0].label).toBe("Projected label");
    expect(edges[0].style?.stroke).toBeUndefined();
  });
});

describe("the subject's thread on the arrows", () => {
  // Two steps on the thread, and an arrow between them carrying a value the
  // subject did not lead to: the arrow is coloured by what it carries, not by its ends.
  const onThread = Object.values(meaning.steps).filter(
    (step) =>
      step.onThread &&
      !step.isGroup &&
      step.stage.value !== "support" &&
      step.pipeType !== "PipeCondition",
  );
  const offThreadDigest = Object.keys(meaning.values).find((digest) => !meaning.thread.has(digest));
  const onThreadDigest = [...meaning.thread][0];

  it("draws an arrow carrying a value derived from the subject on the thread", () => {
    const [a, b] = onThread;
    if (!a || !b || !offThreadDigest) throw new Error("the fixture no longer has the steps");
    const arrow = (id: string, carries: string[]): GraphEdge => ({
      id,
      type: EDGE_TYPE_SIMPLE_FLOW,
      source: a.nodeId,
      target: b.nodeId,
      style: { stroke: "plain" },
      carries,
    });
    const { edges } = applySimpleMarks({
      graphspec: spec,
      meaning,
      nodes: [stepNode(a.nodeId), stepNode(b.nodeId)],
      edges: [arrow("on", [onThreadDigest]), arrow("off", [offThreadDigest])],
    });
    expect(edges.map((edge) => edge.style?.stroke)).toEqual(["var(--simple-thread)", "plain"]);
    expect(edges.map((edge) => edge.flowPulse === true)).toEqual([true, false]);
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

describe("a decision's outcome that states no tone", () => {
  // Two branches named by model, as a panel review routes: no tone stated.
  const untoned = buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "route"
[pipe.route]
type = "PipeCondition"
description = "Picks the reviewer"
inputs = { draft = "Text" }
output = "Text"
expression = "draft"
outcomes = { "claude-5.5-opus" = "review_a", "gemini-3.5-flash" = "review_b" }
default_outcome = "fail"
[pipe.review_a]
type = "PipeLLM"
description = "Reviews with one model"
inputs = { draft = "Text" }
output = "Text"
prompt = "@draft"
[pipe.review_b]
type = "PipeLLM"
description = "Reviews with another"
inputs = { draft = "Text" }
output = "Text"
prompt = "@draft"
`).spec;
  const projected = projectStyle(untoned, "simple");
  const route = untoned.nodes.find((node) => node.pipe_code === "route")?.id;
  const branches = projected.edges.filter((edge) => edge.source === route && edge.label);

  it("labels its branch in the neutral tone, never the decision's amber", () => {
    expect(branches.map((edge) => edge.label).sort()).toEqual([
      "Claude 5.5 opus",
      "Gemini 3.5 flash",
    ]);
    for (const edge of branches) {
      expect(edge.labelStyle?.fill).toBe("var(--simple-tone-neutral)");
      expect(edge.style?.stroke).not.toMatch(/caution/);
    }
  });
});

describe("an intent word with no icon", () => {
  // A word the standard does not have, `constructor` among them, a key every
  // plain object's prototype holds: kept in the model, drawn with no icon row.
  const withIntent = (intent: string | null) =>
    buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "read"
[concept.Note]
description = "A note"
refines = "Text"
${intent ? `hints = { intent = "${intent}" }` : ""}
[pipe.read]
type = "PipeLLM"
description = "Reads the note"
inputs = { note = "Note" }
output = "Text"
prompt = "@note"
`).spec;
  const terminal = (spec: ReturnType<typeof withIntent>) => {
    const node = projectStyle(spec, "simple").nodes.find(
      (candidate) =>
        marksOf(candidate.data)?.kind === "terminal" && candidate.data.stuffRole === "input",
    );
    if (!node) throw new Error("no input drawn");
    return node;
  };

  it.each(["constructor", "toString", "sketch"])(
    "keeps %s in the marks and reserves no icon row",
    (word) => {
      const unknown = terminal(withIntent(word));
      expect(marksOf(unknown.data)).toMatchObject({ kind: "terminal", intent: word });
      expect(unknown.data.layoutSize).toEqual(terminal(withIntent(null)).data.layoutSize);
    },
  );

  it("reserves the row for a word that has an icon", () => {
    const known = terminal(withIntent("prose"));
    const bare = terminal(withIntent(null));
    expect(known.data.layoutSize?.height).toBeGreaterThan(bare.data.layoutSize?.height ?? 0);
  });
});

describe("a batch drawn as one step", () => {
  // A batch's own activity words the step it is drawn as, folded or as its
  // branch's single step; without one, the inner step's words apply.
  const batchOf = (batchActivity: string | null) =>
    buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { pages = "Text[]" }
output = "Text"
steps = [{ pipe = "every_page", result = "readings" }, { pipe = "sum_up", result = "summary" }]
[pipe.every_page]
type = "PipeBatch"
description = "Reads the pages"
${batchActivity ? `activity = "${batchActivity}"` : ""}
inputs = { pages = "Text[]" }
output = "Text[]"
branch_pipe_code = "read_page"
input_list_name = "pages"
input_item_name = "page"
[pipe.read_page]
type = "PipeLLM"
description = "Reads a page"
activity = "Reading a page"
inputs = { page = "Text" }
output = "Text"
prompt = "@page"
[pipe.sum_up]
type = "PipeLLM"
description = "Sums up"
inputs = { readings = "Text[]" }
output = "Text"
prompt = "@readings"
`).spec;
  const titles = (spec: GraphSpec, folded: boolean) => {
    const batch = spec.nodes.find((node) => node.pipe_code === "every_page")?.id ?? "";
    const projection = folded
      ? projectStyle(spec, "simple", [batch])
      : projectStyle(spec, "simple", [], [batch]);
    return projection.nodes
      .filter((node) => node.type === NODE_TYPE_SIMPLE_STEP)
      .map((node) => (node.data.simple as { title: string }).title);
  };

  it.each([
    ["opened", false],
    ["folded", true],
  ])("takes the batch's activity when it is %s", (_how, folded) => {
    expect(titles(batchOf("Reading every page"), folded)[0]).toBe("Reading every page");
  });

  it.each([
    ["opened", false],
    ["folded", true],
  ])("takes the inner step's words when the batch states no activity and is %s", (_how, folded) => {
    expect(titles(batchOf(null), folded)[0]).toBe("Reading a page");
  });
});

describe("long titles", () => {
  // A panel review's shape: a decision whose two branches share one long
  // description, and a template step drawn as a dot.
  const panel = buildStaticGraphSpecFromToml(`
domain = "panel"
main_pipe = "review_result"
[concept.ReaderReview]
description = "What one reader says"
[concept.ReaderReview.structure]
struck = { type = "text", description = "What struck the reader", required = true }
[concept.PanelReview]
description = "A reader's review"
[concept.PanelReview.structure]
review = { type = "concept", concept_ref = "ReaderReview", description = "The review", required = true }
[pipe.review_result]
type = "PipeSequence"
description = "Have the reader review the result"
inputs = { reader_model = "Text", pages = "Image[]" }
output = "PanelReview"
steps = [{ pipe = "write_review", result = "review" }, { pipe = "assemble_review", result = "panel_review" }]
[pipe.write_review]
type = "PipeCondition"
description = "Route the reader to the pipe that runs on its model, which the CLI names as reader_model; a model no pipe runs on fails the run"
inputs = { reader_model = "Text", pages = "Image[]" }
output = "ReaderReview"
expression = "reader_model.text"
default_outcome = "fail"
[pipe.write_review.outcomes]
"claude-5.5-opus" = "write_review_on_claude"
"gemini-3.5-flash" = "write_review_on_gemini"
[pipe.write_review_on_claude]
type = "PipeLLM"
description = "The reader looks at what came in, its pictures among it, and at the result as the app shows it, and writes what struck it"
inputs = { pages = "Image[]" }
output = "ReaderReview"
prompt = "@pages"
[pipe.write_review_on_gemini]
type = "PipeLLM"
description = "The reader looks at what came in, its pictures among it, and at the result as the app shows it, and writes what struck it"
inputs = { pages = "Image[]" }
output = "ReaderReview"
prompt = "@pages"
[pipe.assemble_review]
type = "PipeCompose"
description = "Put the reader's review in the panel's output"
inputs = { review = "ReaderReview" }
output = "PanelReview"
[pipe.assemble_review.construct]
review = { from = "review" }
`).spec;
  const projection = projectStyle(panel, "simple");
  const titleOf = (pipeCode: string) => {
    const id = panel.nodes.find((node) => node.pipe_code === pipeCode)?.id;
    const node = projection.nodes.find((candidate) => candidate.id === id);
    return (node?.data.simple as { title: string } | undefined)?.title;
  };

  it("asks the decision in its first clause, short of the word cap", () => {
    expect(titleOf("write_review")).toBe("Route the reader to the pipe that runs on its model");
  });

  it("tells two branches that would read alike apart by their outcomes", () => {
    expect(titleOf("write_review_on_claude")).toBe(
      "The reader looks at what came in, its pictures among it (Claude 5.5 opus)",
    );
    expect(titleOf("write_review_on_gemini")).toBe(
      "The reader looks at what came in, its pictures among it (Gemini 3.5 flash)",
    );
  });

  it("gives a dot's label a second line rather than cutting it", () => {
    const id = panel.nodes.find((node) => node.pipe_code === "assemble_review")?.id;
    const dot = projection.nodes.find((candidate) => candidate.id === id);
    expect(marksOf(dot?.data ?? {})).toMatchObject({ dot: true });
    expect(titleOf("assemble_review")).toBe("Put the reader's review in the panel's output");
    expect(dot?.data.layoutSize?.height).toBeGreaterThan(DOT_SIZE.height);
    expect(dot?.data.layoutSize?.width).toBe(DOT_SIZE.width);
  });
});
