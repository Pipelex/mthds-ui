import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { GraphEdge, GraphNode, GraphSpec } from "@graph/types";
import {
  EDGE_TYPE_SIMPLE_FLOW,
  NODE_TYPE_SIMPLE_BAND,
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_FRAME,
  NODE_TYPE_SIMPLE_JUNCTION,
  NODE_TYPE_SIMPLE_STEP,
} from "@graph/types";
import { bundleSharedReaders } from "@graph/styles/simple/junctions";
import { marksOf } from "@graph/styles/simple/simpleMarks";
import { hasStageBands, stageBands, type StageBandMarks } from "@graph/styles/simple/stageBands";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import {
  everyGroup,
  layoutStyle,
  projectStyle,
  MEANING_METHOD_DIRS,
  type MeaningMethodName,
} from "./styleTestUtils";

// What the simple projection draws
// of the meaning methods once the meaning is laid on: a layout step folded into
// its writer, a combined value's junction, the pulse, and the stage bands.

const ROOT = join(__dirname, "../../../../data/pipelines");

function method(name: MeaningMethodName): GraphSpec {
  return buildStaticGraphSpecFromToml(
    readFileSync(join(ROOT, MEANING_METHOD_DIRS[name], "bundle.mthds"), "utf8"),
  ).spec;
}

function idOf(spec: GraphSpec, pipeCode: string): string {
  const node = spec.nodes.find((candidate) => candidate.pipe_code === pipeCode);
  if (!node) throw new Error(`no node for ${pipeCode}`);
  return node.id;
}

describe("a layout step drawn as part of its writer", () => {
  const spec = method("candidate_shortlist");
  const projected = projectStyle(spec, "simple");
  const rank = idOf(spec, "rank_candidates");
  const print = idOf(spec, "print_shortlist");

  it("drops the layout step and shows its file on the writer", () => {
    expect(projected.nodes.some((node) => node.id === print)).toBe(false);
    const writer = projected.nodes.find((node) => node.id === rank) as GraphNode;
    expect(marksOf(writer.data)).toMatchObject({ kind: "step", fileOut: "xlsx" });
  });

  it("hands the layout step's arrows and stand-ins to the writer", () => {
    expect(projected.edges.some((edge) => edge.source === print || edge.target === print)).toBe(
      false,
    );
    expect(
      projected.edges.some((edge) => edge.source === rank && edge.target.startsWith("stuff_")),
    ).toBe(true);
    expect(projected.standIns?.get(print)).toBe(rank);
  });

  it("leaves a layout step with inputs from elsewhere alone", () => {
    const deck = method("quarterly_review_deck");
    const drawn = projectStyle(deck, "simple").nodes.map((node) => node.id);
    expect(drawn).toContain(idOf(deck, "print_deck"));
    expect(drawn).toContain(idOf(deck, "print_appendix"));
  });
});

