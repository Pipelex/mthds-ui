import { describe, expect, it } from "vitest";

import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { validateGraphSpec } from "@graph/validateGraphSpec";

// Spike (experimental branch only): every meaning signal a method writes, the
// spike keys of `spikeKeys.ts` and the existing hints the reader used to drop,
// reaches the GraphSpec where D5 of the campaign design puts it.

const BUNDLE = `
domain = "spike"
main_pipe = "review"

[concept.Contract]
description = "A contract"
refines = "Document"
hints = { intent = "scan" }
file_formats = ["pdf", "docx"]

[concept.Review]
description = "A review"

[concept.Review.structure]
headline = { type = "text", description = "Headline", hints = { part = "title", intent = "label" } }
decision = { description = "What to do", hints = { part = "verdict" }, choices = [
  { value = "sign", label = "Sign", tone = "positive" },
  { value = "refuse", label = "Refuse", tone = "negative", description = "Walk away" },
  "later",
] }
score = { type = "number", description = "Score", unit = "percent", hints = { part = "metric" } }
annex = { type = "concept", concept_ref = "Contract", description = "Annex", file_formats = ["pdf"] }

[pipe.review]
type = "PipeLLM"
description = "Reviews the contract"
activity = "Reviewing the contract"
action = "Review the contract"
hints = { stage = "judgment", task = "comparison", focus = "key", stakes = "high" }
output = "Review"
prompt = "Review @contract against $playbook"

[pipe.review.inputs]
contract = { concept = "Contract", hints = { role = "subject" }, file_formats = ["docx"] }
playbook = { concept = "Text", hints = { role = "reference", intent = "prose" } }
`;

function build(toml: string) {
  const result = buildStaticGraphSpecFromToml(toml);
  validateGraphSpec(result.spec);
  return result;
}

describe("spike signals reach the spec", () => {
  const { spec, diagnostics } = build(BUNDLE);
  const pipe = spec.pipe_registry?.["spike.review"];
  const node = spec.nodes.find((candidate) => candidate.pipe_code === "review");

  it("reads the bundle with no diagnostic", () => {
    expect(diagnostics).toEqual([]);
  });

  it("carries the action on the pipe and on its node", () => {
    expect(pipe?.action).toBe("Review the contract");
    expect(node?.action).toBe("Review the contract");
    expect(node?.activity).toBe("Reviewing the contract");
  });

  it("carries the pipe hints", () => {
    expect(pipe?.hints).toEqual({
      stage: "judgment",
      task: "comparison",
      focus: "key",
      stakes: "high",
    });
  });

  it("carries an input slot's hints and file formats", () => {
    expect(pipe?.inputs.contract.hints).toEqual({ role: "subject" });
    expect(pipe?.inputs.contract.file_formats).toEqual(["docx"]);
    expect(pipe?.inputs.playbook.hints).toEqual({ role: "reference", intent: "prose" });
  });

  it("carries a concept's hints and file formats", () => {
    const contract = spec.concept_registry?.["spike.Contract"];
    expect(contract?.hints).toEqual({ intent: "scan" });
    expect(contract?.file_formats).toEqual(["pdf", "docx"]);
  });

  it("carries a structure's field hints, choices, formats and units", () => {
    const review = spec.concept_registry?.["spike.Review"];
    expect(review?.field_hints).toEqual({
      headline: { part: "title", intent: "label" },
      decision: { part: "verdict" },
      score: { part: "metric" },
    });
    expect(review?.field_choices?.decision).toEqual([
      { value: "sign", label: "Sign", tone: "positive" },
      { value: "refuse", label: "Refuse", tone: "negative", description: "Walk away" },
      { value: "later" },
    ]);
    expect(review?.field_file_formats).toEqual({ annex: ["pdf"] });
    expect(review?.field_units).toEqual({ score: "percent" });
  });
});

describe("spike words are checked", () => {
  it("warns on a pipe hint word outside its vocabulary and leaves it out", () => {
    const { spec, diagnostics } = build(BUNDLE.replace('stage = "judgment"', 'stage = "judging"'));
    expect(diagnostics.map((d) => d.code)).toEqual(["unknown-spike-word"]);
    expect(diagnostics[0].message).toContain('stage "judging"');
    expect(spec.pipe_registry?.["spike.review"].hints?.stage).toBeUndefined();
    expect(spec.pipe_registry?.["spike.review"].hints?.task).toBe("comparison");
  });

  it("warns on an unknown pipe hint key", () => {
    const { diagnostics } = build(BUNDLE.replace('focus = "key"', 'focsu = "key"'));
    expect(diagnostics.map((d) => d.code)).toEqual(["unknown-spike-word"]);
    expect(diagnostics[0].message).toContain('"focsu"');
  });

  it("warns on a file format token outside the vocabulary", () => {
    const { diagnostics } = build(
      BUNDLE.replace('file_formats = ["docx"]', 'file_formats = ["doc"]'),
    );
    expect(diagnostics.map((d) => d.code)).toEqual(["unknown-spike-word"]);
  });

  it("still warns on a typo'd input slot key", () => {
    const { diagnostics } = build(
      BUNDLE.replace('file_formats = ["docx"]', 'file_format = ["docx"]'),
    );
    expect(diagnostics.map((d) => d.code)).toEqual(["unknown-input-slot-key"]);
  });

  it("warns rather than throws on a table where a word belongs", () => {
    const { diagnostics } = build(
      BUNDLE.replace('stage = "judgment"', "stage = { toString = 1 }").replace(
        'file_formats = ["docx"]',
        "file_formats = { toString = 1 }",
      ),
    );
    expect(diagnostics.map((d) => d.code)).toEqual(["unknown-spike-word", "unknown-spike-word"]);
    expect(diagnostics.every((d) => d.message.includes("a table"))).toBe(true);
  });

  it("drops an empty action from the node", () => {
    const { spec } = build(BUNDLE.replace('action = "Review the contract"', 'action = ""'));
    const node = spec.nodes.find((candidate) => candidate.pipe_code === "review");
    expect(node?.action).toBeUndefined();
  });
});

describe("a signature with spike keys", () => {
  it("keeps a typeless signature that carries an action and hints", () => {
    const { spec, diagnostics } = build(`
domain = "sig"
main_pipe = "run"

[pipe.run]
type = "PipeSequence"
description = "Run"
inputs = { text = "Text" }
output = "Text"
steps = [{ pipe = "later", result = "out" }]

[pipe.later]
description = "Not written yet"
action = "Tidy the text"
hints = { stage = "act" }
inputs = { text = "Text" }
output = "Text"
`);
    expect(diagnostics.map((d) => d.code)).not.toContain("unknown-pipe-type");
    expect(spec.nodes.some((node) => node.pipe_code === "later")).toBe(true);
  });
});
