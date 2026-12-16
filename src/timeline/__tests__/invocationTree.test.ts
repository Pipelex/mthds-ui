import { describe, expect, it } from "vitest";
import { WORKED_EXAMPLE_SNAPSHOT } from "@timeline/react/__stories__/recordedRuns";
import { entryStepCount } from "../invocationTree";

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
