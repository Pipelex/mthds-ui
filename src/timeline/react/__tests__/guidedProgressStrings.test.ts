import { describe, expect, it } from "vitest";
import { PIPE_STAGES } from "@graph/styles/simple/vocabularies";
import { DEFAULT_SIMPLE_PROGRESS_STRINGS } from "@timeline/react/styles/simple/simpleProgressStrings";
import { DEFAULT_GUIDED_PROGRESS_STRINGS } from "@timeline/react/styles/guided/guidedProgressStrings";

describe("DEFAULT_GUIDED_PROGRESS_STRINGS", () => {
  it("names every stage as the flowchart's bands do", () => {
    for (const stage of PIPE_STAGES) {
      expect(DEFAULT_GUIDED_PROGRESS_STRINGS.stage[stage].length).toBeGreaterThan(0);
    }
    expect(DEFAULT_GUIDED_PROGRESS_STRINGS.stage.judgment).toBe("Judgment");
  });

  it("keeps the simple style's phrases for the lines and the head it shares", () => {
    expect(DEFAULT_GUIDED_PROGRESS_STRINGS.working("12s")).toBe(
      DEFAULT_SIMPLE_PROGRESS_STRINGS.working("12s"),
    );
    expect(DEFAULT_GUIDED_PROGRESS_STRINGS.state).toBe(DEFAULT_SIMPLE_PROGRESS_STRINGS.state);
  });

  it("words a stage and its state for a screen reader", () => {
    expect(DEFAULT_GUIDED_PROGRESS_STRINGS.stageState("Analysis", "Done")).toBe("Analysis, Done");
  });
});
