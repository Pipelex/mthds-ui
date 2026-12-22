import { describe, expect, it } from "vitest";
import type { GraphSpec, PipeSequenceBlueprint } from "@graph/types";
import { BINDING_STEP_TYPE } from "@graph/types";
import {
  contractStepNumbers,
  readingsJoin,
  sharedReading,
  siteOfRunPath,
  specMainPipe,
  withDefaultReadings,
  type DefaultReading,
} from "@graph/defaultReadings";
import {
  buildStaticGraphSpec,
  buildStaticGraphSpecFromToml,
} from "@static-graph/buildStaticGraphSpec";
import { parseMthdsBundle } from "@static-graph/parseMthdsBundle";
import { mergeBundles } from "@static-graph/mergeBundles";
import { DRY_SIMPLE_BATCH } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/dry/pipeline_08";
import { READINGS_MAX_SITES } from "mthds/readings";
import { validateGraphSpec } from "@graph/validateGraphSpec";
import { buildMethodMeaning } from "@graph/styles/simple/meaning";
import { methodReadingsOf } from "@timeline/styles/methodReadings";
import { DRY_NDA_REDLINE } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/dry/pipeline_38";

// How a spec carries the method's default readings (MTHDS, "Default Readings")
// and how they meet its nodes and values: the readings themselves are the
// `mthds` package's, tested there; this tests the join.

/** A sequence that summarizes a text, then batches a check over a list, then routes. */
const METHOD = `
domain      = "notes"
description = "Review notes"
main_pipe   = "review"

[concept]
Note = "A note"

[pipe.review]
type        = "PipeSequence"
description = "Review the notes"
inputs      = { text = "Text", notes = "Note[]", level = "Text" }
output      = "Text"
steps = [
  { pipe = "summarize", result = "summary" },
  { pipe = "check_note", batch_over = "notes", batch_as = "note", result = "checks" },
  { pipe = "route", result = "answer" },
]

[pipe.summarize]
type        = "PipeLLM"
description = "Summarize the text"
hints       = { stakes = "high" }
inputs      = { text = "Text" }
output      = "Text"
prompt      = "@text"

[pipe.check_note]
type        = "PipeLLM"
description = "Check one note"
inputs      = { note = "Note" }
output      = "Text"
prompt      = "@note"

[pipe.route]
type            = "PipeCondition"
description     = "Route on the level"
inputs          = { level = "Text", summary = "Text" }
output          = "Text"
expression      = "level"
outcomes        = { "high risk" = "escalate", "9" = "answer", "1" = "answer" }
default_outcome = "fail"

[pipe.escalate]
type        = "PipeLLM"
description = "Escalate"
inputs      = { summary = "Text" }
output      = "Text"
prompt      = "@summary"

[pipe.answer]
type        = "PipeLLM"
description = "Answer"
inputs      = { summary = "Text" }
output      = "Text"
prompt      = "@summary"
`;

function staticSpec(toml: string): GraphSpec {
  return buildStaticGraphSpecFromToml(toml).spec;
}

function nodeId(spec: GraphSpec, pipeCode: string): string {
  const node = spec.nodes.find((candidate) => candidate.pipe_code === pipeCode);
  if (!node) throw new Error(`no node for ${pipeCode}`);
  return node.id;
}

describe("withDefaultReadings", () => {
  it("reads the method's readings onto the spec, from the pipe it runs", () => {
    const built = buildStaticGraphSpec(mergeBundles([parseMthdsBundle(METHOD).bundle])).spec;
    expect(built.readings).toBeUndefined();
    const spec = withDefaultReadings(built, [METHOD]);
    expect(spec.readings?.mainPipe).toBe("notes.review");
    expect(Object.keys(spec.readings?.sites ?? {})).toContain("notes.review/step_2/item");
    // The spec is otherwise the one given.
    expect(spec.nodes).toBe(built.nodes);
  });

  it("is what the static builder does from texts", () => {
    expect(staticSpec(METHOD).readings).toEqual(
      withDefaultReadings(staticSpec(METHOD), [METHOD]).readings,
    );
  });

  it("reads from another pipe when told to", () => {
    const spec = withDefaultReadings(staticSpec(METHOD), [METHOD], "notes.summarize");
    expect(spec.readings?.mainPipe).toBe("notes.summarize");
  });
});

