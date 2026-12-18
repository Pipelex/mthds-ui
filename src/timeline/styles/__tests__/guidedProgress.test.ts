import { describe, expect, it } from "vitest";
import type { PipeStage } from "@graph/styles/simple/vocabularies";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import {
  REVIEW_FILINGS_SNAPSHOTS,
  REVIEW_NDA_SNAPSHOTS,
  SCREEN_CANDIDATE_DECIDING_SNAPSHOT,
  SCREEN_CANDIDATE_FAILED_SNAPSHOT,
  SCREEN_CANDIDATE_RUN,
  SCREEN_CANDIDATE_SNAPSHOTS,
  VET_CONTRACT_FAILED_SNAPSHOT,
  VET_CONTRACT_JUDGING_SNAPSHOT,
  VET_CONTRACT_RUN,
  VET_CONTRACT_SNAPSHOTS,
} from "@timeline/react/__stories__/recordedRuns";
import type { InvocationStatus } from "@timeline/progressSnapshot";
import { snapshotAt, type RecordedRun } from "@timeline/react/__stories__/runRecorder";
import reviewFilingsBundle from "@timeline/react/__stories__/methods/review_filings.mthds?raw";
import reviewNdaBundle from "@timeline/react/__stories__/methods/review_nda.mthds?raw";
import screenCandidateBundle from "@timeline/react/__stories__/methods/screen_candidate.mthds?raw";
import vetContractBundle from "@timeline/react/__stories__/methods/vet_contract.mthds?raw";
import {
  REVIEW_FILINGS_SPEC,
  SCREEN_CANDIDATE_SPEC,
  VET_CONTRACT_READINGS_BY_PIPE,
  VET_CONTRACT_WORDS,
  readingsByPipeOf,
  wordsAloneOf,
} from "@timeline/react/__stories__/methodRegistries";
import {
  NO_METHOD_READINGS,
  methodReadingsByPipe,
  methodReadingsOf,
  type MethodReadings,
  type SiteReading,
  type SourcedReading,
  type StepReading,
} from "../methodReadings";
import {
  SIMPLE_LINE_KIND,
  SIMPLE_LINE_STATE,
  buildSimpleProgress,
  type SimpleLineState,
  type SimpleProgressLine,
  type SimpleProgressOptions,
} from "../simpleProgress";
import {
  buildGuidedProgress,
  chapterState,
  chapterTimeMs,
  foreseenOutcomes,
  guidedChapters,
  staysOpen,
  type GuidedChapter,
} from "../guidedProgress";

function methodOf(
  bundle: string,
): Required<Pick<SimpleProgressOptions, "pipeRegistry" | "readings">> {
  const spec = buildStaticGraphSpecFromToml(bundle).spec;
  return { pipeRegistry: spec.pipe_registry ?? {}, readings: methodReadingsOf(spec) };
}

const SCREENING = { ...methodOf(screenCandidateBundle), entryPipeRef: "hiring.screen_candidate" };
const SCREEN_ROOT = "hiring.screen_candidate";

/** The chapters as `stage: state [line keys' last segments]`, to read like the arc. */
function outlineOf(chapters: GuidedChapter[]): string[] {
  return chapters.map(
    (chapter) =>
      `${chapter.stage}: ${chapter.state} [${chapter.lines.map((line) => line.key.split("/").pop()).join(", ")}]`,
  );
}

const last = <T>(list: T[]): T => list[list.length - 1];

