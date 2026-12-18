import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { FOLD_MODE, GRAPH_STYLE, type FoldMode, type GraphStyleId } from "@graph/types";
import { useStepHover } from "@graph/react/stepHover";
import { GraphViewer } from "@graph/react/viewer/GraphViewer";
import type { TimelineStyleId } from "@timeline/styles/timelineStyles";
import { RunTimeline } from "../RunTimeline";
import { REVIEW_FILINGS_SPEC } from "./methodRegistries";
import { WORKED_EXAMPLE_SNAPSHOT } from "./recordedRuns";

interface LinkedProps {
  theme: "dark" | "light";
  graphStyle: GraphStyleId;
  timelineStyle: TimelineStyleId;
  foldMode?: FoldMode;
}

/** A host that shows a method's flowchart beside its run, one `useStepHover` handed to both. */
function Linked({ theme, graphStyle, timelineStyle, foldMode }: LinkedProps) {
  const stepHover = useStepHover();
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
        height: "100vh",
        background: theme === "dark" ? "#0a0a0a" : "#ffffff",
      }}
    >
      <div style={{ position: "relative", minHeight: 0, overflow: "hidden" }}>
        <GraphViewer
          graph={{ graphSpec: REVIEW_FILINGS_SPEC }}
          theme={theme}
          graphStyle={graphStyle}
          config={foldMode && { foldMode }}
          stepHover={stepHover}
        />
      </div>
      <div style={{ overflow: "auto", padding: 16 }}>
        <RunTimeline
          snapshot={WORKED_EXAMPLE_SNAPSHOT}
          live={false}
          theme={theme}
          timelineStyle={timelineStyle}
          graphSpec={REVIEW_FILINGS_SPEC}
          stepHover={stepHover}
        />
      </div>
    </div>
  );
}

/**
 * The method's flowchart beside a run of it, linked: hover a step in either and
 * the other highlights the same step. See docs/run-timeline.md, "Hovering a
 * step in the timeline and in the graph".
 */
const meta: Meta<typeof Linked> = {
  title: "Timeline/RunTimeline/Linked to the graph",
  component: Linked,
  parameters: { layout: "fullscreen" },
  args: { theme: "dark", graphStyle: GRAPH_STYLE.SIMPLE, timelineStyle: "simple" },
};

export default meta;
type Story = StoryObj<typeof Linked>;

const ROOT = "filings.review_filings";

function nodeOf(canvasElement: HTMLElement, site: string): HTMLElement | null {
  return canvasElement.querySelector<HTMLElement>(`.react-flow__node[data-id="${ROOT}/${site}"]`);
}

function lineOf(canvasElement: HTMLElement, site: string): HTMLElement {
  const line = canvasElement.querySelector<HTMLElement>(`[data-step-site="${ROOT}/${site}"]`);
  if (!line) throw new Error(`no line for ${site}`);
  return line;
}

/** The last part of each highlighted node's id, below the method's root. */
function hoveredNodes(canvasElement: HTMLElement): string[] {
  const nodes = canvasElement.querySelectorAll<HTMLElement>(".node-step-hovered");
  return Array.from(nodes, (node) => node.dataset.id?.slice(ROOT.length + 1) ?? "").sort();
}

/** The site of each highlighted line or row, below the method's root. */
function hoveredLines(canvasElement: HTMLElement): string[] {
  const lines = canvasElement.querySelectorAll<HTMLElement>(
    ".mthds-simple-progress-line--step-hovered, .mthds-run-timeline-row--step-hovered",
  );
  return Array.from(lines, (line) => line.dataset.stepSite?.slice(ROOT.length + 1) ?? "").sort();
}

async function drawn(canvasElement: HTMLElement, site: string): Promise<HTMLElement> {
  return waitFor(
    () => {
      const node = nodeOf(canvasElement, site);
      if (!node) throw new Error(`no node for ${site}`);
      return node;
    },
    { timeout: 10000 },
  );
}