describe("a combined value's junction", () => {
  const spec = method("quarterly_review_deck");
  // Opened, as a reader does: with no pipe hint the analyses start folded.
  const groups = spec.nodes.filter((node) => node.kind === "controller").map((node) => node.id);
  const projected = projectStyle(spec, "simple", [], groups);
  const junctions = projected.nodes.filter((node) => node.type === NODE_TYPE_SIMPLE_JUNCTION);

  it("routes the three analyses through one junction to the judgement and the deck", () => {
    expect(junctions).toHaveLength(1);
    const [junction] = junctions;
    const into = projected.edges.filter((edge) => edge.target === junction.id);
    const out = projected.edges.filter((edge) => edge.source === junction.id);
    expect(into.map((edge) => edge.source).sort()).toEqual(
      [
        idOf(spec, "analyse_revenue"),
        idOf(spec, "analyse_churn"),
        idOf(spec, "draft_outlook"),
      ].sort(),
    );
    expect(out.map((edge) => edge.target).sort()).toEqual(
      [idOf(spec, "judge_quarter"), idOf(spec, "print_deck")].sort(),
    );
    expect(into.every((edge) => edge.markerEnd === undefined)).toBe(true);
  });

  it("names the junction after the combined value", () => {
    expect(junctions[0].data.junction).toMatchObject({ label: "Analyses" });
  });

  it("draws no junction where no combined value fans out", () => {
    const claim = projectStyle(method("claim_triage"), "simple");
    expect(claim.nodes.some((node) => node.type === NODE_TYPE_SIMPLE_JUNCTION)).toBe(false);
  });

  it("lets each exit carry the branch results its reader reads, not the combined value", () => {
    const spec = buildStaticGraphSpecFromToml(`
domain = "fan"
main_pipe = "main"

[pipe.main]
type = "PipeSequence"
description = "Analyse both ways, then use both analyses twice"
inputs = { data = "Text" }
output = "Text"
steps = [
  { pipe = "both_ways", result = "analyses" },
  { pipe = "summarise", result = "summary" },
  { pipe = "critique", result = "critique" },
]

[pipe.both_ways]
type = "PipeParallel"
description = "Analyse both ways"
inputs = { data = "Text" }
output = "Text"
add_each_output = true
branches = [
  { pipe = "analyse_risk", result = "risk" },
  { pipe = "analyse_cost", result = "cost" },
]

[pipe.analyse_risk]
type = "PipeLLM"
description = "Analyse the risk"
inputs = { data = "Text" }
output = "Text"
prompt = "Risk of @data"

[pipe.analyse_cost]
type = "PipeLLM"
description = "Analyse the cost"
inputs = { data = "Text" }
output = "Text"
prompt = "Cost of @data"

[pipe.summarise]
type = "PipeLLM"
description = "Summarise both"
inputs = { risk = "Text", cost = "Text" }
output = "Text"
prompt = "Summarise @risk and @cost"

[pipe.critique]
type = "PipeLLM"
description = "Critique both"
inputs = { risk = "Text", cost = "Text" }
output = "Text"
prompt = "Critique @risk and @cost"
`).spec;
    const opened = spec.nodes.filter((node) => node.kind === "controller").map((node) => node.id);
    const projected = projectStyle(spec, "simple", [], opened);
    const junction = projected.nodes.find((node) => node.type === NODE_TYPE_SIMPLE_JUNCTION);
    if (!junction) throw new Error("no junction for the combined value");
    const digestOf = (pipeCode: string) => {
      const digest = spec.nodes.find((node) => node.pipe_code === pipeCode)?.io.outputs[0]?.digest;
      if (!digest) throw new Error(`no output for ${pipeCode}`);
      return digest;
    };
    const results = [digestOf("analyse_risk"), digestOf("analyse_cost")].sort();
    const out = projected.edges.filter((edge) => edge.source === junction.id);
    expect(out.map((edge) => edge.target).sort()).toEqual(
      [idOf(spec, "summarise"), idOf(spec, "critique")].sort(),
    );
    for (const edge of out) expect([...(edge.carries ?? [])].sort()).toEqual(results);
  });
});

describe("a junction for values that travel together", () => {
  const spec = method("bug_report_triage");
  const projected = projectStyle(spec, "simple");
  const shared = projected.nodes.filter((node) => node.id.startsWith("junction:shared:"));

  it("joins the nodes that feed exactly the same readers", () => {
    expect(shared).toHaveLength(1);
    const [junction] = shared;
    const into = projected.edges.filter((edge) => edge.target === junction.id);
    const out = projected.edges.filter((edge) => edge.source === junction.id);
    expect(into).toHaveLength(3);
    expect(into.map((edge) => edge.source)).toContain(idOf(spec, "read_screenshot"));
    expect(out).toHaveLength(2);
    expect(out.map((edge) => edge.target)).toContain(idOf(spec, "classify_report"));
    // No reader is left with a direct arrow from a joined node.
    const joined = new Set(into.map((edge) => edge.source));
    const readers = new Set(out.map((edge) => edge.target));
    expect(
      projected.edges.some((edge) => joined.has(edge.source) && readers.has(edge.target)),
    ).toBe(false);
    expect(junction.data.junction).not.toHaveProperty("label");
  });
});

