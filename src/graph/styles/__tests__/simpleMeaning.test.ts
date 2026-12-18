import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";
import { MEANING_METHOD_DIRS, type MeaningMethodName } from "./styleTestUtils";

import type { GraphSpec } from "@graph/types";
import {
  authorSpellings,
  buildMethodMeaning,
  containsIndexOf,
  descriptionTitle,
  NO_READING,
  firstSentence,
  spellAsAuthor,
  questionOf,
  routedPath,
  speakingStep,
  type MethodMeaning,
  type StepMeaning,
} from "@graph/styles/simple/meaning";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { methodStepWording } from "@graph/styles/methodWords";
import { reviewSpec } from "@graph/react/viewer/__stories__/styleReviewFixtures";
import { DRY_CLAIM_TRIAGE } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/dry/pipeline_36";

// The simple style's meaning model,
// rule by rule on small specs, then each of the meaning methods against what the
// campaign design says it stresses.

const ROOT = join(__dirname, "../../../../data/pipelines");

function specOf(toml: string): GraphSpec {
  return buildStaticGraphSpecFromToml(toml).spec;
}

function methodSpec(name: MeaningMethodName): GraphSpec {
  return specOf(readFileSync(join(ROOT, MEANING_METHOD_DIRS[name], "bundle.mthds"), "utf8"));
}

function methodMeaning(name: MeaningMethodName): MethodMeaning {
  return buildMethodMeaning(methodSpec(name));
}

/** A method whose pipes state no hints of their own, so every step key is derived by the rules. */
function withoutPipeHints(name: MeaningMethodName): GraphSpec {
  const toml = readFileSync(join(ROOT, MEANING_METHOD_DIRS[name], "bundle.mthds"), "utf8");
  const doc = parseToml(toml) as { pipe?: Record<string, Record<string, unknown>> };
  for (const pipe of Object.values(doc.pipe ?? {})) delete pipe.hints;
  return specOf(stringifyToml(doc));
}

/** The step of a pipe code (the first one, for a pipe called in several places). */
function step(meaning: MethodMeaning, pipeCode: string): StepMeaning {
  const found = Object.values(meaning.steps).find((s) => s.pipe?.code === pipeCode);
  if (!found) throw new Error(`no step for ${pipeCode}`);
  return found;
}

function groupOf(meaning: MethodMeaning, pipeCode: string) {
  const group = meaning.groups[step(meaning, pipeCode).nodeId];
  if (!group) throw new Error(`no group for ${pipeCode}`);
  return group;
}

describe("titles", () => {
  it("titles by the action as written, never derived from the activity", () => {
    const spec = specOf(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
action = "Do the whole job"
output = "Text"
steps = [{ pipe = "a", result = "x" }, { pipe = "b", result = "y" }]
[pipe.a]
type = "PipeLLM"
description = "Reads the NDA"
activity = "Reading the NDA"
action = " Read the NDA  "
output = "Text"
prompt = "x"
[pipe.b]
type = "PipeLLM"
description = "Decides"
activity = "Deciding whether to sign"
inputs = { x = "Text" }
output = "Text"
prompt = "@x"
`);
    const meaning = buildMethodMeaning(spec);
    expect(step(meaning, "main").title).toEqual({ text: "Do the whole job", source: "action" });
    expect(step(meaning, "a").title).toEqual({ text: "Read the NDA", source: "action" });
    // No action: the activity as written, never turned into an infinitive.
    expect(step(meaning, "b").title).toEqual({
      text: "Deciding whether to sign",
      source: "activity",
    });
  });

  it("titles by the activity as written, else the description's first sentence, else the code", () => {
    const spec = specOf(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
output = "Text"
steps = [{ pipe = "a", result = "x" }, { pipe = "b", result = "y" }, { pipe = "c", result = "z" }, { pipe = "write_d", result = "w" }]
[pipe.a]
type = "PipeLLM"
description = "Writes an x"
activity = "  Writing an x "
output = "Text"
prompt = "x"
[pipe.b]
type = "PipeLLM"
description = "Writes a y"
activity = "Writing a y"
inputs = { x = "Text" }
output = "Text"
prompt = "@x"
[pipe.c]
type = "PipeLLM"
description = "Checks the y. Then more."
inputs = { y = "Text" }
output = "Text"
prompt = "@y"
[pipe.write_d]
type = "PipeLLM"
description = ""
inputs = { z = "Text" }
output = "Text"
prompt = "@z"
`);
    const meaning = buildMethodMeaning(spec);
    expect(step(meaning, "a").title).toEqual({ text: "Writing an x", source: "activity" });
    expect(step(meaning, "b").title).toEqual({ text: "Writing a y", source: "activity" });
    expect(step(meaning, "c").title).toEqual({ text: "Checks the y", source: "description" });
    expect(step(meaning, "write_d").title).toEqual({ text: "Write d", source: "code" });
  });

  it.each([
    ["Score the CV vs. the job.", "Score the CV vs. the job."],
    ["Reads the forms, e.g. the claim. Then files them.", "Reads the forms, e.g. the claim."],
    ["Checks i.e. the totals. Then more.", "Checks i.e. the totals."],
    ["Sends it to Dr. Smith. Then waits.", "Sends it to Dr. Smith."],
    ["Lists apples, pears, etc. and nothing else.", "Lists apples, pears, etc. and nothing else."],
    ["Files form No. 7 today. Then rests.", "Files form No. 7 today."],
    ["Answer yes or no. Then explain why.", "Answer yes or no."],
    ["Walk down the main st. Then turn left.", "Walk down the main st."],
    ["Waits 20 ms. Then retries.", "Waits 20 ms."],
    ["Meets Mr. Jones and St. Paul. Then leaves.", "Meets Mr. Jones and St. Paul."],
    ["Stops here. then goes on.", "Stops here. then goes on."],
    ["Asks why? Then answers.", "Asks why?"],
    ["Checks the y.\n\nThen more.", "Checks the y."],
  ])("keeps %j to its first sentence, %j", (text, sentence) => {
    expect(firstSentence(text)).toBe(sentence);
  });

  it.each([
    // A semicolon, a colon or a dash ends the first clause.
    [
      "Route the reader to its model; a model no pipe runs on fails the run",
      "Route the reader to its model",
    ],
    ["Extract the totals: one row per invoice line", "Extract the totals"],
    ["Draft the reply — short and polite", "Draft the reply"],
    ["Draft the reply—short and polite", "Draft the reply"],
    ["Draft the reply - short and polite", "Draft the reply"],
    ["Draft the reply – short and polite", "Draft the reply"],
    // A clause of one word is no title, and a hyphen or a time is no clause's end.
    ["Note: the totals are summed per line", "Note: the totals are summed per line"],
    ["Write a follow-up at 10:30 sharp", "Write a follow-up at 10:30 sharp"],
    // Past twelve words, the title stops at the last comma within them.
    [
      "Route the reader to the pipe that runs on its model, which the CLI names as reader_model",
      "Route the reader to the pipe that runs on its model",
    ],
    [
      "The reader looks at what came in, its pictures among it, and at the result as the app shows it, and writes what struck it",
      "The reader looks at what came in, its pictures among it",
    ],
    // With no comma to stop at, it is cut after twelve words.
    [
      "Read every page of the contract and list each clause that binds the client to pay",
      "Read every page of the contract and list each clause that binds…",
    ],
    ["Score the CV vs. the job", "Score the CV vs. the job"],
    // A cut never falls inside a bracket: its commas are passed over, a comma
    // after it still ends the title, and an ellipsis goes before it.
    ["Score each candidate (1 = weak; 5 = strong)", "Score each candidate (1 = weak; 5 = strong)"],
    [
      "Rank the offers (cheapest first, then fastest, then the one with most reviews) and pick one",
      "Rank the offers…",
    ],
    [
      "Compare the two quotes side by side (price, delivery, warranty and rating), then pick one",
      "Compare the two quotes side by side (price, delivery, warranty and rating)",
    ],
  ])("titles a description %j as %j", (description, title) => {
    expect(descriptionTitle(description)).toBe(title);
  });

  it("titles a step by a first sentence that runs past an abbreviation", () => {
    const spec = specOf(`
domain = "t"
main_pipe = "score"
[pipe.score]
type = "PipeLLM"
description = "Score the CV vs. the job. Then explain."
inputs = { cv = "Text" }
output = "Text"
prompt = "@cv"
`);
    expect(step(buildMethodMeaning(spec), "score").title).toEqual({
      text: "Score the CV vs. the job",
      source: "description",
    });
  });

  it("titles nested batches with no words of their own by the step they run, deepest first", () => {
    const spec = specOf(`
domain = "t"
main_pipe = "every_book"
[pipe.every_book]
type = "PipeBatch"
description = "Outer batch's own sentence"
inputs = { books = "Text[]" }
output = "Text[]"
branch_pipe_code = "every_page"
input_list_name = "books"
input_item_name = "book"
[pipe.every_page]
type = "PipeBatch"
description = "Inner batch's own sentence"
inputs = { book = "Text" }
output = "Text[]"
branch_pipe_code = "read_page"
input_list_name = "book"
input_item_name = "page"
[pipe.read_page]
type = "PipeLLM"
description = "Reads a page"
activity = "Reading a page"
inputs = { page = "Text" }
output = "Text"
prompt = "@page"
`);
    const meaning = buildMethodMeaning(spec);
    const reading = { text: "Reading a page", source: "activity" };
    expect(step(meaning, "every_page").title).toEqual(reading);
    expect(step(meaning, "every_book").title).toEqual(reading);
  });
});