/** Hovering a step in either surface highlights it in both, and leaving clears both. */
export const SimpleStyles: Story = {
  play: async ({ canvasElement }) => {
    const first = await drawn(canvasElement, "step_1");

    await userEvent.hover(lineOf(canvasElement, "step_1"));
    await waitFor(() => expect(hoveredNodes(canvasElement)).toEqual(["step_1"]));
    expect(hoveredLines(canvasElement)).toEqual(["step_1"]);
    await userEvent.unhover(lineOf(canvasElement, "step_1"));
    await waitFor(() => expect(hoveredNodes(canvasElement)).toEqual([]));
    expect(hoveredLines(canvasElement)).toEqual([]);

    await userEvent.hover(first);
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual(["step_1"]));
    await userEvent.unhover(first);
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual([]));

    // A step of the batch's branch, which the closed batch's one line stands for.
    const inBatch = await drawn(canvasElement, "step_3/item/step_1");
    await userEvent.hover(inBatch);
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual(["step_3"]));
    expect(hoveredNodes(canvasElement)).toEqual(["step_3/item/step_1"]);
    await userEvent.unhover(inBatch);

    // The batch opened, its branch's step has a line of its own. Last, so the
    // story is left with both surfaces highlighted.
    const toggle = lineOf(canvasElement, "step_3").querySelector("button");
    if (!toggle) throw new Error("the batch has no toggle");
    await userEvent.click(toggle);
    await waitFor(() => lineOf(canvasElement, "step_3/item/step_1"));
    await userEvent.hover(lineOf(canvasElement, "step_3/item/step_1"));
    await waitFor(() => expect(hoveredNodes(canvasElement)).toEqual(["step_3/item/step_1"]));
  },
};

/** The same link between the detailed graph and the timeline's bars, where every item of a batch is a row of one step. */
export const DetailedStyles: Story = {
  args: { graphStyle: GRAPH_STYLE.DETAILED, timelineStyle: "detailed", theme: "light" },
  play: async ({ canvasElement }) => {
    const branch = await drawn(canvasElement, "step_3/item/step_1");
    await userEvent.hover(branch);
    await waitFor(() => expect(hoveredLines(canvasElement).length).toBeGreaterThan(1));
    expect(new Set(hoveredLines(canvasElement))).toEqual(new Set(["step_3/item/step_1"]));
    await userEvent.unhover(branch);
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual([]));

    // The detailed graph draws no decision of its own, so the steps its outcomes run stand for it.
    await userEvent.hover(lineOf(canvasElement, "step_2"));
    await waitFor(() =>
      expect(hoveredNodes(canvasElement)).toEqual([
        "step_2/outcome_detailed/branch_1",
        "step_2/outcome_detailed/branch_2",
        "step_2/outcome_quick",
      ]),
    );
  },
};

/** The guided style's lines are the simple style's, so they are linked the same way. */
export const GuidedTimeline: Story = {
  args: { timelineStyle: "guided" },
  play: async ({ canvasElement }) => {
    const decision = await drawn(canvasElement, "step_2");
    await userEvent.hover(lineOf(canvasElement, "step_2"));
    await waitFor(() => expect(hoveredNodes(canvasElement)).toEqual(["step_2"]));
    await userEvent.unhover(lineOf(canvasElement, "step_2"));
    await waitFor(() => expect(hoveredNodes(canvasElement)).toEqual([]));

    await userEvent.hover(decision);
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual(["step_2"]));
    await userEvent.unhover(decision);
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual([]));

    // A line inside a group of a stage, opened by the reader.
    const toggle = lineOf(canvasElement, "step_3").querySelector("button");
    if (!toggle) throw new Error("the batch has no toggle");
    await userEvent.click(toggle);
    await waitFor(() => lineOf(canvasElement, "step_3/item/step_1"));
    await userEvent.hover(await drawn(canvasElement, "step_3/item/step_1"));
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual(["step_3/item/step_1"]));
  },
};

/** Open a folded group from its own button, that group only: a bare click, with no pointer event around it. */
function openGroup(group: HTMLElement): void {
  within(group)
    .getByRole("button", { name: /steps? inside/ })
    .dispatchEvent(new MouseEvent("click", { bubbles: true, altKey: true }));
}

/** A folded group opened from its own button leaves from under the pointer, and the highlight leaves with it. */
export const GroupOpenedUnderThePointer: Story = {
  args: { foldMode: FOLD_MODE.FOLDED },
  play: async ({ canvasElement }) => {
    const method = await waitFor(
      () => {
        const node = canvasElement.querySelector<HTMLElement>(`[data-id="${ROOT}"]`);
        if (!node) throw new Error("the folded method is not drawn");
        return node;
      },
      { timeout: 10000 },
    );
    openGroup(method);
    openGroup(await drawn(canvasElement, "step_2"));
    const group = await drawn(canvasElement, "step_2/outcome_detailed");
    await userEvent.hover(group);
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual(["step_2"]));

    openGroup(group);
    await drawn(canvasElement, "step_2/outcome_detailed/branch_1");
    await waitFor(() => expect(hoveredLines(canvasElement)).toEqual([]));
    expect(hoveredNodes(canvasElement)).toEqual([]);
  },
};
