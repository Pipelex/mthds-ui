import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { GraphViewer } from "../GraphViewer";
import { GRAPH_STYLE, GRAPH_THEME } from "@graph/types";
import type { GraphStyleId, PipeStatus } from "@graph/types";
import {
  LIVE_BATCH_WITH_INNER_SEQ,
  LIVE_CV_BATCH_SCREENING,
  LIVE_CV_SCREENING,
  LIVE_EMAIL_TRIAGE,
} from "./liveGraphSpec";
import { DRY_CV_SCREENING } from "./mockGraphSpec";
import { STATIC_CV_SCREENING } from "./staticGraphSpec";
import { withStoredTextMembers } from "./storedTextSpec";
import { waitForGraphRender } from "./storyTestUtils";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import reviewNdaBundle from "@timeline/react/__stories__/methods/review_nda.mthds?raw";
import {
  CONTRACTS_BATCH_WITH_INNER_SEQ,
  CONTRACTS_CV_BATCH_SCREENING,
  CONTRACTS_CV_SCREENING,
  CONTRACTS_EMAIL_TRIAGE,
  INPUT_FORM_BATCH_WITH_INNER_SEQ,
  INPUT_FORM_CV_BATCH_SCREENING,
  INPUT_FORM_CV_SCREENING,
  INPUT_FORM_EMAIL_TRIAGE,
  OUTPUT_FORM_BATCH_WITH_INNER_SEQ,
  OUTPUT_FORM_CV_BATCH_SCREENING,
  OUTPUT_FORM_CV_SCREENING,
  OUTPUT_FORM_EMAIL_TRIAGE,
} from "@form/react/__stories__/contracts/_generated.contracts";

/**
 * The simple style's detail panel: what a click on a step, a decision, a
 * repeated group, an input, the result or an arrow opens, in the words the
 * canvas uses (`docs/graph-styles.md`, "The detail panel").
 *
 * Each story is a real run of one corpus pipeline handed over with its
 * descriptors, so a value is drawn by the form kernel's result view as it is in
 * the detailed style. A static graph and a dry run show the same panel without
 * the values they do not have.
 */
