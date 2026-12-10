import { describe, expect, it } from "vitest";

import type { PipeLLMBlueprint } from "@graph/types";

import { mergeBundles } from "../mergeBundles";
import { parseMthdsBundle } from "../parseMthdsBundle";
import { UNKNOWN_DOMAIN } from "../types";

function parsed(toml: string) {
  return parseMthdsBundle(toml).bundle;
}

describe("mergeBundles", () => {
  it("merges same-domain bundles into one namespace", () => {
    const merged = mergeBundles([
      parsed(`
domain = "d"
main_pipe = "a"
description = "First file"
[pipe.a]
type = "PipeLLM"
description = "A"
output = "Text"
prompt = "Go"
`),
      parsed(`
domain = "d"
[pipe.b]
type = "PipeLLM"
description = "B"
output = "Text"
prompt = "Go"
`),
    ]);
    expect(Object.keys(merged.domains)).toEqual(["d"]);
    expect(Object.keys(merged.domains.d.pipes).sort()).toEqual(["a", "b"]);
    expect(merged.mainDomain).toBe("d");
    expect(merged.mainPipe).toBe("a");
    expect(merged.description).toBe("First file");
    expect(merged.diagnostics).toEqual([]);
  });

  it("pins mainDomain to the bundle that declares main_pipe", () => {
    const merged = mergeBundles([
      parsed(`
domain = "shared"
[pipe.clean]
type = "PipeLLM"
description = "Clean text"
output = "Text"
prompt = "Go"
`),
      parsed(`
domain = "app"
main_pipe = "run"
[pipe.run]
type = "PipeLLM"
description = "Entry"
output = "Text"
prompt = "Go"
`),
    ]);
    expect(merged.mainDomain).toBe("app");
    expect(merged.mainPipe).toBe("run");
  });

  it("keeps the first declaration on duplicate codes and records diagnostics", () => {
    const merged = mergeBundles([
      parsed(`
domain = "d"
[concept.Thing]
description = "Original"
[pipe.p]
type = "PipeLLM"
description = "Original pipe"
output = "Text"
prompt = "Go"
`),
      parsed(`
domain = "d"
[concept.Thing]
description = "Shadowed"
[pipe.p]
type = "PipeCompose"
description = "Shadowed pipe"
output = "Text"
template = "x"
`),
    ]);
    expect(merged.domains.d.concepts.Thing.description).toBe("Original");
    expect(merged.domains.d.pipes.p.type).toBe("PipeLLM");
    expect(merged.diagnostics.map((d) => d.code).sort()).toEqual([
      "duplicate-concept",
      "duplicate-pipe",
    ]);
  });

  it("lets the concrete definition win over a signature, whichever file comes first", () => {
    const header = `
domain = "d"
[pipe.p]
description   = "Contract only"
inputs        = { text = "Text" }
output        = "Text"
signature_for = "PipeLLM"
`;
    const concrete = `
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "The implementation"
inputs = { text = "Text" }
output = "Text"
prompt = "Go"
`;
    for (const files of [
      [header, concrete],
      [concrete, header],
    ]) {
      const merged = mergeBundles(files.map(parsed));
      expect(merged.domains.d.pipes.p.type).toBe("PipeLLM");
      expect(merged.domains.d.pipes.p.description).toBe("The implementation");
      // A header and its definition are one pipe declared across two files, not a
      // duplicate — nothing to report.
      expect(merged.diagnostics).toEqual([]);
    }
  });

  // The concrete wins either way — it is the implementation, and a renderer draws
  // what was built — but a package that did not honour its own forward declaration
  // is worth saying out loud. The merge is the only place that sees both halves.
  it("reports a concrete definition that does not match what the signature promised", () => {
    const header = `
domain = "d"
[pipe.p]
description   = "Contract only"
inputs        = { text = "Text" }
output        = "Text"
signature_for = "PipeSequence"
`;
    const concrete = `
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "The implementation"
inputs = { text = "Text" }
output = "Text"
prompt = "Go"
`;
    for (const files of [
      [header, concrete],
      [concrete, header],
    ]) {
      const merged = mergeBundles(files.map(parsed));
      // The concrete still wins.
      expect(merged.domains.d.pipes.p.type).toBe("PipeLLM");
      expect(merged.diagnostics.map((d) => d.code)).toEqual(["signature-type-mismatch"]);
      expect(merged.diagnostics[0].message).toContain("PipeSequence");
      expect(merged.diagnostics[0].message).toContain("PipeLLM");
    }
  });

  // `signature_for` is an optional hint, so an absent one has nothing to disagree with.
  it("stays silent when the signature promises no particular type", () => {
    const header = `
domain = "d"
[pipe.p]
description = "Contract only"
inputs      = { text = "Text" }
output      = "Text"
`;
    const concrete = `
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "The implementation"
inputs = { text = "Text" }
output = "Text"
prompt = "Go"
`;
    const merged = mergeBundles([parsed(header), parsed(concrete)]);
    expect(merged.domains.d.pipes.p.type).toBe("PipeLLM");
    expect(merged.diagnostics).toEqual([]);
  });

  it("gives an implementation's unlisted slot its signature's formats, in either order", () => {
    const header = `
domain = "d"
[concept.Contract]
description = "A contract"
refines = "Document"
file_formats = ["pdf", "docx", "txt"]
[pipe.p]
description = "Contract only"
output = "Text"
[pipe.p.inputs]
contract = { concept = "Contract", file_formats = ["pdf", "docx"] }
annex = { concept = "Contract", file_formats = ["pdf", "docx"] }
`;
    const concrete = `
domain = "d"
[pipe.p]
type = "PipeLLM"
description = "The implementation"
output = "Text"
prompt = "Go"
[pipe.p.inputs]
contract = "Contract"
annex = { concept = "Contract", file_formats = ["pdf"] }
`;
    for (const files of [
      [header, concrete],
      [concrete, header],
    ]) {
      const merged = mergeBundles(files.map(parsed));
      const pipe = merged.domains.d.pipes.p;
      expect(pipe.type).toBe("PipeLLM");
      // Unlisted: the signature's list, not the concept's wider one.
      expect(pipe.inputs.contract.file_formats).toEqual(["pdf", "docx"]);
      // Listed: the implementation's narrower list stands.
      expect(pipe.inputs.annex.file_formats).toEqual(["pdf"]);
    }
  });

  it("still reports two signatures for the same code as a duplicate", () => {
    const signature = `
domain = "d"
[pipe.p]
description   = "Contract only"
inputs        = { text = "Text" }
output        = "Text"
signature_for = "PipeLLM"
`;
    const merged = mergeBundles([parsed(signature), parsed(signature)]);
    expect(merged.domains.d.pipes.p.type).toBe("PipeSignature");
    expect(merged.diagnostics.map((d) => d.code)).toEqual(["duplicate-pipe"]);
  });

  it("enriches concept stubs from declarations in sibling files", () => {
    const merged = mergeBundles([
      parsed(`
domain = "d"
[pipe.uses]
type = "PipeLLM"
description = "Uses a concept from the other file"
inputs = { thing = "Shared" }
output = "Shared"
prompt = "Go"
`),
      parsed(`
domain = "d"
[concept.Shared]
description = "Declared in file two"
refines = "Text"
`),
    ]);
    const pipe = merged.domains.d.pipes.uses as PipeLLMBlueprint;
    expect(pipe.inputs.thing.concept.description).toBe("Declared in file two");
    expect(pipe.output.concept.refines).toBe("native.Text");
  });

  it("enriches cross-domain refs when the other domain is part of the merge", () => {
    const merged = mergeBundles([
      parsed(`
domain = "main"
[pipe.uses]
type = "PipeLLM"
description = "Uses other-domain concept"
inputs = { thing = "other.Widget" }
output = "Text"
prompt = "Go"
`),
      parsed(`
domain = "other"
[concept.Widget]
description = "A widget"
`),
    ]);
    const pipe = merged.domains.main.pipes.uses as PipeLLMBlueprint;
    expect(pipe.inputs.thing.concept.description).toBe("A widget");
    expect(pipe.inputs.thing.concept.domain_code).toBe("other");
  });

  it("groups domainless bundles under the unknown domain", () => {
    const merged = mergeBundles([
      parsed(`
[pipe.wip]
type = "PipeLLM"
description = "WIP"
output = "Text"
prompt = "Go"
`),
    ]);
    expect(Object.keys(merged.domains)).toEqual([UNKNOWN_DOMAIN]);
    expect(merged.mainDomain).toBeNull();
  });

  it("returns an empty set for no bundles", () => {
    const merged = mergeBundles([]);
    expect(merged.domains).toEqual({});
    expect(merged.mainDomain).toBeNull();
    expect(merged.mainPipe).toBeNull();
    expect(merged.diagnostics).toEqual([]);
  });
});