describe("buildGuidedProgress", () => {
  it("lays a method's lines out as the chapters of its arc", () => {
    const progress = buildGuidedProgress(last(SCREEN_CANDIDATE_SNAPSHOTS), SCREENING);
    expect(outlineOf(progress.chapters)).toEqual([
      "intake: done [step_1]",
      "analysis: done [step_2, step_3]",
      "judgment: done [step_4]",
      // The PDF step reads as analysis alone, and joins the delivery the arc has reached.
      "delivery: done [step_5, step_6]",
    ]);
  });

  it("carries the simple style's projection beside the chapters", () => {
    const snapshot = SCREEN_CANDIDATE_DECIDING_SNAPSHOT;
    const progress = buildGuidedProgress(snapshot, SCREENING);
    const simple = buildSimpleProgress(snapshot, SCREENING);
    expect(progress).toMatchObject(simple);
    // Every top-level line is in exactly one chapter, in order.
    expect(progress.chapters.flatMap((chapter) => chapter.lines)).toEqual(simple.lines);
  });

  it("marks the stage the run is in, those it finished and those to come", () => {
    const progress = buildGuidedProgress(SCREEN_CANDIDATE_DECIDING_SNAPSHOT, SCREENING);
    expect(outlineOf(progress.chapters)).toEqual([
      "intake: done [step_1]",
      "analysis: done [step_2, step_3]",
      "judgment: running [step_4]",
      "delivery: upcoming [step_5, step_6]",
    ]);
  });

  it("shows the whole arc before the run starts, from the method's plan", () => {
    const progress = buildGuidedProgress(SCREEN_CANDIDATE_SNAPSHOTS[0], SCREENING);
    expect(progress.chapters.map((chapter) => [chapter.stage, chapter.state])).toEqual([
      ["intake", "upcoming"],
      ["analysis", "upcoming"],
      ["judgment", "upcoming"],
      ["delivery", "upcoming"],
    ]);
  });

  it("marks the stage a failed run failed in, and the stages it never reached", () => {
    const progress = buildGuidedProgress(SCREEN_CANDIDATE_FAILED_SNAPSHOT, SCREENING);
    expect(outlineOf(progress.chapters)).toEqual([
      "intake: done [step_1]",
      "analysis: done [step_2, step_3]",
      "judgment: failed [step_4]",
      "delivery: notRun [step_5, step_6]",
    ]);
    expect(progress.failure?.lineKey).toBe(`${SCREEN_ROOT}/step_4`);
  });

  it("marks the stage a canceled run ended inside as stopped, not as never run", () => {
    // Canceled after the first analysis step and before the second.
    const canceled: RecordedRun = {
      ...SCREEN_CANDIDATE_RUN,
      stopped: { at: "16:00:14.910", status: "canceled" },
    };
    const progress = buildGuidedProgress(snapshotAt(canceled, "16:00:14.910"), SCREENING);
    expect(outlineOf(progress.chapters)).toEqual([
      "intake: done [step_1]",
      "analysis: stopped [step_2, step_3]",
      "judgment: notRun [step_4]",
      "delivery: notRun [step_5, step_6]",
    ]);
  });

  it("marks the stage a running run is about to start, between two stages, as running", () => {
    // Analysis has ended and the judgment step has not started yet.
    const progress = buildGuidedProgress(
      snapshotAt(SCREEN_CANDIDATE_RUN, "16:00:22.310"),
      SCREENING,
    );
    expect(progress.lines.map((line) => line.state)).toEqual([
      "done",
      "done",
      "done",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(outlineOf(progress.chapters)).toEqual([
      "intake: done [step_1]",
      "analysis: done [step_2, step_3]",
      "judgment: running [step_4]",
      "delivery: upcoming [step_5, step_6]",
    ]);
  });

  it("reads a group and a decision as the stage of the steps inside them", () => {
    // Step 2 is a condition routing on no verdict and step 3 a batch over a
    // sequence: both read as no stage of their own, and as analysis by what they hold.
    const progress = buildGuidedProgress(last(REVIEW_FILINGS_SNAPSHOTS), {
      ...methodOf(reviewFilingsBundle),
      entryPipeRef: "filings.review_filings",
    });
    const lines = progress.lines;
    expect(lines[1].kind).toBe(SIMPLE_LINE_KIND.DECISION);
    expect(lines[1].reading?.stage.value).toBeNull();
    expect(lines[2].kind).toBe(SIMPLE_LINE_KIND.FOR_EACH);
    expect(lines[2].reading?.stage.value).toBeNull();
    expect(outlineOf(progress.chapters)).toEqual([
      "intake: done [step_1]",
      "analysis: done [step_2, step_3]",
    ]);
  });

  it("keeps a method's two stages as two chapters", () => {
    const progress = buildGuidedProgress(last(REVIEW_NDA_SNAPSHOTS), {
      ...methodOf(reviewNdaBundle),
      entryPipeRef: "legal.review_nda",
    });
    expect(progress.chapters.map((chapter) => chapter.stage)).toEqual(["intake", "analysis"]);
  });

  it("draws no chapter without readings, the simple style's lines then standing alone", () => {
    const snapshot = SCREEN_CANDIDATE_DECIDING_SNAPSHOT;
    const options = { pipeRegistry: SCREENING.pipeRegistry, entryPipeRef: SCREEN_ROOT };
    const progress = buildGuidedProgress(snapshot, options);
    expect(progress.chapters).toEqual([]);
    expect(progress.lines).toEqual(buildSimpleProgress(snapshot, options).lines);
    expect(progress.lines.map((line) => line.title)).toContain("Deciding whether to interview");
    expect(
      buildGuidedProgress(snapshot, { ...options, readings: NO_METHOD_READINGS }).chapters,
    ).toEqual([]);
  });
});

describe("buildGuidedProgress on a graph spec of another version", () => {
  it("gives a step no stage of the steps the spec puts inside the pipe it replaced", () => {
    const snapshot = last(VET_CONTRACT_SNAPSHOTS);
    const step2 = `${CONTRACT_ROOT}/step_2`;
    // The run's second step is one step, where the spec has a group of them.
    const invocations = snapshot.invocations
      .filter(({ path }) => !path.startsWith(`${step2}/`))
      .map((invocation) =>
        invocation.path === step2
          ? {
              ...invocation,
              pipe_code: "weigh",
              pipe_ref: "procurement.weigh",
              pipe_type: "PipeLLM",
            }
          : invocation,
      );
    const { chapters } = buildGuidedProgress(
      { ...snapshot, invocations },
      { ...methodOf(vetContractBundle), entryPipeRef: CONTRACT_ROOT },
    );
    expect(outlineOf(chapters)[0]).toBe("intake: done [step_1, step_2]");
  });
});

describe("buildGuidedProgress on readings by pipe", () => {
  const CONTRACT = {
    pipeRegistry: VET_CONTRACT_WORDS,
    readings: methodReadingsByPipe(VET_CONTRACT_READINGS_BY_PIPE),
  };

  it("draws the chapters of the steps the run has shown, and tells none to come", () => {
    const arcs = VET_CONTRACT_SNAPSHOTS.map((snapshot) =>
      outlineOf(buildGuidedProgress(snapshot, CONTRACT).chapters),
    );
    expect(arcs[0]).toEqual([]);
    expect(
      outlineOf(buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, CONTRACT).chapters),
    ).toEqual(["intake: done [step_1]", "analysis: running [step_2]"]);
    expect(last(arcs)).toEqual([
      "intake: done [step_1]",
      "analysis: done [step_2]",
      "drafting: done [step_3]",
      "delivery: done [step_4]",
    ]);
    // Never a line, nor a stage, for a step the run has not shown.
    VET_CONTRACT_SNAPSHOTS.forEach((snapshot) => {
      const progress = buildGuidedProgress(snapshot, CONTRACT);
      expect(progress.lines.every((line) => line.invocation !== null)).toBe(true);
    });
  });

  it("ends with the chapters a graph spec gives the same run", () => {
    for (const [spec, snapshots] of [
      [SCREEN_CANDIDATE_SPEC, SCREEN_CANDIDATE_SNAPSHOTS],
      // Its decision and its batch read as no stage, and as the steps the run showed inside them.
      [REVIEW_FILINGS_SPEC, REVIEW_FILINGS_SNAPSHOTS],
    ] as const) {
      const pipeRegistry = spec.pipe_registry ?? {};
      const bySpec = buildGuidedProgress(last(snapshots), {
        pipeRegistry,
        readings: methodReadingsOf(spec),
      });
      const byPipe = buildGuidedProgress(last(snapshots), {
        pipeRegistry: wordsAloneOf(pipeRegistry),
        readings: methodReadingsByPipe(readingsByPipeOf(spec)),
      });
      expect(outlineOf(byPipe.chapters)).toEqual(outlineOf(bySpec.chapters));
    }
  });

  it("names the high-stakes step under way and the one a run failed at", () => {
    const judging = {
      key: "procurement.vet_contract/step_2/step_2",
      title: "Judging the terms against your policy",
    };
    expect(buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, CONTRACT).highStakes.running).toEqual(
      [judging],
    );
    expect(buildGuidedProgress(VET_CONTRACT_FAILED_SNAPSHOT, CONTRACT).highStakes.failedAt).toEqual(
      judging,
    );
  });

  it("reads a group as the steps the run has started inside it, a batch read as a stage once", () => {
    const ran = (
      path: string,
      code: string,
      type: string,
      status: InvocationStatus = "succeeded",
    ) => ({
      path: path ? `desk.main/${path}` : "desk.main",
      pipe_code: code,
      pipe_ref: `desk.${code}`,
      pipe_type: type,
      status,
      started_at: status === "scheduled" ? null : "2026-12-18T09:00:00.000Z",
      ended_at: status === "succeeded" ? "2026-12-18T09:00:01.000Z" : null,
    });
    const words = (stage: string | null) => ({ stage, task: null, focus: null, stakes: "high" });
    const chaptersOf = (invocations: ReturnType<typeof ran>[], batchStage: string | null) =>
      outlineOf(
        buildGuidedProgress(
          { ...last(VET_CONTRACT_SNAPSHOTS), status: "running", invocations },
          {
            readings: methodReadingsByPipe({
              "desk.read": words("intake"),
              "desk.compare": words("analysis"),
              "desk.write_each": words(batchStage),
              "desk.write": words("drafting"),
            }),
          },
        ).chapters,
      );
    const start = [
      ran("", "main", "PipeSequence", "running"),
      ran("step_1", "read", "PipeExtract"),
    ];
    // One step of analysis and one of drafting tie, so the earlier stage wins.
    const group = [
      ...start,
      ran("step_2", "work", "PipeSequence", "running"),
      ran("step_2/step_1", "compare", "PipeLLM"),
      ran("step_2/step_2", "write_each", "PipeBatch", "running"),
      ran("step_2/step_2/item_1", "write", "PipeLLM", "running"),
    ];
    const asAnalysis = ["intake: done [step_1]", "analysis: running [step_2]"];
    expect(chaptersOf(group, "drafting")).toEqual(asAnalysis);
    expect(chaptersOf(group, null)).toEqual(asAnalysis);
    // A batch takes its items' stage once one of them has started, and not before.
    const batch = (status: InvocationStatus) => [
      ...start,
      ran("step_2", "compare", "PipeLLM"),
      ran("step_3", "write_each", "PipeBatch", "running"),
      ran("step_3/item_1", "write", "PipeLLM", status),
      ran("step_3/item_2", "write", "PipeLLM", "scheduled"),
    ];
    expect(chaptersOf(batch("scheduled"), null)).toEqual([
      "intake: done [step_1]",
      "analysis: running [step_2, step_3]",
    ]);
    expect(chaptersOf(batch("running"), null)).toEqual([
      "intake: done [step_1]",
      "analysis: done [step_2]",
      "drafting: running [step_3]",
    ]);
  });

  it("says nothing a reading by pipe cannot know", () => {
    const progress = buildGuidedProgress(last(VET_CONTRACT_SNAPSHOTS), CONTRACT);
    expect(progress.about.subject).toBeNull();
    expect(progress.result).toBeNull();
    const told = progress.lines.map(({ reading }) => [reading?.callsModel, reading?.fileOut]);
    expect(told).toEqual(progress.lines.map(() => [null, null]));
  });

  it("keeps its chapters beside words it does not know, and draws none when it knows none", () => {
    const snapshot = last(VET_CONTRACT_SNAPSHOTS);
    const later = { stage: "enrichment", task: "dubbing", focus: "loud", stakes: "low" };
    const some = methodReadingsByPipe({
      ...VET_CONTRACT_READINGS_BY_PIPE,
      "procurement.answer_supplier": later,
      "procurement.write_counter_offer": later,
    });
    expect(
      outlineOf(buildGuidedProgress(snapshot, { ...CONTRACT, readings: some }).chapters),
    ).toEqual([
      "intake: done [step_1]",
      "analysis: done [step_2, step_3]",
      "delivery: done [step_4]",
    ]);
    const none = methodReadingsByPipe({ "procurement.read_contract": later });
    expect(buildGuidedProgress(snapshot, { ...CONTRACT, readings: none })).toEqual(
      buildGuidedProgress(snapshot, { pipeRegistry: VET_CONTRACT_WORDS }),
    );
  });
});

