import { describe, expect, it } from "vitest";

import { parseConceptRef, parseInputSlot, unquotedDottedInputNames } from "../conceptRefs";

describe("parseConceptRef", () => {
  it("parses a bare concept code", () => {
    expect(parseConceptRef("Report")).toEqual({
      domain: null,
      code: "Report",
      multiplicity: null,
      presence: "plain",
    });
  });

  it("parses a domain-qualified ref", () => {
    expect(parseConceptRef("recruitment.CandidateProfile")).toEqual({
      domain: "recruitment",
      code: "CandidateProfile",
      multiplicity: null,
      presence: "plain",
    });
  });

  it("parses the indeterminate-many suffix", () => {
    expect(parseConceptRef("Page[]")).toEqual({
      domain: null,
      code: "Page",
      multiplicity: true,
      presence: "plain",
    });
  });

  it("parses a fixed-count suffix", () => {
    expect(parseConceptRef("Page[3]")).toEqual({
      domain: null,
      code: "Page",
      multiplicity: 3,
      presence: "plain",
    });
  });

  it("parses a qualified ref with multiplicity", () => {
    expect(parseConceptRef("recruitment.CandidateProfile[]")).toEqual({
      domain: "recruitment",
      code: "CandidateProfile",
      multiplicity: true,
      presence: "plain",
    });
  });

  it("treats everything before the last dot as the domain", () => {
    expect(parseConceptRef("pkg.sub_domain.Thing[2]")).toEqual({
      domain: "pkg.sub_domain",
      code: "Thing",
      multiplicity: 2,
      presence: "plain",
    });
  });

  it("trims surrounding whitespace", () => {
    expect(parseConceptRef("  Text ")).toEqual({
      domain: null,
      code: "Text",
      multiplicity: null,
      presence: "plain",
    });
  });

  it("parses the optional presence marker", () => {
    expect(parseConceptRef("Text?")).toEqual({
      domain: null,
      code: "Text",
      multiplicity: null,
      presence: "optional",
    });
  });

  it("parses the force presence marker", () => {
    expect(parseConceptRef("Text!")).toEqual({
      domain: null,
      code: "Text",
      multiplicity: null,
      presence: "force",
    });
  });

  it("parses the tolerant presence marker", () => {
    expect(parseConceptRef("Text??")).toEqual({
      domain: null,
      code: "Text",
      multiplicity: null,
      presence: "tolerant",
    });
  });

  it("parses a list whose items may be missing, whose own presence stays plain", () => {
    expect(parseConceptRef("recruitment.CandidateProfile?[]")).toEqual({
      domain: "recruitment",
      code: "CandidateProfile",
      multiplicity: true,
      presence: "plain",
      optionalItems: true,
    });
  });

  it("parses multiplicity and presence together, in that order", () => {
    expect(parseConceptRef("recruitment.CandidateProfile[]?")).toEqual({
      domain: "recruitment",
      code: "CandidateProfile",
      multiplicity: true,
      presence: "optional",
    });
    expect(parseConceptRef("Page[3]!")).toEqual({
      domain: null,
      code: "Page",
      multiplicity: 3,
      presence: "force",
    });
  });

  it("returns null for non-strings", () => {
    expect(parseConceptRef(undefined)).toBeNull();
    expect(parseConceptRef(42)).toBeNull();
    // The expanded slot table is a slot form, not a ref form — `parseInputSlot`
    // unwraps it, and `output` (which parses refs directly) never accepts one.
    expect(parseConceptRef({ concept: "Text" })).toBeNull();
  });

  it("returns null for empty or malformed refs", () => {
    expect(parseConceptRef("")).toBeNull();
    expect(parseConceptRef("Page[abc]")).toBeNull();
    expect(parseConceptRef(".Leading")).toBeNull();
    expect(parseConceptRef("has space")).toBeNull();
    // Presence comes after multiplicity, but for `?[]`, which takes nothing else.
    expect(parseConceptRef("Text?!")).toBeNull();
    expect(parseConceptRef("Text???")).toBeNull();
    expect(parseConceptRef("Page?[3]")).toBeNull();
    expect(parseConceptRef("Page??[]")).toBeNull();
    expect(parseConceptRef("Page![]")).toBeNull();
    expect(parseConceptRef("Page?[]?")).toBeNull();
  });
});

