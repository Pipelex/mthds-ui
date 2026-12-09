// Edge-case coverage for the lenient fallbacks in pipe normalization and
// concept resolution — malformed sections, partial tables, odd model shapes.

import { describe, expect, it } from "vitest";

import type {
  PipeBatchBlueprint,
  PipeComposeBlueprint,
  PipeExtractBlueprint,
  PipeFuncBlueprint,
  PipeLLMBlueprint,
  PipeParallelBlueprint,
  PipeSearchBlueprint,
  PipeSequenceBlueprint,
  PipeSignatureBlueprint,
  PipeStructureBlueprint,
} from "@graph/types";

import { parseConceptRef, resolveConceptInfo, resolveStuffSpec } from "../conceptRefs";
import { parseMthdsBundle } from "../parseMthdsBundle";

describe("concept resolution", () => {
  it("resolves native-qualified refs", () => {
    const spec = resolveStuffSpec("native.Text", "d", {});
    expect(spec?.concept).toMatchObject({ code: "Text", domain_code: "native" });
  });

  it("stubs a native-qualified ref to an unknown native code", () => {
    const parts = parseConceptRef("native.Bogus");
    expect(parts).not.toBeNull();
    const info = resolveConceptInfo(parts!, "d", {});
    expect(info).toMatchObject({ code: "Bogus", domain_code: "native", description: "" });
  });

  it("resolves an explicitly current-domain-qualified ref against local declarations", () => {
    const local = {
      Thing: {
        code: "Thing",
        domain_code: "d",
        description: "Local thing",
        structure_class_name: "d__Thing",
        refines: null,
      },
    };
    const parts = parseConceptRef("d.Thing");
    const info = resolveConceptInfo(parts!, "d", local);
    expect(info).toBe(local.Thing);
  });

  it("returns null for an unparseable stuff spec", () => {
    expect(resolveStuffSpec("not a ref!", "d", {})).toBeNull();
  });
});

