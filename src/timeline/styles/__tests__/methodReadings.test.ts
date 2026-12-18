import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { GraphSpec } from "@graph/types";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { siteOfRunPath, withDefaultReadings } from "@graph/defaultReadings";
import type { ProgressInvocation, ProgressSnapshot } from "@timeline/progressSnapshot";
import { buildTimelineRows, isTimelineRow, type TimelineRow } from "@timeline/timelineRows";
import { outline } from "@timeline/__tests__/simpleOutline";
import { REVIEW_FILINGS_SNAPSHOTS } from "@timeline/react/__stories__/recordedRuns";
import reviewFilingsBundle from "@timeline/react/__stories__/methods/review_filings.mthds?raw";
import {
  REVIEW_NDA_SPEC,
  VET_CONTRACT_READINGS_BY_PIPE,
  VET_CONTRACT_SPEC,
} from "@timeline/react/__stories__/methodRegistries";
import {
  NO_METHOD_READINGS,
  methodReadingsByPipe,
  methodReadingsOf,
  readAlike,
  readingAt,
  readingSite,
  readsAnyStep,
  timelineReadings,
  type StepReading,
} from "../methodReadings";
import { buildSimpleProgress, type SimpleProgressLine } from "../simpleProgress";

/**
 * One pipe, `summarize`, used at two sites of one sequence: at step 1 it writes
 * a working text, which reads as analysis; at step 2 it writes the method's
 * main output, which reads as drafting.
 */
const TWO_SITES = `
domain      = "notes"
description = "Summarize a text twice"
main_pipe   = "review"

[pipe.review]
type        = "PipeSequence"
description = "Summarize a text, then summarize the summary"
inputs      = { text = "Text" }
output      = "Text"
steps = [
  { pipe = "summarize", result = "text" },
  { pipe = "summarize", result = "summary" },
]

[pipe.summarize]
type        = "PipeLLM"
description = "Summarize the text"
inputs      = { text = "Text" }
output      = "Text"
prompt      = """
Summarize this text:

@text
"""
`;

/**
 * One pipe, `check_item`, run for each item by a batch whose own hints state
 * its stage, and run once more directly: the batch's hints win over the step's
 * own reading inside the batch, and nowhere else.
 */
const BATCH_HINTS = `
domain      = "notes"
description = "Check every item, then the last one again"
main_pipe   = "vet"

[pipe.vet]
type        = "PipeSequence"
description = "Check the items"
inputs      = { items = "Text[]", item = "Text" }
output      = "Text"
steps = [
  { pipe = "check_all", result = "checks" },
  { pipe = "check_item", result = "verdict" },
]

[pipe.check_all]
type             = "PipeBatch"
description      = "Check each item"
inputs           = { items = "Text[]" }
output           = "Text[]"
branch_pipe_code = "check_item"
input_list_name  = "items"
input_item_name  = "item"
hints            = { stage = "review", stakes = "high" }

[pipe.check_item]
type        = "PipeLLM"
description = "Check one item"
inputs      = { item = "Text" }
output      = "Text"
prompt      = """
Check this item:

@item
"""
`;

/**
 * Two consecutive batches over a dotted path: the static builder numbers the
 * binding each one makes as a step, the progress contract gives it none, so
 * the run's `step_2` is the second batch and its `step_3` the final step.
 */
const DOTTED_BATCHES = `
domain    = "shelf"
main_pipe = "main"

[concept.Catalog]
description = "A catalog"

[concept.Catalog.structure]
pages = { type = "list", item_type = "text", description = "Its pages", required = true }
tags  = { type = "list", item_type = "text", description = "Its tags", required = true }

[concept.Line]
description = "A line"
refines     = "Text"

[pipe.main]
type        = "PipeSequence"
description = "Write a line per page and per tag, then a final list"
inputs      = { catalog = "Catalog" }
output      = "Line[]"
steps = [
  { pipe = "write_page", batch_over = "catalog.pages", batch_as = "page", result = "a" },
  { pipe = "write_tag", batch_over = "catalog.tags", batch_as = "tag", result = "b" },
  { pipe = "final", result = "c" },
]

[pipe.write_page]
type        = "PipeLLM"
description = "Write a line for a page"
inputs      = { page = "Text" }
output      = "Line"
prompt      = "Write about $page"

[pipe.write_tag]
type        = "PipeLLM"
description = "Write a line for a tag"
inputs      = { tag = "Text" }
output      = "Line"
prompt      = "Write about $tag"
hints       = { stakes = "high" }

[pipe.final]
type        = "PipeLLM"
description = "List the lines"
inputs      = { b = "Line[]" }
output      = "Line[]"
prompt      = "List @b"
`;

