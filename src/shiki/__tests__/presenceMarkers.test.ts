/**
 * The presence markers a concept reference may carry (`X?`, `X??`, `X!`,
 * `X?[]`), and the `@?name` of a prompt, as the grammar scopes them. A
 * reference the standard refuses is coloured as a plain string.
 */
import { createHighlighterCore, type HighlighterCore } from "@shikijs/core";
import { createOnigurumaEngine } from "@shikijs/engine-oniguruma";
import { beforeAll, describe, expect, it } from "vitest";
import { getMthdsGrammar, getMthdsTheme } from "../highlighter";

const CONCEPT = "entity.name.type.concept.mthds";
const PRESENCE = "punctuation.definition.presence.mthds";
const MULTIPLICITY = "punctuation.definition.multiplicity.mthds";

let highlighter: HighlighterCore;

beforeAll(async () => {
  highlighter = await createHighlighterCore({
    engine: createOnigurumaEngine(import("@shikijs/engine-oniguruma/wasm-inlined")),
    themes: [getMthdsTheme()],
    langs: [getMthdsGrammar()],
  });
});

/** The pieces of `code` the grammar gives `scope`, in order. */
function scoped(code: string, scope: string): string[] {
  const lines = highlighter.codeToTokensBase(code, {
    lang: "mthds",
    theme: "pipelex-dark",
    includeExplanation: true,
  });
  return lines
    .flat()
    .flatMap((token) => token.explanation ?? [])
    .filter((piece) => piece.scopes.some((each) => each.scopeName === scope))
    .map((piece) => piece.content);
}

describe("the presence markers of a concept reference", () => {
  it.each([
    ['output = "Text?"', "?", []],
    ['output = "legal.Text??"', "??", []],
    ['output = "Text?[]"', "?", ["[]"]],
    ['inputs = { note = "Text?" }', "?", []],
    ['inputs = { note = "Text!" }', "!", []],
    ['inputs = { notes = "legal.Text?[]" }', "?", ["[]"]],
    ['inputs = { notes = { concept = "Text?[]" } }', "?", ["[]"]],
    ['[pipe.x.inputs]\nnotes = "Text?[]"', "?", ["[]"]],
  ])("scopes %s", (code, presence, multiplicity) => {
    expect(scoped(code, CONCEPT)).toEqual(["Text"]);
    expect(scoped(code, PRESENCE)).toEqual([presence]);
    expect(scoped(code, MULTIPLICITY)).toEqual(multiplicity);
  });

  it.each([
    ...["Text!", "Text[]?", "Text?[3]", "Text![]", "Text??[]"].map((ref) => `output = "${ref}"`),
    ...["Text??", "Text[]?", "Text?[3]", "Text![]", "Text??[]"].flatMap((ref) => [
      `inputs = { note = "${ref}" }`,
      `inputs = { note = { concept = "${ref}" } }`,
      `[pipe.x.inputs]\nnote = "${ref}"`,
    ]),
    // An input slot called `output` takes the markers of an input.
    'inputs = { output = "Text??" }',
    '[pipe.x.inputs]\noutput = "Text??"',
    'refines = "Text?"',
    'refines = "Text??"',
    'refines = "Text?[]"',
    // Prose ending in a mark, where no concept is declared.
    'title = "Ready?"',
    'hints = { concept = "Ready?" }',
  ])("leaves %s a plain string", (code) => {
    expect(scoped(code, CONCEPT)).toEqual([]);
    expect(scoped(code, PRESENCE)).toEqual([]);
  });
});

it("scopes the name in a concept's header, and not only the word before it", () => {
  expect(scoped("[concept.Scorecard]", CONCEPT)).toEqual(["concept", "Scorecard"]);
});

describe("a pipe called hints", () => {
  it("is coloured as any pipe, its table being no hints table", () => {
    const code = '[pipe.hints]\ntype = "PipeLLM"\noutput = "Text"';
    expect(scoped(code, "entity.name.tag.pipe.mthds")).toContain("hints");
    expect(scoped(code, CONCEPT)).toEqual(["Text"]);
  });

  it("is no hints table with its name between quotes either", () => {
    expect(scoped('[pipe."hints"]\noutput = "Text"', CONCEPT)).toEqual(["Text"]);
  });

  it("still has a hints table of its own", () => {
    expect(scoped('[pipe.hints.hints]\nstage = "Review"', CONCEPT)).toEqual([]);
  });
});

describe("a value named in a prompt", () => {
  it.each([
    ['prompt = "Read @note"', "@", "note"],
    ['prompt = "Read @?note.title"', "@?", "note.title"],
  ])("scopes %s", (code, sigil, name) => {
    expect(scoped(code, "storage.modifier.mthds")).toEqual([sigil]);
    expect(scoped(code, "variable.other.readwrite.mthds")).toEqual([name]);
  });
});
