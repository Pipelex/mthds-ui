import { buildGraph } from "@graph/graphBuilders";
import { validateGraphSpec } from "@graph/validateGraphSpec";
import { describe, expect, it } from "vitest";

import type { StaticGraphOptions } from "../buildStaticGraphSpec";
import { buildStaticGraphSpec, buildStaticGraphSpecFromToml } from "../buildStaticGraphSpec";
import { mergeBundles } from "../mergeBundles";
import type { GraphSpec, GraphSpecNode } from "@graph/types";

/** Build from TOML and assert the result passes the GraphViewer boundary validator. */
function build(toml: string | string[], options?: StaticGraphOptions) {
  const { spec, diagnostics } = buildStaticGraphSpecFromToml(toml, options);
  validateGraphSpec(spec);
  return { spec, diagnostics };
}

function nodeById(spec: GraphSpec, id: string): GraphSpecNode {
  const node = spec.nodes.find((candidate) => candidate.id === id);
  if (node === undefined) {
    throw new Error(`node "${id}" not found; have: ${spec.nodes.map((n) => n.id).join(", ")}`);
  }
  return node;
}

function containsEdges(spec: GraphSpec) {
  return spec.edges.filter((edge) => edge.kind === "contains");
}

// ─── Minimal bundle ──────────────────────────────────────────────────────────

const MINIMAL = `
domain = "text_processing"
main_pipe = "summarize"

[concept.Summary]
description = "A text summary"
refines = "Text"

[pipe.summarize]
type = "PipeLLM"
description = "Summarize input text"
inputs = { text = "Text" }
output = "Summary"
prompt = "Summarize: @text"
`;

describe("buildStaticGraphSpec — minimal bundle", () => {
  it("emits one operator node with deterministic ids and digests", () => {
    const { spec, diagnostics } = build(MINIMAL);
    expect(diagnostics).toEqual([]);
    expect(spec.nodes).toHaveLength(1);
    expect(spec.edges).toEqual([]);

    const node = spec.nodes[0];
    expect(node.id).toBe("text_processing.summarize");
    expect(node.kind).toBe("operator");
    expect(node.pipe_type).toBe("PipeLLM");
    expect(node.status).toBe("scheduled");
    expect(node.io.inputs).toEqual([{ name: "text", digest: "input:text", concept: "Text" }]);
    // No invoking step: the output name falls back to snake_case of the concept code.
    expect(node.io.outputs).toEqual([
      { name: "summary", digest: "text_processing.summarize:summary", concept: "Summary" },
    ]);
  });

  it("sets static meta, pipeline_ref, and populated registries", () => {
    const { spec } = build(MINIMAL);
    expect(spec.meta).toEqual({ format: "mthds", mode: "static" });
    expect(spec.pipeline_ref).toEqual({ domain: "text_processing", main_pipe: "summarize" });
    expect(spec.pipe_registry).toHaveProperty("text_processing.summarize");
    expect(spec.concept_registry).toHaveProperty("text_processing.Summary");
    expect(spec.concept_registry).toHaveProperty("native.Text");
  });

  it("emits a static GraphSpec that validates directly", () => {
    const { spec } = buildStaticGraphSpecFromToml(MINIMAL);
    expect(() => validateGraphSpec(spec)).not.toThrow();
    expect(spec.meta).toEqual({ format: "mthds", mode: "static" });
  });

  it("is deterministic across builds", () => {
    const first = build(MINIMAL).spec;
    const second = build(MINIMAL).spec;
    expect(second).toEqual(first);
  });
});

// ─── Sequence ────────────────────────────────────────────────────────────────

const SEQUENCE = `
domain = "seq"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Two-step chain"
inputs = { text = "Text" }
output = "Text"
steps = [
  { pipe = "first", result = "draft" },
  { pipe = "second", result = "final" },
]

[pipe.first]
type = "PipeLLM"
description = "First step"
inputs = { text = "Text" }
output = "Text"
prompt = "p"

[pipe.second]
type = "PipeLLM"
description = "Second step"
inputs = { draft = "Text" }
output = "Text"
prompt = "p"
`;

describe("buildStaticGraphSpec — PipeSequence", () => {
  it("chains step outputs into later step inputs by scope name", () => {
    const { spec, diagnostics } = build(SEQUENCE);
    expect(diagnostics).toEqual([]);

    const first = nodeById(spec, "seq.run_all/step_1");
    const second = nodeById(spec, "seq.run_all/step_2");
    expect(first.io.outputs[0].name).toBe("draft");
    expect(second.io.inputs[0].digest).toBe(first.io.outputs[0].digest);
  });

  it("emits contains edges from the sequence to each step", () => {
    const { spec } = build(SEQUENCE);
    expect(containsEdges(spec).map((edge) => [edge.source, edge.target])).toEqual([
      ["seq.run_all", "seq.run_all/step_1"],
      ["seq.run_all", "seq.run_all/step_2"],
    ]);
  });

  it("carries the last step's digest on the controller output (transparency)", () => {
    const { spec } = build(SEQUENCE);
    const root = nodeById(spec, "seq.run_all");
    const second = nodeById(spec, "seq.run_all/step_2");
    expect(root.kind).toBe("controller");
    expect(root.io.outputs).toEqual(second.io.outputs);
  });

  it("shares the root external input digest with the first consumer", () => {
    const { spec } = build(SEQUENCE);
    const root = nodeById(spec, "seq.run_all");
    const first = nodeById(spec, "seq.run_all/step_1");
    expect(root.io.inputs[0].digest).toBe("input:text");
    expect(first.io.inputs[0].digest).toBe("input:text");
  });
});

// ─── Input slot forms ────────────────────────────────────────────────────────
//
// The standard states the string form and the expanded form equivalent, so the
// strongest assertion available is that the two build the *same graph* — not
// merely that the expanded one builds something. What this guards is an input
// slot silently vanishing from a hinted method: the expanded form used to be
// unparseable, which dropped the slot and with it every edge feeding it.

const SLOT_FORMS_STRING = `
domain = "reading_circle"
main_pipe = "make_card"

[pipe.make_card]
type = "PipeSequence"
description = "Draft the notes, then write the card"
inputs = { title = "Text" }
output = "Text"
steps = [
  { pipe = "draft_notes", result = "notes" },
  { pipe = "write_card", result = "card" },
]

[pipe.draft_notes]
type = "PipeLLM"
description = "Draft the host's notes"
inputs = { title = "Text" }
output = "Text"
prompt = "Notes for @title"

[pipe.write_card]
type = "PipeLLM"
description = "Write the card"
inputs = { title = "Text", notes = "Text?" }
output = "Text"
prompt = "Card from @title and @notes"
`;

const SLOT_FORMS_EXPANDED = SLOT_FORMS_STRING.replace(
  'inputs = { title = "Text", notes = "Text?" }',
  'inputs = { title = "Text", notes = { concept = "Text?" } }',
);