/** A dotted batch, then one pipe at two sites that read differently. */
const DOTTED_THEN_TWO_SITES = `
domain    = "shelf"
main_pipe = "main"

[concept.Catalog]
description = "A catalog"

[concept.Catalog.structure]
pages = { type = "list", item_type = "text", description = "Its pages", required = true }

[pipe.main]
type        = "PipeSequence"
description = "Write each page, then summarize a text twice"
inputs      = { catalog = "Catalog", text = "Text" }
output      = "Text"
steps = [
  { pipe = "write_page", batch_over = "catalog.pages", batch_as = "page", result = "a" },
  { pipe = "summarize", result = "text" },
  { pipe = "summarize", result = "summary" },
]

[pipe.write_page]
type        = "PipeLLM"
description = "Write a page"
inputs      = { page = "Text" }
output      = "Text"
prompt      = "Write $page"

[pipe.summarize]
type        = "PipeLLM"
description = "Summarize the text"
inputs      = { text = "Text" }
output      = "Text"
prompt      = "Summarize @text"
`;

/** A condition routing on outcome keys of its own spelling. */
function routing(outcomes: string): string {
  return `
domain    = "desk"
main_pipe = "route"

[pipe.route]
type            = "PipeCondition"
description     = "Route on the level"
inputs          = { level = "Text" }
output          = "Text"
expression      = "level"
outcomes        = ${outcomes}
default_outcome = "fail"

[pipe.a]
type        = "PipeLLM"
description = "Handle one way"
inputs      = { level = "Text" }
output      = "Text"
prompt      = "One $level"

[pipe.b]
type        = "PipeLLM"
description = "Handle the other way"
inputs      = { level = "Text" }
output      = "Text"
prompt      = "Other $level"
`;
}

/** A sequence whose second step batches, for a step the run has not reached. */
const UPCOMING_BATCH = `
domain    = "notes"
main_pipe = "main"

[pipe.main]
type        = "PipeSequence"
description = "Introduce, then write each page"
inputs      = { pages = "Text[]" }
output      = "Text[]"
steps = [
  { pipe = "intro", result = "intro" },
  { pipe = "write_page", batch_over = "pages", batch_as = "page", result = "written" },
]

[pipe.intro]
type        = "PipeLLM"
description = "Introduce the pages"
inputs      = { pages = "Text[]" }
output      = "Text"
prompt      = "Introduce @pages"

[pipe.write_page]
type        = "PipeLLM"
description = "Write a page"
inputs      = { page = "Text" }
output      = "Text"
prompt      = "Write $page"
`;

const PIPELINES = join(__dirname, "../../../../data/pipelines");

function staticSpec(toml: string): GraphSpec {
  return buildStaticGraphSpecFromToml(toml).spec;
}

function invocation(
  path: string,
  pipe: string,
  type: string,
  status: ProgressInvocation["status"],
  extra: Partial<ProgressInvocation> = {},
): ProgressInvocation {
  return {
    path,
    pipe_code: pipe.split(".").pop() ?? pipe,
    pipe_ref: pipe,
    pipe_type: type,
    status,
    started_at: status === "scheduled" ? null : "2026-10-12T09:30:00.000Z",
    ended_at:
      status === "running" || status === "scheduled" || status === "canceled"
        ? null
        : "2026-10-12T09:30:05.000Z",
    ...extra,
  };
}

function snapshotOf(invocations: ProgressInvocation[]): ProgressSnapshot {
  return {
    pipeline_run_id: "run_test",
    mode: "live",
    status: "running",
    version: invocations.length,
    assembled_at: "2026-10-12T09:30:10.000Z",
    summary: "",
    invocations,
  };
}

function lineAt(lines: SimpleProgressLine[], key: string): SimpleProgressLine {
  for (const line of lines) {
    if (line.key === key) return line;
    try {
      return lineAt(line.children, key);
    } catch {
      // not beneath this line
    }
  }
  throw new Error(`no line ${key}`);
}

function rowAt(rows: ReturnType<typeof buildTimelineRows>, path: string): TimelineRow {
  const row = rows.filter(isTimelineRow).find((each) => each.path === path);
  if (!row) throw new Error(`no row ${path}`);
  return row;
}

/** A reading's stage and its source, in one string, for compact assertions. */
function stageOf(reading: StepReading | null): string | null {
  if (!reading) return null;
  const { value, source } = reading.stage;
  return `${value} (${source.from === "guess" ? source.rule : source.from})`;
}