// ─── The chapter rule, on lines written by hand ──────────────────────────────

const GUESS = { from: "guess", rule: "test" } as const;

function readingOf(stage: PipeStage | null, group = false): StepReading {
  return {
    stage: { value: stage, source: GUESS },
    task: { value: null, source: GUESS },
    focus: { value: "standard", source: GUESS },
    stakes: { value: null, source: GUESS },
    category: "ai",
    callsModel: true,
    onThread: true,
    fileOut: null,
    group: group ? { interest: 0, open: { value: false, source: GUESS } } : null,
    answers: {},
  };
}

function lineOf(
  step: number,
  stage: PipeStage | null,
  state: SimpleLineState = SIMPLE_LINE_STATE.DONE,
  reading: StepReading | null = readingOf(stage),
): SimpleProgressLine {
  return {
    key: `m.main/step_${step}`,
    kind: SIMPLE_LINE_KIND.STEP,
    state,
    title: `Step ${step}`,
    titleSource: "code",
    forEachItem: null,
    outcome: null,
    counts: null,
    skippedItems: 0,
    tally: null,
    foldedCount: null,
    health: null,
    pipeRef: null,
    invocation: null,
    reading,
    expandable: false,
    expanded: false,
    children: [],
  };
}

const READINGS: MethodReadings = NO_METHOD_READINGS;

function stagesOf(chapters: GuidedChapter[]): [string, number[]][] {
  return chapters.map((chapter) => [
    chapter.stage,
    chapter.lines.map((line) => Number(line.key.split("_").pop())),
  ]);
}

describe("guidedChapters", () => {
  it("lets a line with no stage, or in support, join the chapter before it, or the first", () => {
    const chapters = guidedChapters(
      [
        lineOf(1, "support"),
        lineOf(2, "intake"),
        lineOf(3, null),
        lineOf(4, "analysis"),
        lineOf(5, "support"),
        lineOf(6, null, SIMPLE_LINE_STATE.DONE, null),
      ],
      READINGS,
    );
    expect(stagesOf(chapters)).toEqual([
      ["intake", [1, 2, 3]],
      ["analysis", [4, 5, 6]],
    ]);
  });

  it("only moves forward along the arc", () => {
    const chapters = guidedChapters(
      [lineOf(1, "intake"), lineOf(2, "judgment"), lineOf(3, "analysis"), lineOf(4, "delivery")],
      READINGS,
    );
    expect(stagesOf(chapters)).toEqual([
      ["intake", [1]],
      ["judgment", [2, 3]],
      ["delivery", [4]],
    ]);
  });

  it("draws none for a single stage, no stage at all, no line or no readings", () => {
    expect(guidedChapters([lineOf(1, "analysis"), lineOf(2, "analysis")], READINGS)).toEqual([]);
    expect(guidedChapters([lineOf(1, "analysis"), lineOf(2, "support")], READINGS)).toEqual([]);
    expect(guidedChapters([lineOf(1, null), lineOf(2, "support")], READINGS)).toEqual([]);
    expect(guidedChapters([], READINGS)).toEqual([]);
    expect(guidedChapters([lineOf(1, "intake"), lineOf(2, "analysis")], undefined)).toEqual([]);
  });

  it("reads a group by the weighted majority of the steps under its site", () => {
    let steps = 0;
    const site = (stage: PipeStage | null, onThread: boolean): SiteReading => ({
      pipeRef: "m.step",
      pipeType: "PipeLLM",
      step: `m.node_${(steps += 1)}`,
      reading: { ...readingOf(stage), onThread },
    });
    const sites: Record<string, SiteReading> = {
      "m.main/step_2": site(null, true),
      // Two analysis steps off the thread weigh as much as one judgment step on it,
      // and a tie goes to the earlier stage of the arc.
      "m.main/step_2/step_1": site("analysis", false),
      "m.main/step_2/step_2": site("analysis", false),
      "m.main/step_2/step_3": site("judgment", true),
      "m.main/step_2/step_4": site("support", true),
      // Another step's site that merely starts alike is not under the group.
      "m.main/step_20/step_1": site("delivery", true),
    };
    const readings: MethodReadings = { ...NO_METHOD_READINGS, sites };
    const lines = [
      lineOf(1, "intake"),
      lineOf(2, null, SIMPLE_LINE_STATE.DONE, readingOf(null, true)),
    ];
    expect(stagesOf(guidedChapters(lines, readings))).toEqual([
      ["intake", [1]],
      ["analysis", [2]],
    ]);
    sites["m.main/step_2/step_5"] = site("judgment", false);
    expect(stagesOf(guidedChapters(lines, readings))).toEqual([
      ["intake", [1]],
      ["judgment", [2]],
    ]);
  });
});