describe("parseInputSlot", () => {
  it("reads the string form exactly as parseConceptRef does", () => {
    expect(parseInputSlot("recruitment.CandidateProfile[]?")).toEqual({
      ref: parseConceptRef("recruitment.CandidateProfile[]?"),
      missingConcept: false,
      unknownKeys: [],
      hints: null,
      fileFormats: null,
    });
  });

  it("reads the expanded form to the same ref parts as the string form", () => {
    expect(parseInputSlot({ concept: "Text" })).toEqual({
      ref: parseConceptRef("Text"),
      missingConcept: false,
      unknownKeys: [],
      hints: null,
      fileFormats: null,
    });
  });

  it("keeps multiplicity and presence working inside the expanded form", () => {
    expect(parseInputSlot({ concept: "Text?" }).ref).toEqual({
      domain: null,
      code: "Text",
      multiplicity: null,
      presence: "optional",
    });
    expect(parseInputSlot({ concept: "legal.Clause[3]" }).ref).toEqual({
      domain: "legal",
      code: "Clause",
      multiplicity: 3,
      presence: "plain",
    });
  });

  it("keeps the slot's hints as written, keys sorted, and reports nothing", () => {
    expect(
      parseInputSlot({ concept: "Text", hints: { role: "guidance", intent: "prose" } }),
    ).toEqual({
      ref: parseConceptRef("Text"),
      missingConcept: false,
      unknownKeys: [],
      hints: { intent: "prose", role: "guidance" },
      fileFormats: null,
    });
    expect(
      Object.keys(
        parseInputSlot({ concept: "Text", hints: { role: "a", intent: "b" } }).hints ?? {},
      ),
    ).toEqual(["intent", "role"]);
  });

  it("states no hints for an empty hints table, and passes over a word that is not a string", () => {
    expect(parseInputSlot({ concept: "Text", hints: {} }).hints).toBeNull();
    expect(parseInputSlot({ concept: "Text", hints: "prose" }).hints).toBeNull();
    expect(
      parseInputSlot({ concept: "Text", hints: { intent: 3, role: "context" } }).hints,
    ).toEqual({
      role: "context",
    });
  });

  it("keeps the slot's own file formats as written, in order, passing over a token that is not a string", () => {
    expect(parseInputSlot({ concept: "Document", file_formats: ["pdf", "docx"] })).toEqual({
      ref: parseConceptRef("Document"),
      missingConcept: false,
      unknownKeys: [],
      hints: null,
      fileFormats: ["pdf", "docx"],
    });
    expect(parseInputSlot({ concept: "Document", file_formats: ["pdf", 3] }).fileFormats).toEqual([
      "pdf",
    ]);
    expect(parseInputSlot({ concept: "Document", file_formats: [] }).fileFormats).toBeNull();
    expect(parseInputSlot({ concept: "Document", file_formats: "pdf" }).fileFormats).toBeNull();
  });

  it("names keys the slot form does not define, and still reads the concept", () => {
    const slot = parseInputSlot({
      concept: "Text",
      description: "why",
      placeholder: "…",
      widget: "textarea",
    });
    expect(slot.ref).toEqual(parseConceptRef("Text"));
    expect(slot.unknownKeys).toEqual(["placeholder", "widget"]);
  });

  it("returns a null ref for a slot table with no usable concept", () => {
    expect(parseInputSlot({ hints: { intent: "prose" } }).ref).toBeNull();
    expect(parseInputSlot({ concept: 42 }).ref).toBeNull();
    expect(parseInputSlot({ concept: "has space" }).ref).toBeNull();
  });

  it("tells an absent `concept` key apart from one that will not parse", () => {
    // Both drop the slot, but they are different author mistakes, and the
    // caller words its diagnostic from this flag.
    expect(parseInputSlot({ hints: { intent: "prose" } }).missingConcept).toBe(true);
    expect(parseInputSlot({}).missingConcept).toBe(true);
    expect(parseInputSlot({ concept: "has space" }).missingConcept).toBe(false);
    expect(parseInputSlot({ concept: 42 }).missingConcept).toBe(false);
    // The string form declares no slot table at all, so nothing is missing
    // from one — an unparseable string is a ref problem, whatever its value.
    expect(parseInputSlot("has space").missingConcept).toBe(false);
    expect(parseInputSlot(undefined).missingConcept).toBe(false);
  });

  it("returns a null ref for values that are neither a ref string nor a table", () => {
    expect(parseInputSlot(undefined)).toEqual({
      ref: null,
      missingConcept: false,
      unknownKeys: [],
      hints: null,
      fileFormats: null,
    });
    expect(parseInputSlot(["Text"])).toEqual({
      ref: null,
      missingConcept: false,
      unknownKeys: [],
      hints: null,
      fileFormats: null,
    });
  });
});

describe("unquotedDottedInputNames", () => {
  // TOML nests an unquoted dotted key: `page.page_view = "Image"` arrives as an
  // input `page` holding `{ page_view: "Image" }`.
  it("reads the dotted name back out of the table TOML nested it into", () => {
    expect(unquotedDottedInputNames("page", { page_view: "Image" })).toEqual(["page.page_view"]);
    expect(unquotedDottedInputNames("page", { page_view: "Image[]?" })).toEqual(["page.page_view"]);
  });

  it("follows deeper nestings and slot tables, and names every dotted name", () => {
    expect(
      unquotedDottedInputNames("page", {
        view: { left: { concept: "Image" } },
        title: "native.Text",
      }),
    ).toEqual(["page.view.left", "page.title"]);
  });

  it("returns null for a slot of its own", () => {
    expect(unquotedDottedInputNames("notes", "Text")).toBeNull();
    expect(unquotedDottedInputNames("notes", { concept: "Text" })).toBeNull();
    expect(unquotedDottedInputNames("notes", {})).toBeNull();
  });

  it("returns null for a slot table that names something other than a concept", () => {
    // A concept code is PascalCase, so a lowercase value is an unknown slot
    // key's value, never a nested field's concept.
    expect(unquotedDottedInputNames("notes", { widget: "textarea" })).toBeNull();
    expect(unquotedDottedInputNames("notes", { hints: { intent: "prose" } })).toBeNull();
    expect(
      unquotedDottedInputNames("notes", { page_view: "Image", widget: "textarea" }),
    ).toBeNull();
  });
});
