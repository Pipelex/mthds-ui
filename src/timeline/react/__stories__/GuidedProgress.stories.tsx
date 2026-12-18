import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { RunTimeline, type RunTimelineProps } from "../RunTimeline";
import { SnapshotReplay } from "./SnapshotReplay";
import {
  REVIEW_NDA_REGISTRY,
  REVIEW_NDA_SPEC,
  SCREEN_CANDIDATE_SPEC,
  VET_CONTRACT_READINGS_BY_PIPE,
  VET_CONTRACT_SPEC,
  VET_CONTRACT_WORDS,
} from "./methodRegistries";
import {
  REVIEW_NDA_SNAPSHOTS,
  SCREEN_CANDIDATE_DECIDING_SNAPSHOT,
  SCREEN_CANDIDATE_FAILED_SNAPSHOT,
  SCREEN_CANDIDATE_SNAPSHOTS,
  VET_CONTRACT_FAILED_RUN,
  VET_CONTRACT_FAILED_SNAPSHOT,
  VET_CONTRACT_JUDGING_SNAPSHOT,
  VET_CONTRACT_SNAPSHOTS,
} from "./recordedRuns";
import { snapshotAt } from "./runRecorder";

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
    // The headline is the method's own activity, in place of "Working on it".
    await waitFor(() =>
      expect(headlineOf(canvasElement)).toMatch(/^Screening the candidate · \d+s$/),
    );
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

const CONTRACT = {
  graphSpec: VET_CONTRACT_SPEC,
  entryPipeRef: "procurement.vet_contract",
} as const;

/** The line a key ends with, whatever it stands beneath. */
function lineAt(canvasElement: HTMLElement, suffix: string): HTMLElement {
  const line = canvasElement.querySelector<HTMLElement>(`li[data-key$="/${suffix}"]`);
  if (!line) throw new Error(`no line at ${suffix}`);
  return line;
}

/** The contract vetted from before it starts to its end: every mark of the style as it comes. */
export const MarksRecordedRun: Story = {
  render: (args) => (
    <SnapshotReplay
      snapshots={VET_CONTRACT_SNAPSHOTS}
      autoplay
      initialSpeed={5}
      theme={args.theme}
      timelineStyle="guided"
      {...CONTRACT}
    />
  ),
};

/**
 * The contract while its terms are judged, a high-stakes step: the headline
 * names the subject and the step, the step carries the flag, each line its
 * task's icon, the decision ahead its outcomes in their tones, and the last
 * line the file to come.
 */
export const HighStakesUnderWay: Story = {
  args: { snapshot: VET_CONTRACT_JUDGING_SNAPSHOT, live: false, ...CONTRACT },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() =>
      expect(headlineOf(canvasElement)).toMatch(
        /^Reviewing your contract · High stakes: Judging the terms against your policy · /,
      ),
    );
    const judging = within(lineAt(canvasElement, "step_2/step_2"));
    await expect(judging.getByRole("img", { name: "high stakes" })).toBeInTheDocument();
    await expect(judging.getByRole("img", { name: "decides" })).toBeInTheDocument();
    await expect(judging.getByRole("img", { name: "Calls an AI model" })).toBeInTheDocument();
    const decision = lineAt(canvasElement, "step_3");
    const chips = decision.querySelectorAll(".simple-verdict-chip");
    expect(Array.from(chips, (chip) => chip.textContent)).toEqual([
      "Sign it",
      "Negotiate",
      "Refuse",
    ]);
    expect(chips[0].classList.contains("simple-tone--positive")).toBe(true);
    // The file to come shows its format, and nothing says it is ready.
    const layout = within(lineAt(canvasElement, "step_4"));
    await expect(layout.getByRole("img", { name: "PDF" })).toBeInTheDocument();
    expect(layout.queryByText("PDF ready")).toBeNull();
    await expect(canvas.getByText("Supplier answer")).toBeInTheDocument();
    // How long the stages took: the two the run went through.
    expect(canvasElement.querySelectorAll(".mthds-guided-progress-times-part")).toHaveLength(2);
    await expect(canvas.getByText("Intake, Done, 5.2s")).toBeInTheDocument();
  },
};

/**
 * The contract vetted: the groups that reached a verdict and took a decision
 * stay open, the PDF is a milestone, and the last line says the result is ready.
 */
