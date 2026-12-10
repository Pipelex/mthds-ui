import { readFileSync } from "node:fs";
import path from "node:path";

import {
  FILE_FORMATS as STANDARD_FILE_FORMATS,
  FOCUS_WORDS as STANDARD_FOCUSES,
  INTENT_WORDS as STANDARD_INTENTS,
  PART_WORDS as STANDARD_PARTS,
  ROLE_WORDS as STANDARD_ROLES,
  STAGE_WORDS as STANDARD_STAGES,
  STAKES_WORDS as STANDARD_STAKES,
  TASK_WORDS as STANDARD_TASKS,
} from "mthds/protocol";
import { describe, expect, it } from "vitest";

import {
  DOC_GEN_FORMATS,
  FILE_FORMATS,
  INTENT_WORDS,
  PART_WORDS,
  PIPE_FOCUSES,
  PIPE_STAGES,
  PIPE_STAKES,
  PIPE_TASKS,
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

/**
 * Task words the standard has ruled in but the protocol package this
 * repository pins does not list yet, each appended after the standard's words.
 * Once the pin reaches the release that lists one, the test below fails until
 * the word is removed from here, so the list never outlives the gap.
 */
const AWAITING_THE_STANDARD: readonly string[] = ["consolidation"];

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

  it("names the standard's step words, in the standard's order", () => {
    expect(PIPE_STAGES).toEqual(STANDARD_STAGES);
    expect(PIPE_TASKS).toEqual([...STANDARD_TASKS, ...AWAITING_THE_STANDARD]);
    expect(PIPE_FOCUSES).toEqual(STANDARD_FOCUSES);
    expect(PIPE_STAKES).toEqual(STANDARD_STAKES);
  });

  it("awaits only task words the pinned standard does not list yet", () => {
    for (const word of AWAITING_THE_STANDARD) {
      expect(STANDARD_TASKS as readonly string[]).not.toContain(word);
    }
    expect(PIPE_TASKS).toContain("consolidation");
  });

  it("names the standard's file format tokens", () => {
    expect([...FILE_FORMATS].sort()).toEqual([...STANDARD_FILE_FORMATS].sort());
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
