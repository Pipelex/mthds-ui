import type { Meta, StoryObj } from "@storybook/react-vite";
import { GRAPH_THEME } from "@graph/types";
import { GraphViewer } from "../GraphViewer";
import {
  STALL_LABELS_CONTRACTS,
  STALL_LABELS_OUTPUT_FORM,
  STALL_LABELS_STATIC,
  stallLabelsRun,
} from "./stallLabelsRun";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import { waitForGraphRender } from "./storyTestUtils";

const meta = {
  title: "Graph/Tolerated failure",
  component: GraphViewer,
  parameters: { layout: "fullscreen" },
  decorators: [
    // The host's part of the theme: the kernel's own `dark` class, above the panel.
    (Story, { args }) => (
      <div
        className={args.theme === "light" ? undefined : "dark"}
        style={{ width: "100%", height: "100vh", position: "relative" }}
      >
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GraphViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

const runArgs = {
  graph: {
    graphSpec: stallLabelsRun(),
    pipeIoContracts: STALL_LABELS_CONTRACTS,
    outputForm: STALL_LABELS_OUTPUT_FORM,
  },
  initialDirection: "LR" as const,
  initialShowControllers: true,
};

export const CompletedRun: Story = {
  args: { ...runArgs, theme: GRAPH_THEME.DARK },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    // The list with a gap reads as one, and both failed steps are ringed inside
    // a run whose main pipe succeeded.
    await expect(canvasElement).toHaveTextContent("Text?[]");
    await expect(canvasElement.querySelectorAll(".pipe-card--failing-pipe")).toHaveLength(2);
    // The sequence that failed because of one of them is not at fault.
    await expect(canvasElement.querySelector(".controller-group-node--failing-pipe")).toBeNull();
    // Nothing on a ringed card says that the run failed, since it went on.
    for (const dot of Array.from(
      canvasElement.querySelectorAll(".pipe-card--failing-pipe .pipe-card-status"),
    )) {
      await expect(dot).toHaveAttribute("title", "Failed here: the failure began in this pipe");
    }
  },
};

/** Click the drawn node `selector` finds and whose text holds `title`, and give the panel it opens. */
async function open(
  canvasElement: HTMLElement,
  title: string,
  selector = ".react-flow__node.selectable",
): Promise<HTMLElement> {
  await waitForGraphRender(canvasElement);
  const node = await waitFor(() => {
    const found = Array.from(canvasElement.querySelectorAll<HTMLElement>(selector)).find((n) =>
      n.textContent?.includes(title),
    );
    if (!found) throw new Error(`no node titled ${title}`);
    return found;
  });
  await userEvent.click(node);
  return waitFor(() => {
    const panel = canvasElement.querySelector<HTMLElement>(".detail-panel-content");
    if (!panel?.textContent) throw new Error("no detail panel");
    return panel;
  });
}

/** The list with a gap: the missing label keeps its position, and says why it is missing. */
export const MissingItem: Story = {
  args: { ...runArgs, theme: GRAPH_THEME.DARK },
  play: async ({ canvasElement }) => {
    const panel = await open(canvasElement, "labels", '[data-id*="stuff_"]');
    await waitFor(() => expect(panel).toHaveTextContent("2 results · 1 missing"));
    await expect(panel).toHaveTextContent(/2\s*Could not be made Pipe 'label_stall' chose/);
  },
};

/**
 * The same list for someone who only runs the method: the host leaves out a
 * reason that names the method's inner parts, and the words stay.
 */
export const MissingItemWithoutItsReason: Story = {
  args: {
    ...runArgs,
    theme: GRAPH_THEME.LIGHT,
    graphStyle: "simple",
    readAbsenceReason: fn((reason: string) => (reason.includes("Pipe '") ? undefined : reason)),
  },
  play: async ({ canvasElement }) => {
    // The step that reads the list shows it among what it uses.
    const panel = await open(canvasElement, "Writes the board");
    for (const fold of Array.from(panel.querySelectorAll<HTMLElement>("summary"))) {
      if (fold.textContent === "Show the value") await userEvent.click(fold);
    }
    await waitFor(() => expect(panel).toHaveTextContent("Could not be made"));
    await expect(panel.querySelector("[data-missing]")).not.toHaveTextContent("Pipe '");
  },
};

/** An outcome that refuses the inputs ends its step, and the run may go on without it. */
export const RefusingOutcome: Story = {
  args: { ...runArgs, theme: GRAPH_THEME.LIGHT, graphStyle: "simple" },
  play: async ({ canvasElement }) => {
    const panel = await open(canvasElement, "Labels a stall");
    await waitFor(() => expect(panel).toHaveTextContent("This step fails"));
  },
};

export const CompletedRunSimple: Story = {
  args: { ...runArgs, theme: GRAPH_THEME.LIGHT, graphStyle: "simple" },
};

export const Method: Story = {
  args: {
    graph: { graphSpec: STALL_LABELS_STATIC },
    initialDirection: "LR" as const,
    initialShowControllers: true,
    theme: GRAPH_THEME.DARK,
  },
};