describe("normalizePipe edge cases (through parseMthdsBundle)", () => {
  it("ignores a non-table inputs value with a warning", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = "nope"
output = "Text"
prompt = "Go"
`);
    expect((bundle.pipes.p as PipeLLMBlueprint).inputs).toEqual({});
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-pipe-entry", path: "pipe.p.inputs" }),
    );
  });

  it("reads the expanded input slot form to the same spec as the string form", () => {
    // The standard states the two forms equivalent: `x = "S"` and
    // `x = { concept = "S" }` are the same slot.
    const bundleToml = (notes: string) => `
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { title = "Text", notes = ${notes} }
output = "Text"
prompt = "Go"
`;
    const expanded = parseMthdsBundle(
      bundleToml('{ concept = "Text?", hints = { intent = "prose" } }'),
    );
    const stringForm = parseMthdsBundle(bundleToml('"Text?"'));

    expect(expanded.diagnostics).toEqual([]);
    // The same slot; the expanded form also carries the hints it writes.
    const { hints, ...expandedNotes } = (expanded.bundle.pipes.p as PipeLLMBlueprint).inputs.notes;
    expect(hints).toEqual({ intent: "prose" });
    expect({
      ...(expanded.bundle.pipes.p as PipeLLMBlueprint).inputs,
      notes: expandedNotes,
    }).toEqual((stringForm.bundle.pipes.p as PipeLLMBlueprint).inputs);
    expect((expanded.bundle.pipes.p as PipeLLMBlueprint).inputs.notes).toMatchObject({
      concept: { code: "Text", domain_code: "native" },
      multiplicity: null,
      presence: "optional",
    });
  });

  it("keeps the slot but names a key the input slot form does not define", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { notes = { concept = "Text", widget = "textarea" } }
output = "Text"
prompt = "Go"
`);
    expect((bundle.pipes.p as PipeLLMBlueprint).inputs.notes).toMatchObject({
      concept: { code: "Text", domain_code: "native" },
    });
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "unknown-input-slot-key", path: "pipe.p.inputs.notes" }),
    );
  });

  it("reads past the slot description, choices and contract facts MTHDS 9.2.0 adds", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
output = "Text"
prompt = "Go"

[pipe.p.inputs]
budget = { concept = "Number", description = "The budget", minimum = 0, maximum = 5000, unit = "EUR", examples = [1200] }
tone = { concept = "Text", choices = ["formal", { value = "casual", label = "Casual", tone = "neutral" }] }
code = { concept = "Text", min_length = 3, max_length = 8, pattern = "^[A-Z]+$", format = "uuid" }
`);
    expect((bundle.pipes.p as PipeLLMBlueprint).inputs.budget).toMatchObject({
      concept: { code: "Number", domain_code: "native" },
    });
    expect(diagnostics).toEqual([]);
  });

  it("still reports aggregate on a slot, which only a field may state", () => {
    const { diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { notes = { concept = "Text", aggregate = "join" } }
output = "Text"
prompt = "Go"
`);
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "unknown-input-slot-key", path: "pipe.p.inputs.notes" }),
    );
  });

  it("reads a table of slot keys with no concept as a slot missing its concept, not a dotted name", () => {
    const { diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { amount = { unit = "EUR" }, note = { description = "Budget" } }
output = "Text"
prompt = "Go"
`);
    expect(diagnostics.map((d) => d.code)).not.toContain("invalid-input-name");
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-concept-ref", path: "pipe.p.inputs.amount" }),
    );
  });

  it("drops a slot table that carries no usable concept", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { notes = { hints = { intent = "prose" } } }
output = "Text"
prompt = "Go"
`);
    expect((bundle.pipes.p as PipeLLMBlueprint).inputs).toEqual({});
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-concept-ref", path: "pipe.p.inputs.notes" }),
    );
  });

  it("says the `concept` key is missing rather than blaming a ref never written", () => {
    // A hints-only slot is the likely author slip for the expanded form, and
    // "uninterpretable concept ref" points at a ref that was never authored.
    const { diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { notes = { hints = { intent = "prose" } } }
output = "Text"
prompt = "Go"
`);
    const notes = diagnostics.find((d) => d.path === "pipe.p.inputs.notes");
    expect(notes?.message).toContain('no "concept"');
    expect(notes?.message).not.toContain("uninterpretable");
  });

  it("still blames the ref when `concept` is present and will not parse", () => {
    const { diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { notes = { concept = "has space" } }
output = "Text"
prompt = "Go"
`);
    const notes = diagnostics.find((d) => d.path === "pipe.p.inputs.notes");
    expect(notes?.message).toContain("uninterpretable concept ref");
  });

  it("reports both an unknown key and a missing concept when a slot has neither", () => {
    // The two diagnostics are pushed by independent guards in normalizeInputs,
    // so they fire together whenever a slot has both an unknown key and no
    // usable concept — here with no `concept` key at all, and equally with a
    // `concept` that was written and will not parse.
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { notes = { widget = "textarea" } }
output = "Text"
prompt = "Go"
`);
    expect((bundle.pipes.p as PipeLLMBlueprint).inputs).toEqual({});
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "unknown-input-slot-key", path: "pipe.p.inputs.notes" }),
    );
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-concept-ref", path: "pipe.p.inputs.notes" }),
    );
  });

  it("refuses the expanded form on output, which is always a string", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
output = { concept = "Text" }
prompt = "Go"
`);
    expect((bundle.pipes.p as PipeLLMBlueprint).output.concept).toMatchObject({
      code: "Anything",
      domain_code: "native",
    });
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "missing-pipe-output", path: "pipe.p.output" }),
    );
  });

  it("treats a non-array steps value as empty with a warning", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.seq]
type = "PipeSequence"
description = "Seq"
output = "Text"
steps = "oops"
`);
    expect((bundle.pipes.seq as PipeSequenceBlueprint).sequential_sub_pipes).toEqual([]);
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-pipe-entry", path: "pipe.seq.steps" }),
    );
  });

  it("tolerates a sequence without steps", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.seq]
type = "PipeSequence"
description = "Seq"
output = "Text"
`);
    expect((bundle.pipes.seq as PipeSequenceBlueprint).sequential_sub_pipes).toEqual([]);
    expect(diagnostics.filter((d) => d.path === "pipe.seq.steps")).toEqual([]);
  });

  it("skips non-string outcome targets with a warning", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.route]