describe("readingSite", () => {
  it("writes every item of a batch as the site path's `item`", () => {
    expect(readingSite("notes.vet/step_1/item_3")).toBe("notes.vet/step_1/item");
    expect(readingSite("a.b/step_3/item_12/step_1")).toBe("a.b/step_3/item/step_1");
  });

  it("reads a line's key that writes the items as `*` the same way", () => {
    expect(readingSite("a.b/step_3/*/step_1")).toBe("a.b/step_3/item/step_1");
  });

  it("writes an outcome key in one encoding, whichever way it came", () => {
    expect(readingSite("a.b/step_2/outcome_high%20risk")).toBe("a.b/step_2/outcome_high%20risk");
    expect(readingSite("a.b/step_2/outcome_high risk")).toBe("a.b/step_2/outcome_high%20risk");
  });

  it("reads every path as the readings join reads a run's path", () => {
    for (const key of ["high", "a b", "a%20b", "50%", "x%2Fy", "%zz", "é", "%C3%A9", "a+b"]) {
      for (const path of [`d.m/step_1/outcome_${key}/step_2`, `d.m/step_1/item_3/outcome_${key}`]) {
        expect(readingSite(path), path).toBe(siteOfRunPath(path));
      }
    }
  });

  it("leaves the root, steps, branches and the default outcome as they are", () => {
    expect(readingSite("a.b")).toBe("a.b");
    expect(readingSite("a.b/branch_2/default/step_1")).toBe("a.b/branch_2/default/step_1");
  });
});

describe("methodReadingsOf", () => {
  it("reads a pipe used at two sites at each site, and gives it no reading by pipe", () => {
    const readings = methodReadingsOf(staticSpec(TWO_SITES));
    expect(stageOf(readings.sites["notes.review/step_1"].reading)).toBe(
      "analysis (stage.ai-analysis)",
    );
    expect(stageOf(readings.sites["notes.review/step_2"].reading)).toBe(
      "drafting (stage.writes-main-output)",
    );
    expect(readings.sites["notes.review/step_1"].pipeRef).toBe("notes.summarize");
    expect(Object.hasOwn(readings.pipes, "notes.summarize")).toBe(false);
    // The sequence is used once, so it reads by pipe too.
    expect(readings.pipes["notes.review"]).toBe(readings.sites["notes.review"].reading);
  });

  it("names the method's subject", () => {
    const readings = methodReadingsOf(staticSpec(TWO_SITES));
    expect(readings.subject?.name).toBe("text");
    expect(readings.subject?.role).toEqual({
      value: "subject",
      source: { from: "guess", rule: "role.first-input" },
    });
    expect(readings.inputs.map((input) => input.name)).toEqual(["text"]);
  });

  it("reads a batch, and its branch, with the batch's own hints over the step's", () => {
    const readings = methodReadingsOf(staticSpec(BATCH_HINTS));
    const batch = readings.sites["notes.vet/step_1"].reading;
    const branch = readings.sites["notes.vet/step_1/item"].reading;
    const direct = readings.sites["notes.vet/step_2"].reading;
    for (const reading of [batch, branch]) {
      expect(reading.stage).toEqual({ value: "review", source: { from: "hint" } });
      expect(reading.stakes).toEqual({ value: "high", source: { from: "hint" } });
      // The batch states no task, so the step's own fills in.
      expect(reading.task).toEqual(direct.task);
    }
    expect(stageOf(direct)).toBe("drafting (stage.writes-main-output)");
    expect(direct.stakes.value).toBeNull();
    // The batch is a group the flowchart scores; the step it runs is not.
    expect(batch.group).not.toBeNull();
    expect(direct.group).toBeNull();
  });

  it("reads every site of a run's graph spec whose nodes record no path as declared", () => {
    const spec = staticSpec(TWO_SITES);
    const asRun: GraphSpec = { ...spec, meta: { format: "mthds", mode: "live" } };
    const readings = methodReadingsOf(asRun);
    // No node names its site, so each reads as the method's readings declare it.
    expect(stageOf(readings.sites["notes.review/step_1"].reading)).toMatch(/^analysis/);
    expect(stageOf(readings.sites["notes.review/step_2"].reading)).toMatch(/^drafting/);
    expect(Object.hasOwn(readings.pipes, "notes.summarize")).toBe(false);
    expect(stageOf(readings.pipes["notes.review"])).toBe("null (stage.group)");
  });

  it("reads a site a partial run has not reached as declared, not as the pipe's reached site", () => {
    // A live run that reached the first step only, its nodes named by path.
    const spec = staticSpec(TWO_SITES);
    const ids = new Map(spec.nodes.map((node, index) => [node.id, `node-${index}`]));
    const reached = (id: string) => !id.endsWith("step_2");
    const run = withDefaultReadings(
      {
        ...spec,
        readings: undefined,
        meta: { format: "mthds", mode: "live" },
        nodes: spec.nodes
          .filter((node) => reached(node.id))
          .map((node) => ({ ...node, id: ids.get(node.id) ?? node.id, path: node.id })),
        edges: spec.edges
          .filter((edge) => reached(edge.source) && reached(edge.target))
          .map((edge) => ({
            ...edge,
            source: ids.get(edge.source) ?? edge.source,
            target: ids.get(edge.target) ?? edge.target,
          })),
      },
      [TWO_SITES],
    );
    const readings = methodReadingsOf(run);
    const upcoming = invocation("notes.review/step_2", "notes.summarize", "PipeLLM", "scheduled");
    expect(stageOf(readingAt(readings, upcoming))).toMatch(/^drafting/);
    expect(Object.hasOwn(readings.pipes, "notes.summarize")).toBe(false);
  });
});