describe("the walk back from the deliverables", () => {
  // A note drafted, then polished into the letter a layout step prints, and a
  // memo written beside them that nothing printed or returned reads.
  const meaning = buildMethodMeaning(
    specOf(`
domain = "t"
main_pipe = "main"
[concept.Note]
description = "A note"
[concept.Note.structure]
body = { type = "text", description = "Body", hints = { part = "body" } }
[concept.Letter]
description = "A letter"
[concept.Letter.structure]
body = { type = "text", description = "Body", hints = { part = "body" } }
[concept.Memo]
description = "A memo"
[concept.Memo.structure]
body = { type = "text", description = "Body", hints = { part = "body" } }

[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { brief = "Text" }
output = "Document"
steps = [
  { pipe = "draft", result = "note" },
  { pipe = "memo", result = "aside" },
  { pipe = "polish", result = "letter" },
  { pipe = "print", result = "file" },
]
[pipe.draft]
type = "PipeLLM"
description = "Drafts a note"
inputs = { brief = "Text" }
output = "Note"
prompt = "@brief"
[pipe.memo]
type = "PipeLLM"
description = "Writes a memo"
inputs = { brief = "Text" }
output = "Memo"
prompt = "@brief"
[pipe.polish]
type = "PipeLLM"
description = "Polishes the note"
inputs = { note = "Note" }
output = "Letter"
prompt = "@note"
[pipe.print]
type = "PipeDocGen"
description = "Prints"
inputs = { letter = "Letter" }
output = "Document"
format = "docx"
`),
  );

  it("follows each step's outputs back to its inputs, however many steps before the delivery", () => {
    // The polish feeds the layout step directly; the draft reaches it only
    // through the polish that reads what the draft wrote.
    expect(step(meaning, "polish").stage).toEqual({
      value: "drafting",
      source: { from: "guess", rule: "stage.writes-toward-deliverable" },
    });
    expect(step(meaning, "draft").stage).toEqual({
      value: "drafting",
      source: { from: "guess", rule: "stage.writes-toward-deliverable" },
    });
  });

  it("leaves a step whose output reaches no deliverable off the walk", () => {
    expect(step(meaning, "memo").stage.value).toBe("analysis");
  });
});

describe("rules on a small spec", () => {
  const meaning = buildMethodMeaning(
    specOf(`
domain = "t"
main_pipe = "main"
[concept.Doc]
description = "A doc"
refines = "Document"
[concept.Shot]
description = "A screenshot"
refines = "Image"
[concept.Verdict]
description = "A verdict"
[concept.Verdict.structure]
call = { description = "The call", hints = { part = "verdict" }, choices = [{ value = "go", tone = "positive" }, { value = "stop", tone = "negative" }] }
[concept.Letter]
description = "A letter"
[concept.Letter.structure]
body = { type = "text", description = "Body", hints = { part = "body" } }

[pipe.main]
type = "PipeSequence"
description = "Main"
output = "Doc"
steps = [
  { pipe = "read", result = "pages" },
  { pipe = "look", result = "seen" },
  { pipe = "judge", result = "verdict" },
  { pipe = "write", result = "letter", },
  { pipe = "print", result = "file" },
]
[pipe.main.inputs]
doc = { concept = "Doc", hints = { role = "subject" } }
shot = "Shot"
manual = { concept = "Doc", hints = { role = "reference" } }
[pipe.read]
type = "PipeExtract"
description = "Reads"
inputs = { doc = "Doc" }
output = "Page[]"
[pipe.look]
type = "PipeLLM"
description = "Looks"
inputs = { shot = "Shot", manual = "Doc" }
output = "Text"
prompt = "$shot @manual"
[pipe.judge]
type = "PipeLLM"
description = "Judges"
hints = { stakes = "high" }
inputs = { pages = "Page[]", seen = "Text" }
output = "Verdict"
prompt = "@pages @seen"
[pipe.write]
type = "PipeLLM"
description = "Writes"
inputs = { verdict = "Verdict" }
output = "Letter"
prompt = "@verdict"
[pipe.print]
type = "PipeDocGen"
description = "Prints"
inputs = { letter = "Letter" }
output = "Doc"
format = "docx"
`),
  );

  it("reads the hinted role and guesses the rest", () => {
    const roles = Object.fromEntries(meaning.inputs.map((i) => [i.name, i.role]));
    expect(roles.doc).toEqual({ value: "subject", source: { from: "hint" } });
    expect(roles.manual?.value).toBe("reference");
    expect(roles.shot?.source.from).toBe("guess");
    expect(meaning.inputs.find((i) => i.name === "doc")?.weight).toBe("primary");
    expect(meaning.inputs.find((i) => i.name === "manual")?.weight).toBe("background");
  });

  it("guesses each stage from the semantics", () => {
    expect(step(meaning, "read").stage.value).toBe("intake");
    expect(step(meaning, "judge").stage.value).toBe("judgment");
    expect(step(meaning, "write").stage.value).toBe("drafting");
    expect(step(meaning, "print").stage.value).toBe("delivery");
  });

  it("guesses the task of an AI step", () => {
    expect(step(meaning, "look").task.value).toBe("inspection");
    expect(step(meaning, "judge").task.value).toBe("decision");
    expect(step(meaning, "write").task.value).toBe("writing");
    expect(step(meaning, "read").task.value).toBeNull();
  });

  it("reads the stakes a pipe's hints state, and guesses the keys they leave out", () => {
    expect(step(meaning, "judge").stakes).toEqual({ value: "high", source: { from: "hint" } });
    expect(step(meaning, "judge").stage.source.from).toBe("guess");
    // With nothing stated, the stakes guess says nothing.
    expect(step(meaning, "write").stakes).toEqual({
      value: null,
      source: { from: "guess", rule: "stakes.unstated" },
    });
  });

  it("finds the verdict with its tones and the file out", () => {
    expect(step(meaning, "judge").verdict).toEqual({
      field: "call",
      options: [
        { value: "go", tone: "positive" },
        { value: "stop", tone: "negative" },
      ],
    });
    expect(step(meaning, "print").fileOut).toBe("docx");
  });

  it("follows the subject's thread, and not the reference", () => {
    expect(step(meaning, "read").onThread).toBe(true);
    expect(step(meaning, "judge").onThread).toBe(true);
    expect(step(meaning, "look").onThread).toBe(false);
  });

  it("says whether a step calls an AI model", () => {
    expect(step(meaning, "judge").callsModel).toBe(true);
    expect(step(meaning, "print").callsModel).toBe(false);
  });

  it("tells the deliverable from findings and working material", () => {
    const standing = (name: string) =>
      Object.values(meaning.values).find((v) => v.digest.endsWith(`:${name}`))?.standing?.value;
    expect(standing("file")).toBe("deliverable");
    expect(standing("verdict")).toBe("finding");
    expect(standing("pages")).toBe("working");
  });
});