const meta = {
  title: "Graph - styles/Simple detail panel",
  component: GraphViewer,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div style={{ width: "100%", height: "100vh", position: "relative" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GraphViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

const CV_SCREENING = {
  graphSpec: LIVE_CV_SCREENING,
  pipeIoContracts: CONTRACTS_CV_SCREENING,
  inputForm: INPUT_FORM_CV_SCREENING,
  outputForm: OUTPUT_FORM_CV_SCREENING,
};

const base = {
  graphStyle: GRAPH_STYLE.SIMPLE,
  initialDirection: "LR" as const,
  theme: GRAPH_THEME.LIGHT,
};

const ANALYZE_STEP = "Analyze CV to build candidate profile";

/** The canvas node whose own text holds `title`. */
async function nodeTitled(canvasElement: HTMLElement, title: string): Promise<HTMLElement> {
  await waitForGraphRender(canvasElement);
  return waitFor(() => {
    const node = Array.from(canvasElement.querySelectorAll<HTMLElement>(".react-flow__node")).find(
      (n) => n.textContent?.includes(title),
    );
    if (!node) throw new Error(`no node titled ${title}`);
    return node;
  });
}

/** The open detail panel, once it holds the simple style's view. */
async function simplePanel(canvasElement: HTMLElement) {
  const el = await waitFor(() => {
    const found = canvasElement.querySelector<HTMLElement>(".detail-panel-content .simple-detail");
    if (!found) throw new Error("no simple detail panel");
    return found;
  });
  return within(el);
}

/** The panel's title, which names what it is open on. */
async function expectPanelTitle(canvasElement: HTMLElement, title: string) {
  await waitFor(async () => {
    const panel = await simplePanel(canvasElement);
    await expect(panel.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
  });
}

/**
 * A step of a real run: what it uses and produces, each value with where it
 * comes from or goes, the first value it produced open, the prompt folded, and
 * the detailed panel folded at the bottom.
 */
export const AStep: Story = {
  args: { ...base, graph: CV_SCREENING },
  play: async ({ canvasElement }) => {
    await userEvent.click(await nodeTitled(canvasElement, ANALYZE_STEP));
    await expectPanelTitle(canvasElement, ANALYZE_STEP);
    const panel = await simplePanel(canvasElement);
    await expect(panel.getByRole("heading", { name: "Uses" })).toBeInTheDocument();
    await expect(panel.getByRole("heading", { name: "Produces" })).toBeInTheDocument();
    // The value it produced, drawn by the kernel's result view, open; the
    // values it uses stay folded, and a folded value mounts nothing.
    await waitFor(() => expect(panel.getAllByRole("button", { name: "Result" })).toHaveLength(1));
    const usedValue = panel.getByText("Show the value");
    await userEvent.click(usedValue);
    await waitFor(() => expect(panel.getAllByRole("button", { name: "Result" })).toHaveLength(2));

    // The prompt is folded until asked for.
    const prompt = panel.getByText("What the AI is asked");
    const promptFold = prompt.closest("details");
    await expect(promptFold).not.toHaveAttribute("open");
    await userEvent.click(prompt);
    await expect(promptFold).toHaveAttribute("open");

    // The technical fold mounts the detailed panel only when opened.
    const technical = panel.getByText("Technical details").closest("details")!;
    await expect(technical.querySelector(".simple-detail-technical-body")).toBeNull();
    await userEvent.click(panel.getByText("Technical details"));
    await waitFor(() =>
      expect(technical.querySelector(".simple-detail-technical-body")).not.toBeNull(),
    );
  },
};

/** The same step in the dark theme. */
export const AStepDark: Story = {
  args: { ...base, graph: CV_SCREENING, theme: GRAPH_THEME.DARK },
  play: async ({ canvasElement }) => {
    await userEvent.click(await nodeTitled(canvasElement, ANALYZE_STEP));
    await expectPanelTitle(canvasElement, ANALYZE_STEP);
  },
};

/** A link in the panel opens the node it names, as a click on the canvas would. */
export const ALinkOpensTheNodeItNames: Story = {
  args: { ...base, graph: CV_SCREENING },
  play: async ({ canvasElement }) => {
    await userEvent.click(await nodeTitled(canvasElement, ANALYZE_STEP));
    const panel = await simplePanel(canvasElement);
    // The CV it uses came from the step before it.
    const from = await waitFor(() => {
      const button = panel
        .getAllByRole("button")
        .find((b) => b.classList.contains("simple-link--step"));
      if (!button) throw new Error("no link to a step");
      return button;
    });
    const name = from.textContent ?? "";
    await userEvent.click(from);
    await expectPanelTitle(canvasElement, name);
    // The canvas shows the same node selected.
    const node = await nodeTitled(canvasElement, name);
    await waitFor(() => expect(node).toHaveClass("selected"));
  },
};

/** A static graph ran nothing: no run line, no values, the same words otherwise. */
export const AStepInAStaticGraph: Story = {
  args: { ...base, graph: { graphSpec: STATIC_CV_SCREENING } },
  play: async ({ canvasElement }) => {
    await userEvent.click(await nodeTitled(canvasElement, ANALYZE_STEP));
    await expectPanelTitle(canvasElement, ANALYZE_STEP);
    const el = canvasElement.querySelector(".simple-detail")!;
    await expect(el.querySelector(".simple-detail-run")).toBeNull();
    await expect(el.querySelector(".simple-value-fold")).toBeNull();
    await expect(within(el as HTMLElement).getByText("Produces")).toBeInTheDocument();
  },
};

/**
 * A dry run mocked every output, so neither the canvas nor the panel says a
 * step ran, and the panel says its values are made up and shows none.
 */
export const AStepInADryRun: Story = {
  args: { ...base, graph: { graphSpec: DRY_CV_SCREENING } },
  play: async ({ canvasElement }) => {
    await userEvent.click(await nodeTitled(canvasElement, ANALYZE_STEP));
    const panel = await simplePanel(canvasElement);
    await expect(panel.getByText(/This was a test run/)).toBeInTheDocument();
    await expect(canvasElement.querySelector(".simple-value-fold")).toBeNull();
    await expect(canvasElement.querySelector(".simple-detail-run")).toBeNull();
    await expect(canvasElement.querySelector(".simple-status")).toBeNull();
  },
};

/** A decision: what it reads, its outcomes with where each leads, and which one the run took. */
export const ADecision: Story = {
  args: {
    ...base,
    graph: {
      graphSpec: LIVE_EMAIL_TRIAGE,
      pipeIoContracts: CONTRACTS_EMAIL_TRIAGE,
      inputForm: INPUT_FORM_EMAIL_TRIAGE,
      outputForm: OUTPUT_FORM_EMAIL_TRIAGE,
    },
  },
  play: async ({ canvasElement }) => {
    const title = "Route email based on classification";
    await userEvent.click(await nodeTitled(canvasElement, title));
    await expectPanelTitle(canvasElement, title);
    const panel = await simplePanel(canvasElement);
    await expect(panel.getByRole("heading", { name: "Possible outcomes" })).toBeInTheDocument();
    const el = canvasElement.querySelector(".simple-detail")!;
    await expect(el.querySelectorAll(".simple-detail-outcome--taken").length).toBe(1);
  },
};

/**
 * A method written for the person who runs it: each step titled by its
 * `activity`, and a decision whose outcome tables give each outcome a label,
 * a description and a tone. The arrows carry the labels, and the panel shows
 * each outcome in its tone with what taking it means.
 */
export const ADecisionInTheMethodsWords: Story = {
  args: {
    ...base,
    graph: { graphSpec: buildStaticGraphSpecFromToml(reviewNdaBundle).spec },
  },
  play: async ({ canvasElement }) => {
    await nodeTitled(canvasElement, "Reading the NDA");
    const title = "Deciding how closely to check";
    await userEvent.click(await nodeTitled(canvasElement, title));
    await expectPanelTitle(canvasElement, title);
    const panel = await simplePanel(canvasElement);
    await expect(panel.getByText("A lawyer-grade review of every clause")).toBeInTheDocument();
    const el = canvasElement.querySelector(".simple-detail")!;
    await expect(el.querySelector(".simple-detail-outcome-label--caution")?.textContent).toBe(
      "Detailed check",
    );
    await expect(el.querySelector(".simple-detail-outcome-label--positive")?.textContent).toBe(
      "Standard check",
    );
  },
};

/** The same method in the dark theme, where each tone takes its dark value. */
export const ADecisionInTheMethodsWordsDark: Story = {
  ...ADecisionInTheMethodsWords,
  args: { ...ADecisionInTheMethodsWords.args, theme: GRAPH_THEME.DARK },
};

/** A repeated group: what it repeats over and the steps it repeats, each a link. */
export const ARepeatedGroup: Story = {
  args: {
    ...base,
    graph: {
      graphSpec: LIVE_BATCH_WITH_INNER_SEQ,
      pipeIoContracts: CONTRACTS_BATCH_WITH_INNER_SEQ,
      inputForm: INPUT_FORM_BATCH_WITH_INNER_SEQ,
      outputForm: OUTPUT_FORM_BATCH_WITH_INNER_SEQ,
    },
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    // The style folds a batch it finds of little interest: the reader opens it.
    if (!canvasElement.querySelector(".react-flow__node-simpleFrame")) {
      await userEvent.click(
        within(canvasElement).getByRole("button", { name: "Expand all controllers" }),
      );
    }
    const frame = await waitFor(() => {
      const el = canvasElement.querySelector<HTMLElement>(".react-flow__node-simpleFrame");
      if (!el) throw new Error("no frame");
      return el;
    });
    await userEvent.click(frame);
    const panel = await simplePanel(canvasElement);
    await expect(panel.getByRole("heading", { name: "Repeats over" })).toBeInTheDocument();
    await expect(panel.getByRole("heading", { name: "Steps it repeats" })).toBeInTheDocument();
    const first = panel.getAllByRole("listitem")[0]!.querySelector("button")!;
    const name = first.textContent ?? "";
    await userEvent.click(first);
    await expectPanelTitle(canvasElement, name);
  },
};

/** The method's input and its result, each with the steps on the other side. */
export const AnInputAndTheResult: Story = {
  args: { ...base, graph: CV_SCREENING },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const terminals = await waitFor(() => {
      const found = canvasElement.querySelectorAll<HTMLElement>(".react-flow__node-simpleTerminal");
      if (found.length < 2) throw new Error("no terminals");
      return Array.from(found);
    });
    await userEvent.click(terminals[0]!);
    let panel = await simplePanel(canvasElement);
    await expect(panel.getByText("Input")).toBeInTheDocument();
    await expect(panel.getByRole("heading", { name: "Read by" })).toBeInTheDocument();

    await userEvent.click(terminals[terminals.length - 1]!);
    await waitFor(async () => {
      panel = await simplePanel(canvasElement);
      await expect(panel.getByRole("heading", { name: "Made by" })).toBeInTheDocument();
    });
    await expect(
      panel.getByText("Result", { selector: ".simple-detail-kind" }),
    ).toBeInTheDocument();
  },
};

/** The members listed under "What it contains" in the open panel, in order. */
async function containedMembers(canvasElement: HTMLElement): Promise<string[]> {
  return waitFor(() => {
    const list = canvasElement.querySelector(".detail-panel-content .simple-detail-fields");
    if (!list) throw new Error("no members listed");
    return Array.from(list.querySelectorAll("dt")).map((dt) => dt.textContent ?? "");
  });
}

/** The method's terminal of one role, its input or its result. */
async function terminal(canvasElement: HTMLElement, kind: "input" | "output") {
  await waitForGraphRender(canvasElement);
  return waitFor(() => {
    const found = canvasElement.querySelector<HTMLElement>(`.simple-terminal--${kind}`);
    if (!found) throw new Error(`no ${kind} terminal`);
    return found;
  });
}

/**
 * A native text input is described as a text. Since pipelex 0.106 a text's
 * schema carries the members of the form in which it travels as a reference to
 * storage (URL, size, MIME type, preview) beside the text itself; this run's
 * spec carries them, and the panel lists the text alone.
 */
export const ANativeTextInput: Story = {
  args: {
    ...base,
    graph: {
      graphSpec: withStoredTextMembers(LIVE_EMAIL_TRIAGE),
      pipeIoContracts: CONTRACTS_EMAIL_TRIAGE,
      inputForm: INPUT_FORM_EMAIL_TRIAGE,
      outputForm: OUTPUT_FORM_EMAIL_TRIAGE,
    },
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(await terminal(canvasElement, "input"));
    const panel = await simplePanel(canvasElement);
    await expect(panel.getByRole("heading", { name: "What it contains" })).toBeInTheDocument();
    await expect(await containedMembers(canvasElement)).toEqual(["Text"]);
  },
};

/**
 * For contrast, a result whose concept is the method's own structure lists
 * every field the method declares.
 */
export const AMethodStructureResult: Story = {
  args: {
    ...base,
    graph: {
      graphSpec: LIVE_CV_BATCH_SCREENING,
      pipeIoContracts: CONTRACTS_CV_BATCH_SCREENING,
      inputForm: INPUT_FORM_CV_BATCH_SCREENING,
      outputForm: OUTPUT_FORM_CV_BATCH_SCREENING,
    },
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(await terminal(canvasElement, "output"));
    const members = await containedMembers(canvasElement);
    await expect(members).toEqual(
      expect.arrayContaining(["Match score", "Strengths", "Gaps", "Overall assessment"]),
    );
  },
};

/** An arrow opens the values it carries; a second click closes it, as a node's does. */
export const AnArrow: Story = {
  args: { ...base, graph: CV_SCREENING },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const edge = await waitFor(() => {
      const el = canvasElement.querySelector<SVGGElement>(".react-flow__edge-simpleFlow");
      if (!el) throw new Error("no arrow");
      return el;
    });
    const hit = edge.querySelector(".react-flow__edge-interaction") ?? edge;
    await userEvent.click(hit);
    const panel = await simplePanel(canvasElement);
    await expect(panel.getByText("Passed along")).toBeInTheDocument();
    await expect(panel.getByRole("heading", { name: "What it carries" })).toBeInTheDocument();
    await waitFor(() => expect(edge).toHaveClass("selected"));

    await userEvent.click(hit);
    await waitFor(() => expect(canvasElement.querySelector(".simple-detail")).toBeNull());
    await waitFor(() => expect(edge).not.toHaveClass("selected"));

    // Escape closes the panel as its close button does, and takes the highlight with it.
    await userEvent.click(hit);
    await waitFor(() => expect(edge).toHaveClass("selected"));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(canvasElement.querySelector(".simple-detail")).toBeNull());
    await waitFor(() => expect(edge).not.toHaveClass("selected"));
  },
};

/**
 * A viewer with two buttons standing in for what a host does to it while an
 * arrow is open: switch to the detailed style, or send a run's status update.
 */
function ArrowHost(props: React.ComponentProps<typeof GraphViewer>) {
  const [style, setStyle] = React.useState<GraphStyleId | undefined>(props.graphStyle);
  const [statusMap, setStatusMap] = React.useState<Record<string, PipeStatus>>();
  const pipeCode = LIVE_CV_SCREENING.nodes.find((n) => n.kind === "operator")?.pipe_code ?? "";
  return (
    <>
      <div
        style={{ position: "absolute", left: 8, bottom: 8, zIndex: 10, display: "flex", gap: 8 }}
      >
        <button type="button" onClick={() => setStatusMap({ [pipeCode]: "running" })}>
          Send a status update
        </button>
        <button type="button" onClick={() => setStyle(GRAPH_STYLE.DETAILED)}>
          Switch to the detailed style
        </button>
      </div>
      <GraphViewer {...props} graphStyle={style} statusMap={statusMap} />
    </>
  );
}

/**
 * An open arrow keeps its highlight through a run's status update, and a switch
 * to a style that draws no value arrows closes its panel rather than leaving it
 * open on nothing.
 */
export const AnArrowThroughAStatusUpdateAndAStyleSwitch: Story = {
  args: { ...base, graph: CV_SCREENING },
  render: (args) => <ArrowHost {...args} />,
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    const edge = await waitFor(() => {
      const el = canvasElement.querySelector<SVGGElement>(".react-flow__edge-simpleFlow");
      if (!el) throw new Error("no arrow");
      return el;
    });
    await userEvent.click(edge.querySelector(".react-flow__edge-interaction") ?? edge);
    await simplePanel(canvasElement);
    await waitFor(() => expect(edge).toHaveClass("selected"));

    await userEvent.click(canvas.getByRole("button", { name: "Send a status update" }));
    // Give the rebuilt edges the time to land, then check the arrow is still lit.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await expect(
      canvasElement.querySelector(".react-flow__edge-simpleFlow.selected"),
    ).toBeInTheDocument();
    await expect(canvasElement.querySelector(".simple-detail")).toBeInTheDocument();

    await userEvent.click(canvas.getByRole("button", { name: "Switch to the detailed style" }));
    await waitFor(() =>
      expect(canvasElement.querySelector(".detail-panel")).toHaveClass("detail-panel--closed"),
    );
  },
};

/** The detailed style draws values as nodes, so a click on one of its arrows opens nothing. */
export const DetailedStyleArrowsOpenNothing: Story = {
  args: { ...base, graphStyle: GRAPH_STYLE.DETAILED, graph: CV_SCREENING },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const edge = await waitFor(() => {
      const el = canvasElement.querySelector<SVGGElement>(".react-flow__edge");
      if (!el) throw new Error("no edge");
      return el;
    });
    await userEvent.click(edge.querySelector(".react-flow__edge-interaction") ?? edge);
    // Give a panel the time it would take to open, then check none did.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await expect(canvasElement.querySelector(".detail-panel")).toHaveClass("detail-panel--closed");
  },
};