describe("readingAt", () => {
  const readings = methodReadingsOf(staticSpec(TWO_SITES));

  it("joins an invocation to its site's reading by path", () => {
    const first = invocation("notes.review/step_1", "notes.summarize", "PipeLLM", "succeeded");
    const second = invocation("notes.review/step_2", "notes.summarize", "PipeLLM", "running");
    expect(stageOf(readingAt(readings, first))).toMatch(/^analysis/);
    expect(stageOf(readingAt(readings, second))).toMatch(/^drafting/);
  });

  it("gives no reading where the site runs another pipe and the pipe reads two ways", () => {
    const moved = invocation("notes.review/step_1", "notes.other", "PipeLLM", "running");
    expect(readingAt(readings, moved)).toBeNull();
    const unknownSite = invocation("notes.review/step_9", "notes.summarize", "PipeLLM", "running");
    expect(readingAt(readings, unknownSite)).toBeNull();
  });

  it("falls back to the pipe where it reads alike everywhere", () => {
    const elsewhere = invocation("other.entry/step_1", "notes.review", "PipeSequence", "running");
    expect(readingAt(readings, elsewhere)).toBe(readings.pipes["notes.review"]);
  });

  it("gives nothing without readings, or with empty ones", () => {
    const first = invocation("notes.review/step_1", "notes.summarize", "PipeLLM", "running");
    expect(readingAt(undefined, first)).toBeNull();
    expect(readingAt(NO_METHOD_READINGS, first)).toBeNull();
  });
});