describe("a pipe's own hints", () => {
  const meaning = buildMethodMeaning(
    specOf(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { doc = "Document" }
output = "Text"
steps = [
  { pipe = "read", result = "pages" },
  { pipe = "sort", result = "kind" },
  { pipe = "odd", result = "note" },
]
[pipe.read]
type = "PipeExtract"
description = "Reads"
hints = { stage = "research", focus = "key" }
inputs = { doc = "Document" }
output = "Page[]"
[pipe.sort]
type = "PipeLLM"
description = "Sorts"
hints = { task = "ranking", stakes = "high", stage = "review" }
inputs = { pages = "Page[]" }
output = "Text"
prompt = "@pages"
[pipe.odd]
type = "PipeLLM"
description = "Notes"
hints = { stage = "understand", task = "musing", focus = "central", stakes = "low", tone = "warm" }
inputs = { kind = "Text" }
output = "Text"
prompt = "@kind"
`),
  );

  it("corrects each guess with the word the method states", () => {
    expect(step(meaning, "read").stage).toEqual({ value: "research", source: { from: "hint" } });
    expect(step(meaning, "read").focus).toEqual({ value: "key", source: { from: "hint" } });
    expect(step(meaning, "sort").task).toEqual({ value: "ranking", source: { from: "hint" } });
    expect(step(meaning, "sort").stakes).toEqual({ value: "high", source: { from: "hint" } });
  });

  it("guesses the focus from the stage the method states", () => {
    // A review step is not support or judgment, so its focus is the default.
    expect(step(meaning, "sort").stage).toEqual({ value: "review", source: { from: "hint" } });
    expect(step(meaning, "sort").focus).toEqual({
      value: "standard",
      source: { from: "guess", rule: "focus.standard" },
    });
  });

  it("reads a word outside its key's vocabulary, or an unknown key, as no hint", () => {
    const odd = step(meaning, "odd");
    expect(odd.stage.source.from).toBe("guess");
    expect(odd.task.source.from).toBe("guess");
    expect(odd.focus.source.from).toBe("guess");
    expect(odd.stakes).toEqual({
      value: null,
      source: { from: "guess", rule: "stakes.unstated" },
    });
  });
});

describe("file formats", () => {
  const meaning = buildMethodMeaning(
    specOf(`
domain = "t"
main_pipe = "main"
[concept.Contract]
description = "A contract"
refines = "Document"
file_formats = ["pdf", "docx"]
[concept.SignedContract]
description = "A signed contract"
refines = "Contract"
[concept.Scan]
description = "A scan"
refines = "Image"
[pipe.main]
type = "PipeSequence"
description = "Main"
output = "Text"
steps = [{ pipe = "read", result = "pages" }, { pipe = "sum", result = "summary" }]
[pipe.main.inputs]
contract = "SignedContract"
annex = { concept = "Contract", file_formats = ["pdf"] }
scan = { concept = "Scan", file_formats = ["png", "tiff"] }
photo = "Image"
[pipe.read]
type = "PipeExtract"
description = "Reads"
inputs = { contract = "SignedContract" }
output = "Page[]"
[pipe.sum]
type = "PipeLLM"
description = "Sums up"
inputs = { pages = "Page[]", annex = "Contract", scan = "Scan", photo = "Image" }
output = "Text"
prompt = "@pages @annex $scan $photo"
`),
  );
  const formatsOf = (name: string) => meaning.inputs.find((i) => i.name === name)?.fileFormats;

  it("draws an input's formats: its slot's own, else its concept's, inherited along refines", () => {
    expect(formatsOf("contract")).toEqual(["pdf", "docx"]);
    expect(formatsOf("annex")).toEqual(["pdf"]);
  });

  it("passes over a token outside the standard's table, and draws none for a file that states none", () => {
    expect(formatsOf("scan")).toEqual(["png"]);
    expect(formatsOf("photo")).toBeNull();
  });
});

describe("round 1 of the pipe hints' review", () => {
  it("counts a nested group's stated high stakes toward its parent's interest", () => {
    const meaning = buildMethodMeaning(
      specOf(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { brief = "Text" }
output = "Text"
steps = [{ pipe = "outer", result = "done" }, { pipe = "after", result = "out" }]
[pipe.outer]
type = "PipeSequence"
description = "Outer"
inputs = { brief = "Text" }
output = "Text"
steps = [{ pipe = "inner", result = "done" }]
[pipe.inner]
type = "PipeSequence"
description = "Inner"
hints = { stakes = "high" }
inputs = { brief = "Text" }
output = "Text"
steps = [{ pipe = "a", result = "done" }]
[pipe.a]
type = "PipeLLM"
description = "A"
inputs = { brief = "Text" }
output = "Text"
prompt = "@brief"
[pipe.after]
type = "PipeLLM"
description = "After"
inputs = { done = "Text" }
output = "Text"
prompt = "@done"
`),
    );
    expect(groupOf(meaning, "outer").reasons).toContain("+1 holds a high-stakes step");
  });

  it("titles a step by the method view's one wording rule", () => {
    const spec = specOf(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
output = "Text"
steps = [{ pipe = "a", result = "x" }, { pipe = "b", result = "y" }]
[pipe.a]
type = "PipeLLM"
description = "Reads"
action = "read   the NDA."
output = "Text"
prompt = "x"
[pipe.b]
type = "PipeLLM"
description = "Decides"
activity = "deciding whether to sign."
inputs = { x = "Text" }
output = "Text"
prompt = "@x"
`);
    const meaning = buildMethodMeaning(spec);
    for (const code of ["a", "b"]) {
      const pipe = step(meaning, code).pipe;
      expect(step(meaning, code).title.text).toBe(methodStepWording(pipe, code).title);
    }
    expect(step(meaning, "a").title).toEqual({ text: "Read the NDA", source: "action" });
    expect(step(meaning, "b").title).toEqual({
      text: "Deciding whether to sign",
      source: "activity",
    });
  });
});

describe("review regressions", () => {
  it("keeps off the thread a result a sub-method makes from context alone", () => {
    const meaning = buildMethodMeaning(
      specOf(`
domain = "lin"
main_pipe = "run"

[pipe.run]
type = "PipeSequence"
description = "Run"
inputs = { cv = "Document", offer = "Text" }
output = "Text"
hints = { stage = "understand" }
steps = [{ pipe = "inner", result = "criteria" }, { pipe = "use", result = "out" }]

[pipe.inner]
type = "PipeSequence"
description = "Inner"
inputs = { cv = "Document", offer = "Text" }
output = "Text"
steps = [{ pipe = "peek", result = "glance" }, { pipe = "list", result = "criteria" }]

[pipe.peek]
type = "PipeLLM"
description = "Peek at the CV"
inputs = { cv = "Document" }
output = "Text"
prompt = "Peek at @cv"

[pipe.list]
type = "PipeLLM"
description = "List the criteria"
inputs = { offer = "Text" }
output = "Text"
prompt = "List from @offer"

[pipe.use]
type = "PipeLLM"
description = "Use the criteria"
inputs = { criteria = "Text" }
output = "Text"
prompt = "Use @criteria"
`),
    );
    expect(step(meaning, "peek").onThread).toBe(true);
    expect(step(meaning, "list").onThread).toBe(false);
    expect(step(meaning, "use").onThread).toBe(false);
  });

  it("lets a small interesting branch open under a condition that scored closed", () => {
    const meaning = buildMethodMeaning(
      specOf(`
domain = "cond"
main_pipe = "main"

[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { ticket = "Ticket" }
output = "Text"
steps = [{ pipe = "route", result = "answer" }]

[concept.Ticket]
description = "A ticket"

[pipe.route]
type = "PipeCondition"
description = "Route the ticket"
inputs = { ticket = "Ticket" }
output = "Text"
expression = "ticket.kind"
outcomes = { a = "branch_a", b = "branch_b" }
default_outcome = "fail"

[pipe.branch_a]
type = "PipeSequence"
description = "Branch A"
inputs = { ticket = "Ticket" }
output = "Text"
steps = [{ pipe = "a1", result = "x" }, { pipe = "a2", result = "y" }]

[pipe.branch_b]
type = "PipeSequence"
description = "Branch B"
inputs = { ticket = "Ticket" }
output = "Text"
steps = [{ pipe = "b1", result = "x" }, { pipe = "b2", result = "y" }]

[pipe.a1]
type = "PipeLLM"
description = "Draft A"
inputs = { ticket = "Ticket" }
output = "Text"
prompt = "@ticket"

[pipe.a2]
type = "PipeLLM"
description = "Finish A"
inputs = { x = "Text" }
output = "Text"
prompt = "@x"

[pipe.b1]
type = "PipeLLM"
description = "Draft B"
inputs = { ticket = "Ticket" }
output = "Text"
prompt = "@ticket"

[pipe.b2]
type = "PipeLLM"
description = "Finish B"
inputs = { x = "Text" }
output = "Text"
prompt = "@x"
`),
    );
    const branchA = Object.entries(meaning.groups).find(
      ([id]) => meaning.steps[id]?.pipe?.code === "branch_a",
    )?.[1];
    const route = Object.entries(meaning.groups).find(
      ([id]) => meaning.steps[id]?.pipe?.code === "route",
    )?.[1];
    expect(route?.open.value).toBe(false);
    expect(branchA?.open.value).toBe(true);
  });
});

describe("a refinement of a structured concept, in a static graph", () => {
  // The refinement declares no structure: its fields, and their schema, are its base's.
  const meaning = () =>
    buildMethodMeaning(
      specOf(`
domain = "fit"
main_pipe = "main"

[concept.Assessment]
description = "How well a candidate fits"
[concept.Assessment.structure]
score   = { type = "integer", description = "Fit", minimum = 1, maximum = 10, required = true, hints = { intent = "rating", part = "metric" } }
verdict = { description = "What to do with the candidate", required = true, hints = { part = "verdict" }, choices = [
  { value = "hire", label = "Hire", tone = "positive" },
  { value = "pass", label = "Pass", tone = "negative" },
] }

[concept.TechnicalAssessment]
description = "How well a candidate fits a technical role"
refines = "Assessment"

[pipe.main]
type = "PipeSequence"
description = "Assess, then answer"
inputs = { cv = "Text" }
output = "Text"
steps = [{ pipe = "assess", result = "assessment" }, { pipe = "answer", result = "reply" }]

[pipe.assess]
type = "PipeLLM"
description = "Assess the candidate"
inputs = { cv = "Text" }
output = "TechnicalAssessment"
prompt = "Assess @cv"

[pipe.answer]
type = "PipeCondition"
description = "Answer the candidate"
inputs = { assessment = "TechnicalAssessment" }
output = "Text"
expression = "assessment.verdict"
outcomes = { hire = "offer", pass = "decline" }
default_outcome = "fail"

[pipe.offer]
type = "PipeLLM"
description = "Write the offer"
inputs = { assessment = "TechnicalAssessment" }
output = "Text"
prompt = "Offer @assessment"

[pipe.decline]
type = "PipeLLM"
description = "Write the decline"
inputs = { assessment = "TechnicalAssessment" }
output = "Text"
prompt = "Decline @assessment"
`),
    );

  it("keeps an inherited rating's scale", () => {
    expect(step(meaning(), "assess").metrics).toEqual([
      { field: "score", kind: "rating", scale: { min: 1, max: 10 } },
    ]);
  });

  it("asks the question of an inherited verdict a condition routes on", () => {
    const condition = step(meaning(), "answer");
    expect(condition.routesOnVerdict).toBe("verdict");
    expect(condition.question).toBe("What to do with the candidate?");
  });
});

describe("the meaning methods", () => {
  it("claim_triage: the verdict is assess_coverage's, and the decision opens", () => {
    const meaning = methodMeaning("claim_triage");
    expect(step(meaning, "assess_coverage").verdict?.field).toBe("decision");
    const verdicts = Object.values(meaning.steps).filter((s) => s.verdict && !s.isGroup);
    expect(verdicts.map((s) => s.pipe?.code)).toEqual(["assess_coverage"]);
    expect(step(meaning, "answer_claim").routesOnVerdict).toBe("decision");
    expect(groupOf(meaning, "answer_claim").open.value).toBe(true);
    expect(step(meaning, "read_policy").stage.value).toBe("support");
  });

  it("nda_redline: the composes and binding steps are support", () => {
    const meaning = methodMeaning("nda_redline");
    const support = Object.values(meaning.steps).filter((s) => s.stage.value === "support");
    expect(support.map((s) => s.pipeType).sort()).toEqual([
      "BindingStep",
      "BindingStep",
      "PipeCompose",
      "PipeCompose",
      "PipeExtract",
    ]);
    expect(step(meaning, "decide_on_nda").focus.value).toBe("key");
  });

  it("bug_report_triage: the crash branch opens and the how-to branch is one step", () => {
    const meaning = methodMeaning("bug_report_triage");
    expect(groupOf(meaning, "investigate_crash").open.value).toBe(true);
    expect(step(meaning, "answer_from_docs").isGroup).toBe(false);
    expect(step(meaning, "read_screenshot").task.value).toBe("inspection");
  });

  it("quarterly_review_deck: two files out, and the analyses open because the method calls them key", () => {
    const meaning = methodMeaning("quarterly_review_deck");
    expect(step(meaning, "print_deck").fileOut).toBe("pptx");
    expect(step(meaning, "print_appendix").fileOut).toBe("xlsx");
    expect(groupOf(meaning, "analyse_quarter").open).toEqual({
      value: true,
      source: { from: "hint" },
    });
    // On the guesses alone, the analyses stay folded.
    const guessed = buildMethodMeaning(withoutPipeHints("quarterly_review_deck"));
    expect(groupOf(guessed, "analyse_quarter").open).toEqual({
      value: false,
      source: { from: "guess", rule: "interest 1" },
    });
  });

  it("candidate_shortlist: with no pipe hint, the screening batch opens on its verdict", () => {
    const meaning = methodMeaning("candidate_shortlist");
    const batch = Object.values(meaning.steps).find((s) => s.pipeType === "PipeBatch");
    expect(batch?.title).toEqual({ text: "Screen a candidate", source: "action" });
    expect(meaning.groups[batch?.nodeId ?? ""].open.value).toBe(true);
    expect(Object.values(meaning.steps).every((s) => s.stage.source.from === "guess")).toBe(true);
  });
});

describe("conditions ask a question (drawing v02)", () => {
  it.each([
    ["What to do with the claim", "What to do with the claim?"],
    ["What kind of report it is", "What kind of report is it?"],
    ["Whether to sign", "Sign?"],
    ["Whether the clause is acceptable", "Is the clause acceptable?"],
    ["How the region is doing against plan.", "How is the region doing against plan?"],
    ["How far the clause strays from the playbook", "How far the clause strays from the playbook?"],
    ["the level the job is for", "The level the job is for?"],
  ])("questionOf(%j) is %j", (description, question) => {
    expect(questionOf(description)).toBe(question);
  });

  it.each([null, "", "   ", "?"])("questionOf(%j) is null", (description) => {
    expect(questionOf(description)).toBeNull();
  });

  it("claim_triage: the condition asks its verdict's question, each outcome answered by an option", () => {
    const meaning = methodMeaning("claim_triage");
    const condition = step(meaning, "answer_claim");
    expect(condition.question).toBe("What to do with the claim?");
    expect(
      Object.fromEntries(Object.entries(condition.answers).map(([key, o]) => [key, o.label])),
    ).toEqual({ approve: "Approve", investigate: "Investigate", deny: "Deny" });
    expect(step(meaning, "assess_coverage").verdictRouted).toBe(true);
  });

  it("claim_triage's run graph: a templated expression asks the same question as the static one", () => {
    // pipelex holds a run's `expression` as the template it renders, `{{ assessment.decision }}`.
    const meaning = buildMethodMeaning(DRY_CLAIM_TRIAGE);
    const condition = step(meaning, "answer_claim");
    expect(condition.routesOnVerdict).toBe("decision");
    expect(condition.question).toBe("What to do with the claim?");
    expect(
      Object.fromEntries(Object.entries(condition.answers).map(([key, o]) => [key, o.label])),
    ).toEqual({ approve: "Approve", investigate: "Investigate", deny: "Deny" });
    expect(step(meaning, "assess_coverage").verdictRouted).toBe(true);
  });

  it.each([
    [{ expression: "assessment.decision" }, "assessment", "decision"],
    [
      { expression: "assessment.decision", expression_field: "expression" },
      "assessment",
      "decision",
    ],
    [
      { expression: "{{ assessment.decision }}", expression_field: "expression" },
      "assessment",
      "decision",
    ],
    [{ expression: "{{assessment.decision}}" }, "assessment", "decision"],
    [
      { expression: "{{- assessment.decision -}}", expression_field: "expression_template" },
      "assessment",
      "decision",
    ],
    // Jinja's whitespace control strips the whitespace outside the markers.
    [
      { expression: "  {{- assessment.decision -}}  ", expression_field: "expression_template" },
      "assessment",
      "decision",
    ],
    // Jinja drops a template's single trailing newline by default.
    [
      { expression: "{{ assessment.decision }}\n", expression_field: "expression_template" },
      "assessment",
      "decision",
    ],
    // The runner wraps an `expression` in `{{ … }}` itself, so it is trimmed.
    [
      { expression: " {{ assessment.decision }} ", expression_field: "expression" },
      "assessment",
      "decision",
    ],
    // With no field, as an older pipelex stored a run's condition, a text in
    // `{{ … }}` is the template it rendered: the same whitespace rules hold.
    [{ expression: "  {{- assessment.decision -}}  " }, "assessment", "decision"],
    [{ expression: "{{ assessment.decision }}\n" }, "assessment", "decision"],
    [{ expression: "{{ assessment.decision }}", expression_field: null }, "assessment", "decision"],
  ] as const)("routedPath(%j) reads %s.%s", (pipe, inputName, field) => {
    expect(routedPath(pipe)).toEqual({ inputName, field });
  });

  it.each([
    // In a template, text outside `{{ … }}` is literal: it reads no field.
    { expression: "assessment.decision", expression_field: "expression_template" },
    { expression: "Route on {{ assessment.decision }}", expression_field: "expression_template" },
    // A template renders the whitespace around `{{ … }}`, and the outcome is
    // looked up with it (" approve"), so it routes on no option.
    { expression: " {{ assessment.decision }}", expression_field: "expression_template" },
    { expression: "{{ assessment.decision }} ", expression_field: "expression_template" },
    { expression: "{{ assessment.decision }}\n\n", expression_field: "expression_template" },
    { expression: " {{ assessment.decision -}}", expression_field: "expression_template" },
    // With no field, the template an older pipelex stored for a run is
    // rendered as written: the whitespace around `{{ … }}` stays in the verdict.
    { expression: " {{ assessment.decision }}" },
    { expression: "{{ assessment.decision }} " },
    { expression: "{{ assessment.decision }}\n\n" },
    { expression: " {{ assessment.decision }}", expression_field: null },
    { expression: "{{ assessment.decision | lower }}", expression_field: "expression" },
    { expression: "assessment.score > 5" },
    { expression: "{{ assessment }}" },
  ] as const)("routedPath(%j) is null", (pipe) => {
    expect(routedPath(pipe)).toBeNull();
  });

  it("nda_redline: a verdict no condition routes on stays its producer's", () => {
    const meaning = methodMeaning("nda_redline");
    expect(step(meaning, "decide_on_nda").verdictRouted).toBe(false);
    expect(Object.values(meaning.steps).every((s) => s.question === null)).toBe(true);
  });

  it("a condition routing on no verdict asks nothing", () => {
    // `ticket.kind` is no field of Ticket's, let alone a verdict field.
    const meaning = buildMethodMeaning(
      specOf(`
domain = "cond"
main_pipe = "route"

[concept.Ticket]
description = "A ticket"

[pipe.route]
type = "PipeCondition"
description = "What kind of ticket it is"
inputs = { ticket = "Ticket" }
output = "Text"
expression = "ticket.kind"
outcomes = { a = "answer_a", b = "answer_b" }
default_outcome = "fail"

[pipe.answer_a]
type = "PipeLLM"
description = "Answer A"
inputs = { ticket = "Ticket" }
output = "Text"
prompt = "@ticket"

[pipe.answer_b]
type = "PipeLLM"
description = "Answer B"
inputs = { ticket = "Ticket" }
output = "Text"
prompt = "@ticket"
`),
    );
    const condition = step(meaning, "route");
    expect(condition.pipeType).toBe("PipeCondition");
    expect(condition.routesOnVerdict).toBeNull();
    expect(condition.question).toBeNull();
  });
});

describe("one subject leads (drawing v02)", () => {
  it("claim_triage: the claim form leads, the photos stay on the thread at a context's weight", () => {
    const meaning = methodMeaning("claim_triage");
    const subjects = meaning.inputs.filter((input) => input.role?.value === "subject");
    expect(subjects.length).toBeGreaterThan(1);
    expect(subjects.map((input) => input.weight)).toEqual([
      "primary",
      ...subjects.slice(1).map(() => "secondary"),
    ]);
    for (const input of subjects) expect(meaning.thread.has(input.digest)).toBe(true);
  });
});

describe("inputs of one concept read by the same steps", () => {
  const method = (pagesSlot: string, pagesReaders: "both" | "one") =>
    buildMethodMeaning(
      specOf(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { reader = "Text", pictures = "Image[]", pages = ${pagesSlot} }
output = "Text"
steps = [{ pipe = "look", result = "seen" }, { pipe = "judge", result = "verdict" }]
[pipe.look]
type = "PipeLLM"
description = "Looks"
inputs = { reader = "Text", pictures = "Image[]", pages = "Image[]" }
output = "Text"
prompt = "@reader @pictures @pages"
[pipe.judge]
type = "PipeLLM"
description = "Judges"
inputs = ${pagesReaders === "both" ? '{ seen = "Text", pictures = "Image[]", pages = "Image[]" }' : '{ seen = "Text", pictures = "Image[]" }'}
output = "Text"
prompt = "@seen @pictures"
`),
    );
  const input = (meaning: MethodMeaning, name: string) => {
    const found = meaning.inputs.find((candidate) => candidate.name === name);
    if (!found) throw new Error(`no input ${name}`);
    return found;
  };

  it("weights them alike when neither states a role", () => {
    const meaning = method('"Image[]"', "both");
    const pictures = input(meaning, "pictures");
    const pages = input(meaning, "pages");
    expect(pictures.role?.value).toBe("subject");
    expect(pages.role?.value).toBe("subject");
    expect(pages.weight).toBe(pictures.weight);
    expect(meaning.thread.has(pages.digest)).toBe(true);
  });

  it("keeps the guess when another step reads only one of them", () => {
    const meaning = method('"Image[]"', "one");
    expect(input(meaning, "pictures").weight).toBe("primary");
    expect(input(meaning, "pages").role?.value).toBe("reference");
    expect(input(meaning, "pages").weight).toBe("background");
  });

  it("keeps a role the method states", () => {
    const meaning = method('{ concept = "Image[]", hints = { role = "reference" } }', "both");
    expect(input(meaning, "pictures").role?.value).toBe("subject");
    expect(input(meaning, "pages").role).toEqual({ value: "reference", source: { from: "hint" } });
  });

  it("counts a step that reads one of them item by item", () => {
    const meaning = buildMethodMeaning(
      specOf(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { cvs = "Text[]", job_offers = "Text[]" }
output = "Text"
steps = [{ pipe = "summarize_cv", batch_over = "cvs", batch_as = "cv", result = "summaries" }, { pipe = "match", result = "matches" }]
[pipe.summarize_cv]
type = "PipeLLM"
description = "Summarizes a CV"
inputs = { cv = "Text" }
output = "Text"
prompt = "@cv"
[pipe.match]
type = "PipeLLM"
description = "Matches"
inputs = { cvs = "Text[]", job_offers = "Text[]" }
output = "Text"
prompt = "@cvs @job_offers"
`),
    );
    expect(input(meaning, "cvs").role?.value).toBe("subject");
    expect(input(meaning, "job_offers").role).toEqual({
      value: "context",
      source: { from: "guess", rule: "role.other-input" },
    });
  });

  it.each([
    ["an expression", 'expression = "tier"'],
    ["a template", 'expression_template = "{{ tier }}"'],
  ])("counts the input a condition routes on, written as %s", (_, expression) => {
    const meaning = buildMethodMeaning(
      specOf(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeCondition"
description = "Routes"
inputs = { message = "Text", tier = "Text" }
output = "Text"
${expression}
outcomes = { gold = "gold_answer", silver = "silver_answer" }
default_outcome = "fail"
[pipe.gold_answer]
type = "PipeLLM"
description = "Answers a gold customer"
inputs = { message = "Text", tier = "Text" }
output = "Text"
prompt = "@message @tier"
[pipe.silver_answer]
type = "PipeLLM"
description = "Answers a silver customer"
inputs = { message = "Text", tier = "Text" }
output = "Text"
prompt = "@message @tier"
`),
    );
    expect(input(meaning, "message").role?.value).toBe("subject");
    expect(input(meaning, "tier").role).toEqual({
      value: "context",
      source: { from: "guess", rule: "role.other-input" },
    });
  });
});