export const MarksDone: Story = {
  args: { snapshot: VET_CONTRACT_SNAPSHOTS[VET_CONTRACT_SNAPSHOTS.length - 1], ...CONTRACT },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(headlineOf(canvasElement)).toMatch(/^Done in/));
    await expect(canvas.getByText("Judging the terms against your policy")).toBeInTheDocument();
    await expect(canvas.getByText("→ Negotiate")).toHaveClass(
      "mthds-simple-progress-outcome--caution",
    );
    await expect(canvas.getByText("PDF ready")).toBeInTheDocument();
    expect(lineAt(canvasElement, "step_4")).toHaveClass("mthds-guided-progress-line--milestone");
    const result = canvasElement.querySelector(".mthds-guided-progress-result");
    expect(result?.textContent).toContain("Supplier answer");
    expect(result?.textContent).toContain("Ready");
    expect(canvasElement.querySelectorAll(".mthds-guided-progress-times-part")).toHaveLength(4);
  },
};

/** A dry run of the contract: it mocks what its steps produce, so no file and no result is ready. */
export const DryRunDone: Story = {
  args: {
    snapshot: {
      ...VET_CONTRACT_SNAPSHOTS[VET_CONTRACT_SNAPSHOTS.length - 1],
      mode: "dry",
      pipeline_run_id: "run_V3tC0nD",
    },
    ...CONTRACT,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(headlineOf(canvasElement)).toMatch(/^Done in/));
    const layout = within(lineAt(canvasElement, "step_4"));
    await expect(layout.getByRole("img", { name: "PDF" })).toBeInTheDocument();
    expect(canvas.queryByText("PDF ready")).toBeNull();
    await expect(canvas.getByText("Simulated")).toBeInTheDocument();
  },
};

/** The contract failing at its high-stakes step: the headline says so and the line stands out. */
export const HighStakesFailed: Story = {
  args: { snapshot: VET_CONTRACT_FAILED_SNAPSHOT, ...CONTRACT },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(headlineOf(canvasElement)).toMatch(
        /^Failed at a high-stakes step: Judging the terms against your policy · /,
      ),
    );
    expect(lineAt(canvasElement, "step_2/step_2")).toHaveClass(
      "mthds-guided-progress-line--stakes",
    );
    const result = canvasElement.querySelector<HTMLElement>(".mthds-guided-progress-result");
    expect(result?.dataset.state).toBe("notRun");
    expect(result?.textContent).toContain("Not produced");
  },
};