describe("methodReadingsByPipe", () => {
  const words = { stage: "judgment", task: "decision", focus: "key", stakes: "high" };

  it("reads each pipe's words, from the host, and nothing they cannot tell", () => {
    const readings = methodReadingsByPipe({ "m.judge": words });
    const host = { from: "host" };
    expect(readings).toEqual({
      ...NO_METHOD_READINGS,
      pipes: {
        "m.judge": {
          stage: { value: "judgment", source: host },
          task: { value: "decision", source: host },
          focus: { value: "key", source: host },
          stakes: { value: "high", source: host },
          category: null,
          callsModel: null,
          onThread: null,
          fileOut: null,
          group: null,
          answers: {},
        },
      },
    });
  });

  it("reads a null word, a missing one or one it does not know as none, keeping the others", () => {
    const partial = { stage: "enrichment", task: null, stakes: "high" } as never;
    const reading = methodReadingsByPipe({ "m.judge": partial }).pipes["m.judge"];
    expect(reading.stage.value).toBeNull();
    expect(reading.task.value).toBeNull();
    expect(reading.focus.value).toBe("standard");
    expect(reading.focus.source).toEqual({ from: "guess", rule: "no-reading" });
    expect(reading.stakes.value).toBe("high");
  });

  it("gives no reading to a pipe with no word it knows, nor to one the host has none for", () => {
    const readings = methodReadingsByPipe({
      "m.unread": null,
      "m.silent": { stage: null, task: null, focus: null, stakes: null },
      "m.later": { stage: "enrichment", task: "dubbing", focus: "loud", stakes: "low" },
      // A word is looked up among the vocabulary's own, never on a prototype.
      "m.odd": { stage: "constructor", task: "toString", focus: "", stakes: "__proto__" },
    });
    expect(readings.pipes).toEqual({});
    expect(readsAnyStep(readings)).toBe(false);
  });

  it("joins every place of the pipe, with the kind of step the run's own pipe type says", () => {
    const readings = methodReadingsByPipe({ "m.judge": words });
    const at = (pipe_type: string, pipe_ref: string | null = "m.judge") =>
      readingAt(readings, { path: "m.main/step_2/item_4", pipe_ref, pipe_type });
    expect(at("PipeLLM")).toMatchObject({ stage: { value: "judgment" }, category: "ai" });
    // The kind of step does not make the reading claim what it was not told.
    expect(at("PipeLLM")?.callsModel).toBeNull();
    expect(at("PipeExtract")?.category).toBe("extract");
    expect(at("PipeOfTomorrow")?.category).toBeNull();
    expect(at("constructor")?.category).toBeNull();
    expect(at("PipeLLM", "m.other")).toBeNull();
    expect(at("PipeBatch", null)).toBeNull();
  });

  it("compares sources as the host gives them", () => {
    const [one, other] = [{ "m.judge": words }, { "m.judge": { ...words, stage: null } }].map(
      (byPipe) => methodReadingsByPipe(byPipe).pipes["m.judge"],
    );
    expect(readAlike(one, { ...one })).toBe(true);
    expect(readAlike(one, other)).toBe(false);
    expect(readAlike(one, { ...one, stage: { value: "judgment", source: { from: "hint" } } })).toBe(
      false,
    );
  });

  it("leaves the lines and their words as they are without readings", () => {
    const registry = buildStaticGraphSpecFromToml(reviewFilingsBundle).spec.pipe_registry ?? {};
    const readings = methodReadingsByPipe({ "filings.read_filing": words });
    for (const snapshot of REVIEW_FILINGS_SNAPSHOTS) {
      const bare = buildSimpleProgress(snapshot, { pipeRegistry: registry });
      const read = buildSimpleProgress(snapshot, { pipeRegistry: registry, readings });
      expect(outline(read.lines)).toEqual(outline(bare.lines));
    }
  });
});

describe("timelineReadings", () => {
  const byPipe = { "legal.read_nda": { stage: "review", task: null, focus: null, stakes: null } };
  const withoutReadings: GraphSpec = { ...REVIEW_NDA_SPEC, readings: undefined };

  it("reads whichever the host gives", () => {
    expect(timelineReadings(REVIEW_NDA_SPEC, undefined)).toEqual(methodReadingsOf(REVIEW_NDA_SPEC));
    expect(timelineReadings(undefined, byPipe)).toEqual(methodReadingsByPipe(byPipe));
    expect(timelineReadings(undefined, undefined)).toBeUndefined();
    expect(timelineReadings(undefined, { "legal.read_nda": null })).toBeUndefined();
  });

  it("takes the graph spec's whole when it reads any step, mixing in none by pipe", () => {
    expect(timelineReadings(REVIEW_NDA_SPEC, byPipe)).toEqual(methodReadingsOf(REVIEW_NDA_SPEC));
  });

  it("reads by pipe beside a graph spec that reads no step, keeping the result it names", () => {
    const readings = timelineReadings(withoutReadings, byPipe);
    expect(readings?.pipes).toEqual(methodReadingsByPipe(byPipe).pipes);
    expect(readings?.output).toEqual(methodReadingsOf(withoutReadings).output);
    expect(readings?.output).not.toBeNull();
  });

  it("draws from the readings by pipe beside a spec nothing can read", () => {
    const broken = { ...REVIEW_NDA_SPEC, nodes: null } as unknown as GraphSpec;
    expect(() => methodReadingsOf(broken)).toThrow();
    expect(timelineReadings(broken, undefined)).toBeUndefined();
    expect(timelineReadings(broken, byPipe)).toEqual(methodReadingsByPipe(byPipe));
  });

  it("reads the words the standard's own readings give a method", () => {
    const readings = methodReadingsByPipe(VET_CONTRACT_READINGS_BY_PIPE);
    const spec = methodReadingsOf(VET_CONTRACT_SPEC);
    for (const { pipeRef, reading } of Object.values(spec.sites)) {
      const given = readings.pipes[pipeRef];
      expect(
        [given.stage, given.task, given.focus, given.stakes].map(({ value }) => value),
      ).toEqual(
        [reading.stage, reading.task, reading.focus, reading.stakes].map(({ value }) => value),
      );
    }
  });
});

