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
    const { stageState } = DEFAULT_GUIDED_PROGRESS_STRINGS;
    expect(stageState("Analysis", "Done", null)).toBe("Analysis, Done");
    expect(stageState("Analysis", "Done", "15.9s")).toBe("Analysis, Done, 15.9s");
  });

  it("words what a run is about by what its subject is", () => {
    const about = (words: string, intent: string | null, isFile = false) =>
      DEFAULT_GUIDED_PROGRESS_STRINGS.workingOnSubject({
        name: "subject",
        words,
        role: { value: "subject", source: { from: "hint" } },
        intent,
        isFile,
        fileFormats: null,
      });
    expect(about("NDA", null, true)).toBe("Reviewing your NDA");
    expect(about("question", "question")).toBe("Answering your question");
    expect(about("roof photo", "photo", true)).toBe("Looking at your roof photo");
    expect(about("job offer", null)).toBe("Working on your job offer");
    // An intent is the author's word, so one named as an object's own method is no verb.
    expect(about("brief", "constructor")).toBe("Working on your brief");
  });

  it("names the high-stakes steps under way after what the run is about", () => {
    const { workingAbout } = DEFAULT_GUIDED_PROGRESS_STRINGS;
    expect(workingAbout(null, [], "12s")).toBe("Working on it · 12s");
    // A step that is the whole method is what the run is about, and is said once.
    expect(workingAbout("Deciding", ["Deciding"], "12s")).toBe("High stakes: Deciding · 12s");
    expect(workingAbout("Reviewing your NDA", [], null)).toBe("Reviewing your NDA");
    expect(workingAbout("Reviewing your NDA", ["Deciding"], "12s")).toBe(
      "Reviewing your NDA · High stakes: Deciding · 12s",
    );
    expect(workingAbout("Reviewing your NDA", ["Deciding", "Pricing", "Signing"], null)).toBe(
      "Reviewing your NDA · High stakes: Deciding and 2 more",
    );
  });
});