/** An intake step, then a condition whose outcomes read as two stages. */
function routedBundle(outcomes: string): string {
  return `
domain      = "desk"
description = "Read a document, then route it"
main_pipe   = "main"

[concept.Note]
description = "A note"
refines     = "Text"

[pipe.main]
type        = "PipeSequence"
description = "Read, then route"
inputs      = { doc = "Text", mode = "Text" }
output      = "Note"
steps = [
  { pipe = "read_doc", result = "notes" },
  { pipe = "route", result = "out" },
]

[pipe.read_doc]
type        = "PipeLLM"
description = "Read the document"
inputs      = { doc = "Text" }
output      = "Note"
hints       = { stage = "intake" }
prompt      = "Read @doc"

[pipe.route]
type            = "PipeCondition"
description     = "Route on the mode"
inputs          = { mode = "Text", notes = "Note" }
output          = "Note"
expression      = "mode.text"
outcomes        = ${outcomes}
default_outcome = "analyze"

[pipe.draft]
type        = "PipeLLM"
description = "Draft from the notes"
inputs      = { notes = "Note" }
output      = "Note"
hints       = { stage = "drafting" }
prompt      = "Draft from @notes"

[pipe.analyze]
type        = "PipeLLM"
description = "Analyze the notes"
inputs      = { notes = "Note" }
output      = "Note"
hints       = { stage = "analysis" }
prompt      = "Analyze @notes"
`;
}

/** An intake step, then a sequence of one analysis step and a batch of drafting steps. */
const BATCHED_DRAFTING = `
domain      = "desk"
description = "Read a document, then work on its items"
main_pipe   = "main"

[concept.Note]
description = "A note"
refines     = "Text"

[pipe.main]
type        = "PipeSequence"
description = "Read, then work"
inputs      = { doc = "Text" }
output      = "Note[]"
steps = [
  { pipe = "read_doc", result = "items" },
  { pipe = "work", result = "drafts" },
]

[pipe.read_doc]
type        = "PipeLLM"
description = "Read the document"
inputs      = { doc = "Text" }
output      = "Note[]"
hints       = { stage = "intake" }
prompt      = "Read @doc"

[pipe.work]
type        = "PipeSequence"
description = "Analyze the items, then draft each"
inputs      = { items = "Note[]" }
output      = "Note[]"
steps = [
  { pipe = "analyze", result = "summary" },
  { pipe = "draft_item", batch_over = "items", batch_as = "item", result = "drafts" },
]

[pipe.analyze]
type        = "PipeLLM"
description = "Analyze the items"
inputs      = { items = "Note[]" }
output      = "Note"
hints       = { stage = "analysis" }
prompt      = "Analyze @items"

[pipe.draft_item]
type        = "PipeLLM"
description = "Draft from one item"
inputs      = { item = "Note" }
output      = "Note"
hints       = { stage = "drafting" }
prompt      = "Draft from @item"
`;

/** The chapters of a static method's two top-level steps, each line read at its site. */
function chaptersOf(bundle: string): [string, number[]][] {
  const readings = methodReadingsOf(buildStaticGraphSpecFromToml(bundle).spec);
  const lines = [1, 2].map((step) => {
    const reading = readings.sites[`desk.main/step_${step}`]?.reading ?? null;
    return {
      ...lineOf(step, null, SIMPLE_LINE_STATE.DONE, reading),
      key: `desk.main/step_${step}`,
    };
  });
  return stagesOf(guidedChapters(lines, readings));
}

describe("guidedChapters on a method's own readings", () => {
  it("counts an outcome several keys route to as one step", () => {
    // One drafting step against one analysis step: a tie, which goes to analysis.
    expect(chaptersOf(routedBundle(`{ yes = "draft", maybe = "draft", no = "analyze" }`))).toEqual([
      ["intake", [1]],
      ["analysis", [2]],
    ]);
    expect(chaptersOf(routedBundle(`{ yes = "draft", no = "analyze" }`))).toEqual([
      ["intake", [1]],
      ["analysis", [2]],
    ]);
  });

  it("counts a batch as the one step it is drawn as", () => {
    // One analysis step against one batched drafting step: a tie, which goes to analysis.
    expect(chaptersOf(BATCHED_DRAFTING)).toEqual([
      ["intake", [1]],
      ["analysis", [2]],
    ]);
  });
});

describe("guidedChapters and the run's status", () => {
  const between = [
    lineOf(1, "intake"),
    lineOf(2, "analysis", SIMPLE_LINE_STATE.UPCOMING),
    lineOf(3, "judgment", SIMPLE_LINE_STATE.UPCOMING),
  ];
  const statesOf = (chapters: GuidedChapter[]) => chapters.map((chapter) => chapter.state);

  it("marks the first stage to come after a finished one as running while the run runs", () => {
    expect(statesOf(guidedChapters(between, READINGS, "running"))).toEqual([
      "done",
      "running",
      "upcoming",
    ]);
  });

  it("leaves the stages as their lines read them otherwise", () => {
    expect(statesOf(guidedChapters(between, READINGS))).toEqual(["done", "upcoming", "upcoming"]);
    expect(statesOf(guidedChapters(between, READINGS, "pending"))).toEqual([
      "done",
      "upcoming",
      "upcoming",
    ]);
    // Nothing has finished yet: no stage is the current one.
    const unstarted = [
      lineOf(1, "intake", SIMPLE_LINE_STATE.UPCOMING),
      lineOf(2, "analysis", SIMPLE_LINE_STATE.UPCOMING),
    ];
    expect(statesOf(guidedChapters(unstarted, READINGS, "running"))).toEqual([
      "upcoming",
      "upcoming",
    ]);
    // A stage already runs: it stays the only one.
    const running = [
      lineOf(1, "intake"),
      lineOf(2, "analysis", SIMPLE_LINE_STATE.RUNNING),
      lineOf(3, "judgment", SIMPLE_LINE_STATE.UPCOMING),
    ];
    expect(statesOf(guidedChapters(running, READINGS, "running"))).toEqual([
      "done",
      "running",
      "upcoming",
    ]);
  });
});

