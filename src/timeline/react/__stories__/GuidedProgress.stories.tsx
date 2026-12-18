import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { RunTimeline } from "../RunTimeline";
import { SnapshotReplay } from "./SnapshotReplay";
import { REVIEW_NDA_REGISTRY, REVIEW_NDA_SPEC, SCREEN_CANDIDATE_SPEC } from "./methodRegistries";
import {
  REVIEW_NDA_SNAPSHOTS,
  SCREEN_CANDIDATE_DECIDING_SNAPSHOT,
  SCREEN_CANDIDATE_FAILED_SNAPSHOT,
  SCREEN_CANDIDATE_SNAPSHOTS,
} from "./recordedRuns";

/**
 * The run timeline in its guided style: the simple style's checklist laid out
 * by the method's stages, with the method's arc in the head. The stories hand
 * it the static graph spec of the method each recording ran, through which it
 * reads the method's stages.
 */
const meta: Meta<typeof RunTimeline> = {
  title: "Timeline/RunTimeline/Guided",
  component: RunTimeline,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 720, padding: 16, fontFamily: "sans-serif" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    theme: "dark",
    timelineStyle: "guided",
    graphSpec: SCREEN_CANDIDATE_SPEC,
    entryPipeRef: "hiring.screen_candidate",
  },
};

export default meta;
type Story = StoryObj<typeof RunTimeline>;

const ROOT = "hiring.screen_candidate";
const ARC = "Stages of the method";

function headlineOf(canvasElement: HTMLElement): string {
  return canvasElement.querySelector('[data-testid="run-timeline-status"]')?.textContent ?? "";
}

/** Each stage of the arc in the head, as `stage:state`. */
function arcOf(canvasElement: HTMLElement): string[] {
  const stages = canvasElement.querySelectorAll<HTMLElement>(".mthds-guided-progress-arc-stage");
  return Array.from(stages, (stage) => `${stage.dataset.stage}:${stage.dataset.state}`);
}

/** The chapter of a stage. */
function chapterOf(canvasElement: HTMLElement, stage: string): HTMLElement | null {
  return canvasElement.querySelector<HTMLElement>(`li[data-key="stage:${stage}"]`);
}

/** The keys of the lines a chapter holds, by their last segment. */
function chapterLines(chapter: HTMLElement | null): string[] {
  if (!chapter) return [];
  const lines = chapter.querySelectorAll<HTMLElement>(
    ":scope > .mthds-simple-progress-lines > li[data-key]",
  );
  return Array.from(lines, (line) => line.dataset.key?.split("/").pop() ?? "");
}

/** The screening replayed from before it starts to its end: the arc fills as the run moves through it. */
export const RecordedRun: Story = {
  render: (args) => (
    <SnapshotReplay
      snapshots={SCREEN_CANDIDATE_SNAPSHOTS}
      autoplay
      initialSpeed={5}
      theme={args.theme}
      timelineStyle="guided"
      graphSpec={SCREEN_CANDIDATE_SPEC}
      entryPipeRef={ROOT}
    />
  ),
};

/**
 * The screening while it decides whether to interview: intake and analysis
 * done, judgment under way, delivery to come, each a chapter of its lines.
 */
export const Deciding: Story = {
  args: { snapshot: SCREEN_CANDIDATE_DECIDING_SNAPSHOT, live: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(headlineOf(canvasElement)).toMatch(/^Working on it/));
    const arc = canvas.getByRole("list", { name: ARC });
    expect(arcOf(canvasElement)).toEqual([
      "intake:done",
      "analysis:done",
      "judgment:running",
      "delivery:upcoming",
    ]);
    // The stage the run is in is the current step, and a screen reader hears each one's state.
    const current = arc.querySelector('[aria-current="step"]');
    expect(current?.getAttribute("data-stage")).toBe("judgment");
    expect(arc.textContent).toContain("Intake, Done");
    expect(arc.textContent).toContain("Judgment, In progress");

    expect(chapterLines(chapterOf(canvasElement, "intake"))).toEqual(["step_1"]);
    expect(chapterLines(chapterOf(canvasElement, "analysis"))).toEqual(["step_2", "step_3"]);
    expect(chapterLines(chapterOf(canvasElement, "judgment"))).toEqual(["step_4"]);
    // The steps still to come are listed from the method, in the stage they belong to.
    expect(chapterLines(chapterOf(canvasElement, "delivery"))).toEqual(["step_5", "step_6"]);
    // Each chapter's list is named by its head.
    await expect(canvas.getByRole("list", { name: /^Judgment/ })).toBeInTheDocument();
    // The lines are the simple style's, in the method's own words.
    await expect(canvas.getByText("Deciding whether to interview")).toBeInTheDocument();
    await expect(canvas.getByText("Preparing the PDF")).toBeInTheDocument();
  },
};

