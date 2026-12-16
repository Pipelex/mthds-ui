import { describe, expect, it } from "vitest";
import { DEFAULT_SIMPLE_PROGRESS_STRINGS as strings } from "@timeline/react/styles/simple/simpleProgressStrings";

describe("the head's phrases", () => {
  it("say how long a finished run took, when that is known", () => {
    expect(strings.done(strings.duration(6_400))).toBe("Done in 6.4s");
    expect(strings.done(null)).toBe("Done");
  });

  it("time a run going on in whole seconds", () => {
    expect(strings.working(strings.elapsed(12_900))).toBe("Working on it · 12s");
  });

  it("count a finished run's steps", () => {
    expect(strings.stepsDone(5)).toBe("All 5 steps done");
    expect(strings.stepsDone(1)).toBe("1 step done");
  });
});