describe("a shared junction's exits", () => {
  const node = (id: string): GraphNode => ({
    id,
    type: NODE_TYPE_SIMPLE_STEP,
    data: { isPipe: true, isStuff: false, labelText: id },
    position: { x: 0, y: 0 },
  });
  const arrow = (source: string, target: string, digest: string, threaded: boolean): GraphEdge => ({
    id: `${source}->${target}`,
    source,
    target,
    type: EDGE_TYPE_SIMPLE_FLOW,
    carries: [digest],
    ...(threaded
      ? { style: { stroke: "var(--simple-thread)", strokeWidth: 2.25 }, flowPulse: true }
      : { style: { stroke: "var(--simple-edge)" } }),
  });

  it("styles an exit by what it carries, not by which of its sources is on the thread", () => {
    // Both sources are on the thread, but only `writer`'s value is: `folded`, a
    // group on the thread, hands out a value an unrelated inner step wrote.
    const bundled = bundleSharedReaders({
      nodes: ["folded", "writer", "first", "second"].map(node),
      edges: [
        arrow("folded", "first", "aside", false),
        arrow("folded", "second", "aside", false),
        arrow("writer", "first", "draft", true),
        arrow("writer", "second", "draft", true),
      ],
      onThread: (id) => id === "folded" || id === "writer",
      threadValue: (digest) => digest === "draft",
    });
    const exits = bundled.edges.filter((edge) => edge.source.startsWith("junction:shared:"));
    expect(exits).toHaveLength(2);
    for (const exit of exits) {
      expect(exit.carries).toEqual(["aside", "draft"]);
      expect(exit.style?.stroke).toBe("var(--simple-thread)");
      expect(exit.flowPulse).toBe(true);
    }
    const into = bundled.edges.filter((edge) => edge.target.startsWith("junction:shared:"));
    const fromFolded = into.find((edge) => edge.source === "folded");
    expect(fromFolded?.style?.stroke).toBe("var(--simple-edge)");
    expect(fromFolded?.flowPulse).toBeUndefined();
  });
});

describe("the pulse", () => {
  const spec = method("claim_triage");
  const projected = projectStyle(spec, "simple");

  it("runs on a decision's branches and the subject's thread only", () => {
    const decision = idOf(spec, "answer_claim");
    const branches = projected.edges.filter((edge) => edge.source === decision);
    expect(branches.length).toBeGreaterThan(0);
    expect(branches.every((edge) => edge.flowPulse)).toBe(true);
    const policy = projected.edges.filter((edge) => edge.source === "stuff_input:policy");
    expect(policy.length).toBeGreaterThan(0);
    expect(policy.some((edge) => edge.flowPulse)).toBe(false);
  });

  it("folds each write-and-lay-out branch into one step showing its file", () => {
    for (const [code, format] of [
      ["pay_out", "docx"],
      ["send_adjuster", "pdf"],
      ["decline_claim", "pdf"],
    ] as const) {
      const node = projected.nodes.find((candidate) => candidate.id === idOf(spec, code));
      expect(node?.type).toBe(NODE_TYPE_SIMPLE_STEP);
      expect(marksOf(node?.data ?? {})).toMatchObject({ fileOut: format, stage: "delivery" });
    }
  });
});

describe("the author's spelling", () => {
  it("writes the NDA as the author does", () => {
    const projected = projectStyle(method("nda_redline"), "simple");
    const titles = projected.nodes.map((node) => node.data.labelText);
    expect(titles).toContain("NDA");
    expect(titles).toContain("Read the NDA");
    expect(titles.some((title) => /\bNda\b/.test(title))).toBe(false);
  });
});

/** A laid-out step at a flow position, for the band tests (top to bottom). */
function laidStep(id: string, y: number, stage: string, onThread = false): GraphNode {
  return {
    id,
    type: NODE_TYPE_SIMPLE_STEP,
    position: { x: 0, y },
    data: {
      isPipe: true,
      isStuff: false,
      labelText: id,
      _estimatedWidth: 160,
      _estimatedHeight: 60,
      marks: { kind: "step", stage, dot: false, onThread },
    },
  };
}

function bandsOf(nodes: GraphNode[]): StageBandMarks[] {
  return stageBands(nodes, "y").bands.map((node) => node.data.band as StageBandMarks);
}

