import { describe, expect, it } from "vitest";
import type { PipeStage } from "@graph/styles/simple/vocabularies";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import {
  REVIEW_FILINGS_SNAPSHOTS,
  REVIEW_NDA_SNAPSHOTS,
  SCREEN_CANDIDATE_DECIDING_SNAPSHOT,
  SCREEN_CANDIDATE_FAILED_SNAPSHOT,
  SCREEN_CANDIDATE_SNAPSHOTS,
} from "@timeline/react/__stories__/recordedRuns";
import reviewFilingsBundle from "@timeline/react/__stories__/methods/review_filings.mthds?raw";
import reviewNdaBundle from "@timeline/react/__stories__/methods/review_nda.mthds?raw";
import screenCandidateBundle from "@timeline/react/__stories__/methods/screen_candidate.mthds?raw";
import {
  NO_METHOD_READINGS,
  methodReadingsOf,
  type MethodReadings,
  type SiteReading,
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
  guidedChapters,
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

  it("carries the simple style's projection unchanged beside the chapters", () => {
    const snapshot = SCREEN_CANDIDATE_DECIDING_SNAPSHOT;
    const { chapters, ...simple } = buildGuidedProgress(snapshot, SCREENING);
    expect(simple).toEqual(buildSimpleProgress(snapshot, SCREENING));
    // Every top-level line is in exactly one chapter, in order.
    expect(chapters.flatMap((chapter) => chapter.lines)).toEqual(simple.lines);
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

// ─── The chapter rule, on lines written by hand ──────────────────────────────

const GUESS = { from: "guess", rule: "test" } as const;

function readingOf(stage: PipeStage | null, group = false): StepReading {
  return {
    stage: { value: stage, source: GUESS },
    task: { value: null, source: GUESS },
    focus: { value: "standard", source: GUESS },
    stakes: { value: null, source: GUESS },
    callsModel: true,
    onThread: true,
    fileOut: null,
    group: group ? { interest: 0, open: { value: false, source: GUESS } } : null,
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
    const site = (stage: PipeStage | null, onThread: boolean) => ({
      pipeRef: "m.step",
      pipeType: "PipeLLM",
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
    expect(states(S.DONE, S.NOT_RUN)).toBe(S.NOT_RUN);
  });
});