describe("domain names colliding with Object.prototype", () => {
  const bundle = (domain: string) => `
domain = "${domain}"
main_pipe = "p"
[pipe.p]
type = "PipeLLM"
description = "P"
inputs = { ok = "Text" }
output = "Text"
prompt = "Go"
`;

  // A `{}` namespace map made `domains[domain] ??= …` yield `Object.prototype`
  // for these names, so the very next read of `.concepts` threw — from a module
  // whose contract is that it never throws on content.
  it.each(["__proto__", "constructor", "toString", "valueOf"])(
    "merges a bundle whose domain is %s without throwing",
    (domain) => {
      const merged = mergeBundles([parsed(bundle(domain))]);
      expect(merged.mainDomain).toBe(domain);
      expect(Object.keys(merged.domains[domain].pipes)).toEqual(["p"]);
    },
  );
});

describe("mergeBundles — meaning facts resolved on the merge's own copies", () => {
  // One parsed file refining a concept another file declares, merged once with
  // each of two different bases: what it inherits differs, and the parsed file
  // is the caller's, so neither merge may write onto it.
  const refinement = parsed(`
domain = "d"
[concept.Fee]
description = "A fee"
refines = "Amount"
`);
  const base = (unit: string, field: string) =>
    parsed(`
domain = "d"
[concept.Amount]
description = "An amount"
unit = "${unit}"
[concept.Amount.structure]
${field} = { type = "number", description = "The value", unit = "${unit}" }
`);

  it("gives each merge what its own base states, and leaves the parsed file unchanged", () => {
    const before = structuredClone(refinement.concepts);
    const inDollars = mergeBundles([refinement, base("USD", "dollars")]);
    const inEuros = mergeBundles([refinement, base("EUR", "euros")]);

    expect(inDollars.domains.d.concepts.Fee.unit).toBe("USD");
    expect(inDollars.domains.d.concepts.Fee.fields).toEqual({ dollars: { unit: "USD" } });
    expect(inEuros.domains.d.concepts.Fee.unit).toBe("EUR");
    expect(inEuros.domains.d.concepts.Fee.fields).toEqual({ euros: { unit: "EUR" } });
    expect(refinement.concepts).toEqual(before);
    expect(refinement.concepts.Fee).not.toHaveProperty("unit");
    expect(refinement.concepts.Fee).not.toHaveProperty("fields");
  });

  it("gives a refinement its structured base's schema, under its own title and description", () => {
    const before = structuredClone(refinement.concepts);
    const amount = base("USD", "dollars");
    const merged = mergeBundles([refinement, amount]);
    const fee = merged.domains.d.concepts.Fee;
    const baseSchema = merged.domains.d.concepts.Amount.json_schema;
    expect(fee.json_schema).toEqual({
      ...baseSchema,
      title: "d__Fee",
      description: "A fee",
    });
    expect(fee.json_schema?.properties).toEqual({
      dollars: { type: "number", description: "The value" },
    });
    // A copy: changing the refinement's schema leaves its base's alone.
    expect(fee.json_schema?.properties).not.toBe(baseSchema?.properties);
    expect(refinement.concepts).toEqual(before);
    expect(refinement.concepts.Fee.json_schema).toBeUndefined();
  });

  it("resolves file formats along refines, the nearer list winning whole, and a field's from the concept it holds", () => {
    const merged = mergeBundles([
      parsed(`
domain = "d"
[concept.Report]
description = "A report"
refines = "Document"
file_formats = ["pdf", "docx"]
[concept.Annual]
description = "An annual report"
refines = "Report"
[concept.Brief]
description = "A brief"
refines = "Report"
file_formats = ["pdf"]
[concept.Pack]
description = "A pack"
[concept.Pack.structure]
report = { type = "concept", concept_ref = "Annual", description = "The report" }
cover = { type = "concept", concept_ref = "Report", description = "The cover", file_formats = ["docx"] }
note = { type = "text", description = "A note" }
`),
    ]);
    const concepts = merged.domains.d.concepts;
    expect(concepts.Annual.file_formats).toEqual(["pdf", "docx"]);
    expect(concepts.Brief.file_formats).toEqual(["pdf"]);
    expect(concepts.Pack).not.toHaveProperty("file_formats");
    expect(concepts.Pack.fields).toEqual({
      report: { file_formats: ["pdf", "docx"] },
      cover: { file_formats: ["docx"] },
    });
    // Each concept holds its own copy of what it inherits.
    expect(concepts.Annual.file_formats).not.toBe(concepts.Report.file_formats);
  });

  it("leaves a refinement of a native, or of an unknown base, with no schema", () => {
    const merged = mergeBundles([
      parsed(`
domain = "d"
[concept.Memo]
description = "A memo"
refines = "Text"
[concept.Orphan]
description = "Refines nothing the method declares"
refines = "Elsewhere"
`),
    ]);
    expect(merged.domains.d.concepts.Memo.json_schema).toBeUndefined();
    expect(merged.domains.d.concepts.Orphan.json_schema).toBeUndefined();
  });
});
