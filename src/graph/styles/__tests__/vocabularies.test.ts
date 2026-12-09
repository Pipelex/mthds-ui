import { readFileSync } from "node:fs";
import path from "node:path";

import {
  INTENT_WORDS as STANDARD_INTENTS,
  PART_WORDS as STANDARD_PARTS,
  ROLE_WORDS as STANDARD_ROLES,
} from "mthds/protocol";
import { describe, expect, it } from "vitest";

import {
  DOC_GEN_FORMATS,
  FILE_FORMATS,
  INTENT_WORDS,
  PART_WORDS,
  ROLE_WORDS,
  TONE_WORDS,
  inVocabulary,
} from "@graph/styles/simple/vocabularies";

// The simple style restates the standard's words, since the `./graph` entry
// takes no dependency on the form kernel; this holds each restated list to its
// source: the schema copy's enums and the standard's own word lists.

const SCHEMA = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../../data/schema/mthds_schema.json"), "utf8"),
) as {
  $defs?: Record<string, { enum?: string[] }>;
  definitions?: Record<string, { enum?: string[] }>;
};

function schemaEnum(name: string): string[] {
  const values = (SCHEMA.$defs ?? SCHEMA.definitions ?? {})[name]?.enum;
  if (!values) throw new Error(`the schema copy has no enum ${name}`);
  return values;
}

describe("the standard's words the simple style restates", () => {
  it("names the schema's tones", () => {
    expect([...TONE_WORDS].sort()).toEqual([...schemaEnum("Tone")].sort());
  });

  it("names the schema's document generation formats, each a file format the style draws", () => {
    expect([...DOC_GEN_FORMATS].sort()).toEqual([...schemaEnum("DocGenFormat")].sort());
    for (const format of DOC_GEN_FORMATS) expect(FILE_FORMATS).toContain(format);
  });

  it("names the standard's roles, intents and parts", () => {
    expect([...ROLE_WORDS].sort()).toEqual([...STANDARD_ROLES].sort());
    expect([...INTENT_WORDS].sort()).toEqual([...STANDARD_INTENTS].sort());
    expect([...PART_WORDS].sort()).toEqual([...STANDARD_PARTS].sort());
  });
});

describe("inVocabulary", () => {
  it("holds a value to a list of words", () => {
    expect(inVocabulary(TONE_WORDS, "positive")).toBe(true);
    expect(inVocabulary(TONE_WORDS, "Positive")).toBe(false);
    expect(inVocabulary(TONE_WORDS, undefined)).toBe(false);
    expect(inVocabulary(TONE_WORDS, 3)).toBe(false);
  });
});