describe("write-and-lay-out pairs", () => {
  it("pairs a layout step with the one step that wrote all it lays out", () => {
    const claim = methodMeaning("claim_triage");
    const write = step(claim, "write_payout_letter");
    const print = step(claim, "print_payout_letter");
    expect(write.laidOutBy).toBe(print.nodeId);
    expect(print.laysOut).toBe(write.nodeId);
    // The pair is its group's whole content: the group carries the file, and
    // opened, the writer is drawn without one beside the layout step.
    expect(write.pairGroup).toBe(step(claim, "pay_out").nodeId);
    expect(write.fileOut).toBeNull();
    expect(print.fileOut).toBe("docx");
  });

  it("folds a group that is nothing but the pair, speaking with its file", () => {
    const claim = methodMeaning("claim_triage");
    expect(groupOf(claim, "pay_out").open).toMatchObject({ value: false });
    expect(step(claim, "pay_out")).toMatchObject({ fileOut: "docx", callsModel: true });
    expect(step(claim, "decline_claim").fileOut).toBe("pdf");
  });

  it("leaves a layout step reading several steps' results unpaired", () => {
    const deck = methodMeaning("quarterly_review_deck");
    expect(step(deck, "print_deck").laysOut).toBeNull();
    // The figures feed the analyses too, so the appendix is not one gesture with them.
    expect(step(deck, "print_appendix").laysOut).toBeNull();
    const nda = methodMeaning("nda_redline");
    expect(step(nda, "print_redline").laysOut).toBeNull();
  });
});