describe("withDefaultReadings past the standard's bounds", () => {
  // Fifty steps, each a sequence of fifty model steps: more sites than the
  // standard's walk adds (READINGS_MAX_SITES).
  const steps = (pipe: string) =>
    Array.from({ length: 50 }, (_, index) => `  { pipe = "${pipe}", result = "r${index}" },`).join(
      "\n",
    );
  const BIG = `
domain = "big"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { text = "Text" }
output = "Text"
steps = [
${steps("mid")}
]
[pipe.mid]
type = "PipeSequence"
description = "Mid"
inputs = { text = "Text" }
output = "Text"
steps = [
${steps("leaf")}
]
[pipe.leaf]
type = "PipeLLM"
description = "Leaf"
inputs = { text = "Text" }
output = "Text"
prompt = "@text"
`;

  it("reads a walk the standard truncates quickly, says so, and draws it all the same", () => {
    const { spec } = buildStaticGraphSpecFromToml(BIG);
    expect(spec.nodes.length).toBeGreaterThan(READINGS_MAX_SITES);
    const started = performance.now();
    const read = withDefaultReadings(spec, [BIG]);
    expect(performance.now() - started).toBeLessThan(1000);
    const readings = read.readings;
    if (!readings) throw new Error("no readings");
    expect(readings.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      "readings-truncated",
    );
    expect(Object.keys(readings.sites).length).toBeLessThanOrEqual(READINGS_MAX_SITES);
    // The spec still validates, and the meaning model and the timeline read it:
    // the sites the walk did not reach give no reading.
    expect(() => validateGraphSpec(structuredClone(read))).not.toThrow();
    const meaning = buildMethodMeaning(read);
    const steps = Object.values(meaning.steps);
    expect(steps.some((step) => step.read)).toBe(true);
    expect(steps.some((step) => !step.read)).toBe(true);
    expect(() => methodReadingsOf(read)).not.toThrow();
  });
});

describe("withDefaultReadings's entry", () => {
  it("passes no entry for a spec that names none, rather than the texts' main pipe", () => {
    const empty: GraphSpec = {
      ...staticSpec(METHOD),
      nodes: [],
      edges: [],
      pipeline_ref: undefined,
    };
    const readings = withDefaultReadings(empty, [METHOD]).readings;
    expect(readings?.mainPipe).toBeNull();
    expect(readings?.sites).toEqual({});
  });
});

describe("specMainPipe", () => {
  it("names the root node's pipe", () => {
    expect(specMainPipe(staticSpec(METHOD))).toBe("notes.review");
  });

  it("falls back to the pipeline_ref, qualified by its domain", () => {
    const spec: GraphSpec = {
      nodes: [],
      edges: [],
      pipeline_ref: { domain: "notes", main_pipe: "review" },
    };
    expect(specMainPipe(spec)).toBe("notes.review");
    expect(specMainPipe({ nodes: [], edges: [] })).toBeUndefined();
  });
});

describe("contractStepNumbers", () => {
  it("numbers every step its author wrote and skips the binding a dotted batch_over makes", () => {
    const sequence = {
      sequential_sub_pipes: [
        { pipe_code: "a" },
        { kind: "binding", from_path: "x.y", result: "y", is_dotted_batch_over: true },
        { pipe_code: "b" },
        { kind: "binding", from_path: "z.w", result: "w" },
      ],
    } as unknown as PipeSequenceBlueprint;
    expect(contractStepNumbers(sequence)).toEqual([1, null, 2, 3]);
  });
});

describe("siteOfRunPath", () => {
  it("writes every item as `item` and re-encodes an outcome key as a site path does", () => {
    expect(siteOfRunPath("a.b/step_2/item_12/step_1")).toBe("a.b/step_2/item/step_1");
    expect(siteOfRunPath("a.b/outcome_high risk")).toBe("a.b/outcome_high%20risk");
    expect(siteOfRunPath("a.b/outcome_high%20risk")).toBe("a.b/outcome_high%20risk");
    expect(siteOfRunPath("a.b/outcome_100%")).toBe("a.b/outcome_100%25");
  });
});