type = "PipeCondition"
description = "Route"
output = "Text"
expression = "x"
default_outcome = "other"
[pipe.route.outcomes]
good = "handle_good"
bad = 42
`);
    const route = bundle.pipes.route;
    expect(route.type === "PipeCondition" && route.outcome_map).toEqual({ good: "handle_good" });
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ path: "pipe.route.outcomes.bad" }),
    );
  });

  it("defaults PipeBatch fields when absent", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.batch]
type = "PipeBatch"
description = "Batch"
output = "Text[]"
`);
    const batch = bundle.pipes.batch as PipeBatchBlueprint;
    expect(batch.branch_pipe_code).toBe("");
    expect(batch.batch_params).toEqual({
      input_list_stuff_name: "",
      input_item_stuff_name: "",
    });
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ path: "pipe.batch.branch_pipe_code" }),
    );
  });

  it("normalizes PipeSearch options and filters non-string domain entries", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.search]
type = "PipeSearch"
description = "Search"
output = "SearchResult"
prompt = "find things"
model = { name = "searcher-1", kind = "search" }
include_images = true
max_results = 5
from_date = "2026-01-01"
to_date = "2026-02-01"
include_domains = ["a.com", 42]
exclude_domains = "not-an-array"
`);
    const search = bundle.pipes.search as PipeSearchBlueprint;
    expect(search.search_choice).toBe("searcher-1");
    expect(search.include_images_override).toBe(true);
    expect(search.max_results_override).toBe(5);
    expect(search.from_date).toBe("2026-01-01");
    expect(search.include_domains).toEqual(["a.com"]);
    expect(search.exclude_domains).toBeNull();
  });

  it("normalizes PipeExtract options, falling back to the first input name", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.extract]
type = "PipeExtract"
description = "Extract"
inputs = { web_page = "Text" }
output = "Page[]"
page_image_captions = true
page_views = true
page_views_dpi = 150
max_page_images = 10
render_js = false
include_raw_html = true
`);
    const extract = bundle.pipes.extract as PipeExtractBlueprint;
    expect(extract.document_stuff_name).toBe("web_page");
    expect(extract.should_caption_images).toBe(true);
    expect(extract.should_include_page_views).toBe(true);
    expect(extract.page_views_dpi).toBe(150);
    expect(extract.max_page_images).toBe(10);
    expect(extract.render_js).toBe(false);
    expect(extract.include_raw_html).toBe(true);
  });

  it("leaves both extract stuff names null when there are no inputs", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.extract]
type = "PipeExtract"
description = "Extract"
output = "Page[]"
`);
    const extract = bundle.pipes.extract as PipeExtractBlueprint;
    expect(extract.document_stuff_name).toBeNull();
    expect(extract.image_stuff_name).toBeNull();
  });

  it("classifies a native Image input as the image variable", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.extract]
type = "PipeExtract"
description = "Extract from a picture"
inputs = { picture = "Image" }
output = "Page[]"
`);
    const extract = bundle.pipes.extract as PipeExtractBlueprint;
    expect(extract.image_stuff_name).toBe("picture");
    expect(extract.document_stuff_name).toBeNull();
  });

  it("classifies an Image-refining concept input as the image variable", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[concept.Scan]
description = "A scanned image"
refines = "Image"

[pipe.extract]
type = "PipeExtract"
description = "Extract from a scan"
inputs = { scan = "Scan" }
output = "Page[]"
`);
    const extract = bundle.pipes.extract as PipeExtractBlueprint;
    expect(extract.image_stuff_name).toBe("scan");
    expect(extract.document_stuff_name).toBeNull();
  });

  it("normalizes a PipeCompose template given as a table", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.compose]
type = "PipeCompose"
description = "Compose"
output = "Text"
template = { template = "Hello", templating_style = "jinja2" }
`);
    const compose = bundle.pipes.compose as PipeComposeBlueprint;
    expect(compose.template).toBe("Hello");
    expect(compose.templating_style).toBe("jinja2");
  });

  it("keeps extra_context from a template table", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.compose]