describe("the author's spelling", () => {
  it("keeps the words the author writes only in capitals", () => {
    const spellings = authorSpellings(
      specOf(readFileSync(join(ROOT, MEANING_METHOD_DIRS.nda_redline, "bundle.mthds"), "utf8")),
    );
    expect(spellings.get("nda")).toBe("NDA");
    expect(spellAsAuthor("Read the nda", spellings)).toBe("Read the NDA");
    expect(spellAsAuthor("Ndas", spellings)).toBe("NDAs");
  });

  it("ignores a word the author also writes otherwise", () => {
    const spec = specOf(`
domain = "spelling"
main_pipe = "say"

[pipe.say]
type = "PipeLLM"
description = "Says IT twice, then it again, and asks the CV"
inputs = { cv = "Text" }
output = "Text"
prompt = "Say $cv"
`);
    const spellings = authorSpellings(spec);
    expect(spellings.has("it")).toBe(false);
    expect(spellAsAuthor("Read the cv", spellings)).toBe("Read the CV");
    expect(spellAsAuthor("Anything", new Map())).toBe("Anything");
  });
});

describe("the extraction guess", () => {
  it("guesses extraction for an AI step that turns a document's pages into a structure", () => {
    const profile = step(methodMeaning("candidate_shortlist"), "profile_candidate");
    expect(profile.task.value).toBe("extraction");
    expect(profile.task.source.from).not.toBe("hint");
  });

  it("guesses nothing for an AI step that makes a structure from plain text", () => {
    const meaning = buildMethodMeaning(
      specOf(`
domain = "notes"
main_pipe = "tidy"

[concept.Contact]
description = "A contact"
[concept.Contact.structure]
name = { type = "text", description = "The name" }

[pipe.tidy]
type = "PipeLLM"
description = "Tidy"
inputs = { note = "Text" }
output = "Contact"
prompt = "Tidy @note"
`),
    );
    expect(step(meaning, "tidy").task.value).toBeNull();
  });
});

