import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { GraphViewer } from "../GraphViewer";
import { STATIC_CLAIM_TRIAGE } from "./staticGraphSpec";
import { waitForGraphRender } from "./storyTestUtils";

/**
 * Claim triage with its payout step worded long enough to need the wide box,
 * so its three branches are cards of different sizes.
 */
const WIDENED_CLAIM_TRIAGE = (() => {
  const spec = structuredClone(STATIC_CLAIM_TRIAGE);
  const payOut = spec.pipe_registry?.["claim_triage.pay_out"];
  if (!payOut) throw new Error("no pay_out in claim triage");
  payOut.action = "Pay out the agreed settlement to the policyholder's account";
  return spec;
})();

/**
 * Sibling steps start level in the simple style (docs/graph-styles.md,
 * "Legibility"): claim triage's three branches, drawn top to bottom, have
 * cards of different heights, and their tops sit on one line rather than
 * each card being centred on its row.
 */
const meta: Meta<typeof GraphViewer> = {
  title: "Graph - styles/Simple layer alignment",
  component: GraphViewer,
  decorators: [
    (Story) => (
      <div style={{ width: "100%", height: "100vh", position: "relative" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    graph: { graphSpec: WIDENED_CLAIM_TRIAGE },
    graphStyle: "simple",
    initialDirection: "TB",
  },
};

export default meta;
type Story = StoryObj<typeof GraphViewer>;

const BRANCH_STEPS = ["pay_out", "send_adjuster", "decline_claim"];

/** The drawn box of the step a pipe is drawn as. */
function boxOf(canvasElement: HTMLElement, pipeCode: string): DOMRect {
  const id = WIDENED_CLAIM_TRIAGE.nodes.find((node) => node.pipe_code === pipeCode)?.id;
  if (!id) throw new Error(`no node for ${pipeCode}`);
  const element = canvasElement.querySelector<HTMLElement>(
    `.react-flow__node[data-id="${CSS.escape(id)}"]`,
  );
  if (!element) throw new Error(`${pipeCode} is not drawn`);
  return element.getBoundingClientRect();
}

export const ClaimTriageBranches: Story = {
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await waitFor(() => expect(boxOf(canvasElement, BRANCH_STEPS[0]).height).toBeGreaterThan(0));
    const boxes = BRANCH_STEPS.map((code) => boxOf(canvasElement, code));
    // The cards differ in height, which centring would show as uneven tops.
    await expect(new Set(boxes.map((box) => Math.round(box.height))).size).toBeGreaterThan(1);
    for (const box of boxes) await expect(Math.abs(box.top - boxes[0].top)).toBeLessThan(1);
  },
};
