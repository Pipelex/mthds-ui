import type { Meta, StoryObj } from "@storybook/react-vite";
import { GRAPH_THEME } from "@graph/types";
import { GraphViewer } from "../GraphViewer";
import {
  STALL_LABELS_CONTRACTS,
  STALL_LABELS_OUTPUT_FORM,
  STALL_LABELS_STATIC,
  stallLabelsRun,
} from "./stallLabelsRun";
import { expect } from "storybook/test";
import { waitForGraphRender } from "./storyTestUtils";

const meta = {
  title: "Graph/Tolerated failure",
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