describe("chapterState", () => {
  const S = SIMPLE_LINE_STATE;
  const states = (...each: SimpleLineState[]) =>
    chapterState(each.map((state, index) => lineOf(index + 1, "analysis", state)));

  it("fails with any line, runs with any line or between two of them", () => {
    expect(states(S.DONE, S.FAILED, S.NOT_RUN)).toBe(S.FAILED);
    expect(states(S.DONE, S.RUNNING, S.UPCOMING)).toBe(S.RUNNING);
    expect(states(S.DONE, S.UPCOMING)).toBe(S.RUNNING);
  });

  it("is done when every line ended well, skipped only when every one was skipped", () => {
    expect(states(S.DONE, S.SKIPPED)).toBe(S.DONE);
    expect(states(S.SKIPPED, S.SKIPPED)).toBe(S.SKIPPED);
  });

  it("reads as the run's end left a chapter it never finished", () => {
    expect(states(S.UPCOMING, S.UPCOMING)).toBe(S.UPCOMING);
    expect(states(S.DONE, S.STOPPED, S.NOT_RUN)).toBe(S.STOPPED);
    expect(states(S.NOT_RUN, S.NOT_RUN)).toBe(S.NOT_RUN);
  });

  it("is stopped when the run entered it and ended inside it", () => {
    expect(states(S.DONE, S.NOT_RUN)).toBe(S.STOPPED);
    expect(states(S.SKIPPED, S.NOT_RUN)).toBe(S.STOPPED);
  });
});

// ─── What the readings add to the lines ──────────────────────────────────────

const CONTRACT_ROOT = "procurement.vet_contract";
const VETTING = { ...methodOf(vetContractBundle), entryPipeRef: CONTRACT_ROOT };

/** Each drawn line at any depth, as its key's last segment, with what it holds when open. */
function drawn(lines: SimpleProgressLine[]): string[] {
  return lines.flatMap((line) => [
    line.key.slice(line.key.indexOf("/") + 1),
    ...drawn(line.children),
  ]);
}

describe("what stays open", () => {
  it("keeps a finished group open when it reached a verdict, as the flowchart opens it", () => {
    const snapshot = last(VET_CONTRACT_SNAPSHOTS);
    expect(drawn(buildSimpleProgress(snapshot, VETTING).lines)).toEqual([
      "step_1",
      "step_2",
      "step_3",
      "step_4",
    ]);
    expect(drawn(buildGuidedProgress(snapshot, VETTING).lines)).toEqual([
      "step_1",
      "step_2",
      "step_2/step_1",
      "step_2/step_2",
      "step_3",
      "step_3/outcome_negotiate",
      "step_4",
    ]);
  });

  it("lets the reader close what the focus keeps open", () => {
    const progress = buildGuidedProgress(last(VET_CONTRACT_SNAPSHOTS), {
      ...VETTING,
      expanded: { [`${CONTRACT_ROOT}/step_2`]: false },
    });
    expect(drawn(progress.lines)).not.toContain("step_2/step_1");
    expect(progress.lines[1].expandable).toBe(true);
  });

  it("follows the simple style's default without readings", () => {
    const options = { pipeRegistry: VETTING.pipeRegistry, entryPipeRef: CONTRACT_ROOT };
    const snapshot = last(VET_CONTRACT_SNAPSHOTS);
    expect(buildGuidedProgress(snapshot, options).lines).toEqual(
      buildSimpleProgress(snapshot, options).lines,
    );
  });

  it("asks for a finished group alone, never for a batch, a step or work under way", () => {
    const grouped = (interest: number, open: SourcedReading<boolean>): StepReading => ({
      ...readingOf(null, true),
      group: { interest, open },
    });
    const group = grouped(3, { value: true, source: GUESS });
    const ask = (
      kind: SimpleProgressLine["kind"],
      state: SimpleLineState,
      reading: StepReading | null = group,
    ) => staysOpen({ kind, state, reading });
    expect(ask(SIMPLE_LINE_KIND.GROUP, SIMPLE_LINE_STATE.DONE)).toBe(true);
    expect(ask(SIMPLE_LINE_KIND.DECISION, SIMPLE_LINE_STATE.DONE)).toBe(true);
    expect(ask(SIMPLE_LINE_KIND.GROUP, SIMPLE_LINE_STATE.RUNNING)).toBeNull();
    expect(ask(SIMPLE_LINE_KIND.FOR_EACH, SIMPLE_LINE_STATE.DONE)).toBeNull();
    expect(ask(SIMPLE_LINE_KIND.GROUP, SIMPLE_LINE_STATE.DONE, readingOf(null, true))).toBeNull();
    expect(ask(SIMPLE_LINE_KIND.GROUP, SIMPLE_LINE_STATE.DONE, null)).toBeNull();
    // A small group the flowchart opens inside an open one folds once done, unless its focus is stated.
    const small = grouped(1, { value: true, source: GUESS });
    expect(ask(SIMPLE_LINE_KIND.GROUP, SIMPLE_LINE_STATE.DONE, small)).toBeNull();
    const key = grouped(1, { value: true, source: { from: "hint" } });
    expect(ask(SIMPLE_LINE_KIND.GROUP, SIMPLE_LINE_STATE.DONE, key)).toBe(true);
    // A group the flowchart draws folded, as a writer and its layout step are, folds here too.
    const pair = grouped(5, { value: false, source: GUESS });
    expect(ask(SIMPLE_LINE_KIND.GROUP, SIMPLE_LINE_STATE.DONE, pair)).toBeNull();
  });

  it("keeps a finished group open on its own focus where the readings are by pipe", () => {
    const words = { stage: null, task: null, stakes: null };
    const { key, plain } = methodReadingsByPipe({
      key: { ...words, focus: "key" },
      plain: { ...words, focus: "standard" },
    }).pipes;
    const ask = (kind: SimpleProgressLine["kind"], reading: StepReading) =>
      staysOpen({ kind, state: SIMPLE_LINE_STATE.DONE, reading });
    expect(ask(SIMPLE_LINE_KIND.GROUP, key)).toBe(true);
    expect(ask(SIMPLE_LINE_KIND.GROUP, plain)).toBeNull();
    expect(ask(SIMPLE_LINE_KIND.STEP, key)).toBeNull();
    expect(ask(SIMPLE_LINE_KIND.FOR_EACH, key)).toBeNull();
  });

  it("folds a finished entry group of a graph spec, whose interest the flowchart does not score", () => {
    // The flowchart scores no interest for the method's own entry.
    const reading = {
      ...readingOf(null),
      focus: { value: "key", source: { from: "hint" } },
    } as StepReading;
    const state = SIMPLE_LINE_STATE.DONE;
    expect(staysOpen({ kind: SIMPLE_LINE_KIND.TOGETHER, state, reading })).toBeNull();
  });

  it("keeps the line of a support step a person waits on", () => {
    // Reading a reference document is support in the method's arc, and no plumbing in a run.
    const bundle = vetContractBundle.replace(
      '{ contract = "Document", policy = "Text" }',
      '{ contract = { concept = "Document", hints = { role = "reference" } }, policy = "Text" }',
    );
    expect(bundle).not.toBe(vetContractBundle);
    const progress = buildGuidedProgress(last(VET_CONTRACT_SNAPSHOTS), {
      ...methodOf(bundle),
      entryPipeRef: CONTRACT_ROOT,
    });
    expect(progress.lines[0].reading?.stage.value).toBe("support");
    expect(progress.lines[0].title).toBe("Reading the contract");
    expect(progress.chapters[0].lines[0]).toEqual(progress.lines[0]);
  });
});