describe("the kind of number a metric holds", () => {
  const meaning = () =>
    buildMethodMeaning(
      specOf(`
domain = "kinds"
main_pipe = "measure"

[concept.Measures]
description = "Every kind of number"
[concept.Measures.structure]
stars    = { type = "integer", description = "Stars", minimum = 1, maximum = 5, hints = { intent = "rating", part = "metric" } }
share    = { type = "number", description = "Share", unit = "percent", hints = { part = "metric" } }
dollars  = { type = "number", description = "Dollars", unit = "USD", hints = { part = "metric" } }
euros    = { type = "number", description = "Euros", unit = "eur", hints = { part = "metric" } }
pounds   = { type = "number", description = "Pounds", unit = "GBP", hints = { part = "metric" } }
yen      = { type = "number", description = "Yen", unit = "JPY", hints = { part = "metric" } }
headcount = { type = "integer", description = "People", hints = { part = "metric" } }
distance = { type = "number", description = "Distance", unit = "km", hints = { part = "metric" } }
ratio    = { type = "number", description = "Ratio", hints = { part = "metric" } }

[pipe.measure]
type = "PipeLLM"
description = "Measure"
inputs = { note = "Text" }
output = "Measures"
prompt = "Measure @note"
`),
    );

  it("reads each metric's kind off its intent, unit and type", () => {
    const kinds = Object.fromEntries(
      step(meaning(), "measure").metrics.map((metric) => [metric.field, metric.kind]),
    );
    expect(kinds).toEqual({
      stars: "rating",
      share: "percent",
      dollars: "usd",
      euros: "eur",
      pounds: "gbp",
      yen: "money",
      headcount: "count",
      distance: "number",
      ratio: "number",
    });
  });

  it("reads a currency code only as the author wrote it, in capitals", () => {
    // Many ISO 4217 codes are also words: a unit of "cup" or "top" is a measure.
    const spec = specOf(`
domain = "kinds"
main_pipe = "measure"
[concept.Measures]
description = "Words that are also currency codes"
[concept.Measures.structure]
flour  = { type = "number", description = "Flour", unit = "cup", hints = { part = "metric" } }
spin   = { type = "number", description = "Spin", unit = "top", hints = { part = "metric" } }
shares = { type = "number", description = "Shares", unit = "all", hints = { part = "metric" } }
lek    = { type = "number", description = "Lek", unit = "ALL", hints = { part = "metric" } }
pesos  = { type = "number", description = "Pesos", unit = "CUP", hints = { part = "metric" } }
[pipe.measure]
type = "PipeLLM"
description = "Measure"
inputs = { note = "Text" }
output = "Measures"
prompt = "Measure @note"
`);
    const kinds = Object.fromEntries(
      step(buildMethodMeaning(spec), "measure").metrics.map((metric) => [
        metric.field,
        metric.kind,
      ]),
    );
    expect(kinds).toEqual({
      flour: "number",
      spin: "number",
      shares: "number",
      lek: "money",
      pesos: "money",
    });
  });

  it("reads an optional field's kind and bounds off the branch that is not null", () => {
    // The runtime's schema for an optional field: its value or null.
    const spec = specOf(`
domain = "kinds"
main_pipe = "measure"
[concept.Measures]
description = "Two numbers"
[concept.Measures.structure]
stars     = { type = "integer", description = "Stars", hints = { intent = "rating", part = "metric" } }
headcount = { type = "integer", description = "People", hints = { part = "metric" } }
[pipe.measure]
type = "PipeLLM"
description = "Measure"
inputs = { note = "Text" }
output = "Measures"
prompt = "Measure @note"
`);
    const concept = spec.concept_registry?.["kinds.Measures"];
    if (!concept?.json_schema) throw new Error("no schema for the concept");
    concept.json_schema = {
      ...concept.json_schema,
      properties: {
        stars: {
          anyOf: [{ type: "integer", minimum: 1, maximum: 5 }, { type: "null" }],
          default: null,
        },
        headcount: { type: ["integer", "null"], default: null },
      },
    };
    const metrics = step(buildMethodMeaning(spec), "measure").metrics;
    expect(metrics).toEqual([
      { field: "stars", kind: "rating", scale: { min: 1, max: 5 } },
      { field: "headcount", kind: "count", scale: null },
    ]);
  });

  it("reads the same kind of number in a run's graph as in the static one", () => {
    const kindOf = (spec: GraphSpec) =>
      step(buildMethodMeaning(spec), "assess_impact").metrics.find(
        (metric) => metric.field === "users_affected",
      )?.kind;
    expect(kindOf(reviewSpec("BUG_REPORT_TRIAGE", "static"))).toBe("count");
    expect(kindOf(reviewSpec("BUG_REPORT_TRIAGE", "dry"))).toBe("count");
  });

  it("reads the corpus's metrics as their kinds", () => {
    const fit = step(methodMeaning("candidate_shortlist"), "score_candidate").metrics;
    expect(fit.find((metric) => metric.field === "fit_score")).toMatchObject({
      kind: "rating",
      scale: { min: 1, max: 10 },
    });
    const claim = step(methodMeaning("claim_triage"), "extract_claim_details").metrics;
    expect(claim.find((metric) => metric.field === "amount_claimed")?.kind).toBe("eur");
  });
});