describe("stage bands", () => {
  it("makes one band per run of rows in one stage, labelled with the stage", () => {
    const { bands } = stageBands(
      [
        laidStep("a", 0, "intake"),
        laidStep("b", 100, "analysis"),
        laidStep("c", 200, "analysis"),
        laidStep("d", 300, "delivery"),
      ],
      "y",
    );
    expect(bands.map((band) => (band.data.band as StageBandMarks).label)).toEqual([
      "Intake",
      "Analysis",
      "Delivery",
    ]);
    expect(bands.every((band) => band.type === NODE_TYPE_SIMPLE_BAND)).toBe(true);
    // Neighbours meet halfway across the gap: 60 is where "a" ends, 100 where "b" starts.
    expect(bands[1].position.y).toBe(80);
  });

  it("labels a mixed row by its majority, a thread step counting double", () => {
    const shifted = (node: GraphNode, x: number) => ({
      ...node,
      position: { ...node.position, x },
    });
    const bands = bandsOf([
      laidStep("a", 0, "intake"),
      laidStep("b", 100, "analysis", true),
      shifted(laidStep("c", 100, "research"), 200),
      laidStep("d", 200, "delivery"),
    ]);
    expect(bands.map((band) => band.stage)).toEqual(["intake", "analysis", "delivery"]);
  });

  it("names the steps that sit in a band of another stage", () => {
    const shifted = (node: GraphNode, x: number) => ({
      ...node,
      position: { ...node.position, x },
    });
    const { strays } = stageBands(
      [
        laidStep("a", 0, "intake"),
        laidStep("b", 100, "analysis", true),
        shifted(laidStep("c", 100, "research"), 200),
        laidStep("d", 200, "analysis"),
        laidStep("e", 300, "delivery"),
      ],
      "y",
    );
    // "c" is outvoted in its row; "d" is in the Analysis band its row joins.
    expect([...strays]).toEqual([["c", "Research"]]);
  });

  it("only moves forward along the arc", () => {
    const bands = bandsOf([
      laidStep("a", 0, "analysis"),
      laidStep("b", 100, "judgment"),
      laidStep("c", 200, "analysis"),
      laidStep("d", 300, "drafting"),
    ]);
    expect(bands.map((band) => band.stage)).toEqual(["analysis", "judgment", "drafting"]);
  });

  it("reads a reversed flow from its far end", () => {
    // Bottom to top: the flow starts at the largest y.
    const { bands } = stageBands(
      [
        laidStep("a", 300, "intake"),
        laidStep("b", 200, "analysis"),
        laidStep("c", 100, "judgment"),
        laidStep("d", 0, "analysis"),
      ],
      "y",
      true,
    );
    const marks = bands.map((band) => band.data.band as StageBandMarks);
    // In coordinate order, the last of the arc first; numbered along the flow.
    expect(marks.map((band) => band.stage)).toEqual(["judgment", "analysis", "intake"]);
    expect(marks.map((band) => band.index)).toEqual([2, 1, 0]);
    // The analysis after the judgment joins the judgment's band, as it does forward.
    expect(bands[0].position.y).toBeLessThan(0);
  });

  it("draws nothing for a single stage or no staged step", () => {
    const single = stageBands([laidStep("a", 0, "analysis"), laidStep("b", 100, "analysis")], "y");
    expect(single.bands).toEqual([]);
    expect(single.strays.size).toBe(0);
    expect(stageBands([], "y").bands).toEqual([]);
  });

  it("are offered on a method whose steps hold two different stages, support aside", () => {
    // Two steps, staged by their own hints.
    const staged = (first: string, second: string) =>
      buildStaticGraphSpecFromToml(`
domain = "stages"
main_pipe = "both"

[pipe.both]
type = "PipeSequence"
description = "Run both steps"
output = "Text"
steps = [{ pipe = "one", result = "first" }, { pipe = "two", result = "second" }]

[pipe.one]
type = "PipeLLM"
description = "Write the first text"
output = "Text"
prompt = "Write."
hints = { stage = "${first}" }

[pipe.two]
type = "PipeLLM"
description = "Write the second text"
inputs = { first = "Text" }
output = "Text"
prompt = "Write from @first"
hints = { stage = "${second}" }
`).spec;
    expect(hasStageBands(staged("analysis", "analysis"))).toBe(false);
    expect(hasStageBands(staged("support", "analysis"))).toBe(false);
    expect(hasStageBands(staged("support", "support"))).toBe(false);
    expect(hasStageBands(staged("analysis", "drafting"))).toBe(true);
  });

  it.each(Object.keys(MEANING_METHOD_DIRS) as MeaningMethodName[])(
    "are offered wherever the drawing has some, folded or not: %s",
    async (name) => {
      const spec = method(name);
      for (const opened of [[], everyGroup(spec)]) {
        const { nodes } = await layoutStyle(spec, "simple", "TB", opened);
        if (stageBands(nodes, "y").bands.length > 0) expect(hasStageBands(spec)).toBe(true);
      }
    },
  );
});