describe("high stakes", () => {
  const JUDGING = {
    key: `${CONTRACT_ROOT}/step_2/step_2`,
    title: "Judging the terms against your policy",
  };

  it("names the high-stakes step under way, the group around it saying nothing", () => {
    const progress = buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, VETTING);
    expect(progress.highStakes).toEqual({
      running: [JUDGING],
      failed: [],
      reached: [JUDGING.key],
      failedAt: null,
    });
  });

  it("names it still when the reader closed the group holding it", () => {
    const progress = buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, {
      ...VETTING,
      expanded: { [`${CONTRACT_ROOT}/step_2`]: false },
    });
    expect(drawn(progress.lines)).not.toContain("step_2/step_2");
    expect(progress.highStakes.running).toEqual([JUDGING]);
  });

  it("names the high-stakes step a run failed at", () => {
    const progress = buildGuidedProgress(VET_CONTRACT_FAILED_SNAPSHOT, VETTING);
    expect(progress.highStakes).toEqual({
      running: [],
      failed: [JUDGING],
      reached: [JUDGING.key],
      failedAt: JUDGING,
    });
  });

  it("names none once it ended well, in a method with none, or without readings", () => {
    const none = { running: [], failed: [], reached: [], failedAt: null };
    expect(buildGuidedProgress(last(VET_CONTRACT_SNAPSHOTS), VETTING).highStakes).toEqual({
      ...none,
      reached: [JUDGING.key],
    });
    expect(buildGuidedProgress(SCREEN_CANDIDATE_DECIDING_SNAPSHOT, SCREENING).highStakes).toEqual(
      none,
    );
    const unread = buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, {
      pipeRegistry: VETTING.pipeRegistry,
    });
    expect(unread.highStakes).toEqual(none);
  });

  it("finds a high-stakes step inside a batch, whose line stays closed", () => {
    const bundle = reviewFilingsBundle.replace(
      'description = "Condense the filing"',
      'description = "Condense the filing"\nhints = { stakes = "high" }',
    );
    const options = { ...methodOf(bundle), entryPipeRef: "filings.review_filings" };
    const running = REVIEW_FILINGS_SNAPSHOTS.map((snapshot) =>
      buildGuidedProgress(snapshot, options),
    ).find((progress) => progress.highStakes.running.length > 0);
    expect(running?.highStakes.running.map((step) => step.title)).toEqual(["Condense the filing"]);
    expect(running?.lines[2].expanded).toBe(false);
  });
});

/** A group of groups of parallel steps, and a batch over a sequence: high-stakes steps no line shows by itself. */
const DEEP = `
domain      = "deep"
description = "Nest steps past what a checklist draws"
main_pipe   = "main"

[concept.Note]
description = "A note"
refines     = "Text"

[pipe.main]
type        = "PipeSequence"
description = "Run the groups, then the batch"
inputs      = { doc = "Text", pages = "Text[]" }
output      = "Note[]"
steps = [
  { pipe = "outer", result = "first" },
  { pipe = "each_page", batch_over = "pages", batch_as = "page", result = "notes" },
]

[pipe.outer]
type        = "PipeSequence"
description = "Outer group"
inputs      = { doc = "Text" }
output      = "Note"
steps       = [{ pipe = "middle", result = "first" }]

[pipe.middle]
type        = "PipeSequence"
description = "Middle group"
inputs      = { doc = "Text" }
output      = "Note"
steps       = [{ pipe = "inner", result = "first" }]

[pipe.inner]
type        = "PipeSequence"
description = "Inner group"
inputs      = { doc = "Text" }
output      = "Note"
steps = [
  { pipe = "weigh", result = "weighed" },
  { pipe = "approve", result = "first" },
]

[pipe.weigh]
type        = "PipeLLM"
description = "Weigh it"
inputs      = { doc = "Text" }
output      = "Note"
hints       = { stakes = "high" }
prompt      = "Weigh @doc"

[pipe.approve]
type        = "PipeLLM"
description = "Approve it"
inputs      = { doc = "Text" }
output      = "Note"
hints       = { stakes = "high" }
prompt      = "Approve @doc"

[pipe.each_page]
type        = "PipeSequence"
description = "Handle a page"
inputs      = { page = "Text" }
output      = "Note"
steps = [
  { pipe = "read_page", result = "read" },
  { pipe = "sign_page", result = "note" },
]

[pipe.read_page]
type        = "PipeLLM"
description = "Read the page"
inputs      = { page = "Text" }
output      = "Note"
prompt      = "Read @page"

[pipe.sign_page]
type        = "PipeLLM"
description = "Sign the page"
inputs      = { read = "Note" }
output      = "Note"
hints       = { stakes = "high" }
prompt      = "Sign @read"
`;