/** The screening done: every stage ticked off. */
export const Done: Story = {
  args: { snapshot: SCREEN_CANDIDATE_SNAPSHOTS[SCREEN_CANDIDATE_SNAPSHOTS.length - 1] },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(headlineOf(canvasElement)).toMatch(/^Done in/));
    expect(arcOf(canvasElement)).toEqual([
      "intake:done",
      "analysis:done",
      "judgment:done",
      "delivery:done",
    ]);
    expect(canvasElement.querySelectorAll(".mthds-guided-progress-arc-mark--done")).toHaveLength(4);
  },
};

/** The screening failing at its judgment: the stage it failed in, and the one it never reached. */
export const Failed: Story = {
  args: { snapshot: SCREEN_CANDIDATE_FAILED_SNAPSHOT },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(headlineOf(canvasElement)).toMatch(/^Failed in Deciding whether to interview/),
    );
    expect(arcOf(canvasElement)).toEqual([
      "intake:done",
      "analysis:done",
      "judgment:failed",
      "delivery:notRun",
    ]);
    const judgment = chapterOf(canvasElement, "judgment");
    expect(judgment?.textContent).toContain("An unexpected error occurred");
    expect(chapterOf(canvasElement, "delivery")?.textContent).toContain("Not run");
  },
};

/** A run not started yet: the method's whole arc and its plan, every stage still to come. */
export const WaitingToStart: Story = {
  args: { snapshot: SCREEN_CANDIDATE_SNAPSHOTS[0] },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(headlineOf(canvasElement)).toBe("Waiting to start"));
    expect(arcOf(canvasElement)).toEqual([
      "intake:upcoming",
      "analysis:upcoming",
      "judgment:upcoming",
      "delivery:upcoming",
    ]);
  },
};

/**
 * No graph spec, only the registry of the method's words: nothing says how the
 * method reads, so there is no arc and no chapter, and the steps are the simple
 * style's lines, in the method's own words.
 */
export const NoReadings: Story = {
  args: {
    snapshot: REVIEW_NDA_SNAPSHOTS[REVIEW_NDA_SNAPSHOTS.length - 1],
    graphSpec: undefined,
    pipeRegistry: REVIEW_NDA_REGISTRY,
    entryPipeRef: "legal.review_nda",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(headlineOf(canvasElement)).toMatch(/^Done in/));
    expect(canvas.queryByRole("list", { name: ARC })).toBeNull();
    expect(canvasElement.querySelector(".mthds-guided-progress-chapter")).toBeNull();
    await expect(canvas.getByRole("list", { name: "Steps of the run" })).toBeInTheDocument();
    await expect(canvas.getByText("Reading the NDA")).toBeInTheDocument();
    await expect(canvas.getByText("Preparing the PDF")).toBeInTheDocument();
  },
};

/** A method that reads as two stages, intake then analysis, its decision read by the steps it routes to. */
export const TwoStages: Story = {
  args: {
    snapshot: REVIEW_NDA_SNAPSHOTS[REVIEW_NDA_SNAPSHOTS.length - 1],
    graphSpec: REVIEW_NDA_SPEC,
    entryPipeRef: "legal.review_nda",
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(arcOf(canvasElement)).toEqual(["intake:done", "analysis:done"]));
    expect(chapterLines(chapterOf(canvasElement, "analysis"))).toEqual([
      "step_3",
      "step_4",
      "step_5",
      "step_6",
    ]);
  },
};

/** A line opened inside its chapter stays open across snapshots, as in the simple style. */
export const OpenALine: Story = {
  args: {
    snapshot: REVIEW_NDA_SNAPSHOTS[REVIEW_NDA_SNAPSHOTS.length - 1],
    graphSpec: REVIEW_NDA_SPEC,
    entryPipeRef: "legal.review_nda",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const toggle = await canvas.findByRole("button", {
      name: /Show the steps of Deciding how closely to check/,
    });
    await userEvent.click(toggle);
    await waitFor(() =>
      expect(
        canvas.getByRole("button", { name: /Hide the steps of Deciding how closely to check/ }),
      ).toHaveAttribute("aria-expanded", "true"),
    );
    await expect(
      canvas.getByText("Checking each clause against your playbook"),
    ).toBeInTheDocument();
  },
};

/** The screening deciding, in the light theme. */
export const DecidingLight: Story = {
  args: { snapshot: SCREEN_CANDIDATE_DECIDING_SNAPSHOT, live: false, theme: "light" },
  decorators: [
    (Story) => (
      <div style={{ background: "#f1f5f9", padding: 16 }}>
        <Story />
      </div>
    ),
  ],
};

/** The screening deciding in a narrow container: the arc wraps under the headline. */
export const DecidingNarrow: Story = {
  args: { snapshot: SCREEN_CANDIDATE_DECIDING_SNAPSHOT, live: false },
  decorators: [
    (Story) => (
      <div style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
};

/** The guided style offered beside the others in the style switch. */
export const InTheStyleMenu: Story = {
  args: { snapshot: SCREEN_CANDIDATE_DECIDING_SNAPSHOT, live: false, styleMenu: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const group = await canvas.findByRole("group", { name: "How to show the progress" });
    await expect(within(group).getByRole("button", { name: "Guided" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  },
};