describe("static sites follow the progress contract", () => {
  it("numbers the steps after a dotted batch_over as a run does, its binding at no site", () => {
    const readings = methodReadingsOf(staticSpec(DOTTED_BATCHES));
    expect(Object.keys(readings.sites).sort()).toEqual([
      "shelf.main",
      "shelf.main/step_1",
      "shelf.main/step_1/item",
      "shelf.main/step_2",
      "shelf.main/step_2/item",
      "shelf.main/step_3",
    ]);
    const sites = { ...readings, pipes: {} };
    const batch = (step: number, pipe: string) =>
      readingAt(sites, { path: `shelf.main/step_${step}`, pipe_ref: pipe, pipe_type: "PipeBatch" });
    expect(batch(1, "shelf.write_page_batch")?.stakes.value).toBeNull();
    expect(batch(2, "shelf.write_tag_batch")?.stakes.value).toBe("high");
    const item = {
      path: "shelf.main/step_2/item_1",
      pipe_ref: "shelf.write_tag",
      pipe_type: "PipeLLM",
    };
    expect(readingAt(sites, item)?.stakes.value).toBe("high");
    expect(readings.sites["shelf.main/step_3"]?.pipeRef).toBe("shelf.final");
  });

  it("reads a pipe used twice after a dotted batch at each of its own sites", () => {
    const readings = methodReadingsOf(staticSpec(DOTTED_THEN_TWO_SITES));
    const at = (step: number) =>
      readingAt(readings, {
        path: `shelf.main/step_${step}`,
        pipe_ref: "shelf.summarize",
        pipe_type: "PipeLLM",
      });
    expect(stageOf(at(2))).toMatch(/^analysis/);
    expect(stageOf(at(3))).toMatch(/^drafting/);
    expect(readings.pipes["shelf.summarize"]).toBeUndefined();
  });

  it("meets a runtime's encoded outcome key with a key spelled with a percent sign", () => {
    const readings = methodReadingsOf(staticSpec(routing(`{ "high%20risk" = "a", "low" = "b" }`)));
    const path = `desk.route/outcome_${encodeURIComponent("high%20risk")}`;
    expect(readings.sites[path]?.pipeRef).toBe("desk.a");
    expect(readingSite(path)).toBe(path);
    const target = { path, pipe_ref: "desk.a", pipe_type: "PipeLLM" };
    expect(readingAt({ ...readings, pipes: {} }, target)).toBe(readings.sites[path]?.reading);
  });

  it("puts an outcome group several keys route to at one site, named by its first key as declared", () => {
    // A JavaScript object lists the key "1" before "9"; the standard and a run
    // name the group by the key the method declares first.
    const readings = methodReadingsOf(staticSpec(routing(`{ "9" = "a", "1" = "a", "x" = "b" }`)));
    expect(readings.sites["desk.route/outcome_9"]?.pipeRef).toBe("desk.a");
    expect(readings.sites["desk.route/outcome_1"]).toBeUndefined();
    expect(readings.sites["desk.route/outcome_x"]?.pipeRef).toBe("desk.b");
    const target = { path: "desk.route/outcome_9", pipe_ref: "desk.a", pipe_type: "PipeLLM" };
    expect(readingAt({ ...readings, pipes: {} }, target)).not.toBeNull();
  });

  it("names one step for each outcome group, at the one site it stands at", () => {
    const readings = methodReadingsOf(staticSpec(routing(`{ "9" = "a", "1" = "a", "x" = "b" }`)));
    const stepAt = (key: string) => readings.sites[`desk.route/outcome_${key}`]?.step;
    expect(stepAt("9")).toBeDefined();
    expect(stepAt("1")).toBeUndefined();
    expect(stepAt("x")).not.toBe(stepAt("9"));
  });

  it("names a batch read as one step, and its branch's step, as the one step", () => {
    const readings = methodReadingsOf(staticSpec(BATCH_HINTS));
    const batch = readings.sites["notes.vet/step_1"];
    expect(readings.sites["notes.vet/step_1/item"].step).toBe(batch.step);
    expect(readings.sites["notes.vet/step_2"].step).not.toBe(batch.step);
  });
});

describe("a file written then laid out", () => {
  it("is claimed by the layout step that produces it, not by the step that wrote it", () => {
    const bundle = readFileSync(join(PIPELINES, "pipeline_35", "bundle.mthds"), "utf8");
    const readings = methodReadingsOf(staticSpec(bundle));
    const steps = Object.values(readings.sites).filter((site) => site.pipeType !== "PipeSequence");
    const layout = steps.find((site) => site.pipeType === "PipeDocGen");
    const writer = steps.find((site) => site.pipeType === "PipeLLM");
    expect(layout?.reading.fileOut).toBe("pdf");
    expect(writer?.reading.fileOut).toBeNull();
    expect(steps.filter((site) => site.reading.fileOut !== null)).toHaveLength(1);
  });
});