type = "PipeCompose"
description = "Compose"
output = "Text"
template = { template = "Hello", extra_context = { audience = "engineers" } }
`);
    expect((bundle.pipes.compose as PipeComposeBlueprint).extra_context).toEqual({
      audience: "engineers",
    });
  });

  it("normalizes nested construct fields and drops uninterpretable ones", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.compose]
type = "PipeCompose"
description = "Compose"
output = "Text"
[pipe.compose.construct]
count = 3
flag = true
tags = ["a", "b"]
[pipe.compose.construct.meta]
author = { from = "profile.name" }
`);
    const compose = bundle.pipes.compose as PipeComposeBlueprint;
    expect(compose.construct_blueprint?.fields).toMatchObject({
      count: { method: "fixed", fixed_value: 3 },
      flag: { method: "fixed", fixed_value: true },
      tags: { method: "fixed", fixed_value: ["a", "b"] },
      meta: {
        method: "nested",
        nested: { fields: { author: { method: "from_var", from_path: "profile.name" } } },
      },
    });
  });

  it("returns a null construct when nothing in it is interpretable", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.compose]
type = "PipeCompose"
description = "Compose"
output = "Text"
[pipe.compose.construct]
[pipe.compose.construct.broken]
`);
    expect((bundle.pipes.compose as PipeComposeBlueprint).construct_blueprint).toBeNull();
  });

  it("handles PipeStructure with no inputs and a string model", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.structure_it]
type = "PipeStructure"
description = "Structure"
output = "Text"
model = "structurer"
`);
    const structure = bundle.pipes.structure_it as PipeStructureBlueprint;
    expect(structure.text_input_name).toBe("text");
    expect(structure.llm_choice).toBe("structurer");
  });

  it("keeps an inline model table on PipeStructure", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.structure_it]
type = "PipeStructure"
description = "Structure"
output = "Text"
model = { model = "structurer", temperature = 0.1 }
`);
    expect((bundle.pipes.structure_it as PipeStructureBlueprint).llm_choice).toMatchObject({
      model: "structurer",
    });
  });

  it("nulls an unknown signature_for hint", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.sig]
description = "Sig"
output = "Text"
signature_for = "PipeTeleport"
`);
    expect((bundle.pipes.sig as PipeSignatureBlueprint).signature_for).toBeNull();
  });

  it("normalizes PipeFunc to its base shape", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.fn]
type = "PipeFunc"
description = "Fn"
output = "Text"
function_name = "my_func"
`);
    const fn = bundle.pipes.fn as PipeFuncBlueprint;
    expect(fn.type).toBe("PipeFunc");
    expect(fn.pipe_category).toBe("PipeOperator");
  });

  it("ignores a model table without any usable string", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.llm]
type = "PipeLLM"
description = "LLM"
output = "Text"
prompt = "Go"
model = { temperature = 0.5 }
`);
    expect((bundle.pipes.llm as PipeLLMBlueprint).llm_choices?.for_text).toBeNull();
  });

  it("keeps structuring_method and model_to_structure", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[pipe.llm]
type = "PipeLLM"
description = "LLM"
output = "Text"
prompt = "Go"
model_to_structure = "structurer"
structuring_method = "preliminary_text"
`);
    const llm = bundle.pipes.llm as PipeLLMBlueprint;
    expect(llm.llm_choices?.for_object).toBe("structurer");
    expect(llm.structuring_method).toBe("preliminary_text");
  });
});

describe("concept parsing edge cases", () => {
  it("keeps a string structure as the structure class name", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[concept.Custom]
description = "Custom-backed concept"
structure = "MyCustomContent"
`);
    expect(bundle.concepts.Custom.structure_class_name).toBe("MyCustomContent");
    expect(bundle.concepts.Custom.json_schema).toBeUndefined();
  });

  it("skips a concept entry that is neither string nor table", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[concept]
Good = "Fine"
Bad = 42
`);
    expect(Object.keys(bundle.concepts)).toEqual(["Good"]);
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-concept-entry", path: "concept.Bad" }),
    );
  });

  it("maps the temporal/dict field types and default values into the json schema", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[concept.Event]
description = "An event"
[concept.Event.structure]
on = { type = "date", description = "The day it happens" }
when = { type = "datetime", description = "When it happens" }
at = { type = "time", description = "The time of day" }
extra = { type = "dict", description = "Extra data" }
kind = { type = "text", description = "Kind", default_value = "meeting" }
raw = { type = "unknown_type", description = "Odd" }
`);
    const properties = bundle.concepts.Event.json_schema?.properties as Record<
      string,
      Record<string, unknown>
    >;
    // `datetime` and `time` arrived with pipelex 0.41.0; `date` narrowed to a
    // plain calendar date once `datetime` existed as its own type.
    expect(properties.on).toMatchObject({ type: "string", format: "date" });
    expect(properties.when).toMatchObject({ type: "string", format: "date-time" });
    expect(properties.at).toMatchObject({ type: "string", format: "time" });
    expect(properties.extra).toMatchObject({ type: "object" });
    expect(properties.kind).toMatchObject({ default: "meeting" });
    expect(properties.raw).toMatchObject({ type: "string" });
  });

  it("qualifies an explicitly-qualified refines ref verbatim", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[concept.Special]
description = "Special"
refines = "other.Base"
`);
    expect(bundle.concepts.Special.refines).toBe("other.Base");
  });

  it("replaces dots in hierarchical domain codes for the structure class name", () => {
    const { bundle } = parseMthdsBundle(`
domain = "legal.contracts.shareholder"
[concept.Result]
description = "A result"
`);
    expect(bundle.concepts.Result.structure_class_name).toBe("legal·contracts·shareholder__Result");
  });

  it("qualifies refines to the current domain when the code is declared locally", () => {
    const { bundle } = parseMthdsBundle(`
domain = "d"
[concept.Text]
description = "Shadows the native Text"
[concept.Fancy]
description = "Fancy"
refines = "Text"
`);
    expect(bundle.concepts.Fancy.refines).toBe("d.Text");
  });
});

describe("pipe section edge cases", () => {
  it("skips a pipe entry that is not a table", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe]
broken = "not a pipe"

[pipe.good]
type = "PipeLLM"
description = "Fine"
output = "Text"
prompt = "Go"
`);
    expect(Object.keys(bundle.pipes)).toEqual(["good"]);
    expect(diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-pipe-entry", path: "pipe.broken" }),
    );
  });
});