describe("sharedReading", () => {
  const derived = (value: string, rule: string): DefaultReading<string> =>
    ({ value, source: { from: "derived", rule } }) as DefaultReading<string>;

  it("gives the reading every one gives, value and source alike", () => {
    const one = derived("analysis", "stage.ai-analysis");
    expect(sharedReading([one, derived("analysis", "stage.ai-analysis")])).toBe(one);
  });

  it("gives none where they differ in value or source, or where there are none", () => {
    expect(
      sharedReading([derived("analysis", "stage.ai-analysis"), derived("drafting", "x")]),
    ).toBeNull();
    expect(
      sharedReading([
        derived("review", "stage.other"),
        { value: "review", source: { from: "stated", pipe: "a.b" } },
      ]),
    ).toBeNull();
    expect(sharedReading([])).toBeNull();
  });
});

describe("readingsJoin on a static graph", () => {
  const spec = staticSpec(METHOD);
  const join = readingsJoin(spec);
  if (!join) throw new Error("the static spec carries no readings");

  it("gives nothing for a spec that carries no readings", () => {
    expect(readingsJoin({ ...spec, readings: undefined })).toBeNull();
  });

  it("stands each node at its site, a batch's branch at `item`", () => {
    expect(join.sitesOf(nodeId(spec, "review"))).toEqual(["notes.review"]);
    expect(join.sitesOf(nodeId(spec, "summarize"))).toEqual(["notes.review/step_1"]);
    expect(join.sitesOf(nodeId(spec, "check_note"))).toEqual(["notes.review/step_2/item"]);
    expect(join.sitesOf("no such node")).toEqual([]);
  });

  it("stands an outcome group at the site its first declared key names, encoded", () => {
    expect(join.sitesOf(nodeId(spec, "escalate"))).toEqual([
      "notes.review/step_3/outcome_high%20risk",
    ]);
    // JavaScript lists "1" before "9"; the method declares "9" first.
    expect(join.sitesOf(nodeId(spec, "answer"))).toEqual(["notes.review/step_3/outcome_9"]);
  });

  it("reads a step's keys, stated and derived", () => {
    const step = join.stepOf(nodeId(spec, "summarize"));
    expect(step?.stakes).toEqual({
      value: "high",
      source: { from: "stated", pipe: "notes.summarize" },
    });
    expect(step?.stage?.source).toMatchObject({ from: "derived" });
    expect(join.stepOf("no such node")).toBeNull();
    expect(join.onThreadOf("no such node")).toBeNull();
  });

  it("finds each value's address, a method input and a batch item included", () => {
    const review = spec.nodes.find((node) => node.pipe_code === "review");
    const text = review?.io.inputs.find((input) => input.name === "text")?.digest ?? "";
    expect(join.valueOf(text)?.address).toBe("input:text");
    const check = spec.nodes.find((node) => node.pipe_code === "check_note");
    const item = check?.io.inputs.find((input) => input.name === "note")?.digest ?? "";
    expect(join.valueOf(item)?.address).toBe("notes.review/step_2:item:note");
    expect(join.valueOf("no such digest")).toBeNull();
  });

  it("finds a method input the graph gives no digest under `input:<name>`", () => {
    const bare: GraphSpec = {
      ...spec,
      nodes: spec.nodes.map((node) =>
        node.pipe_code === "review"
          ? {
              ...node,
              io: {
                ...node.io,
                inputs: node.io.inputs.map((input) => ({ ...input, digest: undefined })),
              },
            }
          : node,
      ),
    };
    const value = readingsJoin(bare)?.valueOf("input:text");
    expect(value?.address).toBe("input:text");
    expect(value?.standing.source).toMatchObject({ rule: "standing.method-input" });
  });
});