describe("what the method is about and what it returns", () => {
  const contract = methodReadingsOf(VET_CONTRACT_SPEC);

  it("words each input as the author spells it, and says whether it is a file", () => {
    const nda = methodReadingsOf(REVIEW_NDA_SPEC);
    expect(nda.subject).toMatchObject({ name: "nda", words: "NDA", isFile: true });
    expect(nda.inputs[1]).toMatchObject({ name: "playbook", words: "playbook", isFile: false });
  });

  it("names the result as the flowchart's end shape does, with its formats", () => {
    expect(contract.output).toEqual({
      title: "Supplier answer",
      subtitle: null,
      isList: false,
      intent: null,
      fileFormats: ["pdf"],
    });
    // A result of a built-in concept is named by its variable, its kind beneath.
    expect(methodReadingsOf(REVIEW_NDA_SPEC).output).toMatchObject({
      title: "Review PDF",
      subtitle: "Document",
    });
  });

  it("carries each step's category, and a verdict's options on the condition routing on it", () => {
    const at = (site: string) => contract.sites[`procurement.vet_contract/${site}`]?.reading;
    expect(at("step_1")?.category).toBe("extract");
    expect(at("step_2/step_2")?.category).toBe("ai");
    expect(at("step_2/step_2")?.answers).toEqual({});
    expect(at("step_3")?.category).toBe("decision");
    expect(at("step_3")?.answers.negotiate).toMatchObject({ label: "Negotiate", tone: "caution" });
  });
});

describe("the simple style's lines carry the reading", () => {
  const spec = staticSpec(TWO_SITES);
  const readings = methodReadingsOf(spec);
  const options = { pipeRegistry: spec.pipe_registry, readings };
  const running = snapshotOf([
    invocation("notes.review", "notes.review", "PipeSequence", "running", { step_count: 2 }),
    invocation("notes.review/step_1", "notes.summarize", "PipeLLM", "succeeded"),
    invocation("notes.review/step_2", "notes.summarize", "PipeLLM", "running"),
  ]);

  it("reads the one pipe differently at each of its two sites", () => {
    const progress = buildSimpleProgress(running, options);
    expect(stageOf(lineAt(progress.lines, "notes.review/step_1").reading)).toMatch(/^analysis/);
    expect(stageOf(lineAt(progress.lines, "notes.review/step_2").reading)).toMatch(/^drafting/);
  });

  it("reads a step the run has not reached by the site it will run at", () => {
    const started = snapshotOf([
      invocation("notes.review", "notes.review", "PipeSequence", "running", { step_count: 2 }),
      invocation("notes.review/step_1", "notes.summarize", "PipeLLM", "running"),
    ]);
    const progress = buildSimpleProgress(started, options);
    const upcoming = lineAt(progress.lines, "notes.review/step_2");
    expect(upcoming.state).toBe("upcoming");
    expect(stageOf(upcoming.reading)).toMatch(/^drafting/);
  });

  it("reads the plan of a run that has not started", () => {
    const progress = buildSimpleProgress(snapshotOf([]), {
      ...options,
      entryPipeRef: "notes.review",
    });
    expect(progress.lines.map((line) => stageOf(line.reading)?.split(" ")[0])).toEqual([
      "analysis",
      "drafting",
    ]);
  });

  it("draws the same lines with readings as without", () => {
    const without = buildSimpleProgress(running, { pipeRegistry: spec.pipe_registry });
    expect(outline(buildSimpleProgress(running, options))).toEqual(outline(without));
    expect(lineAt(without.lines, "notes.review/step_1").reading).toBeNull();
  });

  it("reads a for-each line as its batch, the batch's hints over its step", () => {
    const batchSpec = staticSpec(BATCH_HINTS);
    const progress = buildSimpleProgress(
      snapshotOf([
        invocation("notes.vet", "notes.vet", "PipeSequence", "running", { step_count: 2 }),
        invocation("notes.vet/step_1", "notes.check_all", "PipeBatch", "running", {
          batch: { total: 2, done: 1, running: 1, failed: 0 },
        }),
        invocation("notes.vet/step_1/item_1", "notes.check_item", "PipeLLM", "succeeded"),
        invocation("notes.vet/step_1/item_2", "notes.check_item", "PipeLLM", "running"),
      ]),
      { pipeRegistry: batchSpec.pipe_registry, readings: methodReadingsOf(batchSpec) },
    );
    const forEach = lineAt(progress.lines, "notes.vet/step_1");
    expect(forEach.kind).toBe("forEach");
    expect(stageOf(forEach.reading)).toBe("review (hint)");
    expect(forEach.reading?.stakes.value).toBe("high");
    const after = lineAt(progress.lines, "notes.vet/step_2");
    expect(stageOf(after.reading)).toBe("drafting (stage.writes-main-output)");
    expect(after.reading?.stakes.value).toBeNull();
  });

  it("reads an upcoming for-each line at its batch's site, or not at all", () => {
    const spec = staticSpec(UPCOMING_BATCH);
    const started = snapshotOf([
      invocation("notes.main", "notes.main", "PipeSequence", "running", { step_count: 2 }),
      invocation("notes.main/step_1", "notes.intro", "PipeLLM", "running"),
    ]);
    const upcomingWith = (graph: GraphSpec) =>
      lineAt(
        buildSimpleProgress(started, {
          pipeRegistry: spec.pipe_registry,
          readings: methodReadingsOf(graph),
        }).lines,
        "notes.main/step_2",
      );
    const atSite = upcomingWith(spec);
    expect(atSite.kind).toBe("forEach");
    expect(atSite.reading?.group).not.toBeNull();
    // A run's graph spec names no site, and the branch pipe's reading is not the batch's.
    const run = { ...spec, meta: { ...spec.meta, mode: "dry" } } as GraphSpec;
    expect(upcomingWith(run).reading).toBeNull();
  });

  it("reads a recorded run's batch branch step by its site inside the branch", () => {
    const filings = staticSpec(reviewFilingsBundle);
    const readings = methodReadingsOf(filings);
    const last = REVIEW_FILINGS_SNAPSHOTS[REVIEW_FILINGS_SNAPSHOTS.length - 1];
    const progress = buildSimpleProgress(last, {
      pipeRegistry: filings.pipe_registry,
      readings,
      expanded: { "filings.review_filings/step_3": true },
    });
    const batch = lineAt(progress.lines, "filings.review_filings/step_3");
    expect(batch.reading?.group).not.toBeNull();
    const condense = batch.children.find((line) => line.key.endsWith("/*/step_2"));
    const site = readings.sites["filings.review_filings/step_3/item/step_2"];
    expect(site?.pipeRef).toBe("filings.condense_filing");
    expect(condense?.reading).toBe(site?.reading);
  });
});