/** The live region says a high-stakes step starts, and that the run failed at it, each once. */
export const HighStakesAnnouncements: Story = {
  render: (args) => {
    const [frame, setFrame] = React.useState(0);
    const frames = [
      snapshotAt(VET_CONTRACT_FAILED_RUN, "10:20:10.000"),
      snapshotAt(VET_CONTRACT_FAILED_RUN, "10:20:20.000"),
      VET_CONTRACT_FAILED_SNAPSHOT,
    ];
    return (
      <div>
        <button type="button" onClick={() => setFrame((each) => Math.min(each + 1, 2))}>
          Next reading
        </button>
        <RunTimeline {...args} {...CONTRACT} snapshot={frames[frame]} live={false} />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = () =>
      canvasElement.querySelector('.mthds-guided-progress [aria-live="polite"]')?.textContent;
    expect(region()).toBe("");
    await userEvent.click(canvas.getByRole("button", { name: "Next reading" }));
    await waitFor(() =>
      expect(region()).toBe("Now, a high-stakes step: Judging the terms against your policy."),
    );
    await userEvent.click(canvas.getByRole("button", { name: "Next reading" }));
    await waitFor(() =>
      expect(region()).toBe(
        "Failed: Assessing the contract. Failed at a high-stakes step: Judging the terms against your policy · 23.9s.",
      ),
    );
  },
};

/** The contract while its terms are judged, in the light theme. */
export const HighStakesUnderWayLight: Story = {
  args: { snapshot: VET_CONTRACT_JUDGING_SNAPSHOT, live: false, theme: "light", ...CONTRACT },
};

/** The contract while its terms are judged, in a narrow container. */
export const HighStakesUnderWayNarrow: Story = {
  args: { snapshot: VET_CONTRACT_JUDGING_SNAPSHOT, live: false, ...CONTRACT },
  decorators: [
    (Story) => (
      <div style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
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

/**
 * The same contract for someone who may run the method but not read it: the
 * host has no graph spec, only each step's words and its readings by pipe.
 */
const CONTRACT_BY_PIPE = {
  graphSpec: undefined,
  pipeRegistry: VET_CONTRACT_WORDS,
  readingsByPipe: VET_CONTRACT_READINGS_BY_PIPE,
  entryPipeRef: undefined,
} as const;

/** Readings by pipe replayed: a stage joins the arc as the run reaches it, and nothing tells those to come. */
export const ByPipeRecordedRun: Story = {
  render: (args) => (
    <SnapshotReplay
      snapshots={VET_CONTRACT_SNAPSHOTS}
      autoplay
      initialSpeed={5}
      theme={args.theme}
      timelineStyle="guided"
      {...CONTRACT_BY_PIPE}
    />
  ),
};

/**
 * Readings by pipe while the terms are judged: the stages the run has shown,
 * each step's icon, the flag and the headline of the high-stakes step, and no
 * mark of what they cannot tell.
 */
export const ByPipeUnderWay: Story = {
  args: { snapshot: VET_CONTRACT_JUDGING_SNAPSHOT, live: false, ...CONTRACT_BY_PIPE },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() =>
      expect(headlineOf(canvasElement)).toMatch(
        /^Working on it · High stakes: Judging the terms against your policy · /,
      ),
    );
    expect(arcOf(canvasElement)).toEqual(["intake:done", "analysis:running"]);
    const judging = within(lineAt(canvasElement, "step_2/step_2"));
    await expect(judging.getByRole("img", { name: "high stakes" })).toBeInTheDocument();
    await expect(judging.getByRole("img", { name: "decides" })).toBeInTheDocument();
    // The run's own pipe type gives a step with no task its icon.
    expect(
      lineAt(canvasElement, "step_1").querySelector(".mthds-guided-progress-icon svg"),
    ).not.toBeNull();
    // Nothing of the steps to come, of the models, of the files or of the result.
    expect(canvasElement.querySelector('li[data-key$="/step_3"]')).toBeNull();
    expect(canvas.queryByRole("img", { name: "Calls an AI model" })).toBeNull();
    expect(canvasElement.querySelector(".mthds-guided-progress-file")).toBeNull();
    expect(canvasElement.querySelector(".mthds-guided-progress-result")).toBeNull();
  },
};

/** A run whose steps read as one stage, so as no chapter, until the rest of the readings are shown. */
function ChaptersAppearing({ theme }: Pick<RunTimelineProps, "theme">) {
  const [shown, setShown] = React.useState(false);
  const readings = VET_CONTRACT_READINGS_BY_PIPE;
  return (
    <>
      <RunTimeline
        snapshot={VET_CONTRACT_JUDGING_SNAPSHOT}
        live={false}
        theme={theme}
        timelineStyle="guided"
        {...CONTRACT_BY_PIPE}
        readingsByPipe={
          shown ? readings : { "procurement.read_contract": readings["procurement.read_contract"] }
        }
      />
      <span data-testid="show" onMouseEnter={() => setShown(true)}>
        Show the other stages
      </span>
    </>
  );
}

/** A reader's focus stays on a line's toggle when the first chapters move the line. */
export const ByPipeKeepsFocus: Story = {
  render: (args) => <ChaptersAppearing theme={args.theme} />,
  play: async ({ canvasElement }) => {
    const toggleOf = () =>
      lineAt(canvasElement, "step_2").querySelector<HTMLElement>("button[aria-expanded]");
    await waitFor(() => expect(toggleOf()).not.toBeNull());
    expect(within(canvasElement).queryByRole("list", { name: ARC })).toBeNull();
    const before = toggleOf();
    before?.focus();
    await userEvent.hover(within(canvasElement).getByTestId("show"));
    await waitFor(() => expect(arcOf(canvasElement)).toHaveLength(2));
    expect(before?.isConnected).toBe(false);
    expect(document.activeElement).toBe(toggleOf());
  },
};

/** Readings by pipe once the run is done: every stage it went through, in the light theme. */
export const ByPipeDone: Story = {
  args: {
    snapshot: VET_CONTRACT_SNAPSHOTS[VET_CONTRACT_SNAPSHOTS.length - 1],
    theme: "light",
    ...CONTRACT_BY_PIPE,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(headlineOf(canvasElement)).toMatch(/^Done in/));
    expect(arcOf(canvasElement)).toEqual([
      "intake:done",
      "analysis:done",
      "drafting:done",
      "delivery:done",
    ]);
    expect(canvasElement.querySelectorAll(".mthds-guided-progress-times-part")).toHaveLength(4);
    expect(canvas.queryByText("PDF ready")).toBeNull();
  },
};

/** Readings by pipe in words this version does not know: the run is drawn as one with no readings. */
export const ByPipeUnknownWords: Story = {
  args: {
    snapshot: VET_CONTRACT_SNAPSHOTS[VET_CONTRACT_SNAPSHOTS.length - 1],
    ...CONTRACT_BY_PIPE,
    readingsByPipe: {
      "procurement.read_contract": {
        stage: "enrichment",
        task: "dubbing",
        focus: "loud",
        stakes: "low",
      },
      "procurement.assess_contract": null,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(headlineOf(canvasElement)).toMatch(/^Done in/));
    expect(canvas.queryByRole("list", { name: ARC })).toBeNull();
    expect(canvasElement.querySelector(".mthds-guided-progress-icon")).toBeNull();
    await expect(canvas.getByText("Reading the contract")).toBeInTheDocument();
  },
};
