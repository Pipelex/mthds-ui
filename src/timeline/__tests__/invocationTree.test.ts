import { describe, expect, it } from "vitest";
import { WORKED_EXAMPLE_SNAPSHOT } from "@timeline/react/__stories__/recordedRuns";
import { summarize } from "@timeline/react/__stories__/runRecorder";
import { buildInvocationTree, entryStepCount, failureTrailFrom } from "../invocationTree";
import type { InvocationStatus, ProgressSnapshot } from "../progressSnapshot";

/** A failed run's snapshot, from each invocation's path beneath the entry pipe and its status, in snapshot order. */
function failedRun(...invocations: [place: string, status: InvocationStatus][]): ProgressSnapshot {
  const [entry] = WORKED_EXAMPLE_SNAPSHOT.invocations;
  return {
    ...WORKED_EXAMPLE_SNAPSHOT,
    status: "failed",
    invocations: invocations.map(([place, status]) => ({
      ...entry,
      path: `risk.assess${place}`,
      pipe_code: place.split("/").at(-1) || "assess",
      step_count: undefined,
      status,
    })),
  };
}

/** The path beneath the entry pipe a failed run failed at, or `null`. */
function failedAt(snapshot: ProgressSnapshot): string | null {
  const [entry] = buildInvocationTree(snapshot);
  const path = failureTrailFrom(entry)?.at(-1)?.invocation.path;
  return path === undefined ? null : path.slice("risk.assess".length);
}

describe("failureTrailFrom", () => {
  it.each<{ run: string; snapshot: ProgressSnapshot; at: string | null }>([
    {
      run: "that tolerated nothing",
      snapshot: failedRun(
        ["", "failed"],
        ["/step_1", "succeeded"],
        ["/step_2", "failed"],
        ["/step_2/step_1", "failed"],
      ),
      at: "/step_2/step_1",
    },
    {
      run: "that tolerated an item",
      snapshot: failedRun(
        ["", "failed"],
        ["/step_1", "succeeded"],
        ["/step_1/item_1", "succeeded"],
        ["/step_1/item_2", "failed"],
        ["/step_2", "failed"],
      ),
      at: "/step_2",
    },
    {
      run: "that tolerated a sequence",
      snapshot: failedRun(
        ["", "failed"],
        ["/step_1", "failed"],
        ["/step_1/step_1", "failed"],
        ["/step_2", "failed"],
      ),
      at: "/step_2",
    },
    {
      run: "that tolerated an operator",
      snapshot: failedRun(["", "failed"], ["/step_1", "failed"], ["/step_2", "failed"]),
      at: "/step_2",
    },
    {
      run: "that tolerated a step, then failed in the sequence itself",
      snapshot: failedRun(["", "failed"], ["/step_1", "failed"], ["/step_2", "succeeded"]),
      at: "",
    },
    {
      run: "of a nested batch whose every item failed",
      snapshot: failedRun(
        ["", "failed"],
        ["/step_1", "failed"],
        ["/step_1/item_1", "succeeded"],
        ["/step_1/item_1/item_1", "failed"],
        ["/step_1/item_1/item_2", "succeeded"],
        ["/step_1/item_2", "failed"],
        ["/step_1/item_2/item_1", "failed"],
        ["/step_1/item_2/item_2", "failed"],
      ),
      at: "/step_1/item_2/item_1",
    },
    {
      run: "whose controllers never reported their end",
      snapshot: failedRun(
        ["", "canceled"],
        ["/step_1", "failed"],
        ["/step_2", "canceled"],
        ["/step_2/branch_1", "canceled"],
        ["/step_2/branch_2", "failed"],
      ),
      at: "/step_2/branch_2",
    },
    {
      run: "that tolerated a step and reported no other failure",
      snapshot: failedRun(["", "canceled"], ["/step_1", "failed"], ["/step_2", "canceled"]),
      at: null,
    },
  ])("finds where a run $run failed", ({ snapshot, at }) => {
    expect(failedAt(snapshot)).toBe(at);
  });

  it("names a parallel's first failed branch, whichever was tolerated", () => {
    const run = failedRun(["", "failed"], ["/branch_1", "failed"], ["/branch_2", "failed"]);
    expect(failedAt(run)).toBe("/branch_1");
  });

  it("is what the recorder words a failed run's summary by", () => {
    const tolerated = failedRun(["", "failed"], ["/step_1", "failed"], ["/step_2", "failed"]);
    expect(summarize(tolerated)).toBe("Failed at step_2 (step 2)");
    expect(
      summarize(failedRun(["", "canceled"], ["/step_1", "failed"], ["/step_2", "canceled"])),
    ).toBe("Failed");
  });
});

describe("entryStepCount", () => {
  it("reads the entry sequence's own count, not how many steps the snapshot holds", () => {
    expect(entryStepCount(WORKED_EXAMPLE_SNAPSHOT)).toBe(4);
    expect(
      entryStepCount({
        ...WORKED_EXAMPLE_SNAPSHOT,
        invocations: WORKED_EXAMPLE_SNAPSHOT.invocations.slice(0, 2),
      }),
    ).toBe(4);
  });

  it("counts nothing for an entry pipe that is no sequence, or before anything started", () => {
    const [sequence] = WORKED_EXAMPLE_SNAPSHOT.invocations;
    const entry = { ...sequence, pipe_type: "PipeLLM", step_count: undefined };
    expect(entryStepCount({ ...WORKED_EXAMPLE_SNAPSHOT, invocations: [entry] })).toBeNull();
    expect(entryStepCount({ ...WORKED_EXAMPLE_SNAPSHOT, invocations: [] })).toBeNull();
  });
});