describe("readingsJoin past an entry the lenient builder skipped", () => {
  const PIPES = `
[pipe.search]
type = "PipeSearch"
description = "Search the web"
inputs = { topic = "Text" }
output = "Text"
prompt = "Search $topic"
[pipe.write]
type = "PipeLLM"
description = "Write the report"
inputs = { topic = "Text" }
output = "Text"
prompt = "Write @topic"
`;
  const sitesByPipe = (spec: GraphSpec) => {
    const join = readingsJoin(spec);
    return Object.fromEntries(
      spec.nodes.map((node): [string, readonly string[]] => [
        node.pipe_code ?? node.id,
        join?.sitesOf(node.id) ?? [],
      ]),
    );
  };

  it("numbers a sequence's later steps by the position the author wrote them at", () => {
    const spec = staticSpec(`
domain = "res"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Search then write"
inputs = { topic = "Text" }
output = "Text"
steps = [
  { result = "nothing" },
  { pipe = "search", result = "found" },
  { pipe = "write", result = "report" },
]
${PIPES}`);
    expect(sitesByPipe(spec)).toMatchObject({
      search: ["res.main/step_2"],
      write: ["res.main/step_3"],
    });
    const write = spec.nodes.find((node) => node.pipe_code === "write");
    expect(readingsJoin(spec)?.stepOf(write?.id ?? "")?.stage?.value).toBe("drafting");
  });

  it("numbers a parallel's later branches by the position the author wrote them at", () => {
    const spec = staticSpec(`
domain = "par"
main_pipe = "fan"
[pipe.fan]
type = "PipeParallel"
description = "Fan"
inputs = { topic = "Text" }
output = "Text"
combined_output = "both"
branches = [
  { result = "nothing" },
  { pipe = "search", result = "found" },
  { pipe = "write", result = "report" },
]
${PIPES}`);
    expect(sitesByPipe(spec)).toMatchObject({
      search: ["par.fan/branch_2"],
      write: ["par.fan/branch_3"],
    });
  });

  it("attaches no site whose pipe is not the node's", () => {
    const spec = staticSpec(METHOD);
    const other = staticSpec(METHOD.replace('pipe = "summarize"', 'pipe = "check_note"'));
    // The first step's site runs check_note in the other text's readings.
    const crossed = { ...spec, readings: other.readings };
    const join = readingsJoin(crossed);
    expect(join?.sitesOf(nodeId(spec, "summarize"))).toEqual([]);
    expect(join?.stepOf(nodeId(spec, "summarize"))).toBeNull();
  });
});

describe("readingsJoin through what a controller's sites write", () => {
  /** The readings join's address for a node's output, by pipe code and output name. */
  const addressOf = (spec: GraphSpec, pipeCode: string) => {
    const join = readingsJoin(spec);
    const node = spec.nodes.find((each) => each.pipe_code === pipeCode);
    const digest = node?.io.outputs[0]?.digest ?? "";
    return join?.valueOf(digest)?.address ?? null;
  };

  it("finds a parallel's combined value whatever `combined_output` names it", () => {
    const spec = staticSpec(`
domain = "par2"
main_pipe = "fan_out"
[concept.Combined]
description = "Combined result"
[pipe.fan_out]
type = "PipeParallel"
description = "Two analyses, combined"
inputs = { text = "Text" }
output = "Combined"
combined_output = "combo"
branches = [
  { pipe = "analyze_a", result = "a" },
  { pipe = "analyze_b", result = "b" },
]
[pipe.analyze_a]
type = "PipeLLM"
description = "A"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
[pipe.analyze_b]
type = "PipeLLM"
description = "B"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`);
    expect(addressOf(spec, "fan_out")).toBe("par2.fan_out:combined");
    expect(
      readingsJoin(spec)?.valueOf(spec.nodes[0].io.outputs[0].digest ?? "")?.standing.value,
    ).toBe("deliverable");
  });

  it("finds a condition's output named after its first outcome, not the default branch", () => {
    const spec = staticSpec(`
domain = "desk"
main_pipe = "route"
[pipe.route]
type            = "PipeCondition"
description     = "Route on the level"
inputs          = { level = "Text", text = "Text" }
output          = "Text"
expression      = "level"
outcomes        = { high = "write_a" }
default_outcome = "write_b"
[pipe.write_a]
type = "PipeSequence"
description = "A"
inputs = { text = "Text" }
output = "Text"
steps = [ { pipe = "w", result = "alpha" } ]
[pipe.write_b]
type = "PipeSequence"
description = "B"
inputs = { text = "Text" }
output = "Text"
steps = [ { pipe = "w", result = "beta" } ]
[pipe.w]
type = "PipeLLM"
description = "w"
inputs = { text = "Text" }
output = "Text"
prompt = "p @text"
`);
    expect(addressOf(spec, "route")).toBe("desk.route:alpha");
    expect(addressOf(spec, "write_b")).toBe("desk.route:alpha");
  });
});