describe("the detailed style's rows carry the reading", () => {
  it("reads the one pipe differently at each of its two sites, and draws the same rows", () => {
    const spec = staticSpec(TWO_SITES);
    const readings = methodReadingsOf(spec);
    const snapshot = snapshotOf([
      invocation("notes.review", "notes.review", "PipeSequence", "running", { step_count: 2 }),
      invocation("notes.review/step_1", "notes.summarize", "PipeLLM", "succeeded"),
      invocation("notes.review/step_2", "notes.summarize", "PipeLLM", "running"),
    ]);
    const rows = buildTimelineRows(snapshot, { readings });
    expect(stageOf(rowAt(rows, "notes.review/step_1").reading)).toMatch(/^analysis/);
    expect(stageOf(rowAt(rows, "notes.review/step_2").reading)).toMatch(/^drafting/);
    const without = buildTimelineRows(snapshot);
    expect(without.map((row) => (isTimelineRow(row) ? row.path : row.kind))).toEqual(
      rows.map((row) => (isTimelineRow(row) ? row.path : row.kind)),
    );
    expect(rowAt(without, "notes.review/step_1").reading).toBeNull();
  });

  it("reads each item of a batch as its branch, the batch's hints over it", () => {
    const spec = staticSpec(BATCH_HINTS);
    const rows = buildTimelineRows(
      snapshotOf([
        invocation("notes.vet", "notes.vet", "PipeSequence", "running", { step_count: 2 }),
        invocation("notes.vet/step_1", "notes.check_all", "PipeBatch", "running", {
          batch: { total: 2, done: 1, running: 1, failed: 0 },
        }),
        invocation("notes.vet/step_1/item_1", "notes.check_item", "PipeLLM", "succeeded"),
        invocation("notes.vet/step_1/item_2", "notes.check_item", "PipeLLM", "running"),
      ]),
      { readings: methodReadingsOf(spec) },
    );
    expect(stageOf(rowAt(rows, "notes.vet/step_1").reading)).toBe("review (hint)");
    expect(stageOf(rowAt(rows, "notes.vet/step_1/item_1").reading)).toBe("review (hint)");
    expect(stageOf(rowAt(rows, "notes.vet/step_1/item_2").reading)).toBe("review (hint)");
  });
});