describe("round 2 of the pipe hints' review", () => {
  const posterSpec = (formats: string) =>
    specOf(`
domain = "t"
main_pipe = "main"
[concept.Poster]
description = "A poster"
refines = "Image"
file_formats = ${formats}
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { brief = "Text" }
output = "Image"
steps = [{ pipe = "draw", result = "poster" }]
[pipe.draw]
type = "PipeImgGen"
description = "Draws the poster"
inputs = { brief = "Text" }
output = "Poster"
prompt = "$brief"
`);
  const mainOutput = (spec: GraphSpec) => {
    const meaning = buildMethodMeaning(spec);
    const root = spec.nodes.find((node) => node.pipe_code === "main");
    const digest = root?.io.outputs[0]?.digest ?? "";
    return meaning.values[digest];
  };

  it("reads a value's formats off the step that produced it, not the sequence forwarding it", () => {
    expect(mainOutput(posterSpec('["png"]'))?.fileFormats).toEqual(["png"]);
  });

  it("draws a format written twice once", () => {
    const spec = posterSpec('["png"]');
    // As a host may relay it: the same token twice on the produced site.
    for (const pipe of Object.values(spec.pipe_registry ?? {})) {
      if (pipe.code === "draw") pipe.output.file_formats = ["png", "jpeg", "png"];
    }
    expect(mainOutput(spec)?.fileFormats).toEqual(["png", "jpeg"]);
  });
});

