/**
 * The markers a method writes after a concept, read back from a graph's pipe
 * registry: on the static graph of a method, and on the graph of a run of it
 * that completed with gaps (`data/recorded-runs/stall_labels/`).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { buildGraph } from "@graph/graphBuilders";
import { applyFolds } from "@graph/graphFolds";
import { readSlotMarkers, slotSuffix } from "@graph/slotMarkers";
import type { GraphSpec, PresenceMarker } from "@graph/types";
import { validateGraphSpec } from "@graph/validateGraphSpec";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { runFullPipeline } from "./testUtils";

const RUN_DIR = new URL("../../../data/recorded-runs/stall_labels/", import.meta.url);

function recordedRun(): GraphSpec {
  return JSON.parse(readFileSync(new URL("graphspec.json", RUN_DIR), "utf8")) as GraphSpec;
}

function staticSpec(bundle: string): GraphSpec {
  const { spec, diagnostics } = buildStaticGraphSpecFromToml([bundle]);
  expect(diagnostics).toEqual([]);
  return spec;
}

/** Each value on the canvas as `name: ref`, sorted, a repeated one once. */
function values(spec: GraphSpec): string[] {
  const labels = buildGraph(spec, "bezier").graphData.nodes.flatMap((node) => {
    const label = node.data.labelDescriptor;
    return label?.kind === "stuff" ? [`${label.label}: ${label.concept}`] : [];
  });
  return [...new Set(labels)].sort();
}

/** The pills of one pipe's card, as `name: ref`. */
function pills(spec: GraphSpec, pipeCode: string): { inputs: string[]; outputs: string[] } {
  const card = buildGraph(spec, "bezier").graphData.nodes.find(
    (node) => node.data.pipeCardData?.pipeCode === pipeCode,
  )?.data.pipeCardData;
  if (!card) throw new Error(`no card for ${pipeCode}`);
  const text = (pill: { name: string; concept: string }) => `${pill.name}: ${pill.concept}`;
  return { inputs: card.inputs.map(text), outputs: card.outputs.map(text) };
}

describe("slotSuffix", () => {
  it("writes the marker of a single value", () => {
    expect(slotSuffix(null)).toBe("");
    expect(slotSuffix(undefined, { presence: "plain" })).toBe("");
    expect(slotSuffix(null, { presence: "optional" })).toBe("?");
    expect(slotSuffix(null, { presence: "tolerant" })).toBe("??");
    expect(slotSuffix(null, { presence: "force" })).toBe("!");
  });

  it("writes a list's gaps, which promise no count, and never a presence of the list as a whole", () => {
    expect(slotSuffix(true)).toBe("[]");
    expect(slotSuffix(true, { optional_items: true })).toBe("?[]");
    expect(slotSuffix(3)).toBe("[3]");
    expect(slotSuffix(3, { optional_items: true })).toBe("?[]");
    expect(slotSuffix(true, { presence: "optional" })).toBe("[]");
  });

  it("writes nothing for a presence a newer runtime may add", () => {
    expect(slotSuffix(null, { presence: "constructor" as PresenceMarker })).toBe("");
  });
});

describe("the markers of a run that completed with gaps", () => {
  it("labels each value as the method writes it", () => {
    expect(values(recordedRun())).toEqual([
      "board: Text",
      "labels: Text?[]",
      "stall: Stall",
      "stalls: Stall[]",
      "text: Text??",
    ]);
  });

  it("shows on a card what its own pipe declares", () => {
    expect(pills(recordedRun(), "write_board").inputs).toEqual(["labels: Text?[]"]);
    // The label is `Text??` for the method, by the condition that tolerates its
    // refusal; the pipe writing it always gives one.
    expect(pills(recordedRun(), "write_label").outputs).toEqual(["text: Text"]);
  });

  it("rings the two pipes at fault, and not the sequence one of them stopped", async () => {
    const { appNodes } = await runFullPipeline(recordedRun());
    const ringed = appNodes
      .filter((node) => node.data.pipeCardData?.failingPipe || node.data.failingPipe)
      .map((node) => node.data.pipeCode);
    expect(ringed.sort()).toEqual(["choose_emblem", "label_stall"]);
    expect(appNodes.map((node) => node.data.pipeCode)).toContain("design_emblem");
  });

  it("marks a folded controller's card as an open one: no ring, and what its pipe declares", () => {
    const spec = recordedRun();
    const { graphData, analysis } = buildGraph(spec, "bezier");
    const emblem = spec.nodes.find((node) => node.pipe_code === "design_emblem")!;
    const batch = spec.nodes.find((node) => node.pipe_type === "PipeBatch")!;
    const card = (id: string) =>
      applyFolds(graphData, analysis!, spec, new Set([id])).nodes.find((node) => node.id === id)!
        .data.pipeCardData!;
    expect(card(emblem.id).status).toBe("failed");
    expect("failingPipe" in card(emblem.id)).toBe(false);
    expect(card(batch.id).outputs.map((pill) => pill.concept)).toEqual(["Text?[]"]);
  });
});

describe("the markers of a method that has not run", () => {
  const bundle = readFileSync(new URL("bundle.mthds", RUN_DIR), "utf8");

  it("labels the values the run labels the same way, and those the run did not have", () => {
    expect(values(staticSpec(bundle))).toEqual([
      "board: Text",
      "emblem: Text??",
      "labels: Text?[]",
      "motto: Text?",
      "stall: Stall",
      "stalls: Stall[]",
      "text: Text??",
    ]);
  });

  it("names and marks an input as its pipe declares it, whatever the value is called where it is made", () => {
    expect(pills(staticSpec(bundle), "write_board").inputs).toEqual([
      "labels: Text?[]",
      "emblem: Text?",
      "motto: Text?",
    ]);
  });
});