describe("the AI mark", () => {
  it("stays on a model step while the steps without a model are folded away", () => {
    // Folded by default, the claim triage draws only steps that call a model;
    // its layout steps, which do not, still count, so the sparkle stays.
    const spec = method("claim_triage");
    const projected = projectStyle(spec, "simple");
    const assess = projected.nodes.find((node) => node.id === idOf(spec, "assess_coverage"));
    expect(marksOf(assess?.data ?? {})).toMatchObject({ kind: "step", callsModel: true });
  });
});

describe("the foot's metric and evidence marks", () => {
  const stepMarksOf = (name: MeaningMethodName, pipe: string) => {
    const spec = method(name);
    const projected = projectStyle(spec, "simple");
    const node = projected.nodes.find((candidate) => candidate.id === idOf(spec, pipe));
    return { marks: marksOf(node?.data ?? {}), size: node?.data.layoutSize };
  };

  it("names a lone metric and a lone piece of evidence, side by side when they fit", () => {
    const { marks } = stepMarksOf("claim_triage", "extract_claim_details");
    expect(marks).toMatchObject({ metricWords: "amount claimed", footSplit: false });
  });

  it("gives each its own row, and the step its height, when the names do not fit on one", () => {
    const { marks, size } = stepMarksOf("claim_triage", "assess_coverage");
    expect(marks).toMatchObject({
      metricWords: "covered amount",
      evidenceWords: "clauses cited",
      footSplit: true,
    });
    const { size: oneRow } = stepMarksOf("claim_triage", "extract_claim_details");
    expect((size as { height: number }).height).toBeGreaterThan(
      (oneRow as { height: number }).height,
    );
  });

  it("says how many metrics there are when there are several", () => {
    const { marks } = stepMarksOf("quarterly_review_deck", "extract_figures");
    expect(marks).toMatchObject({ metricWords: "4 metrics" });
  });
});

describe("a write-and-layout pair that is its group's whole content", () => {
  const spec = method("claim_triage");
  const group = idOf(spec, "send_adjuster");
  const writer = idOf(spec, "brief_adjuster");
  const layout = idOf(spec, "print_adjuster_brief");
  const nodeOf = (nodes: readonly GraphNode[], id: string) => nodes.find((node) => node.id === id);

  it("folds as one step showing the file, on the thread its inside runs on", () => {
    const { nodes } = projectStyle(spec, "simple");
    expect(nodeOf(nodes, writer)).toBeUndefined();
    expect(marksOf(nodeOf(nodes, group)?.data ?? {})).toMatchObject({
      fileOut: "pdf",
      onThread: true,
      thinksInside: true,
    });
  });

  it("opens on both steps, the file on the layout step alone", () => {
    const { nodes } = projectStyle(spec, "simple", [], [group]);
    expect(marksOf(nodeOf(nodes, writer)?.data ?? {})).toMatchObject({ fileOut: null });
    expect(marksOf(nodeOf(nodes, layout)?.data ?? {})).toMatchObject({ fileOut: "pdf" });
  });
});

