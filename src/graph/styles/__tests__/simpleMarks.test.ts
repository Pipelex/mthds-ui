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
import {
  applySimpleMarks,
  chipRows,
  fileBadgeSplit,
  marksOf,
} from "@graph/styles/simple/simpleMarks";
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

describe("a site accepting more formats than the badges shown", () => {
  const withFormats = (formats: string) =>
    buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "read"
[concept.Annex]
description = "An annex"
refines = "Document"
hints = { intent = "webpage" }
[pipe.read]
type = "PipeLLM"
description = "Reads the brief and its annex"
output = "Text"
prompt = "$brief $annex"
[pipe.read.inputs]
brief = "Document"
annex = { concept = "Annex", file_formats = ${formats} }
`).spec;
  const annex = (spec: GraphSpec) => {
    const node = projectStyle(spec, "simple").nodes.find(
      (candidate) =>
        marksOf(candidate.data)?.kind === "terminal" &&
        candidate.data.stuffRole === "input" &&
        (candidate.data.simple as { title: string }).title.toLowerCase().includes("annex"),
    );
    if (!node) throw new Error("no annex drawn");
    return node;
  };

  it("keeps every format in the marks", () => {
    const node = annex(withFormats('["pdf", "docx", "xlsx", "csv"]'));
    expect(marksOf(node.data)).toMatchObject({ fileFormats: ["pdf", "docx", "xlsx", "csv"] });
  });

  it("widens the box to its icon row, so the badges and the +N mark show whole", () => {
    const many = annex(withFormats('["pdf", "docx", "xlsx", "csv"]'));
    const one = annex(withFormats('["pdf"]'));
    expect(many.data.layoutSize?.width).toBeGreaterThan(one.data.layoutSize?.width ?? 0);
  });

  it.each([
    [1, { badges: 1, more: 0 }],
    [3, { badges: 3, more: 0 }],
    [4, { badges: 2, more: 2 }],
    [6, { badges: 2, more: 4 }],
  ])("splits %i formats into badges and a +N mark", (count, split) => {
    expect(fileBadgeSplit(count)).toEqual(split);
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

describe("round 3 of the pipe hints' review", () => {
  const stepMarksOf = (spec: GraphSpec, folds: string[] = [], opened: string[] = []) => {
    const idOfCode = (code: string) => spec.nodes.find((node) => node.pipe_code === code)?.id ?? "";
    const projection = projectStyle(spec, "simple", folds.map(idOfCode), opened.map(idOfCode));
    return projection.nodes
      .filter((node) => node.type === NODE_TYPE_SIMPLE_STEP)
      .map((node) => marksOf(node.data))
      .filter((marks) => marks?.kind === "step");
  };

  const batchOfBatch = (outerHints: string) =>
    buildStaticGraphSpecFromToml(`
domain = "wh"
main_pipe = "label_all"
[concept]
Crate = "A crate."
CrateLabel = "A label."
[pipe.label_all]
type = "PipeSequence"
description = "Labels every pallet"
inputs = { pallets = "Crate[]" }
output = "CrateLabel[]"
steps = [{ pipe = "label_every_pallet", result = "labels" }]
[pipe.label_every_pallet]
type = "PipeBatch"
description = "Labels each pallet"
${outerHints}
inputs = { pallets = "Crate[]" }
output = "CrateLabel[]"
branch_pipe_code = "label_every_crate"
input_list_name = "pallets"
input_item_name = "crates"
[pipe.label_every_crate]
type = "PipeBatch"
description = "Labels each crate"
hints = { stakes = "high", task = "decision" }
inputs = { crates = "Crate[]" }
output = "CrateLabel[]"
branch_pipe_code = "label_one_crate"
input_list_name = "crates"
input_item_name = "crate"
[pipe.label_one_crate]
type = "PipeLLM"
description = "Writes the label for a single crate"
inputs = { crate = "Crate" }
output = "CrateLabel"
prompt = "Label $crate."
`).spec;

  it("keeps the inner batch's hints and the innermost step's on an outer batch folded over it", () => {
    const [folded] = stepMarksOf(batchOfBatch(""), ["label_every_pallet"]);
    expect(folded).toMatchObject({
      stakes: "high",
      task: "decision",
      stage: "analysis",
      focus: "standard",
      callsModel: true,
    });
  });

  it("lets the outer batch override only the keys its own hints state", () => {
    const [folded] = stepMarksOf(batchOfBatch('hints = { focus = "key" }'), ["label_every_pallet"]);
    expect(folded).toMatchObject({ stakes: "high", task: "decision", focus: "key" });
  });

  const supportBatch = (batchHints: string) =>
    buildStaticGraphSpecFromToml(`
domain = "wh"
main_pipe = "judge_all"
[concept]
Crate = "A crate."
[concept.Verdict]
description = "A verdict"
[concept.Verdict.structure]
decision = { description = "Keep or drop", required = true, hints = { part = "verdict" }, choices = ["keep", "drop"] }
[pipe.judge_all]
type = "PipeSequence"
description = "Judges every crate"
inputs = { crates = "Crate[]" }
output = "Verdict[]"
steps = [{ pipe = "judge_every_crate", result = "verdicts" }]
[pipe.judge_every_crate]
type = "PipeBatch"
description = "Judges each crate"
hints = ${batchHints}
inputs = { crates = "Crate[]" }
output = "Verdict[]"
branch_pipe_code = "judge_one"
input_list_name = "crates"
input_item_name = "crate"
[pipe.judge_one]
type = "PipeLLM"
description = "Judges one crate"
inputs = { crate = "Crate" }
output = "Verdict"
prompt = "Judge $crate."
`).spec;

  it.each([
    ["opened", [], ["judge_every_crate"]],
    ["folded", ["judge_every_crate"], []],
  ])(
    "guesses the focus again from the stage a batch states, when it is %s",
    (_how, folds, opened) => {
      const [step] = stepMarksOf(supportBatch('{ stage = "support" }'), folds, opened);
      expect(step).toMatchObject({ stage: "support", focus: "minor" });
    },
  );

  it("keeps the focus a batch states over the one its stage would guess", () => {
    const [step] = stepMarksOf(supportBatch('{ stage = "support", focus = "key" }'));
    expect(step).toMatchObject({ stage: "support", focus: "key" });
  });

  it("flags a condition the method states high stakes for on its diamond", () => {
    const spec = buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "route"
[concept.Req]
description = "A request"
[concept.Req.structure]
kind = { type = "text", description = "a or b", required = true }
[pipe.route]
type = "PipeCondition"
description = "Routes the request"
hints = { stakes = "high" }
inputs = { req = "Req" }
output = "Text"
expression = "req.kind"
default_outcome = "fail"
[pipe.route.outcomes]
a = "do_a"
b = "do_b"
[pipe.do_a]
type = "PipeLLM"
description = "Does a"
inputs = { req = "Req" }
output = "Text"
prompt = "a $req"
[pipe.do_b]
type = "PipeLLM"
description = "Does b"
inputs = { req = "Req" }
output = "Text"
prompt = "b $req"
`).spec;
    const decision = projectStyle(spec, "simple").nodes.find(
      (node) => node.type === NODE_TYPE_SIMPLE_DECISION,
    );
    expect(decision && marksOf(decision.data)).toMatchObject({ kind: "decision", stakes: "high" });
  });

  const quoteThinkWrite = (quoteStep: string) =>
    buildStaticGraphSpecFromToml(`
domain = "sp"
main_pipe = "go"
[concept]
Note = "A note."
[pipe.go]
type = "PipeSequence"
description = "Do it"
output = "Text"
steps = [
  ${quoteStep},
  { pipe = "think", result = "thought" },
  { pipe = "write", result = "out" },
]
[pipe.go.inputs]
subject = { concept = "Note", hints = { role = "subject" } }
refs = { concept = "Text[]", hints = { role = "reference" } }
[pipe.read_ref]
type = "PipeCompose"
description = "Quotes a reference"
inputs = { ref = "Text" }
output = "Text"
template = "> $ref"
[pipe.think]
type = "PipeLLM"
description = "Thinks"
inputs = { subject = "Note", ref_pages = "Text[]" }
output = "Text"
prompt = "Think about $subject @ref_pages"
[pipe.write]
type = "PipeLLM"
description = "Writes"
inputs = { thought = "Text" }
output = "Text"
prompt = "Write $thought"
`).spec;
  const sparkles = (spec: GraphSpec) =>
    stepMarksOf(spec).map((step) => step?.kind === "step" && step.callsModel);

  it("counts a support step drawn as a card because it repeats, so the sparkles stay", () => {
    const spec = quoteThinkWrite(
      '{ pipe = "read_ref", batch_over = "refs", batch_as = "ref", result = "ref_pages" }',
    );
    const marks = stepMarksOf(spec);
    // The template step is support, but a card marked "for each", not a dot,
    // and calls no model, so the steps that do keep their sparkle.
    expect(marks.map((step) => step?.kind === "step" && step.dot)).toEqual([false, false, false]);
    expect(sparkles(spec)).toEqual([false, true, true]);
  });

  it("counts a support step that failed, drawn as a card, so the sparkles stay", () => {
    const quoted = '{ pipe = "read_ref", result = "ref_pages" }';
    // Drawn as a dot, the template step is not counted: every card calls a model.
    const dotted = stepMarksOf(quoteThinkWrite(quoted));
    expect(dotted.map((step) => step?.kind === "step" && step.dot)).toEqual([true, false, false]);
    expect(sparkles(quoteThinkWrite(quoted))).toEqual([false, false, false]);
    const spec = quoteThinkWrite(quoted);
    const failed = spec.nodes.find((node) => node.pipe_code === "read_ref");
    if (failed) failed.status = "failed";
    expect(sparkles(spec)).toEqual([false, true, true]);
  });
});