// ─── Authored keys that collide with Object.prototype ────────────────────────
//
// Every accumulator in this module is keyed by text an author wrote, so a name
// like `__proto__` or a code like `toString` used to reach `Object.prototype`
// instead of an own key. All three failures below were silent or worse — a
// dropped input with no diagnostic, a built-in function standing in for a
// concept, and a thrown TypeError from a module that promises never to throw on
// content. `authoredRecord` is the single guard; these are its regression.

describe("authored keys colliding with Object.prototype", () => {
  const pipeWith = (inputs: string) => `
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = ${inputs}
output = "Text"
prompt = "Go"
`;

  it("keeps an input named constructor instead of dropping it silently", () => {
    const { bundle, diagnostics } = parseMthdsBundle(
      pipeWith('{ constructor = "Text", ok = "Text" }'),
    );
    const inputs = (bundle.pipes.p as PipeLLMBlueprint).inputs;
    expect(Object.keys(inputs).sort()).toEqual(["constructor", "ok"]);
    expect(Object.getPrototypeOf(inputs)).not.toBe(Object.prototype);
    expect(diagnostics).toEqual([]);
  });

  it("reports an input named __proto__ as no plain name, never drops it silently", () => {
    const { bundle, diagnostics } = parseMthdsBundle(
      pipeWith('{ __proto__ = "Text", ok = "Text" }'),
    );
    const inputs = (bundle.pipes.p as PipeLLMBlueprint).inputs;
    expect(Object.keys(inputs)).toEqual(["ok"]);
    expect(Object.getPrototypeOf(inputs)).not.toBe(Object.prototype);
    expect(diagnostics.map((d) => [d.code, d.path])).toEqual([
      ["invalid-input-name", "pipe.p.inputs.__proto__"],
    ]);
  });

  it("does not resolve a concept code off Object.prototype", () => {
    // `resolveConceptInfo` takes the record from its caller, so the guard is at
    // the lookup: on a plain `{}`, `toString` is truthy and is a function.
    for (const code of ["toString", "constructor", "valueOf", "hasOwnProperty"]) {
      const info = resolveConceptInfo(parseConceptRef(code)!, "d", {});
      expect(typeof info).toBe("object");
      expect(info.code).toBe(code);
      expect(info.domain_code).toBe("d");
    }
  });

  it("carries a concept named toString through the bundle as a concept", () => {
    const { bundle } = parseMthdsBundle(pipeWith('{ notes = { concept = "toString" } }'));
    const notes = (bundle.pipes.p as PipeLLMBlueprint).inputs.notes;
    expect(typeof notes.concept).toBe("object");
    expect(notes.concept.code).toBe("toString");
  });
});