describe("a hint that asks for emphasis on plumbing", () => {
  const spec = buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { brief = "Text" }
output = "Text"
steps = [
  { pipe = "stamp", result = "stamped" },
  { pipe = "check", result = "checked" },
  { pipe = "tidy", result = "tidied" },
  { pipe = "write", result = "out" },
]
[pipe.stamp]
type = "PipeCompose"
description = "Stamps the brief"
hints = { stakes = "high" }
inputs = { brief = "Text" }
output = "Text"
template = "Brief: $brief"
[pipe.check]
type = "PipeLLM"
description = "Checks the brief"
hints = { stage = "support", focus = "key" }
inputs = { stamped = "Text" }
output = "Text"
prompt = "@stamped"
[pipe.tidy]
type = "PipeLLM"
description = "Tidies the brief"
hints = { stage = "support" }
inputs = { checked = "Text" }
output = "Text"
prompt = "@checked"
[pipe.write]
type = "PipeLLM"
description = "Writes the answer"
inputs = { tidied = "Text" }
output = "Text"
prompt = "@tidied"
`).spec;
  const projected = projectStyle(spec, "simple");
  const marksOfPipe = (pipeCode: string) =>
    marksOf(projected.nodes.find((node) => node.id === idOf(spec, pipeCode))?.data ?? {});

  it("keeps the card of a support step the method states high stakes for", () => {
    // Guessed support (a PipeCompose step), stated high stakes: the flag needs the card.
    expect(marksOfPipe("stamp")).toMatchObject({ stage: "support", stakes: "high", dot: false });
  });

  it("keeps the card of a step stated support and key", () => {
    expect(marksOfPipe("check")).toMatchObject({ stage: "support", focus: "key", dot: false });
  });

  it("still draws a support step that asks for nothing as a dot", () => {
    expect(marksOfPipe("tidy")).toMatchObject({ stage: "support", dot: true });
  });
});

describe("a merged pair keeps what its steps state", () => {
  const pairSpec = (writerHints: string, layoutHints: string, grouped: boolean) =>
    buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "main"
[concept.Letter]
description = "A letter"
[concept.Letter.structure]
body = { type = "text", description = "Body", hints = { part = "body" } }
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { brief = "Text" }
output = "Text"
steps = [
  ${grouped ? '{ pipe = "send", result = "file" },' : '{ pipe = "write", result = "letter" }, { pipe = "print", result = "file" },'}
  { pipe = "log", result = "logged" },
]
[pipe.send]
type = "PipeSequence"
description = "Writes and prints the letter"
inputs = { brief = "Text" }
output = "Document"
steps = [{ pipe = "write", result = "letter" }, { pipe = "print", result = "file" }]
[pipe.write]
type = "PipeLLM"
description = "Writes the letter"
${writerHints}
inputs = { brief = "Text" }
output = "Letter"
prompt = "@brief"
[pipe.print]
type = "PipeDocGen"
description = "Prints the letter"
${layoutHints}
inputs = { letter = "Letter" }
output = "Document"
format = "pdf"
[pipe.log]
type = "PipeLLM"
description = "Logs the file"
inputs = { file = "Document" }
output = "Text"
prompt = "$file"
`).spec;

  const boxOf = (spec: GraphSpec, pipeCode: string) => {
    const { nodes } = projectStyle(spec, "simple");
    return marksOf(nodes.find((node) => node.id === idOf(spec, pipeCode))?.data ?? {});
  };

  it("carries the layout step's stated stakes and focus onto the writer it folds into", () => {
    const spec = pairSpec("", 'hints = { stakes = "high", focus = "key" }', false);
    const { nodes } = projectStyle(spec, "simple");
    // The layout step is drawn as part of its writer.
    expect(nodes.some((node) => node.id === idOf(spec, "print"))).toBe(false);
    expect(boxOf(spec, "write")).toMatchObject({ fileOut: "pdf", stakes: "high", focus: "key" });
  });

  it("keeps the strongest focus stated across the pair", () => {
    const spec = pairSpec('hints = { focus = "key" }', 'hints = { focus = "minor" }', false);
    expect(boxOf(spec, "write")).toMatchObject({ focus: "key" });
  });

  it("never lets a stated minor replace a stronger focus the writer has by its guess", () => {
    // A judgment step's focus is guessed key; the layout step states minor.
    const judged = pairSpec('hints = { stage = "judgment" }', 'hints = { focus = "minor" }', false);
    expect(boxOf(judged, "write")).toMatchObject({ stage: "judgment", focus: "key" });
    const plain = pairSpec("", 'hints = { focus = "minor" }', false);
    expect(boxOf(plain, "write")).toMatchObject({ focus: "standard" });
  });

  it("keeps the card of a support writer that shows the file it absorbed", () => {
    const spec = pairSpec('hints = { stage = "support" }', "", false);
    expect(boxOf(spec, "write")).toMatchObject({ stage: "support", fileOut: "pdf", dot: false });
  });

  it("carries the writer's and the layout step's stated stakes and focus onto the folded pair group", () => {
    const spec = pairSpec('hints = { stakes = "high" }', 'hints = { focus = "key" }', true);
    expect(boxOf(spec, "send")).toMatchObject({ fileOut: "pdf", stakes: "high", focus: "key" });
  });
});