describe("readingsJoin on a run's graph", () => {
  it("joins every node that records its invocation path to that site", () => {
    // The fixture carries the readings a host attaches (`withDefaultReadings`).
    expect(DRY_SIMPLE_BATCH.readings).toBeDefined();
    const join = readingsJoin(DRY_SIMPLE_BATCH);
    if (!join) throw new Error("the run spec carries no readings");
    for (const node of DRY_SIMPLE_BATCH.nodes) {
      if (typeof node.path !== "string") continue;
      expect(join.sitesOf(node.id)).toEqual([siteOfRunPath(node.path)]);
    }
  });

  it("joins a node recorded without a path through every site its pipe runs at", () => {
    const pathless: GraphSpec = {
      ...DRY_SIMPLE_BATCH,
      nodes: DRY_SIMPLE_BATCH.nodes.map(({ path: _path, ...node }) => node),
    };
    const join = readingsJoin(pathless);
    if (!join) throw new Error("the run spec carries no readings");
    const root = pathless.nodes[0];
    expect(join.sitesOf(root.id)).toEqual([join.readings.mainPipe]);
    // Every node with a pipe the readings know stands somewhere, a batch the
    // run names after a pipe of its own included.
    for (const node of pathless.nodes) expect(join.sitesOf(node.id).length).toBeGreaterThan(0);
  });

  it("joins an authored binding step, which a run records with no path, to its site", () => {
    const join = readingsJoin(DRY_NDA_REDLINE);
    if (!join) throw new Error("the run spec carries no readings");
    const bindings = DRY_NDA_REDLINE.nodes.filter((node) => node.pipe_type === BINDING_STEP_TYPE);
    expect(bindings.map((node) => node.path ?? null)).toEqual([null, null]);
    expect(bindings.map((node) => join.sitesOf(node.id))).toEqual([
      ["nda_redline.redline_nda/step_7"],
      ["nda_redline.redline_nda/step_8"],
    ]);
    for (const node of bindings) {
      const value = join.valueOf(node.io.outputs[0].digest ?? "");
      expect(value?.onThread, node.io.outputs[0].name).toBe(true);
    }
  });

  it("joins the binding a dotted batch_over makes to no site", () => {
    const spec = staticSpec(`
domain = "shelf"
main_pipe = "main"
[concept.Catalog]
description = "A catalog"
[concept.Catalog.structure]
pages = { type = "list", item_type = "text", description = "Its pages", required = true }
[pipe.main]
type        = "PipeSequence"
description = "Write each page"
inputs      = { catalog = "Catalog" }
output      = "Text[]"
steps = [ { pipe = "write_page", batch_over = "catalog.pages", batch_as = "page", result = "pages" } ]
[pipe.write_page]
type        = "PipeLLM"
description = "Write a page"
inputs      = { page = "Text" }
output      = "Text"
prompt      = "Write $page"
`);
    const run: GraphSpec = { ...spec, meta: { format: "mthds", mode: "live" } };
    const binding = run.nodes.find((node) => node.pipe_type === BINDING_STEP_TYPE);
    expect(binding).toBeDefined();
    expect(readingsJoin(run)?.sitesOf(binding?.id ?? "")).toEqual([]);
  });

  it("finds every value the run's nodes read and write", () => {
    const join = readingsJoin(DRY_SIMPLE_BATCH);
    if (!join) throw new Error("the run spec carries no readings");
    for (const node of DRY_SIMPLE_BATCH.nodes) {
      for (const item of [...node.io.inputs, ...node.io.outputs]) {
        if (item.digest) expect(join.valueOf(item.digest), item.name).not.toBeNull();
      }
    }
  });
});