describe("high stakes beneath what the checklist draws", () => {
  const options = { ...methodOf(DEEP), entryPipeRef: "deep.main" };
  const pipe = (code: string, type: string) => ({ code, ref: `deep.${code}`, type });
  const recorded = (invocations: RecordedRun["invocations"]): RecordedRun => ({
    pipelineRunId: "run_deep",
    mode: "live",
    day: "2026-12-18",
    invocations: [
      { path: "deep.main", pipe: pipe("main", "PipeSequence"), startedAt: "10:00:00.000" },
      ...invocations,
    ],
  });
  const INNER = "deep.main/step_1/step_1/step_1";
  const nested = recorded([
    { path: "deep.main/step_1", pipe: pipe("outer", "PipeSequence"), startedAt: "10:00:00.000" },
    {
      path: "deep.main/step_1/step_1",
      pipe: pipe("middle", "PipeSequence"),
      startedAt: "10:00:00.000",
    },
    { path: INNER, pipe: pipe("inner", "PipeSequence"), startedAt: "10:00:00.000" },
    {
      path: `${INNER}/step_1`,
      pipe: pipe("weigh", "PipeLLM"),
      startedAt: "10:00:00.000",
      endedAt: "10:00:05.000",
    },
    { path: `${INNER}/step_2`, pipe: pipe("approve", "PipeLLM"), startedAt: "10:00:05.000" },
  ]);

  it("tells one step from the next past the cap on the depth", () => {
    const at = (clock: string) =>
      buildGuidedProgress(snapshotAt(nested, clock), options).highStakes;
    expect(at("10:00:02.000").running).toEqual([{ key: `${INNER}/step_1`, title: "Weigh it" }]);
    expect(at("10:00:06.000").running).toEqual([{ key: `${INNER}/step_2`, title: "Approve it" }]);
    expect(at("10:00:06.000").reached).toEqual([`${INNER}/step_1`, `${INNER}/step_2`]);
  });

  it("follows a batch's items, naming a step of theirs only while one of them is in it", () => {
    const BATCH = "deep.main/step_2";
    const item = (
      ordinal: number,
      [start, sign, end]: [string, string, string],
    ): RecordedRun["invocations"] => [
      {
        path: `${BATCH}/item_${ordinal}`,
        pipe: pipe("each_page", "PipeSequence"),
        startedAt: start,
        endedAt: end,
      },
      {
        path: `${BATCH}/item_${ordinal}/step_1`,
        pipe: pipe("read_page", "PipeLLM"),
        startedAt: start,
        endedAt: sign,
      },
      {
        path: `${BATCH}/item_${ordinal}/step_2`,
        pipe: pipe("sign_page", "PipeLLM"),
        startedAt: sign,
        endedAt: end,
      },
    ];
    const run = recorded([
      {
        path: BATCH,
        pipe: pipe("each_page_batch", "PipeBatch"),
        startedAt: "10:00:00.000",
        fanOut: { at: "10:00:00.000", itemCount: 2 },
      },
      ...item(1, ["10:00:00.000", "10:00:02.000", "10:00:04.000"]),
      ...item(2, ["10:00:04.000", "10:00:06.000", "10:00:08.000"]),
    ]);
    const SIGNING = { key: `${BATCH}/*/step_2`, title: "Sign the page" };
    const at = (clock: string) => buildGuidedProgress(snapshotAt(run, clock), options).highStakes;
    expect(at("10:00:01.000")).toMatchObject({ running: [], reached: [] });
    expect(at("10:00:03.000")).toMatchObject({ running: [SIGNING], reached: [SIGNING.key] });
    // The first item signed, the second still reads: the step is under way nowhere, and reached.
    expect(at("10:00:05.000")).toMatchObject({ running: [], reached: [SIGNING.key] });
    expect(at("10:00:07.000")).toMatchObject({ running: [SIGNING], reached: [SIGNING.key] });
  });

  it("blames a high-stakes step for the failure only when the failure is in it", () => {
    const failing = (deepest: "weigh" | "other"): RecordedRun => {
      const end = { endedAt: "10:00:03.000", outcome: "failed" as const };
      return recorded([
        // A shallow high-stakes step failing beside a deeper failure of an ordinary one.
        {
          path: "deep.main/step_1",
          pipe: pipe("weigh", "PipeLLM"),
          startedAt: "10:00:00.000",
          ...end,
        },
        ...(deepest === "other"
          ? [
              {
                path: "deep.main/step_1/step_1",
                pipe: pipe("read_page", "PipeLLM"),
                startedAt: "10:00:00.000",
                ...end,
              },
            ]
          : []),
        {
          path: "deep.main/step_2",
          pipe: pipe("middle", "PipeSequence"),
          startedAt: "10:00:00.000",
          ...end,
        },
        {
          path: "deep.main/step_2/step_1",
          pipe: pipe("read_page", "PipeLLM"),
          startedAt: "10:00:00.000",
          ...end,
        },
      ]);
    };
    const at = (run: RecordedRun) => {
      const first = { ...run.invocations[0], endedAt: "10:00:03.000", outcome: "failed" as const };
      const snapshot = snapshotAt(
        { ...run, invocations: [first, ...run.invocations.slice(1)] },
        "10:00:04.000",
      );
      return buildGuidedProgress(snapshot, options);
    };
    const progress = at(failing("weigh"));
    expect(progress.failure?.path).toBe("deep.main/step_2/step_1");
    expect(progress.highStakes.failed).toHaveLength(1);
    expect(progress.highStakes.failedAt).toBeNull();
    // The deepest failure beneath the high-stakes step is that step's.
    expect(at(failing("other")).highStakes.failedAt?.key).toBe("deep.main/step_1");
  });
});

describe("foreseenOutcomes", () => {
  const decisionOf = (snapshot: Parameters<typeof buildGuidedProgress>[0], options = VETTING) =>
    buildGuidedProgress(snapshot, options).lines[2];
  const outlineOfOutcomes = (line: SimpleProgressLine, options = VETTING) =>
    foreseenOutcomes(line, options.pipeRegistry).map(({ label, tone }) => `${label}: ${tone}`);

  it("lists what a decision may take, in the verdict's words and tones, its guard left out", () => {
    const line = decisionOf(VET_CONTRACT_JUDGING_SNAPSHOT);
    expect(line.state).toBe(SIMPLE_LINE_STATE.UPCOMING);
    expect(outlineOfOutcomes(line)).toEqual([
      "Sign it: positive",
      "Negotiate: caution",
      "Refuse: negative",
    ]);
  });

  it("prefers the condition's own words, the default outcome included", () => {
    const options = { ...methodOf(reviewNdaBundle), entryPipeRef: "legal.review_nda" };
    // The plumbing step before it is left out, so the decision is the third line.
    const line = decisionOf(REVIEW_NDA_SNAPSHOTS[0], options);
    expect(outlineOfOutcomes(line, options)).toEqual([
      "Detailed check: caution",
      "Standard check: positive",
    ]);
  });

  it("gives an outcome with no words its key, and no tone", () => {
    const options = {
      ...methodOf(routedBundle('{ short = "draft", long = "analyze" }')),
      entryPipeRef: "desk.main",
    };
    const pending = { ...VET_CONTRACT_SNAPSHOTS[0] };
    const line = buildGuidedProgress(pending, options).lines[1];
    expect(outlineOfOutcomes(line, { ...VETTING, ...options })).toEqual([
      "Short: null",
      "Long or otherwise: null",
    ]);
  });

  it("says every option a shared branch is taken on, and leaves out a guard sharing its target", () => {
    const shared = vetContractBundle.replace(
      'negotiate = "write_counter_offer", refuse = "write_refusal" }',
      'negotiate = "write_acceptance", refuse = "fail" }',
    );
    expect(shared).not.toBe(vetContractBundle);
    const options = { ...methodOf(shared), entryPipeRef: CONTRACT_ROOT };
    const line = decisionOf(VET_CONTRACT_JUDGING_SNAPSHOT, options);
    expect(outlineOfOutcomes(line, options)).toEqual([
      "Sign it or Negotiate: null",
      "Refuse: negative",
    ]);
  });

  it("lists none once the outcome is taken, which reads in the same words", () => {
    const line = decisionOf(last(VET_CONTRACT_SNAPSHOTS));
    expect(foreseenOutcomes(line, VETTING.pipeRegistry)).toEqual([]);
    expect(line.outcome).toMatchObject({ key: "negotiate", label: "Negotiate", tone: "caution" });
  });

  it("lists none on a step never reached, on another kind of line or without the registry", () => {
    const missed = decisionOf(VET_CONTRACT_FAILED_SNAPSHOT);
    expect(missed.state).toBe(SIMPLE_LINE_STATE.NOT_RUN);
    expect(foreseenOutcomes(missed, VETTING.pipeRegistry)).toEqual([]);
    const progress = buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, VETTING);
    expect(foreseenOutcomes(progress.lines[3], VETTING.pipeRegistry)).toEqual([]);
    expect(foreseenOutcomes(progress.lines[2], undefined)).toEqual([]);
  });
});