describe("a support step that produces a file", () => {
  it("keeps its card and its file badge", () => {
    const spec = buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "main"
[concept.Letter]
description = "A letter"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { letter = "Letter" }
output = "Text"
steps = [{ pipe = "print", result = "file" }, { pipe = "log", result = "logged" }]
[pipe.print]
type = "PipeDocGen"
description = "Prints the letter"
hints = { stage = "support" }
inputs = { letter = "Letter" }
output = "Document"
format = "pdf"
[pipe.log]
type = "PipeLLM"
description = "Logs the file"
inputs = { file = "Document" }
output = "Text"
prompt = "$file"
`).spec;
    const { nodes } = projectStyle(spec, "simple");
    const print = nodes.find((node) => node.id === idOf(spec, "print"));
    expect(marksOf(print?.data ?? {})).toMatchObject({
      stage: "support",
      fileOut: "pdf",
      dot: false,
    });
  });
});

describe("the AI mark among emphasised support steps", () => {
  it("counts a support step kept as a card, so a card without a model keeps the sparkles apart", () => {
    const spec = buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { brief = "Text" }
output = "Text"
steps = [
  { pipe = "stamp", result = "stamped" },
  { pipe = "draft", result = "drafted" },
  { pipe = "review", result = "reviewed" },
]
[pipe.stamp]
type = "PipeCompose"
description = "Stamps the brief"
hints = { stakes = "high" }
inputs = { brief = "Text" }
output = "Text"
template = "Brief: $brief"
[pipe.draft]
type = "PipeLLM"
description = "Drafts the answer"
inputs = { stamped = "Text" }
output = "Text"
prompt = "@stamped"
[pipe.review]
type = "PipeLLM"
description = "Reviews the answer"
inputs = { drafted = "Text" }
output = "Text"
prompt = "@drafted"
`).spec;
    const { nodes } = projectStyle(spec, "simple");
    const marksOfPipe = (code: string) =>
      marksOf(nodes.find((node) => node.id === idOf(spec, code))?.data ?? {});
    expect(marksOfPipe("stamp")).toMatchObject({ dot: false, callsModel: false });
    expect(marksOfPipe("draft")).toMatchObject({ callsModel: true });
    expect(marksOfPipe("review")).toMatchObject({ callsModel: true });
  });
});