// ─── Input slot tables ───────────────────────────────────────────────────────

describe("input slot tables", () => {
  it("reports a slot table declaring an unknown key and no concept", () => {
    const { diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { notes = { widget = "textarea" } }
output = "Text"
prompt = "Go"
`);
    expect(diagnostics.map((d) => d.code).sort()).toEqual([
      "invalid-concept-ref",
      "unknown-input-slot-key",
    ]);
  });
});

// ─── Input names ─────────────────────────────────────────────────────────────

describe("input names", () => {
  // An input name is a plain name (`^[a-z][a-z0-9_]*$` in the schema), and the
  // runtime refuses any other with `invalid_input_name`; a field of an input
  // is reached by a binding step.
  function parseInputs(inputs: string) {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = ${inputs}
output = "Text"
prompt = "Go"
`);
    return { inputs: (bundle.pipes.p as PipeLLMBlueprint).inputs, diagnostics };
  }

  it("skips a quoted dotted name, and says to bind the field", () => {
    const { inputs, diagnostics } = parseInputs(`{ "page.page_view" = "Image" }`);
    expect(inputs).toEqual({});
    expect(diagnostics).toEqual([
      expect.objectContaining({
        severity: "warning",
        code: "invalid-input-name",
        path: 'pipe.p.inputs."page.page_view"',
      }),
    ]);
    expect(diagnostics[0].message).toContain('input "page.page_view" is not a plain input name');
    expect(diagnostics[0].message).toContain('{ from = "page.page_view", result = "page_view" }');
  });

  it("keeps the root declared beside a quoted dotted name", () => {
    const { inputs, diagnostics } = parseInputs(`{ "page.page_view" = "Image", page = "Page" }`);
    expect(Object.keys(inputs)).toEqual(["page"]);
    expect(diagnostics.map((d) => d.code)).toEqual(["invalid-input-name"]);
  });

  it("names an unquoted dotted name as one, and nothing else", () => {
    // TOML nests it into a table with no `concept`, which the slot form would
    // otherwise report as an unknown key and a missing concept.
    const { inputs, diagnostics } = parseInputs(`{ page.page_view = "Image" }`);
    expect(inputs).toEqual({});
    expect(diagnostics).toEqual([
      expect.objectContaining({ code: "invalid-input-name", path: "pipe.p.inputs.page" }),
    ]);
    expect(diagnostics[0].message).toContain('unquoted dotted input name "page.page_view"');
    expect(diagnostics[0].message).toContain('{ from = "page.page_view", result = "page_view" }');
  });

  it("skips a name that is not dotted and breaks the grammar all the same", () => {
    const { inputs, diagnostics } = parseInputs(
      `{ Page = "Image", "my-input" = "Text", ok = "Text" }`,
    );
    expect(Object.keys(inputs)).toEqual(["ok"]);
    expect(diagnostics.map((d) => [d.code, d.path])).toEqual([
      ["invalid-input-name", "pipe.p.inputs.Page"],
      ["invalid-input-name", "pipe.p.inputs.my-input"],
    ]);
    expect(diagnostics[0].message).toContain("is not a plain input name");
    expect(diagnostics[0].message).not.toContain("binding step");
  });
});

// ─── Stored names ────────────────────────────────────────────────────────────

describe("stored names", () => {
  // A name a step stores a value under — a step's or a branch's `result`, the
  // `batch_as` of either, a PipeBatch's `input_item_name` — is read by a pipe
  // through an input, so the runtime refuses any but a plain input name with
  // `invalid_input_name`. The step still runs a pipe, so it is kept as written.
  const STEP_PIPE = `
[pipe.write_label]
type = "PipeCompose"
description = "Writes one label"
inputs = { parcel = "Text" }
output = "Text"
template = "$parcel"
`;

  function parseController(controller: string) {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
${controller}
${STEP_PIPE}
`);
    return { pipes: bundle.pipes, diagnostics };
  }

  const sequenceOf = (step: string) => `
[pipe.run_all]
type = "PipeSequence"
description = "Runs the steps"
inputs = { parcels = "Text[]" }
output = "Text[]"
steps = [${step}]
`;

  const parallelOf = (branch: string) => `
[pipe.fan_out]
type = "PipeParallel"
description = "Fans out"
inputs = { parcels = "Text[]" }
output = "Text"
add_each_output = true
branches = [${branch}]
`;

  it("reports a sequence step's result and batch_as, and keeps the step as written", () => {
    const { pipes, diagnostics } = parseController(
      sequenceOf(
        `{ pipe = "write_label", batch_over = "parcels", batch_as = "round.parcel", result = "Labels" }`,
      ),
    );
    expect((pipes.run_all as PipeSequenceBlueprint).sequential_sub_pipes).toEqual([
      expect.objectContaining({
        pipe_code: "write_label",
        output_name: "Labels",
        batch_params: { input_list_stuff_name: "parcels", input_item_stuff_name: "round.parcel" },
      }),
    ]);
    expect(diagnostics.map((d) => [d.severity, d.code, d.path])).toEqual([
      ["warning", "invalid-input-name", "pipe.run_all.steps[0].result"],
      ["warning", "invalid-input-name", "pipe.run_all.steps[0].batch_as"],
    ]);
    expect(diagnostics[0].message).toContain(
      'sub-pipe "write_label" stores its result under "Labels", which is not a plain input name',
    );
    expect(diagnostics[1].message).toContain("cannot reach into a field with a dot");
  });

  it("reports a parallel branch's result and batch_as, and keeps the branch as written", () => {
    const { pipes, diagnostics } = parseController(
      parallelOf(
        `{ pipe = "write_label", batch_over = "parcels", batch_as = "_bound_parcel", result = "labels" }`,
      ),
    );
    expect((pipes.fan_out as PipeParallelBlueprint).parallel_sub_pipes).toEqual([
      expect.objectContaining({ pipe_code: "write_label", output_name: "labels" }),
    ]);
    expect(diagnostics.map((d) => [d.code, d.path])).toEqual([
      ["invalid-input-name", "pipe.fan_out.branches[0].batch_as"],
    ]);
    expect(diagnostics[0].message).toContain('the prefix "_bound_" is reserved');
  });

  it("says only why a skipped branch is skipped, never that its names are drawn", () => {
    // The runtime refuses a branch batching over a dotted path before it reads
    // the names the branch stores, and the branch is not drawn at all.
    const { pipes, diagnostics } = parseController(
      parallelOf(
        `{ pipe = "write_label", batch_over = "round.parcels", batch_as = "Parcel", result = "Labels" }`,
      ),
    );
    expect((pipes.fan_out as PipeParallelBlueprint).parallel_sub_pipes).toEqual([]);
    expect(diagnostics.map((d) => [d.code, d.path])).toEqual([
      ["invalid-binding-step", "pipe.fan_out.branches[0]"],
    ]);
    expect(diagnostics[0].message).toContain("skipped");
  });

  it("reports a PipeBatch's input_item_name, and keeps it as written", () => {
    const { pipes, diagnostics } = parseController(`
[pipe.label_all]
type = "PipeBatch"
description = "Labels every parcel"
inputs = { parcels = "Text[]" }
output = "Text[]"
branch_pipe_code = "write_label"
input_list_name = "parcels"
input_item_name = "Parcel"
`);
    expect((pipes.label_all as PipeBatchBlueprint).batch_params).toEqual({
      input_list_stuff_name: "parcels",
      input_item_stuff_name: "Parcel",
    });
    expect(diagnostics).toEqual([
      expect.objectContaining({
        severity: "warning",
        code: "invalid-input-name",
        path: "pipe.label_all.input_item_name",
      }),
    ]);
    expect(diagnostics[0].message).toContain("a lowercase letter followed by lowercase letters");
  });

  it("says nothing of plain stored names", () => {
    const { diagnostics } = parseController(
      sequenceOf(
        `{ pipe = "write_label", batch_over = "parcels", batch_as = "parcel", result = "labels" }`,
      ),
    );
    expect(diagnostics).toEqual([]);
  });
});

// ─── Names a batch reads ─────────────────────────────────────────────────────

describe("names a batch reads", () => {
  // A PipeBatch's `input_list_name` is one of its own inputs, so it is a plain
  // input name, and a plain `batch_over` stays off the prefix the runtime
  // reserves for the list a dotted `batch_over` binds: the runtime refuses
  // either with `invalid_input_name`. Both are kept as written.
  const BRANCH_PIPE = `
[pipe.write_label]
type = "PipeCompose"
description = "Writes one label"
inputs = { parcel = "Text" }
output = "Text"
template = "$parcel"
`;

  function parseBatch(inputListName: string) {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.label_all]
type = "PipeBatch"
description = "Labels every parcel"
inputs = { parcels = "Text[]" }
output = "Text[]"
branch_pipe_code = "write_label"
input_list_name = "${inputListName}"
input_item_name = "parcel"
${BRANCH_PIPE}
`);
    return { batch: bundle.pipes.label_all as PipeBatchBlueprint, diagnostics };
  }

  it("reports a dotted input_list_name, says to bind the field, and keeps it as written", () => {
    const { batch, diagnostics } = parseBatch("round.parcels");
    expect(batch.batch_params.input_list_stuff_name).toBe("round.parcels");
    expect(diagnostics).toEqual([
      expect.objectContaining({
        severity: "warning",
        code: "invalid-input-name",
        path: "pipe.label_all.input_list_name",
      }),
    ]);
    expect(diagnostics[0].message).toContain('declare the list as "parcels"');
    expect(diagnostics[0].message).toContain('{ from = "round.parcels", result = "parcels" }');
    expect(diagnostics[0].message).toContain('run "write_label" in a step');
  });

  it.each([["Parcels"], ["_bound_parcels"], ["round..parcels"]])(
    "reports the input_list_name %s as no plain name",
    (name) => {
      const { batch, diagnostics } = parseBatch(name);
      expect(batch.batch_params.input_list_stuff_name).toBe(name);
      expect(diagnostics.map((d) => [d.code, d.path])).toEqual([
        ["invalid-input-name", "pipe.label_all.input_list_name"],
      ]);
      expect(diagnostics[0].message).toContain("a lowercase letter followed by lowercase letters");
    },
  );

  const sequenceOver = (batchOver: string) => `
domain = "d"
[pipe.run_all]
type = "PipeSequence"
description = "Runs the steps"
inputs = { parcels = "Text[]" }
output = "Text[]"
steps = [{ pipe = "write_label", batch_over = "${batchOver}", batch_as = "parcel", result = "labels" }]
${BRANCH_PIPE}
`;

  it("reports a sequence step batching over a reserved name, and keeps the step as written", () => {
    const { bundle, diagnostics } = parseMthdsBundle(sequenceOver("_bound_parcels"));
    expect((bundle.pipes.run_all as PipeSequenceBlueprint).sequential_sub_pipes).toEqual([
      expect.objectContaining({
        batch_params: { input_list_stuff_name: "_bound_parcels", input_item_stuff_name: "parcel" },
      }),
    ]);
    expect(diagnostics.map((d) => [d.severity, d.code, d.path])).toEqual([
      ["warning", "invalid-input-name", "pipe.run_all.steps[0].batch_over"],
    ]);
    expect(diagnostics[0].message).toContain('batches over "_bound_parcels"');
    expect(diagnostics[0].message).toContain('the prefix "_bound_"');
  });

  it("reports a parallel branch batching over a reserved name", () => {
    const { bundle, diagnostics } = parseMthdsBundle(`
domain = "d"
[pipe.fan_out]
type = "PipeParallel"
description = "Fans out"
inputs = { parcels = "Text[]" }
output = "Text"
add_each_output = true
branches = [{ pipe = "write_label", batch_over = "_bound_parcels", batch_as = "parcel", result = "labels" }]
${BRANCH_PIPE}
`);
    expect((bundle.pipes.fan_out as PipeParallelBlueprint).parallel_sub_pipes).toHaveLength(1);
    expect(diagnostics.map((d) => [d.code, d.path])).toEqual([
      ["invalid-input-name", "pipe.fan_out.branches[0].batch_over"],
    ]);
  });

  it("leaves a dotted batch_over to the binding checks, even one led by the prefix", () => {
    // A dotted batch_over is a path; the runtime refuses one with an
    // underscore-led segment as a malformed binding step, never as a name.
    const { diagnostics } = parseMthdsBundle(sequenceOver("_bound_round.parcels"));
    expect(diagnostics.map((d) => d.code)).toEqual(["invalid-binding-step"]);
  });

  it("says nothing of a plain list name or a plain batch_over", () => {
    expect(parseBatch("parcels").diagnostics).toEqual([]);
    expect(parseMthdsBundle(sequenceOver("parcels")).diagnostics).toEqual([]);
  });
});