describe("chapterTimeMs", () => {
  const at = (clock: string) => Date.parse(`2026-12-18T${clock}Z`);
  const timesOf = (clock: string) =>
    buildGuidedProgress(snapshotAt(VET_CONTRACT_RUN, clock), VETTING).chapters.map((chapter) =>
      chapterTimeMs(chapter, at(clock)),
    );

  it("times a stage from its first start to its last end, or to the clock while the run is in it", () => {
    expect(timesOf("10:20:20.000")).toEqual([5_180, 14_680, null, null]);
    expect(timesOf("10:20:50.000")).toEqual([5_180, 22_080, 12_780, 3_460]);
  });

  it("counts the moments between two steps of one stage", () => {
    const [first, second] = buildGuidedProgress(
      snapshotAt(SCREEN_CANDIDATE_RUN, "16:00:14.910"),
      SCREENING,
    ).chapters;
    const clock = Date.parse("2026-12-01T16:00:14.910Z");
    expect(chapterTimeMs(first, clock)).toBe(6_280);
    // Its first step ended at 14.900 and its second starts at 14.920.
    expect(second.state).toBe(SIMPLE_LINE_STATE.RUNNING);
    expect(chapterTimeMs(second, clock)).toBe(8_490);
  });

  it("says nothing of a stage never started, stopped, or under way with no clock", () => {
    const progress = buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, VETTING);
    expect(chapterTimeMs(progress.chapters[1], null)).toBeNull();
    const canceled = buildGuidedProgress(
      snapshotAt(
        { ...VET_CONTRACT_RUN, stopped: { at: "10:20:20.000", status: "canceled" } },
        "10:20:20.000",
      ),
      VETTING,
    );
    // Canceled between two steps of one stage: the first ended, the stage did not.
    const between = buildGuidedProgress(
      snapshotAt(
        { ...SCREEN_CANDIDATE_RUN, stopped: { at: "16:00:14.910", status: "canceled" } },
        "16:00:14.910",
      ),
      SCREENING,
    );
    expect(between.chapters[1].state).toBe(SIMPLE_LINE_STATE.STOPPED);
    expect(chapterTimeMs(between.chapters[1], null)).toBeNull();
    expect(canceled.chapters.map((chapter) => chapterTimeMs(chapter, null))).toEqual([
      5_180,
      null,
      null,
      null,
    ]);
  });
});

describe("the subject and the result", () => {
  it("names the subject, and the entry pipe's own activity when it states one", () => {
    const vetting = buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, VETTING);
    expect(vetting.about.activity).toBeNull();
    expect(vetting.about.subject?.words).toBe("contract");
    const screening = buildGuidedProgress(SCREEN_CANDIDATE_DECIDING_SNAPSHOT, SCREENING);
    expect(screening.about.activity).toBe("Screening the candidate");
    // Spelled as the method's prose spells it.
    expect(screening.about.subject?.words).toBe("CV");
  });

  it("names the result, still to come, ready or never produced", () => {
    const resultAt = (snapshot: Parameters<typeof buildGuidedProgress>[0]) =>
      buildGuidedProgress(snapshot, VETTING).result;
    expect(resultAt(VET_CONTRACT_JUDGING_SNAPSHOT)).toMatchObject({
      title: "Supplier answer",
      fileFormats: ["pdf"],
      state: "upcoming",
    });
    expect(resultAt(last(VET_CONTRACT_SNAPSHOTS))?.state).toBe("done");
    expect(resultAt(VET_CONTRACT_FAILED_SNAPSHOT)?.state).toBe("notRun");
  });

  it("names the result of a method whose steps all have no line", () => {
    const bundle = `
domain      = "plain"
description = "Assemble a note"
main_pipe   = "main"

[pipe.main]
type        = "PipeSequence"
description = "Assemble"
inputs      = { name = "Text" }
output      = "Text"
steps       = [{ pipe = "assemble", result = "note" }]

[pipe.assemble]
type        = "PipeCompose"
description = "Assemble the note"
inputs      = { name = "Text" }
output      = "Text"
template    = "Hello $name"
`;
    const step = (path: string, code: string, type: string) => ({
      path,
      pipe: { code, ref: `plain.${code}`, type },
      startedAt: "10:00:00.000",
      endedAt: "10:00:01.000",
    });
    const run: RecordedRun = {
      pipelineRunId: "run_plain",
      mode: "live",
      day: "2026-12-18",
      invocations: [
        step("plain.main", "main", "PipeSequence"),
        step("plain.main/step_1", "assemble", "PipeCompose"),
      ],
    };
    const progress = buildGuidedProgress(snapshotAt(run, "10:00:02.000"), methodOf(bundle));
    expect(progress.lines).toEqual([]);
    expect(progress.result).toMatchObject({ title: "Note", state: "done" });
  });

  it("names neither without readings", () => {
    const progress = buildGuidedProgress(VET_CONTRACT_JUDGING_SNAPSHOT, {
      pipeRegistry: VETTING.pipeRegistry,
    });
    expect(progress.about).toEqual({ activity: null, subject: null });
    expect(progress.result).toBeNull();
  });
});
