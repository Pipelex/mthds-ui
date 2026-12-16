import { describe, expect, it } from "vitest";
import type { RunProgressStatus } from "@timeline/progressSnapshot";
import { DEFAULT_SIMPLE_PROGRESS_STRINGS as strings } from "@timeline/react/styles/simple/simpleProgressStrings";
import { WORKED_EXAMPLE_SNAPSHOT } from "@timeline/react/__stories__/recordedRuns";
import { snapshotTimes } from "@timeline/timelineTime";
import { runHeadline } from "../TimelineHead";

const times = snapshotTimes(WORKED_EXAMPLE_SNAPSHOT);
const unstarted = snapshotTimes({ ...WORKED_EXAMPLE_SNAPSHOT, invocations: [] });
const nowMs = (times.recorded?.startMs ?? 0) + 75_900;

describe("runHeadline", () => {
  it("says where the run stands and for how long", () => {
    const read = (status: RunProgressStatus) => runHeadline({ status, times, nowMs }, strings);
    expect(read("pending")).toBe("Waiting to start");
    expect(read("running")).toBe("Working on it · 75s");
    // An ended run is timed to the last moment it recorded, not to the clock.
    expect(read("succeeded")).toBe("Done in 52.2s");
    expect(read("failed")).toBe("Failed · 52.2s");
    expect(read("canceled")).toBe("Canceled · 52.2s");
  });

  it("names the line a failed run failed in, when the style knows one", () => {
    expect(
      runHeadline({ status: "failed", times, nowMs, failedIn: "Reading the NDA" }, strings),
    ).toBe("Failed in Reading the NDA · 52.2s");
  });

  it("says nothing was recorded only for a style that leaves it to the headline", () => {
    const read = (saysNothingRecorded: boolean) =>
      runHeadline(
        { status: "failed", times: unstarted, nowMs: null, saysNothingRecorded },
        strings,
      );
    expect(read(true)).toBe("No progress was recorded");
    expect(read(false)).toBe("Failed");
  });

  it("adds no time of its own to a run whose start is its last recorded moment", () => {
    const [entry] = WORKED_EXAMPLE_SNAPSHOT.invocations;
    const read = (status: "succeeded" | "canceled", endedAt: string | null) =>
      runHeadline(
        {
          status,
          times: snapshotTimes({
            ...WORKED_EXAMPLE_SNAPSHOT,
            status,
            invocations: [{ ...entry, status, ended_at: endedAt, last_failure: undefined }],
          }),
          nowMs,
          saysNothingRecorded: true,
        },
        strings,
      );
    expect(read("succeeded", entry.started_at ?? null)).toBe("Done in 0ms");
    // A canceled invocation records no end, so the run's length is not known.
    expect(read("canceled", null)).toBe("Canceled");
  });

  it("draws a status it does not know as it is", () => {
    const status = "paused" as RunProgressStatus;
    expect(runHeadline({ status, times: unstarted, nowMs: null }, strings)).toBe("paused");
  });
});
