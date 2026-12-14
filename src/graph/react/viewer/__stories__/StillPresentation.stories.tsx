import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { GraphViewer } from "../GraphViewer";
import { STILL_PLACEHOLDER_HEIGHT_PX } from "../stillViewport";
import { waitForGraphRender } from "./storyTestUtils";
import { reviewSpec } from "./styleReviewFixtures";

/**
 * The still presentation (`interactive={false}`): a method's flowchart laid in
 * a page like a picture, between two paragraphs, in a column with no height of
 * its own. The container takes the height the drawing needs, shows the page's
 * surface through it, and draws no background, toolbar or detail panel.
 */
const meta: Meta<typeof GraphViewer> = {
  title: "Misc/StillPresentation",
  component: GraphViewer,
  decorators: [
    // The page draws its own surface, a chat host's, so the story shows the
    // drawing over it whatever Storybook's background is.
    (Story, { args }) => {
      const dark = args.theme === "dark";
      return (
        <div
          style={{
            maxWidth: 760,
            padding: 16,
            background: dark ? "#212121" : "#ffffff",
            fontFamily: "sans-serif",
            fontSize: 14,
            color: dark ? "#e5e7eb" : "#111827",
          }}
        >
          <p>The method, at a glance:</p>
          <Story />
          <p>Explore it to switch to the detailed style, zoom and open each step.</p>
        </div>
      );
    },
  ],
  args: {
    interactive: false,
    graphStyle: "simple",
    initialDirection: "LR",
    theme: "light",
  },
};

export default meta;
type Story = StoryObj<typeof GraphViewer>;

/** The zoom `StillFit` set on the flow's viewport, read off its transform. */
function viewportZoom(container: HTMLElement): number {
  const transform =
    container.querySelector<HTMLElement>(".react-flow__viewport")?.style.transform ?? "";
  const match = /scale\(([\d.]+)\)/.exec(transform);
  return match ? Number.parseFloat(match[1]) : Number.NaN;
}

/**
 * Assert the still presentation: its furniture absent, the drawing fitted (the
 * container has left its placeholder height, at a zoom never above 1), and the
 * whole drawing inert, so no button inside a node takes the focus or a click.
 * Returns the container and the zoom for a story's own assertions.
 */
async function expectStill(
  canvasElement: HTMLElement,
): Promise<{ container: HTMLElement; zoom: number }> {
  await waitForGraphRender(canvasElement);
  const container = canvasElement.querySelector<HTMLElement>(".react-flow-container--still");
  if (!container) throw new Error("no still container");
  await expect(canvasElement.querySelector(".react-flow__background")).toBeNull();
  await expect(canvasElement.querySelector(".graph-toolbar-panel")).toBeNull();
  await expect(canvasElement.querySelector(".detail-panel")).toBeNull();
  await waitFor(() => expect(container.style.height).not.toBe(`${STILL_PLACEHOLDER_HEIGHT_PX}px`));
  const zoom = viewportZoom(container);
  await expect(zoom).toBeGreaterThan(0);
  await expect(zoom).toBeLessThanOrEqual(1);
  for (const button of Array.from(container.querySelectorAll<HTMLButtonElement>("button"))) {
    button.focus();
    await expect(document.activeElement).not.toBe(button);
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    await expect(container.contains(hit)).toBe(false);
  }
  await expect(container.inert).toBe(true);
  return { container, zoom };
}

/** Every controller folded, as a host showing a method before anyone explores it. */
export const Folded: Story = {
  args: { graph: { graphSpec: reviewSpec("CV_SCREENING", "static") }, initialFoldMode: "folded" },
  play: async ({ canvasElement }) => {
    const { container } = await expectStill(canvasElement);
    // The folded step's "N steps inside" is drawn, and inert like the rest.
    await expect(container.querySelector(".simple-step-open")).not.toBeNull();
  },
};

/** The simple style's own folds: decisions and their outcomes drawn out. */
export const Unfolded: Story = {
  args: { graph: { graphSpec: reviewSpec("EMAIL_TRIAGE", "static") } },
  play: async ({ canvasElement }) => {
    await expectStill(canvasElement);
  },
};

/** A drawing wider than the column, scaled down to fit it. */
export const ScaledDown: Story = {
  args: { graph: { graphSpec: reviewSpec("CV_SCREENING", "static") } },
  play: async ({ canvasElement }) => {
    const { zoom } = await expectStill(canvasElement);
    await expect(zoom).toBeLessThan(1);
  },
};

/** On a dark page, the page's own surface through the drawing. */
export const Dark: Story = {
  args: {
    graph: { graphSpec: reviewSpec("CV_SCREENING", "static") },
    initialFoldMode: "folded",
    theme: "dark",
  },
  play: async ({ canvasElement }) => {
    await expectStill(canvasElement);
  },
};

/**
 * A long method limited to five items along the flow, as a page's overview
 * shows it: groups folded and neighbouring steps drawn as one, so the drawing
 * is scaled down far less than the method whole.
 */
export const Shortened: Story = {
  args: { graph: { graphSpec: reviewSpec("BUG_REPORT_TRIAGE", "static") }, maxFlowLength: 5 },
  play: async ({ canvasElement }) => {
    const { container, zoom } = await expectStill(canvasElement);
    await expect(zoom).toBeGreaterThan(0.45);
    // The decision is still drawn, and the steps before it are one card.
    await expect(container.querySelectorAll(".react-flow__node-simpleDecision")).toHaveLength(1);
    await expect(container.querySelector('[data-id^="merged-steps:"]')).not.toBeNull();
  },
};

/** The same limit top to bottom, in a phone's width: the same cards, stacked. */
export const ShortenedOnAPhone: Story = {
  args: {
    graph: { graphSpec: reviewSpec("QUARTERLY_REVIEW_DECK", "static") },
    maxFlowLength: 5,
    initialDirection: "TB",
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const { container } = await expectStill(canvasElement);
    await expect(container.querySelector('[data-id^="merged-steps:"]')).not.toBeNull();
  },
};

/**
 * A page that switches one viewer between the canvas and the shortened still
 * picture: what the reader opened on the canvas is open again on the way back.
 */
export const ShortenedAndBack: Story = {
  args: { graph: { graphSpec: reviewSpec("CLAIM_TRIAGE", "static") }, maxFlowLength: 5 },
  render: (args) => {
    const [interactive, setInteractive] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setInteractive((shown) => !shown)}>
          Switch
        </button>
        <div style={interactive ? { position: "relative", height: 500 } : undefined}>
          <GraphViewer {...args} interactive={interactive} />
        </div>
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const folded = () => within(canvasElement).queryAllByRole("button", { name: /steps inside/ });
    const merged = () => canvasElement.querySelector('[data-id^="merged-steps:"]');
    const flip = () =>
      userEvent.click(within(canvasElement).getByRole("button", { name: "Switch" }));
    await waitForGraphRender(canvasElement);
    const before = folded().length;
    await expect(before).toBeGreaterThan(1);
    await userEvent.click(folded()[0]);
    await waitFor(() => expect(folded()).toHaveLength(before - 1));
    await flip();
    await waitFor(() => expect(merged()).not.toBeNull());
    await expectStill(canvasElement);
    await flip();
    await waitFor(() => expect(merged()).toBeNull());
    await waitFor(() => expect(folded()).toHaveLength(before - 1));
  },
};