describe("a batch drawn as one card", () => {
  const spec = buildStaticGraphSpecFromToml(`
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
action = "Read every page"
hints = { stakes = "high", task = "ranking" }
inputs = { pages = "Text[]" }
output = "Text[]"
branch_pipe_code = "read_page"
input_list_name = "pages"
input_item_name = "page"
[pipe.read_page]
type = "PipeLLM"
description = "Reads a page"
hints = { task = "writing", focus = "key" }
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
  const batch = idOf(spec, "every_page");
  const cardOf = (folded: boolean) => {
    const { nodes } = folded
      ? projectStyle(spec, "simple", [batch])
      : projectStyle(spec, "simple", [], [batch]);
    const card = nodes.find(
      (node) =>
        node.type === NODE_TYPE_SIMPLE_STEP &&
        (node.data.simple as { title: string }).title === "Read every page",
    );
    return marksOf(card?.data ?? {});
  };

  it.each([
    ["folded", true],
    ["opened", false],
  ])(
    "takes the batch's stated hints and the branch's where the batch states none, %s",
    (_how, folded) => {
      expect(cardOf(folded)).toMatchObject({ stakes: "high", task: "ranking", focus: "key" });
    },
  );
});

describe("a batch inside a batch", () => {
  const spec = buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { books = "Text[]" }
output = "Text"
steps = [{ pipe = "every_book", result = "readings" }, { pipe = "sum_up", result = "summary" }]
[pipe.every_book]
type = "PipeBatch"
description = "Reads the books"
action = "Read every book"
hints = { stakes = "high", task = "ranking" }
inputs = { books = "Text[]" }
output = "Text[]"
branch_pipe_code = "every_page"
input_list_name = "books"
input_item_name = "book"
[pipe.every_page]
type = "PipeBatch"
description = "Reads the pages"
inputs = { book = "Text[]" }
output = "Text[]"
branch_pipe_code = "read_page"
input_list_name = "book"
input_item_name = "page"
[pipe.read_page]
type = "PipeLLM"
description = "Reads a page"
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

  it("draws the folded inner batch with the outer batch's words and hints when the outer opens", () => {
    const outer = idOf(spec, "every_book");
    const inner = idOf(spec, "every_page");
    const { nodes } = projectStyle(spec, "simple", [inner], [outer]);
    const card = nodes.find((node) => node.id === inner);
    expect((card?.data.simple as { title: string } | undefined)?.title).toBe("Read every book");
    expect(marksOf(card?.data ?? {})).toMatchObject({ stakes: "high", task: "ranking" });
  });
});

describe("an opened batch of several steps", () => {
  const spec = buildStaticGraphSpecFromToml(`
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
action = "Read every page"
hints = { stakes = "high" }
inputs = { pages = "Text[]" }
output = "Text[]"
branch_pipe_code = "page_steps"
input_list_name = "pages"
input_item_name = "page"
[pipe.page_steps]
type = "PipeSequence"
description = "Reads and checks a page"
inputs = { page = "Text" }
output = "Text"
steps = [{ pipe = "read_page", result = "read" }, { pipe = "check_page", result = "checked" }]
[pipe.read_page]
type = "PipeLLM"
description = "Reads a page"
inputs = { page = "Text" }
output = "Text"
prompt = "@page"
[pipe.check_page]
type = "PipeLLM"
description = "Checks a page"
inputs = { read = "Text" }
output = "Text"
prompt = "@read"
[pipe.sum_up]
type = "PipeLLM"
description = "Sums up"
inputs = { readings = "Text[]" }
output = "Text"
prompt = "@readings"
`).spec;
  const batch = idOf(spec, "every_page");

  it("keeps the high-stakes flag on its frame, and on its card once folded again", () => {
    const opened = projectStyle(spec, "simple", [], [batch]).nodes.find(
      (node) => node.id === batch,
    );
    expect(opened?.type).toBe(NODE_TYPE_SIMPLE_FRAME);
    expect(marksOf(opened?.data ?? {})).toEqual({ kind: "frame", stakes: "high" });
    const folded = projectStyle(spec, "simple", [batch]).nodes.find((node) => node.id === batch);
    expect(folded?.type).toBe(NODE_TYPE_SIMPLE_STEP);
    expect(marksOf(folded?.data ?? {})).toMatchObject({ stakes: "high" });
  });
});

describe("a support decision and the bands", () => {
  function laidDecision(id: string, y: number, stage: string): GraphNode {
    return {
      id,
      type: NODE_TYPE_SIMPLE_DECISION,
      position: { x: 0, y },
      data: {
        isPipe: true,
        isStuff: false,
        labelText: id,
        _estimatedWidth: 160,
        _estimatedHeight: 60,
        marks: { kind: "decision", stage, onThread: false, routesOnVerdict: false, asks: false },
      },
    };
  }

  it("never labels a band Support, so later bands keep their stages", () => {
    const bands = bandsOf([
      laidStep("a", 0, "intake"),
      laidDecision("b", 100, "support"),
      laidStep("c", 200, "analysis"),
      laidStep("d", 300, "delivery"),
    ]);
    expect(bands.map((band) => band.stage)).toEqual(["intake", "analysis", "delivery"]);
  });
});