/** A sequence batching `make` over `things`, then reading the list. */
function batchMethod(options: { things: string; item: string; output: string }): string {
  return `
domain = "batches"
main_pipe = "run"

[pipe.run]
type = "PipeSequence"
description = "Batch, then read"
inputs = { things = "${options.things}" }
output = "Text"
steps = [
  { pipe = "make", batch_over = "things", batch_as = "thing", result = "made" },
  { pipe = "read", result = "read" },
]

[pipe.make]
type = "PipeLLM"
description = "Make"
inputs = { thing = "${options.item}" }
output = "${options.output}"
prompt = "$thing"

[pipe.read]
type = "PipeLLM"
description = "Read"
inputs = { made = "Text[]" }
output = "Text"
prompt = "@made"
`;
}

describe("the list a batch step gives", () => {
  const madeBy = (options: { things: string; item: string; output: string }) =>
    values(staticSpec(batchMethod(options))).find((value) => value.startsWith("made:"));

  it("may have gaps when the pipe it runs tolerates its failure", () => {
    expect(madeBy({ things: "Text[]", item: "Text", output: "Text??" })).toBe("made: Text?[]");
  });

  it("has none when the pipe may give nothing but tolerates no failure", () => {
    expect(madeBy({ things: "Text[]", item: "Text", output: "Text?" })).toBe("made: Text[]");
  });

  it("keeps the gaps of the list it reads when the pipe needs its item", () => {
    expect(madeBy({ things: "Text?[]", item: "Text", output: "Text" })).toBe("made: Text?[]");
  });

  it("fills them when the pipe reads a missing item", () => {
    expect(madeBy({ things: "Text?[]", item: "Text?", output: "Text" })).toBe("made: Text[]");
  });
});

describe("a batch that ends a sequence", () => {
  it("shows on its own card what it gives, and on the value what the sequence declares", () => {
    const spec = staticSpec(`
domain = "ending"
main_pipe = "run"

[pipe.run]
type = "PipeSequence"
description = "Batch last"
inputs = { things = "Text[]" }
output = "Text?[]"
steps = [{ pipe = "make", batch_over = "things", batch_as = "thing", result = "made" }]

[pipe.make]
type = "PipeLLM"
description = "Make"
inputs = { thing = "Text" }
output = "Text"
prompt = "$thing"
`);
    const batch = spec.nodes.find((node) => node.pipe_type === "PipeBatch")!;
    const given = batch.io.outputs[0];
    const markers = readSlotMarkers(spec);
    expect(slotSuffix(given.multiplicity, markers.ofItem(batch, "outputs", given))).toBe("[]");
    expect(slotSuffix(given.multiplicity, markers.ofValue(given.digest))).toBe("?[]");
  });
});

describe("a condition that may give anything", () => {
  it("shows the gaps its outcome declares, on its card and on the value", () => {
    const spec = staticSpec(`
domain = "routing"
main_pipe = "route"

[pipe.route]
type = "PipeCondition"
description = "Route"
inputs = { kind = "Text", things = "Text[]" }
output = "Anything"
expression = "kind.text"
default_outcome = "make_all"

[pipe.route.outcomes]
all = "make_all"

[pipe.make_all]
type = "PipeBatch"
description = "Make each"
inputs = { things = "Text[]" }
output = "Text?[]"
branch_pipe_code = "make"
input_list_name = "things"
input_item_name = "thing"

[pipe.make]
type = "PipeLLM"
description = "Make"
inputs = { thing = "Text" }
output = "Text??"
prompt = "$thing"
`);
    const condition = spec.nodes.find((node) => node.pipe_type === "PipeCondition")!;
    const given = condition.io.outputs[0];
    const markers = readSlotMarkers(spec);
    expect(given.multiplicity).toBe(true);
    expect(slotSuffix(given.multiplicity, markers.ofItem(condition, "outputs", given))).toBe("?[]");
    expect(slotSuffix(given.multiplicity, markers.ofValue(given.digest))).toBe("?[]");
  });
});

describe("a registry entry the validator let through incomplete", () => {
  const BATCH = "stall_labels.label_stall_batch";
  const BRANCH = "stall_labels.label_stall";

  it.each([
    ["a batch naming no branch", BATCH, "branch_pipe_code", undefined],
    ["a batch naming its branch by something else than a ref", BATCH, "branch_pipe_code", 42],
    ["a batch without its parameters", BATCH, "batch_params", undefined],
    ["a branch without an output", BRANCH, "output", undefined],
  ])("draws the graph, the list unmarked: %s", (_case, ref, field, value) => {
    const spec = recordedRun();
    (spec.pipe_registry![ref] as unknown as Record<string, unknown>)[field] = value;
    validateGraphSpec(spec);
    expect(values(spec)).toContain("labels: Text[]");
  });
});

describe("the markers of a value no pipe declares alone", () => {
  it("drops the `!` of the pipe reading a method input, which is that pipe's own", () => {
    const spec = staticSpec(`
domain = "forced"
main_pipe = "read"

[pipe.read]
type = "PipeLLM"
description = "Read"
inputs = { note = "Text!" }
output = "Text"
prompt = "$note"
`);
    expect(values(spec)).toContain("note: Text");
    expect(pills(spec, "read").inputs).toEqual(["note: Text!"]);
  });

  it("reads nothing where the graph carries no registry", () => {
    const spec = recordedRun();
    delete spec.pipe_registry;
    expect(values(spec)).toContain("labels: Text[]");
  });
});