describe("buildStaticGraphSpec — input slot forms", () => {
  it("builds the identical graph from either slot form", () => {
    const stringForm = build(SLOT_FORMS_STRING);
    const expanded = build(SLOT_FORMS_EXPANDED);

    expect(expanded.diagnostics).toEqual([]);
    expect(expanded.spec).toEqual(stringForm.spec);
  });

  it("carries the hints an expanded slot writes on that slot, and nowhere else", () => {
    const hinted = build(
      SLOT_FORMS_STRING.replace(
        'inputs = { title = "Text", notes = "Text?" }',
        'inputs = { title = "Text", notes = { concept = "Text?", hints = { role = "guidance", intent = "prose" } } }',
      ),
    );
    const registry = hinted.spec.pipe_registry ?? {};
    expect(registry["reading_circle.write_card"].inputs.notes.hints).toEqual({
      intent: "prose",
      role: "guidance",
    });
    expect(registry["reading_circle.write_card"].inputs.title).not.toHaveProperty("hints");
    expect(registry["reading_circle.draft_notes"].inputs.title).not.toHaveProperty("hints");

    // The hints change nothing of the dataflow: the slot still reads what the step before wrote.
    const draft = nodeById(hinted.spec, "reading_circle.make_card/step_1");
    const write = nodeById(hinted.spec, "reading_circle.make_card/step_2");
    const notes = write.io.inputs.find((input) => input.name === "notes");
    expect(notes?.digest).toBeDefined();
    expect(notes?.digest).toBe(draft.io.outputs[0].digest);
  });

  it("carries a pipe's action and hints on its registry entry, and its action on its node", () => {
    const { spec } = build(`
domain = "nda"
main_pipe = "review"
[pipe.review]
type = "PipeLLM"
description = "Reviews the NDA"
activity = "Reviewing the NDA"
action = "Review the NDA"
hints = { task = "decision", stakes = "high", zzz = "kept" }
inputs = { nda = "Text" }
output = "Text"
prompt = "@nda"
[pipe.plain]
type = "PipeLLM"
description = "States nothing"
hints = {}
inputs = { nda = "Text" }
output = "Text"
prompt = "@nda"
`);
    const review = spec.pipe_registry?.["nda.review"];
    expect(review?.action).toBe("Review the NDA");
    // As the runtime emits them: keys sorted, an unknown key kept.
    expect(Object.keys(review?.hints ?? {})).toEqual(["stakes", "task", "zzz"]);
    expect(review?.hints).toEqual({ task: "decision", stakes: "high", zzz: "kept" });
    expect(nodeById(spec, "nda.review")).toMatchObject({
      activity: "Reviewing the NDA",
      action: "Review the NDA",
    });
  });

  it("states no action or hints for a pipe that writes none, or an empty table", () => {
    const { spec } = build(SLOT_FORMS_STRING);
    for (const pipe of Object.values(spec.pipe_registry ?? {})) {
      expect(pipe).not.toHaveProperty("action");
      expect(pipe).not.toHaveProperty("hints");
    }
    for (const node of spec.nodes) expect(node).not.toHaveProperty("action");
  });

  it("gives each file site its effective formats: a slot's own, else its concept's; an output its concept's", () => {
    const { spec } = build(`
domain = "legal"
main_pipe = "review"
[concept.Contract]
description = "A contract"
refines = "Document"
file_formats = ["pdf", "docx"]
[concept.SignedContract]
description = "A signed contract"
refines = "Contract"
[concept.Redline]
description = "A redline"
refines = "Document"
file_formats = ["docx"]
[pipe.review]
type = "PipeSequence"
description = "Reviews"
output = "Redline"
steps = [{ pipe = "print", result = "redline" }]
[pipe.review.inputs]
contract = "SignedContract"
annex = { concept = "Contract", file_formats = ["pdf"] }
[pipe.print]
type = "PipeDocGen"
description = "Prints"
inputs = { contract = "SignedContract", annex = "Contract" }
output = "Redline"
format = "docx"
`);
    const registry = spec.pipe_registry ?? {};
    expect(registry["legal.review"].inputs.contract.file_formats).toEqual(["pdf", "docx"]);
    expect(registry["legal.review"].inputs.annex.file_formats).toEqual(["pdf"]);
    expect(registry["legal.print"].inputs.annex.file_formats).toEqual(["pdf", "docx"]);
    expect(registry["legal.review"].output.file_formats).toEqual(["docx"]);
    // The registry states each concept's resolved list once; the concept a site embeds states none.
    expect(spec.concept_registry?.["legal.SignedContract"]?.file_formats).toEqual(["pdf", "docx"]);
    expect(registry["legal.review"].inputs.contract.concept).not.toHaveProperty("file_formats");
  });

  it("reads a format token written twice once, at its first place", () => {
    const { spec } = build(`
domain = "legal"
main_pipe = "review"
[concept.Contract]
description = "A contract"
refines = "Document"
file_formats = ["pdf", "docx", "pdf"]
[pipe.review]
type = "PipeLLM"
description = "Reviews"
output = "Text"
prompt = "$contract"
[pipe.review.inputs]
contract = "Contract"
annex = { concept = "Contract", file_formats = ["docx", "docx", "pdf"] }
`);
    const registry = spec.pipe_registry ?? {};
    expect(spec.concept_registry?.["legal.Contract"]?.file_formats).toEqual(["pdf", "docx"]);
    expect(registry["legal.review"].inputs.contract.file_formats).toEqual(["pdf", "docx"]);
    expect(registry["legal.review"].inputs.annex.file_formats).toEqual(["docx", "pdf"]);
  });

  it("keeps the expanded slot bound to the step that produces it", () => {
    // The bug this guards: a slot written in the expanded form, `{ concept = … }`,
    // used to be dropped, so `write_card` declared only `title` and the notes
    // dataflow vanished from the graph entirely.
    const { spec } = build(SLOT_FORMS_EXPANDED);
    const draft = nodeById(spec, "reading_circle.make_card/step_1");
    const write = nodeById(spec, "reading_circle.make_card/step_2");

    const notes = write.io.inputs.find((input) => input.name === "notes");
    expect(notes).toBeDefined();
    expect(notes?.digest).toBe(draft.io.outputs[0].digest);

    // Presence rides the registry entry, not the io item — and it must survive
    // being written inside `concept`, which is where the expanded form puts it.
    expect(spec.pipe_registry?.["reading_circle.write_card"]?.inputs.notes).toMatchObject({
      concept: { code: "Text", domain_code: "native" },
      presence: "optional",
    });
  });
});

// ─── Parallel ────────────────────────────────────────────────────────────────

const PARALLEL_EACH = `
domain = "par"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Parallel then merge"
inputs = { text = "Text" }
output = "Text"
steps = [
  { pipe = "fan_out" },
  { pipe = "merge", result = "merged" },
]

[pipe.fan_out]
type = "PipeParallel"
description = "Two analyses"
inputs = { text = "Text" }
output = "Composite"
add_each_output = true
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

[pipe.merge]
type = "PipeCompose"
description = "Merge branch outputs"
inputs = { a = "Text", b = "Text" }
output = "Text"
template = "@a @b"
`;

describe("buildStaticGraphSpec — PipeParallel", () => {
  it("walks every branch and exposes the combined output on the controller", () => {
    const { spec, diagnostics } = build(PARALLEL_EACH);
    expect(diagnostics).toEqual([]);

    const parallel = nodeById(spec, "par.run_all/step_1");
    expect(parallel.kind).toBe("controller");
    expect(parallel.io.outputs).toEqual([
      {
        name: "composite",
        digest: "par.run_all/step_1:composite",
        concept: "Composite",
      },
    ]);
    expect(spec.edges.filter((edge) => edge.kind === "parallel_combine")).toHaveLength(2);
  });

  it("binds add_each_output results into the enclosing sequence scope", () => {
    const { spec } = build(PARALLEL_EACH);
    const branchA = nodeById(spec, "par.run_all/step_1/branch_1");
    const branchB = nodeById(spec, "par.run_all/step_1/branch_2");
    const merge = nodeById(spec, "par.run_all/step_2");
    expect(merge.io.inputs.map((item) => item.digest)).toEqual([
      branchA.io.outputs[0].digest,
      branchB.io.outputs[0].digest,
    ]);
  });
});

const PARALLEL_COMBINED = `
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
`;

