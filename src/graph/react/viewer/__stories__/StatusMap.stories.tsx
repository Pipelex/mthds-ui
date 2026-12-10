import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { GraphViewer } from "../GraphViewer";
import { DRY_RUN_CATALOG } from "./mockGraphSpec";
import type { PipeStatus } from "@graph/types";

const meta: Meta<typeof GraphViewer> = {
  title: "Misc/StatusMap",
  component: GraphViewer,
  decorators: [
    (Story) => (
      <div style={{ width: "100%", height: "100vh", position: "relative" }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof GraphViewer>;

// ─── Live Status Cycling ────────────────────────────────────────────────────

const PIPE_CODES = ["extract_analyze_report", "extract_pages", "analyze_content", "compose_report"];

const STATUS_SEQUENCE: PipeStatus[] = ["scheduled", "running", "succeeded"];

function StatusCyclingWrapper() {
  const [statusMap, setStatusMap] = React.useState<Record<string, PipeStatus>>({});

  React.useEffect(() => {
    let step = 0;
    const totalSteps = PIPE_CODES.length * STATUS_SEQUENCE.length;

    const interval = setInterval(() => {
      if (step >= totalSteps) {
        clearInterval(interval);
        return;
      }

      const pipeIndex = Math.floor(step / STATUS_SEQUENCE.length);
      const statusIndex = step % STATUS_SEQUENCE.length;

      setStatusMap((prev) => ({
        ...prev,
        [PIPE_CODES[pipeIndex]]: STATUS_SEQUENCE[statusIndex],
      }));

      step++;
    }, 800);

    return () => clearInterval(interval);
  }, []);

  return (
    <GraphViewer
      graph={{ graphSpec: DRY_RUN_CATALOG.DRY_SIMPLE_SEQUENCE.spec }}
      initialDirection="LR"
      initialShowControllers={true}
      statusMap={statusMap}
    />
  );
}

export const LiveStatusCycling: Story = {
  render: () => <StatusCyclingWrapper />,
  play: async ({ canvasElement }) => {
    // Wait for nodes to render
    await waitFor(
      () => {
        const nodes = canvasElement.querySelectorAll(".react-flow__node");
        expect(nodes.length).toBeGreaterThan(0);
      },
      { timeout: 5000 },
    );
  },
};

// ─── Static statusMap ───────────────────────────────────────────────────────

/**
 * The host draws a dry run's graph and overlays a run's statuses: the cards it
 * names show theirs, and the one it leaves out shows none, since a dry run's
 * own statuses are mocks.
 */
export const MixedStatuses: Story = {
  args: {
    graph: { graphSpec: DRY_RUN_CATALOG.DRY_SIMPLE_SEQUENCE.spec },
    initialDirection: "LR",
    initialShowControllers: true,
    statusMap: {
      extract_pages: "succeeded",
      analyze_content: "running",
      compose_report: "scheduled",
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(
      () => {
        const nodes = canvasElement.querySelectorAll(".react-flow__node");
        expect(nodes.length).toBeGreaterThan(0);
      },
      { timeout: 5000 },
    );
    await waitFor(() =>
      expect(canvasElement.querySelectorAll(".pipe-card-status-dot")).toHaveLength(3),
    );
    await expect(canvasElement.querySelectorAll(".pipe-card-status-dot--pulse")).toHaveLength(1);
  },
};

// ─── No statusMap (baseline) ────────────────────────────────────────────────

/** A dry run's graph with no overlay: its statuses are mocks, so no card shows one. */
export const NoStatusMap: Story = {
  args: {
    graph: { graphSpec: DRY_RUN_CATALOG.DRY_SIMPLE_SEQUENCE.spec },
    initialDirection: "LR",
    initialShowControllers: true,
  },
  play: async ({ canvasElement }) => {
    await waitFor(
      () => {
        const nodes = canvasElement.querySelectorAll(".react-flow__node");
        expect(nodes.length).toBeGreaterThan(0);
      },
      { timeout: 5000 },
    );
    await expect(canvasElement.querySelector(".pipe-card")).not.toBeNull();
    await expect(canvasElement.querySelector(".pipe-card-status-dot")).toBeNull();
  },
};