describe("round 3 of the pipe hints' review: whose output a value is read off", () => {
  const mainOutputOf = (toml: string) => {
    const spec = specOf(toml);
    const root = spec.nodes.find((node) => node.pipe_code === spec.pipeline_ref?.main_pipe);
    const digest = root?.io.outputs[0]?.digest ?? "";
    return buildMethodMeaning(spec).values[digest];
  };

  it("reads a value a binding step picks off the sequence that returns it", () => {
    const value = mainOutputOf(`
domain = "claim_files"
main_pipe = "get_contract"
[concept.Contract]
description = "An insurance contract"
refines = "Document"
file_formats = ["pdf", "docx"]
hints = { intent = "contract" }
[concept.Claim]
description = "An insurance claim"
[concept.Claim.structure]
claimant = { type = "text", description = "Who makes the claim", required = true }
contract = { type = "concept", concept_ref = "Contract", description = "The contract", file_formats = ["pdf"] }
[pipe.get_contract]
type = "PipeSequence"
description = "Summarize then return the contract"
inputs = { claim = "Claim" }
output = "Contract"
steps = [
  { pipe = "summarize", result = "summary" },
  { from = "claim.contract", result = "contract" },
]
[pipe.summarize]
type = "PipeLLM"
description = "Summarize the claim"
inputs = { claim = "Claim" }
output = "Text"
prompt = "Summarize the claim made by $claim.claimant."
`);
    expect(value?.concept?.code).toBe("Contract");
    expect(value?.intent).toBe("contract");
    expect(value?.fileFormats).toEqual(["pdf", "docx"]);
    expect(value?.isFile).toBe(true);
  });

  const pictureRoute = (outcomes: string) => `
domain = "pics"
main_pipe = "route"
[concept.PngPicture]
description = "A PNG picture"
refines = "Image"
file_formats = ["png"]
[concept.WebpPicture]
description = "A WebP picture"
refines = "Image"
file_formats = ["webp"]
[concept.Req]
description = "A request"
[concept.Req.structure]
kind = { type = "text", description = "png or webp", required = true }
[pipe.route]
type = "PipeCondition"
description = "Routes"
inputs = { req = "Req" }
output = "Image"
expression = "req.kind"
default_outcome = "fail"
[pipe.route.outcomes]
${outcomes}
[pipe.make_png]
type = "PipeImgGen"
description = "Makes a png"
inputs = { req = "Req" }
output = "PngPicture"
prompt = "a cat"
[pipe.make_webp]
type = "PipeImgGen"
description = "Makes a webp"
inputs = { req = "Req" }
output = "WebpPicture"
prompt = "a cat"
`;

  it("reads a value two branches may produce off the condition, whatever the branches' order", () => {
    const pngFirst = mainOutputOf(pictureRoute('png = "make_png"\nwebp = "make_webp"'));
    const webpFirst = mainOutputOf(pictureRoute('webp = "make_webp"\npng = "make_png"'));
    expect(pngFirst?.concept?.code).toBe("Image");
    expect(pngFirst?.fileFormats).toBeNull();
    expect(pngFirst?.isFile).toBe(true);
    // The digest is named after the first branch's output; the meaning is not.
    expect({ ...webpFirst, digest: null }).toEqual({ ...pngFirst, digest: null });
  });
});

describe("the consolidation task", () => {
  it("reads a step's stated consolidation task as a hint", () => {
    const meaning = buildMethodMeaning(
      specOf(`
domain = "t"
main_pipe = "merge_notes"
[pipe.merge_notes]
type = "PipeLLM"
description = "Merges the partial notes"
hints = { task = "consolidation" }
inputs = { notes = "Text[]" }
output = "Text"
prompt = "@notes"
`),
    );
    expect(step(meaning, "merge_notes").task).toMatchObject({
      value: "consolidation",
      source: { from: "hint" },
    });
  });
});

describe("the contains index", () => {
  const spec = specOf(`
domain    = "notes"
main_pipe = "review"

[pipe.review]
type        = "PipeSequence"
description = "Summarize each page, then the whole"
inputs      = { pages = "Text[]" }
output      = "Text"
steps = [
  { pipe = "summarize", batch_over = "pages", batch_as = "page", result = "summaries" },
  { pipe = "combine", result = "summary" },
]

[pipe.summarize]
type        = "PipeLLM"
description = "Summarize a page"
inputs      = { page = "Text" }
output      = "Text"
prompt      = "Summarize @page"

[pipe.combine]
type        = "PipeLLM"
description = "Combine the summaries"
inputs      = { summaries = "Text[]" }
output      = "Text"
prompt      = "Combine @summaries"
`);

  it("names each node's parent and each controller's first child, as the edges list them", () => {
    const index = containsIndexOf(spec);
    expect(index.parentOf.get("notes.review/step_1")).toBe("notes.review");
    expect(index.parentOf.get("notes.review/step_1/batch_branch")).toBe("notes.review/step_1");
    expect(index.parentOf.has("notes.review")).toBe(false);
    expect(index.firstChildOf.get("notes.review")).toBe("notes.review/step_1");
    expect(index.firstChildOf.get("notes.review/step_1")).toBe("notes.review/step_1/batch_branch");
    expect(index.firstChildOf.has("notes.review/step_2")).toBe(false);
  });

  it("is what a batch and its branch are read through, the batch's words over its branch's", () => {
    const meaning = buildMethodMeaning(spec);
    const index = containsIndexOf(spec);
    const batch = speakingStep(meaning, index, "notes.review/step_1");
    const branch = speakingStep(meaning, index, "notes.review/step_1/batch_branch");
    expect(batch).not.toBeNull();
    expect(branch?.stage).toEqual(batch?.stage);
    expect(speakingStep(meaning, index, "notes.review/step_2")).toBe(
      meaning.steps["notes.review/step_2"],
    );
  });
});

describe("the readings the spec carries", () => {
  const toml = `
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeSequence"
description = "Main"
inputs = { doc = "Document" }
output = "Text"
steps = [{ pipe = "read", result = "pages" }, { pipe = "sum", result = "summary" }]
[pipe.read]
type = "PipeExtract"
description = "Reads"
inputs = { doc = "Document" }
output = "Page[]"
[pipe.sum]
type = "PipeLLM"
description = "Sums up"
hints = { stakes = "high" }
inputs = { pages = "Page[]" }
output = "Text"
prompt = "@pages"
`;

  it("reads each answer with its source: a hint where stated, the standard's rule id where derived", () => {
    const meaning = buildMethodMeaning(specOf(toml));
    expect(step(meaning, "read").read).toBe(true);
    expect(step(meaning, "read").stage).toEqual({
      value: "intake",
      source: { from: "guess", rule: "stage.intake" },
    });
    expect(step(meaning, "sum").stakes).toEqual({ value: "high", source: { from: "hint" } });
    expect(meaning.inputs[0].role?.source).toEqual({
      from: "guess",
      rule: "role.first-file-input",
    });
  });

  it("holds the readings join it was built from, for a reader past the meaning", () => {
    const spec = specOf(toml);
    expect(buildMethodMeaning(spec).join?.readings).toBe(spec.readings);
    expect(buildMethodMeaning({ ...spec, readings: undefined }).join).toBeNull();
  });

  it("presents no reading of a spec that carries none, and draws it all the same", () => {
    const meaning = buildMethodMeaning({ ...specOf(toml), readings: undefined });
    const read = step(meaning, "read");
    expect(read.read).toBe(false);
    expect(read.stage).toEqual({ value: null, source: { from: "guess", rule: NO_READING } });
    expect(read.focus.value).toBe("standard");
    expect(read.onThread).toBe(false);
    expect(meaning.inputs[0].role).toBeNull();
    expect(meaning.inputs[0].weight).toBeNull();
    expect(Object.values(meaning.values).every((value) => value.standing === null)).toBe(true);
    expect(meaning.thread.size).toBe(0);
    // What the model reads off the spec itself stays.
    expect(read.title.text).toBeTruthy();
    expect(step(meaning, "sum").callsModel).toBe(true);
  });
});
