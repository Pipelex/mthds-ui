import { describe, expect, it } from "vitest";
import type { GraphSpec } from "@graph/types";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import type { ProgressInvocation, ProgressSnapshot } from "@timeline/progressSnapshot";
import { buildTimelineRows, isTimelineRow, type TimelineRow } from "@timeline/timelineRows";
import { outline } from "@timeline/__tests__/simpleOutline";
import { REVIEW_FILINGS_SNAPSHOTS } from "@timeline/react/__stories__/recordedRuns";
import reviewFilingsBundle from "@timeline/react/__stories__/methods/review_filings.mthds?raw";
import {
  NO_METHOD_READINGS,
  methodReadingsOf,
  readingAt,
  readingSite,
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
  return `${value} (${source.from === "hint" ? "hint" : source.rule})`;
}

describe("readingSite", () => {
  it("writes every item of a batch as `*`", () => {
    expect(readingSite("notes.vet/step_1/item_3")).toBe("notes.vet/step_1/*");
    expect(readingSite("a.b/step_3/item_12/step_1")).toBe("a.b/step_3/*/step_1");
  });

  it("keeps a key that already writes the items as `*`", () => {
    expect(readingSite("a.b/step_3/*/step_1")).toBe("a.b/step_3/*/step_1");
  });

  it("writes an outcome key in one encoding, whichever way it came", () => {
    expect(readingSite("a.b/step_2/outcome_high%20risk")).toBe("a.b/step_2/outcome_high%20risk");
    expect(readingSite("a.b/step_2/outcome_high risk")).toBe("a.b/step_2/outcome_high%20risk");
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
      "analysis (an AI step with no verdict or deliverable in its output)",
    );
    expect(stageOf(readings.sites["notes.review/step_2"].reading)).toBe(
      "drafting (it writes the main output)",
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
      source: { from: "guess", rule: "the method's first input" },
    });
    expect(readings.inputs.map((input) => input.name)).toEqual(["text"]);
  });

  it("reads a batch, and its branch, with the batch's own hints over the step's", () => {
    const readings = methodReadingsOf(staticSpec(BATCH_HINTS));
    const batch = readings.sites["notes.vet/step_1"].reading;
    const branch = readings.sites["notes.vet/step_1/*"].reading;
    const direct = readings.sites["notes.vet/step_2"].reading;
    for (const reading of [batch, branch]) {
      expect(reading.stage).toEqual({ value: "review", source: { from: "hint" } });
      expect(reading.stakes).toEqual({ value: "high", source: { from: "hint" } });
      // The batch states no task, so the step's own fills in.
      expect(reading.task).toEqual(direct.task);
    }
    expect(stageOf(direct)).toBe("drafting (it writes the main output)");
    expect(direct.stakes.value).toBeNull();
    // The batch is a group the flowchart scores; the step it runs is not.
    expect(batch.group).not.toBeNull();
    expect(direct.group).toBeNull();
  });

  it("names no site for a run's graph spec, whose node ids are opaque", () => {
    const spec = staticSpec(TWO_SITES);
    const asRun: GraphSpec = { ...spec, meta: { format: "mthds", mode: "live" } };
    const readings = methodReadingsOf(asRun);
    expect(readings.sites).toEqual({});
    expect(Object.hasOwn(readings.pipes, "notes.summarize")).toBe(false);
    expect(stageOf(readings.pipes["notes.review"])).toBe("null (a group)");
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
    expect(stageOf(after.reading)).toBe("drafting (it writes the main output)");
    expect(after.reading?.stakes.value).toBeNull();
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
    const site = readings.sites["filings.review_filings/step_3/*/step_2"];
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