describe("buildStaticGraphSpec — PipeParallel combined_output", () => {
  it("mints the combined stuff and wires parallel_combine edges from each branch", () => {
    const { spec, diagnostics } = build(PARALLEL_COMBINED);
    expect(diagnostics).toEqual([]);

    const parallel = nodeById(spec, "par2.fan_out");
    expect(parallel.io.outputs).toEqual([
      { name: "combo", digest: "par2.fan_out:combo", concept: "Combined" },
    ]);

    const combineEdges = spec.edges.filter((edge) => edge.kind === "parallel_combine");
    expect(combineEdges).toHaveLength(2);
    for (const edge of combineEdges) {
      expect(edge.target).toBe("par2.fan_out");
      expect(edge.target_stuff_digest).toBe("par2.fan_out:combo");
    }
    expect(combineEdges.map((edge) => edge.source)).toEqual([
      "par2.fan_out/branch_1",
      "par2.fan_out/branch_2",
    ]);
  });

  it("names the combined stuff from the step result when combined_output is absent", () => {
    const { spec, diagnostics } = build(`
domain = "par3"
main_pipe = "run"

[concept.Combined]
description = "Combined result"

[pipe.run]
type = "PipeSequence"
description = "Run the fan-out"
inputs = { text = "Text" }
output = "Combined"
steps = [{ pipe = "fan_out", result = "merged" }]

[pipe.fan_out]
type = "PipeParallel"
description = "Two analyses"
inputs = { text = "Text" }
output = "Combined"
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
    expect(diagnostics).toEqual([]);
    expect(nodeById(spec, "par3.run/step_1").io.outputs).toEqual([
      { name: "merged", digest: "par3.run/step_1:merged", concept: "Combined" },
    ]);
  });

  it("falls back to the output concept name for a top-level parallel", () => {
    const { spec, diagnostics } = build(`
domain = "par4"
main_pipe = "fan_out"

[concept.Combined]
description = "Combined result"

[pipe.fan_out]
type = "PipeParallel"
description = "Two analyses"
inputs = { text = "Text" }
output = "Combined"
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
    expect(diagnostics).toEqual([]);
    expect(nodeById(spec, "par4.fan_out").io.outputs).toEqual([
      { name: "combined", digest: "par4.fan_out:combined", concept: "Combined" },
    ]);
  });
});

// ─── Typeless signature (pipelex 0.41 contract) ──────────────────────────────
// Regression guard for the user-visible half: before the fix `normalizePipe`
// dropped a typeless signature, so `resolvePipeRef` returned unresolved,
// `walkPipe` returned null, and `finishSequence` made the whole step — node and
// edges — vanish from the graph.

describe("buildStaticGraphSpec — typeless signature", () => {
  it("renders a step whose target is a typeless signature", () => {
    const { spec, diagnostics } = build(`
domain = "sig"
main_pipe = "screen"

[concept.Scorecard]
description = "A scorecard"

[pipe.screen]
type = "PipeSequence"
description = "Run a method with a declared-but-unimplemented step"
inputs = { job_offer = "Text" }
output = "Scorecard"
steps = [{ pipe = "build_scorecard", result = "scorecard" }]

[pipe.build_scorecard]
description = "Build a scorecard from the job offer"
inputs = { job_offer = "Text" }
output = "Scorecard"
signature_for = "PipeLLM"
`);
    expect(diagnostics).toEqual([]);

    const step = nodeById(spec, "sig.screen/step_1");
    expect(step.pipe_type).toBe("PipeSignature");
    expect(step.pipe_code).toBe("build_scorecard");
    expect(step.io.outputs).toEqual([
      { name: "scorecard", digest: "sig.screen/step_1:scorecard", concept: "Scorecard" },
    ]);

    // The containing sequence still owns the step.
    expect(
      spec.edges.some(
        (edge) =>
          edge.kind === "contains" && edge.source === "sig.screen" && edge.target === step.id,
      ),
    ).toBe(true);
  });
});

// ─── Condition ───────────────────────────────────────────────────────────────

const CONDITION = `
domain = "cond"
main_pipe = "route"

[pipe.route]
type = "PipeCondition"
description = "Route by language"
inputs = { classified = "Text" }
output = "Text"
expression = "classified.language"
outcomes = { english = "passthrough", weird = "fail" }
default_outcome = "translate"

[pipe.passthrough]
type = "PipeCompose"
description = "Pass through"
inputs = { classified = "Text" }
output = "Text"
template = "@classified"

[pipe.translate]
type = "PipeLLM"
description = "Translate"
inputs = { classified = "Text" }
output = "Text"
prompt = "p"
`;

describe("buildStaticGraphSpec — PipeCondition", () => {
  it("walks every outcome plus the default, skipping fail/continue", () => {
    const { spec, diagnostics } = build(CONDITION);
    expect(diagnostics).toEqual([]);
    expect(spec.nodes.map((node) => node.id)).toEqual([
      "cond.route",
      "cond.route/outcome_english",
      "cond.route/default",
    ]);
  });

  it("labels contains edges and tags children with the outcome value", () => {
    const { spec } = build(CONDITION);
    expect(containsEdges(spec).map((edge) => [edge.target, edge.label])).toEqual([
      ["cond.route/outcome_english", "english"],
      ["cond.route/default", "default"],
    ]);
    expect(nodeById(spec, "cond.route/outcome_english").tags).toEqual({ outcome: "english" });
    expect(nodeById(spec, "cond.route/default").tags).toEqual({ outcome: "default" });
  });

  it("makes the controller's output one stuff that every outcome produces", () => {
    const { spec } = build(CONDITION);
    const shared = [{ name: "text", digest: "cond.route:text", concept: "Text" }];
    expect(nodeById(spec, "cond.route").io.outputs).toEqual(shared);
    expect(nodeById(spec, "cond.route/outcome_english").io.outputs).toEqual(shared);
    expect(nodeById(spec, "cond.route/default").io.outputs).toEqual(shared);
  });
});

// ─── Batch ───────────────────────────────────────────────────────────────────

const BATCH_DECLARED = `
domain = "batch"
main_pipe = "summarize_all"

[concept.PageSummary]
description = "Summary of one page"
refines = "Text"

[pipe.summarize_all]
type = "PipeBatch"
description = "Summarize each page"
inputs = { pages = "Page[]" }
output = "PageSummary[]"
branch_pipe_code = "summarize_page"
input_list_name = "pages"
input_item_name = "page"

[pipe.summarize_page]
type = "PipeLLM"
description = "Summarize one page"
inputs = { page = "Page" }
output = "PageSummary"
prompt = "p"
`;

describe("buildStaticGraphSpec — PipeBatch", () => {
  it("walks one representative branch with the item bound", () => {
    const { spec, diagnostics } = build(BATCH_DECLARED);
    expect(diagnostics).toEqual([]);

    expect(spec.nodes.map((node) => node.id)).toEqual([
      "batch.summarize_all",
      "batch.summarize_all/item",
    ]);
    const branch = nodeById(spec, "batch.summarize_all/item");
    expect(branch.io.inputs).toEqual([
      { name: "page", digest: "batch.summarize_all:item:page", concept: "Page" },
    ]);
  });

  it("emits batch_item and batch_aggregate edges with the wiring digests", () => {
    const { spec } = build(BATCH_DECLARED);
    const batch = nodeById(spec, "batch.summarize_all");
    const branch = nodeById(spec, "batch.summarize_all/item");

    const item = spec.edges.find((edge) => edge.kind === "batch_item");
    expect(item).toMatchObject({
      source: batch.id,
      target: branch.id,
      source_stuff_digest: "input:pages",
      target_stuff_digest: "batch.summarize_all:item:page",
    });

    const aggregate = spec.edges.find((edge) => edge.kind === "batch_aggregate");
    expect(aggregate).toMatchObject({
      source: branch.id,
      target: batch.id,
      source_stuff_digest: branch.io.outputs[0].digest,
      target_stuff_digest: batch.io.outputs[0].digest,
    });
    // The aggregate is a fresh list stuff, not the branch's.
    expect(batch.io.outputs[0].digest).not.toBe(branch.io.outputs[0].digest);
  });

  it("tags the batch card with declared list multiplicity", () => {
    const { spec } = build(BATCH_DECLARED);
    expect(nodeById(spec, "batch.summarize_all").tags).toMatchObject({
      batch_multiplicity: "xmany",
    });
    expect(nodeById(spec, "batch.summarize_all/item").tags).toMatchObject({
      batch_multiplicity: "xmany",
    });
  });

  it("tags exact list multiplicity as xN", () => {
    const toml = `
domain = "batch_exact"
main_pipe = "summarize_all"

[pipe.summarize_all]
type = "PipeBatch"
description = "Summarize each fixed page"
inputs = { pages = "Page[3]" }
output = "Text[]"
branch_pipe_code = "summarize_page"
input_list_name = "pages"
input_item_name = "page"

[pipe.summarize_page]
type = "PipeLLM"
description = "Summarize one page"
inputs = { page = "Page" }
output = "Text"
prompt = "p"
`;
    const { spec } = build(toml);
    expect(nodeById(spec, "batch_exact.summarize_all").tags).toMatchObject({
      batch_multiplicity: "x3",
    });
  });
});

const BATCH_INLINE = `
domain = "inline"
main_pipe = "run_all"

[concept.Record]
description = "A record"

[concept.Enriched]
description = "An enriched record"

[pipe.run_all]
type = "PipeSequence"
description = "Load then enrich each"
inputs = { document = "Document" }
output = "Enriched[]"
steps = [
  { pipe = "load_records", result = "records" },
  { pipe = "enrich_one", batch_over = "records", batch_as = "record", result = "enriched" },
]

[pipe.load_records]
type = "PipeLLM"
description = "Load records"
inputs = { document = "Document" }
output = "Record[]"
prompt = "p"

[pipe.enrich_one]
type = "PipeLLM"
description = "Enrich one record"
inputs = { record = "Record" }
output = "Enriched"
prompt = "p"
`;

describe("buildStaticGraphSpec — inline batch_over step", () => {
  it("materializes a synthetic PipeBatch node mirroring the runtime", () => {
    const { spec, diagnostics } = build(BATCH_INLINE);
    expect(diagnostics).toEqual([]);

    const batch = nodeById(spec, "inline.run_all/step_2");
    expect(batch.pipe_type).toBe("PipeBatch");
    expect(batch.pipe_code).toBe("enrich_one_batch");
    expect(batch.kind).toBe("controller");
    expect(batch.description).toBe("Batch processing for enrich_one");
    expect(spec.pipe_registry).toHaveProperty("inline.enrich_one_batch");

    const loader = nodeById(spec, "inline.run_all/step_1");
    expect(batch.io.inputs[0].digest).toBe(loader.io.outputs[0].digest);

    const branch = nodeById(spec, "inline.run_all/step_2/item");
    expect(branch.pipe_code).toBe("enrich_one");
    // The minted item carries the list's element concept.
    expect(branch.io.inputs[0]).toMatchObject({ name: "record", concept: "Record" });
    expect(batch.tags).toMatchObject({ batch_multiplicity: "xmany" });
    expect(branch.tags).toMatchObject({ batch_multiplicity: "xmany" });
  });

  it("names the aggregate after the step result and binds it downstream", () => {
    const { spec } = build(BATCH_INLINE);
    const batch = nodeById(spec, "inline.run_all/step_2");
    expect(batch.io.outputs[0].name).toBe("enriched");
    const root = nodeById(spec, "inline.run_all");
    expect(root.io.outputs).toEqual(batch.io.outputs);
  });

  it("gives repeated inline batches over the same pipe distinct registry entries", () => {
    const toml = `
domain = "twice"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Batches the same pipe over two different lists"
inputs = { first_list = "Text[]", second_list = "Text[]" }
output = "Text[]"
steps = [
  { pipe = "work", batch_over = "first_list", batch_as = "item", result = "first_out" },
  { pipe = "work", batch_over = "second_list", batch_as = "element", result = "second_out" },
]

[pipe.work]
type = "PipeLLM"
description = "Work on one item"
inputs = { item = "Text" }
output = "Text"
prompt = "p"
`;
    const { spec, diagnostics } = build(toml);
    expect(diagnostics).toEqual([]);
    const firstBatch = nodeById(spec, "twice.run_all/step_1");
    const secondBatch = nodeById(spec, "twice.run_all/step_2");
    expect(firstBatch.pipe_code).toBe("work_batch");
    expect(secondBatch.pipe_code).toBe("work_batch_2");
    // Each node's registry entry carries its own batch wiring (the detail
    // panel resolves blueprints by `domain.pipe_code`).
    const registry = spec.pipe_registry ?? {};
    expect(registry["twice.work_batch"]).toMatchObject({
      batch_params: { input_list_stuff_name: "first_list", input_item_stuff_name: "item" },
    });
    expect(registry["twice.work_batch_2"]).toMatchObject({
      batch_params: { input_list_stuff_name: "second_list", input_item_stuff_name: "element" },
    });
  });

  it("reuses one registry entry for identical repeated inline batches", () => {
    const toml = `
domain = "same"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Batches the same pipe the same way twice"
inputs = { items = "Text[]" }
output = "Text[]"
steps = [
  { pipe = "work", batch_over = "items", batch_as = "item", result = "first_out" },
  { pipe = "work", batch_over = "items", batch_as = "item", result = "second_out" },
]

[pipe.work]
type = "PipeLLM"
description = "Work on one item"
inputs = { item = "Text" }
output = "Text"
prompt = "p"
`;
    const { spec, diagnostics } = build(toml);
    expect(diagnostics).toEqual([]);
    expect(nodeById(spec, "same.run_all/step_1").pipe_code).toBe("work_batch");
    expect(nodeById(spec, "same.run_all/step_2").pipe_code).toBe("work_batch");
    expect(spec.pipe_registry).not.toHaveProperty("same.work_batch_2");
  });

  it("strips a dependency alias from the synthetic batch code", () => {
    const toml = `
domain = "aliasbatch"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Batches an external dependency pipe"
inputs = { items = "Text[]" }
output = "Text[]"
steps = [{ pipe = "helpers->clean_text", batch_over = "items", batch_as = "item", result = "cleaned" }]
`;
    const { spec, diagnostics } = build(toml);
    expect(diagnostics).toEqual([]);
    const batch = nodeById(spec, "aliasbatch.run_all/step_1");
    expect(batch.pipe_code).toBe("clean_text_batch");
    const branch = nodeById(spec, "aliasbatch.run_all/step_1/item");
    expect(branch.pipe_type).toBe("PipeSignature");
  });
});

// ─── Nesting ─────────────────────────────────────────────────────────────────

// ─── Stuff multiplicity ──────────────────────────────────────────────────────

const CV_SCREENING = `
domain = "screening"
main_pipe = "screen_cvs"

[concept.Match]
description = "How one CV matches the offer"

[pipe.screen_cvs]
type = "PipeSequence"
description = "Screen every CV against the offer"
inputs = { cvs = "Document[]", job_offer = "Document" }
output = "Match[]"
steps = [
  { pipe = "screen_one", batch_over = "cvs", batch_as = "cv", result = "matches" },
]

[pipe.screen_one]
type = "PipeLLM"
description = "Screen one CV"
inputs = { cv = "Document", job_offer = "Document" }
output = "Match"
prompt = "p"
`;

describe("buildStaticGraphSpec — stuff multiplicity", () => {
  it("carries a list input's multiplicity onto its io item", () => {
    const { spec } = build(CV_SCREENING);
    const root = nodeById(spec, "screening.screen_cvs");
    expect(root.io.inputs).toEqual([
      { name: "cvs", digest: "input:cvs", concept: "Document", multiplicity: true },
      // A single-valued io item carries no multiplicity key at all.
      { name: "job_offer", digest: "input:job_offer", concept: "Document" },
    ]);
  });

  it("marks the batch aggregate as a list and the batch item as single", () => {
    const { spec } = build(CV_SCREENING);
    const batch = nodeById(spec, "screening.screen_cvs/step_1");
    expect(batch.io.inputs[0]).toMatchObject({ name: "cvs", multiplicity: true });
    expect(batch.io.outputs[0]).toMatchObject({ name: "matches", multiplicity: true });

    const branch = nodeById(spec, "screening.screen_cvs/step_1/item");
    const item = branch.io.inputs.find((input) => input.name === "cv");
    expect(item).toBeDefined();
    expect(item).not.toHaveProperty("multiplicity");
  });

  it("carries a fixed count, and reads a count of one as single", () => {
    const toml = `
domain = "counts"
main_pipe = "draw"

[pipe.draw]
type = "PipeLLM"
description = "Draw from a fixed set"
inputs = { pages = "Page[3]", cover = "Image[1]" }
output = "Text"
prompt = "p"
`;
    const { spec } = build(toml);
    const draw = nodeById(spec, "counts.draw");
    expect(draw.io.inputs.find((input) => input.name === "pages")?.multiplicity).toBe(3);
    // `Image[1]` is a way of writing `Image`, never a one-item list.
    expect(draw.io.inputs.find((input) => input.name === "cover")).not.toHaveProperty(
      "multiplicity",
    );
  });

  it("carries a controller invocation's nb_output down to the step that produces its output", () => {
    // The runtime copies a step's run params, its output multiplicity included,
    // into the steps of the sequence it invokes and into a condition's outcome.
    const toml = `
domain = "ideas"
main_pipe = "brainstorm"

[concept.Idea]
description = "A product idea"

[pipe.brainstorm]
type = "PipeSequence"
description = "Brainstorm three ideas"
inputs = { topic = "Text" }
output = "Idea[3]"
steps = [{ pipe = "draft_seq", result = "ideas", nb_output = 3 }]

[pipe.draft_seq]
type = "PipeSequence"
description = "Draft an idea"
inputs = { topic = "Text" }
output = "Idea"
steps = [{ pipe = "write_idea", result = "idea" }]

[pipe.write_idea]
type = "PipeLLM"
description = "Write one idea"
inputs = { topic = "Text" }
output = "Idea"
prompt = "p"
`;
    const { spec } = build(toml);
    const writer = nodeById(spec, "ideas.brainstorm/step_1/step_1");
    expect(writer.io.outputs[0]).toMatchObject({ concept: "Idea", multiplicity: 3 });
    // The controllers expose the same stuff, so they carry the same marker.
    expect(nodeById(spec, "ideas.brainstorm").io.outputs[0].multiplicity).toBe(3);
  });
});

const NESTED = `
domain = "nest"
main_pipe = "outer"

[pipe.outer]
type = "PipeSequence"
description = "Outer"
inputs = { text = "Text" }
output = "Composite"
steps = [{ pipe = "middle", result = "out" }]

[pipe.middle]
type = "PipeParallel"
description = "Middle"
inputs = { text = "Text" }
output = "Composite"
add_each_output = true
branches = [{ pipe = "inner", result = "x" }]

[pipe.inner]
type = "PipeSequence"
description = "Inner"
inputs = { text = "Text" }
output = "Text"
steps = [{ pipe = "leaf", result = "y" }]

[pipe.leaf]
type = "PipeLLM"
description = "Leaf"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`;

describe("buildStaticGraphSpec — nesting", () => {
  it("builds invocation-path ids through controller layers", () => {
    const { spec, diagnostics } = build(NESTED);
    expect(diagnostics).toEqual([]);
    expect(spec.nodes.map((node) => node.id)).toEqual([
      "nest.outer",
      "nest.outer/step_1",
      "nest.outer/step_1/branch_1",
      "nest.outer/step_1/branch_1/step_1",
    ]);
    // Sequence controllers stay transparent, while parallel controllers expose
    // their own combined output.
    const leaf = nodeById(spec, "nest.outer/step_1/branch_1/step_1");
    expect(nodeById(spec, "nest.outer/step_1/branch_1").io.outputs[0].digest).toBe(
      leaf.io.outputs[0].digest,
    );
    expect(nodeById(spec, "nest.outer/step_1").io.outputs[0].digest).toBe("nest.outer/step_1:out");
    expect(nodeById(spec, "nest.outer").io.outputs[0].digest).toBe("nest.outer/step_1:out");
  });
});

// ─── Repeated invocation ─────────────────────────────────────────────────────

const REPEATED = `
domain = "rep"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Same pipe twice"
inputs = { text = "Text" }
output = "Text"
steps = [
  { pipe = "work", result = "first" },
  { pipe = "work", result = "second" },
]

[pipe.work]
type = "PipeLLM"
description = "Work"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`;

describe("buildStaticGraphSpec — repeated invocation", () => {
  it("emits two nodes with distinct ids and distinct output digests", () => {
    const { spec, diagnostics } = build(REPEATED);
    expect(diagnostics).toEqual([]);
    const first = nodeById(spec, "rep.run_all/step_1");
    const second = nodeById(spec, "rep.run_all/step_2");
    expect(first.pipe_code).toBe("work");
    expect(second.pipe_code).toBe("work");
    expect(first.io.outputs[0].digest).not.toBe(second.io.outputs[0].digest);
  });
});

// ─── Cycles ──────────────────────────────────────────────────────────────────

const CYCLIC = `
domain = "cyc"
main_pipe = "ping"

[pipe.ping]
type = "PipeSequence"
description = "Ping"
inputs = { text = "Text" }
output = "Text"
steps = [{ pipe = "pong", result = "a" }]

[pipe.pong]
type = "PipeSequence"
description = "Pong"
inputs = { text = "Text" }
output = "Text"
steps = [{ pipe = "ping", result = "b" }]
`;

describe("buildStaticGraphSpec — cycle guard", () => {
  it("stops expansion at the repeated ref and renders it as a leaf", () => {
    const { spec, diagnostics } = build(CYCLIC);
    expect(spec.nodes.map((node) => node.id)).toEqual([
      "cyc.ping",
      "cyc.ping/step_1",
      "cyc.ping/step_1/step_1",
    ]);
    // The repeated "ping" is a controller by type but has no children.
    const leaf = nodeById(spec, "cyc.ping/step_1/step_1");
    expect(leaf.pipe_type).toBe("PipeSequence");
    expect(containsEdges(spec).some((edge) => edge.source === leaf.id)).toBe(false);
    expect(leaf.io.outputs).toHaveLength(1);
    expect(diagnostics.some((diagnostic) => diagnostic.code === "cyclic-pipe-ref")).toBe(true);
  });
});

// ─── Best-effort paths ───────────────────────────────────────────────────────

const BROKEN_REF = `
domain = "wip"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Sequence with a missing step"
inputs = { text = "Text" }
output = "Text"
steps = [
  { pipe = "does_not_exist", result = "a" },
  { pipe = "works", result = "b" },
]

[pipe.works]
type = "PipeLLM"
description = "Works"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`;

describe("buildStaticGraphSpec — best effort", () => {
  it("skips an unresolvable step and keeps walking", () => {
    const { spec, diagnostics } = build(BROKEN_REF);
    expect(spec.nodes.map((node) => node.id)).toEqual(["wip.run_all", "wip.run_all/step_2"]);
    expect(diagnostics).toEqual([
      expect.objectContaining({ code: "unresolved-pipe-ref", severity: "warning" }),
    ]);
    // The sequence output falls to the surviving step.
    const root = nodeById(spec, "wip.run_all");
    expect(root.io.outputs[0].digest).toBe("wip.run_all/step_2:b");
  });

  it("renders a dependency alias ref as an opaque PipeSignature leaf", () => {
    const toml = `
domain = "dep"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Uses a dependency"
inputs = { text = "Text" }
output = "Text"
steps = [{ pipe = "helpers->clean_text", result = "cleaned" }]
`;
    const { spec, diagnostics } = build(toml);
    expect(diagnostics).toEqual([]);
    const leaf = nodeById(spec, "dep.run_all/step_1");
    expect(leaf.pipe_type).toBe("PipeSignature");
    expect(leaf.kind).toBe("operator");
    expect(leaf.pipe_code).toBe("clean_text");
    expect(leaf.domain_code).toBe("helpers");
    expect(leaf.io.outputs[0]).toMatchObject({ name: "cleaned", concept: "Anything" });
  });

  it("mints a dangling input for a name no prior step produces", () => {
    const toml = `
domain = "dangling"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Step consumes an unproduced name"
output = "Text"
steps = [{ pipe = "needs_stuff", result = "out" }]

[pipe.needs_stuff]
type = "PipeLLM"
description = "Needs stuff"
inputs = { mystery = "Text" }
output = "Text"
prompt = "p"
`;
    const { spec, diagnostics } = build(toml);
    expect(diagnostics).toEqual([]);
    const consumer = nodeById(spec, "dangling.run_all/step_1");
    expect(consumer.io.inputs).toEqual([
      { name: "mystery", digest: "input:mystery", concept: "Text" },
    ]);
  });

  it("shares one stuff across same-named dangling inputs and flags concept conflicts", () => {
    const toml = `
domain = "conflict"
main_pipe = "route"

[pipe.route]
type = "PipeCondition"
description = "Two outcomes, same dangling input name, different concepts"
output = "Text"
expression = "value"
outcomes = { a = "use_text", b = "use_number" }

[pipe.use_text]
type = "PipeLLM"
description = "Reads value as Text"
inputs = { value = "Text" }
output = "Text"
prompt = "p"

[pipe.use_number]
type = "PipeLLM"
description = "Reads value as Number"
inputs = { value = "Number" }
output = "Text"
prompt = "p"
`;
    const { spec, diagnostics } = build(toml);
    const first = nodeById(spec, "conflict.route/outcome_a");
    const second = nodeById(spec, "conflict.route/outcome_b");
    // One missing working-memory entry → one shared stuff, first concept wins.
    expect(second.io.inputs[0].digest).toBe(first.io.inputs[0].digest);
    expect(second.io.inputs[0].concept).toBe("Text");
    expect(diagnostics).toEqual([
      expect.objectContaining({ code: "conflicting-input-concept", severity: "warning" }),
    ]);
  });

  it("produces a valid empty spec from garbage TOML", () => {
    const { spec, diagnostics } = build("not toml at all }{");
    expect(spec.nodes).toEqual([]);
    expect(spec.edges).toEqual([]);
    expect(diagnostics.some((diagnostic) => diagnostic.code === "toml-parse-error")).toBe(true);
    expect(diagnostics.some((diagnostic) => diagnostic.code === "no-entry-pipe")).toBe(true);
  });
});

// ─── Entry pipe selection ────────────────────────────────────────────────────

describe("buildStaticGraphSpec — entry selection", () => {
  it("honors an explicit entryPipe option over main_pipe", () => {
    const { spec, diagnostics } = build(SEQUENCE, { entryPipe: "second" });
    expect(diagnostics).toEqual([]);
    expect(spec.nodes.map((node) => node.id)).toEqual(["seq.second"]);
    expect(spec.pipeline_ref).toEqual({ domain: "seq", main_pipe: "second" });
  });

  it("errors on an unresolvable explicit entryPipe and emits an empty spec", () => {
    const { spec, diagnostics } = build(SEQUENCE, { entryPipe: "nope" });
    expect(spec.nodes).toEqual([]);
    expect(diagnostics).toEqual([
      expect.objectContaining({ code: "unresolved-pipe-ref", severity: "error" }),
    ]);
  });

  it("falls back to the unreferenced-root heuristic without a main_pipe", () => {
    const toml = `
domain = "nomain"

[pipe.helper]
type = "PipeLLM"
description = "Referenced helper"
inputs = { text = "Text" }
output = "Text"
prompt = "p"

[pipe.root_pipe]
type = "PipeSequence"
description = "The actual root"
inputs = { text = "Text" }
output = "Text"
steps = [{ pipe = "helper", result = "a" }]
`;
    const { spec, diagnostics } = build(toml);
    const missing = diagnostics.find((diagnostic) => diagnostic.code === "missing-main-pipe");
    // The owner is known (the declaring namespace), so the warning is stamped —
    // hosts can resolve it to its file, per the domain_code contract.
    expect(missing).toMatchObject({ severity: "warning", domain_code: "nomain" });
    expect(spec.nodes[0].id).toBe("nomain.root_pipe");
  });

  it("stamps a declared-but-unresolvable main_pipe warning with its declaring domain", () => {
    const toml = `
domain = "nomain"
main_pipe = "ghost"

[pipe.root_pipe]
type = "PipeLLM"
description = "The real root"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`;
    const { diagnostics } = build(toml);
    const unresolved = diagnostics.find(
      (diagnostic) =>
        diagnostic.code === "unresolved-pipe-ref" && diagnostic.severity === "warning",
    );
    expect(unresolved).toMatchObject({ domain_code: "nomain" });
  });

  it("leaves genuinely ownerless entry-selection diagnostics unstamped", () => {
    // Host-supplied entry ref that matches no pipe in any bundle: no single
    // declaring bundle owns it, so it stays unstamped.
    const hostRef = build(SEQUENCE, { entryPipe: "nope" }).diagnostics.find(
      (diagnostic) => diagnostic.code === "unresolved-pipe-ref",
    );
    expect(hostRef?.severity).toBe("error");
    expect(hostRef?.domain_code).toBeUndefined();
    // No bundles at all: truly empty set.
    const empty = buildStaticGraphSpec(mergeBundles([])).diagnostics.find(
      (diagnostic) => diagnostic.code === "no-entry-pipe",
    );
    expect(empty?.domain_code).toBeUndefined();
  });

  it("treats same-domain qualified refs as referenced in the root heuristic", () => {
    const toml = `
domain = "nomain"

[pipe.helper]
type = "PipeLLM"
description = "Referenced helper (qualified ref)"
inputs = { text = "Text" }
output = "Text"
prompt = "p"

[pipe.root_pipe]
type = "PipeSequence"
description = "The actual root"
inputs = { text = "Text" }
output = "Text"
steps = [{ pipe = "nomain.helper", result = "a" }]
`;
    const { spec, diagnostics } = build(toml);
    expect(diagnostics.some((diagnostic) => diagnostic.code === "missing-main-pipe")).toBe(true);
    expect(spec.nodes[0].id).toBe("nomain.root_pipe");
  });
});

// ─── Multi-bundle / cross-domain ─────────────────────────────────────────────

describe("buildStaticGraphSpec — multi-bundle sets", () => {
  it("resolves qualified refs across domains in the same set", () => {
    const main = `
domain = "app"
main_pipe = "run_all"

[pipe.run_all]
type = "PipeSequence"
description = "Uses a pipe from another domain"
inputs = { text = "Text" }
output = "Text"
steps = [{ pipe = "lib.clean", result = "cleaned" }]
`;
    const lib = `
domain = "lib"

[pipe.clean]
type = "PipeLLM"
description = "Clean text"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`;
    const { spec, diagnostics } = build([main, lib]);
    expect(diagnostics).toEqual([]);
    const child = nodeById(spec, "app.run_all/step_1");
    expect(child.pipe_code).toBe("clean");
    expect(child.domain_code).toBe("lib");
  });

  it("resolves a bare main_pipe in its declaring bundle's domain regardless of bundle order", () => {
    const shared = `
domain = "shared"

[pipe.clean]
type = "PipeLLM"
description = "Clean text"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`;
    const app = `
domain = "app"
main_pipe = "run"

[pipe.run]
type = "PipeLLM"
description = "Entry point"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`;
    const { spec, diagnostics } = build([shared, app]);
    expect(diagnostics).toEqual([]);
    expect(spec.pipeline_ref).toEqual({ domain: "app", main_pipe: "run" });
    expect(spec.nodes[0].id).toBe("app.run");
  });

  // The multi-file library idiom the corpus's `feature_multi_file_*` entry is built
  // from: a root file declares the entry as a signature (a forward declaration), and
  // the file beside it holds the concrete pipe that fills it in. Whichever order the
  // files reach the merge, the concrete one is what gets walked — reading the root
  // alone renders a one-node stub.
  it("walks the concrete definition of a pipe its root file only forward-declared", () => {
    const root = `
domain = "lib"
main_pipe = "write_brief"

[pipe.write_brief]
description   = "Turn a document into a brief"
inputs        = { document = "Text" }
output        = "Text"
signature_for = "PipeSequence"
`;
    const concrete = `
domain = "lib"

[pipe.write_brief]
type = "PipeSequence"
description = "Find the findings, then draft the brief"
inputs = { document = "Text" }
output = "Text"
steps = [{ pipe = "draft", result = "brief" }]

[pipe.draft]
type = "PipeLLM"
description = "Draft the brief"
inputs = { document = "Text" }
output = "Text"
prompt = "p"
`;
    for (const files of [
      [root, concrete],
      [concrete, root],
    ]) {
      const { spec, diagnostics } = build(files);
      expect(diagnostics).toEqual([]);
      expect(nodeById(spec, "lib.write_brief").pipe_type).toBe("PipeSequence");
      expect(nodeById(spec, "lib.write_brief/step_1").pipe_code).toBe("draft");
    }
  });

  it("accepts a pre-merged set through buildStaticGraphSpec directly", () => {
    const merged = mergeBundles([]);
    const { spec, diagnostics } = buildStaticGraphSpec(merged);
    validateGraphSpec(spec);
    expect(spec.nodes).toEqual([]);
    expect(diagnostics).toEqual([
      expect.objectContaining({ code: "no-entry-pipe", severity: "error" }),
    ]);
  });
});

// ─── Runtime-parity semantics (verified against the dry-run fixtures) ────────

const SHARED_MEMORY = `
domain = "mem"
main_pipe = "outer"

[pipe.outer]
type = "PipeSequence"
description = "Outer sequence"
inputs = { text = "Text" }
output = "Text"
steps = [
  { pipe = "prepare", result = "prepared" },
  { pipe = "consume", result = "final" },
]

[pipe.prepare]
type = "PipeSequence"
description = "Inner producer"
inputs = { text = "Text" }
output = "Text"
steps = [
  { pipe = "make_side", result = "side_note" },
  { pipe = "make_main", result = "main_out" },
]

[pipe.make_side]
type = "PipeLLM"
description = "Side note"
inputs = { text = "Text" }
output = "Text"
prompt = "p"

[pipe.make_main]
type = "PipeLLM"
description = "Main"
inputs = { text = "Text" }
output = "Text"
prompt = "p"

[pipe.consume]
type = "PipeLLM"
description = "Consume the side note"
inputs = { side_note = "Text" }
output = "Text"
prompt = "p"
`;

describe("buildStaticGraphSpec — shared working memory", () => {
  it("makes a nested sub-sequence's inner result visible to later ancestor steps", () => {
    const { spec, diagnostics } = build(SHARED_MEMORY);
    expect(diagnostics).toEqual([]);
    const makeSide = nodeById(spec, "mem.outer/step_1/step_1");
    const consume = nodeById(spec, "mem.outer/step_2");
    // Working memory is one flat namespace: `side_note` is the inner step's
    // stuff, not a freshly minted dangling input.
    expect(consume.io.inputs).toEqual([
      { name: "side_note", digest: makeSide.io.outputs[0].digest, concept: "Text" },
    ]);
    expect(makeSide.io.outputs[0].digest).toBe("mem.outer/step_1/step_1:side_note");
  });
});

const CONDITION_MERGED = `
domain = "condm"
main_pipe = "screen"

[pipe.screen]
type = "PipeSequence"
description = "Screen and route"
inputs = { evaluation = "Text" }
output = "Text"
steps = [
  { pipe = "route", result = "verdict" },
]

[pipe.route]
type = "PipeCondition"
description = "Route by match"
inputs = { evaluation = "Text" }
output = "Text"
expression = "evaluation.match"
outcomes = { yes = "accept", no = "reject" }
default_outcome = "reject"

[pipe.accept]
type = "PipeLLM"
description = "Accept"
inputs = { evaluation = "Text" }
output = "Text"
prompt = "p"

[pipe.reject]
type = "PipeCompose"
description = "Reject"
inputs = { evaluation = "Text" }
output = "Text"
template = "@evaluation"
`;

describe("buildStaticGraphSpec — condition outcome merging and slot naming", () => {
  it("emits one child per distinct target pipe, merging outcomes and the default", () => {
    const { spec, diagnostics } = build(CONDITION_MERGED);
    expect(diagnostics).toEqual([]);
    expect(spec.nodes.map((node) => node.id)).toEqual([
      "condm.screen",
      "condm.screen/step_1",
      "condm.screen/step_1/outcome_yes",
      "condm.screen/step_1/outcome_no",
    ]);
    const reject = nodeById(spec, "condm.screen/step_1/outcome_no");
    expect(reject.tags).toEqual({ outcome: "no | default" });
    const rejectEdge = containsEdges(spec).find(
      (edge) => edge.target === "condm.screen/step_1/outcome_no",
    );
    expect(rejectEdge?.label).toBe("no | default");
  });

  it("names the condition's one output after its slot, and every branch produces it", () => {
    const { spec } = build(CONDITION_MERGED);
    const shared = [{ name: "verdict", digest: "condm.screen/step_1:verdict", concept: "Text" }];
    expect(nodeById(spec, "condm.screen/step_1").io.outputs).toEqual(shared);
    expect(nodeById(spec, "condm.screen/step_1/outcome_yes").io.outputs).toEqual(shared);
    expect(nodeById(spec, "condm.screen/step_1/outcome_no").io.outputs).toEqual(shared);
  });
});

/** A later step reads the condition's output; the `fit` outcome is itself a sequence. */
const CONDITION_READ_LATER = `
domain = "condr"
main_pipe = "screen"

[pipe.screen]
type = "PipeSequence"
description = "Route, then assemble"
inputs = { evaluation = "Text" }
output = "Text"
steps = [
  { pipe = "route", result = "follow_up" },
  { pipe = "assemble", result = "result" },
]

[pipe.route]
type = "PipeCondition"
description = "Questions for a fit, a rejection otherwise"
inputs = { evaluation = "Text" }
output = "Text"
expression = "evaluation.verdict"
outcomes = { fit = "questions", no_fit = "rejection" }
default_outcome = "rejection"

[pipe.questions]
type = "PipeSequence"
description = "Draft then polish the questions"
inputs = { evaluation = "Text" }
output = "Text"
steps = [
  { pipe = "draft", result = "draft" },
  { pipe = "polish", result = "polished" },
]

[pipe.draft]
type = "PipeLLM"
description = "Draft"
inputs = { evaluation = "Text" }
output = "Text"
prompt = "p"

[pipe.polish]
type = "PipeLLM"
description = "Polish"
inputs = { draft = "Text" }
output = "Text"
prompt = "p"

[pipe.rejection]
type = "PipeLLM"
description = "Rejection"
inputs = { evaluation = "Text" }
output = "Text"
prompt = "p"

[pipe.assemble]
type = "PipeCompose"
description = "Assemble"
inputs = { evaluation = "Text", follow_up = "Text" }
output = "Text"
template = "@follow_up"
`;

describe("buildStaticGraphSpec — a later step reading a condition's output", () => {
  const ROUTE = "condr.screen/step_1";
  const SHARED = `${ROUTE}:follow_up`;

  it("reads the one stuff every outcome produces", () => {
    const { spec, diagnostics } = build(CONDITION_READ_LATER);
    expect(diagnostics).toEqual([]);
    const assemble = nodeById(spec, "condr.screen/step_2");
    expect(assemble.io.inputs.find((item) => item.name === "follow_up")?.digest).toBe(SHARED);
    // The sequence outcome's last step produces the slot, and the sequence exposes it.
    expect(nodeById(spec, `${ROUTE}/outcome_fit/step_2`).io.outputs[0].digest).toBe(SHARED);
    expect(nodeById(spec, `${ROUTE}/outcome_fit`).io.outputs[0].digest).toBe(SHARED);
    expect(nodeById(spec, `${ROUTE}/outcome_no_fit`).io.outputs[0].digest).toBe(SHARED);
    // An intermediate stuff inside the outcome keeps its own digest.
    expect(nodeById(spec, `${ROUTE}/outcome_fit/step_1`).io.outputs[0].digest).toBe(
      `${ROUTE}/outcome_fit/step_1:draft`,
    );
  });

  it("renders an edge from every outcome into the stuff, and from it to the step reading it", () => {
    const { spec } = build(CONDITION_READ_LATER);
    const { graphData } = buildGraph(spec, "bezier");
    const stuffId = `stuff_${SHARED}`;
    const into = graphData.edges
      .filter((edge) => edge.target === stuffId)
      .map((edge) => edge.source);
    const outOf = graphData.edges
      .filter((edge) => edge.source === stuffId)
      .map((edge) => edge.target);
    expect(into.sort()).toEqual([`${ROUTE}/outcome_fit/step_2`, `${ROUTE}/outcome_no_fit`]);
    expect(outOf).toEqual(["condr.screen/step_2"]);
    // No outcome's output is left as a separate stuff that nothing reads.
    const followUps = graphData.nodes.filter((node) => node.data.labelText === "follow_up");
    expect(followUps.map((node) => node.id)).toEqual([stuffId]);
  });

  it("types the stuff by the condition's declaration when the outcomes disagree", () => {
    const disagreeing = CONDITION_READ_LATER.replace(
      'description = "Questions for a fit, a rejection otherwise"\ninputs = { evaluation = "Text" }\noutput = "Text"',
      'description = "Questions for a fit, a rejection otherwise"\ninputs = { evaluation = "Text" }\noutput = "Anything"',
    ).replace(
      'description = "Rejection"\ninputs = { evaluation = "Text" }\noutput = "Text"',
      'description = "Rejection"\ninputs = { evaluation = "Text" }\noutput = "Text[2]"',
    );
    expect(disagreeing).not.toBe(CONDITION_READ_LATER);
    const { spec } = build(disagreeing);
    expect(nodeById(spec, ROUTE).io.outputs).toEqual([
      { name: "follow_up", digest: SHARED, concept: "Anything" },
    ]);
    // Each outcome still declares what it produces.
    expect(nodeById(spec, `${ROUTE}/outcome_no_fit`).io.outputs).toEqual([
      { name: "follow_up", digest: SHARED, concept: "Text", multiplicity: 2 },
    ]);
  });

  it("keeps an expression alias named like the slot apart from the shared output", () => {
    const aliased = CONDITION_READ_LATER.replace(
      'expression = "evaluation.verdict"',
      'expression = "evaluation.verdict"\nadd_alias_from_expression_to = "follow_up"',
    ).replace(
      'description = "Rejection"\ninputs = { evaluation = "Text" }',
      'description = "Rejection"\ninputs = { evaluation = "Text", follow_up = "Text" }',
    );
    expect(aliased).not.toBe(CONDITION_READ_LATER);
    const { spec, diagnostics } = build(aliased);
    expect(diagnostics).toEqual([]);
    // The step after the condition reads the outcomes' output, typed as they declare it.
    expect(nodeById(spec, ROUTE).io.outputs).toEqual([
      { name: "follow_up", digest: SHARED, concept: "Text" },
    ]);
    // The outcome reading the alias reads the alias, not its own output.
    const rejection = nodeById(spec, `${ROUTE}/outcome_no_fit`);
    expect(rejection.io.inputs.find((item) => item.name === "follow_up")?.digest).toBe(
      `${ROUTE}:alias:follow_up`,
    );
    expect(rejection.io.outputs[0].digest).toBe(SHARED);
    const { graphData } = buildGraph(spec, "bezier");
    const stuffId = `stuff_${SHARED}`;
    const outOf = graphData.edges.filter((edge) => edge.source === stuffId);
    expect(outOf.map((edge) => edge.target)).toEqual(["condr.screen/step_2"]);
  });
});

const PARALLEL_SLOT_NAMES = `
domain = "slots"
main_pipe = "run"

[pipe.run]
type = "PipeSequence"
description = "Run the fan-out"
inputs = { text = "Text" }
output = "Text"
steps = [
  { pipe = "fan_out", result = "clean_text" },
]

[pipe.fan_out]
type = "PipeParallel"
description = "Two branches"
inputs = { text = "Text" }
output = "Composite"
add_each_output = true
branches = [
  { pipe = "text_branch", result = "clean_text" },
]

[pipe.text_branch]
type = "PipeSequence"
description = "Text branch"
inputs = { text = "Text" }
output = "Text"
steps = [
  { pipe = "enrich", result = "enriched" },
]

[pipe.enrich]
type = "PipeLLM"
description = "Enrich"
inputs = { text = "Text" }
output = "Text"
prompt = "p"
`;

describe("buildStaticGraphSpec — controller io slot naming", () => {
  it("keeps branch sequence slot naming separate from the parallel combined output", () => {
    const { spec, diagnostics } = build(PARALLEL_SLOT_NAMES);
    expect(diagnostics).toEqual([]);
    const enrich = nodeById(spec, "slots.run/step_1/branch_1/step_1");
    const branch = nodeById(spec, "slots.run/step_1/branch_1");
    const parallel = nodeById(spec, "slots.run/step_1");
    const digest = enrich.io.outputs[0].digest;
    // Leaf keeps its own step's result name. The branch sequence exposes the
    // same digest under the branch slot, while the parallel exposes its
    // combined output under the invoking step slot.
    expect(enrich.io.outputs[0].name).toBe("enriched");
    expect(branch.io.outputs).toEqual([{ name: "clean_text", digest, concept: "Text" }]);
    expect(parallel.io.outputs).toEqual([
      { name: "clean_text", digest: "slots.run/step_1:clean_text", concept: "Composite" },
    ]);
  });
});

const CONDITION_DEFAULT_VALUE = `
domain = "condd"
main_pipe = "route"

[pipe.route]
type = "PipeCondition"
description = "Route with an authored outcome literally named default"
inputs = { evaluation = "Text" }
output = "Text"
expression = "evaluation.match"
outcomes = { default = "accept" }
default_outcome = "reject"

[pipe.accept]
type = "PipeLLM"
description = "Accept"
inputs = { evaluation = "Text" }
output = "Text"
prompt = "p"

[pipe.reject]
type = "PipeCompose"
description = "Reject"
inputs = { evaluation = "Text" }
output = "Text"
template = "@evaluation"
`;

describe("buildStaticGraphSpec — authored outcome value named 'default'", () => {
  it("does not collide with the synthetic default route's node id", () => {
    const { spec, diagnostics } = build(CONDITION_DEFAULT_VALUE);
    expect(diagnostics).toEqual([]);
    // The authored "default" outcome and the default_outcome route target
    // different pipes: two children with distinct ids.
    expect(spec.nodes.map((node) => node.id)).toEqual([
      "condd.route",
      "condd.route/outcome_default",
      "condd.route/default",
    ]);
    const ids = spec.nodes.map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("buildStaticGraphSpec — node ids are the standard's site paths", () => {
  const LEAVES = ["a", "b", "c"]
    .map(
      (code) => `
[pipe.${code}]
type = "PipeLLM"
description = "${code}"
inputs = { text = "Text" }
output = "Text"
prompt = "@text"
`,
    )
    .join("");
  const routeTo = (outcomes: string, defaultOutcome = '"fail"') => `
domain = "desk"
main_pipe = "route"
[pipe.route]
type = "PipeCondition"
description = "Route"
inputs = { level = "Text", text = "Text" }
output = "Text"
expression = "level"
default_outcome = ${defaultOutcome}
${outcomes}
${LEAVES}`;
  const ids = (toml: string) => build(toml).spec.nodes.map((node) => node.id);

  it("percent-encodes an outcome key, every byte outside the unreserved set", () => {
    expect(ids(routeTo(`outcomes = { "high risk/é:x" = "a", ok_1 = "b" }`))).toEqual([
      "desk.route",
      "desk.route/outcome_high%20risk%2F%C3%A9%3Ax",
      "desk.route/outcome_ok_1",
    ]);
  });

  it("names an outcome group by its first key as declared, an integer-like one included", () => {
    const expected = ["desk.route", "desk.route/outcome_9", "desk.route/outcome_low"];
    expect(ids(routeTo(`outcomes = { "9" = "a", low = "b", "1" = "a" }`))).toEqual(expected);
    expect(
      ids(
        routeTo("").replace(
          "[pipe.a]",
          `[pipe.route.outcomes]\n9 = "a"\nlow = "b"\n1 = "a"\n[pipe.a]`,
        ),
      ),
    ).toEqual(expected);
    const route = build(routeTo(`outcomes = { "9" = "a", "1" = "a" }`)).spec.pipe_registry?.[
      "desk.route"
    ];
    expect(route).toMatchObject({ outcome_order: ["9", "1"] });
  });

  it("is one group for one pipe, whether a route names it bare or by its domain", () => {
    expect(ids(routeTo(`outcomes = { x = "a", y = "desk.a" }`, '"desk.b"'))).toEqual([
      "desk.route",
      "desk.route/outcome_x",
      "desk.route/default",
    ]);
  });
});
