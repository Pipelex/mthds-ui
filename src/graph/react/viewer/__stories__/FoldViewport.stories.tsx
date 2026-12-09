import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { GraphViewer } from "../GraphViewer";
import {
  STATIC_CLAIM_TRIAGE,
  STATIC_CV_BATCH_SCREENING,
  STATIC_CV_SCREENING,
  STATIC_WIDE_PARALLEL,
} from "./staticGraphSpec";
import { waitForGraphRender } from "./storyTestUtils";

/**
 * What a fold does to the view (docs/graph-styles.md, "What a fold does to the
 * view"): folding or opening one group keeps the zoom and the group's place,
 * the steps glide, and "Back to the suggested folds" returns to the folds the
 * drawing opened with, in the detailed and the simple style alike.
 */
const meta: Meta<typeof GraphViewer> = {
  title: "Misc/FoldViewport",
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

/** The flow's viewport transform, as ReactFlow writes it. */
function viewportTransform(canvasElement: HTMLElement): string {
  return canvasElement.querySelector<HTMLElement>(".react-flow__viewport")?.style.transform ?? "";
}

/** The zoom read off the viewport's transform. */
function viewportZoom(canvasElement: HTMLElement): number {
  const match = /scale\(([\d.]+)\)/.exec(viewportTransform(canvasElement));
  return match ? Number.parseFloat(match[1]) : Number.NaN;
}

/**
 * Wait until the view has stopped moving: the same transform on consecutive
 * reads, well after the fit or the pan that follows a layout has played.
 */
async function waitForSettledView(canvasElement: HTMLElement): Promise<void> {
  let previous = "";
  let stableReads = 0;
  await waitFor(
    () => {
      const current = viewportTransform(canvasElement);
      stableReads = current !== "" && current === previous ? stableReads + 1 : 0;
      previous = current;
      if (stableReads < 3) throw new Error("the view is still moving");
    },
    { timeout: 8000, interval: 150 },
  );
}

/**
 * The middle of a node's top edge on screen, where a group grows from in a
 * top-to-bottom chart: the point a fold keeps in place.
 */
function topMiddleOf(canvasElement: HTMLElement, id: string): { x: number; y: number } {
  const node = canvasElement.querySelector<HTMLElement>(
    `.react-flow__node[data-id="${CSS.escape(id)}"]`,
  );
  if (!node) throw new Error(`no node ${id}`);
  const box = node.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top };
}

/** Where a node's top middle sat in one painted frame, and how wide it was drawn. */
interface AnchorFrame {
  x: number;
  y: number;
  width: number;
}

/**
 * Click `button` and read `id`'s top middle in every frame painted over the
 * next `ms` milliseconds: after the frame's own callbacks have run (ReactFlow's
 * view move among them), so each read is what the frame painted.
 */
function clickAndTrack(
  canvasElement: HTMLElement,
  button: HTMLElement,
  id: string,
  ms: number,
): Promise<AnchorFrame[]> {
  const read = (): AnchorFrame | null => {
    const node = canvasElement.querySelector<HTMLElement>(
      `.react-flow__node[data-id="${CSS.escape(id)}"]`,
    );
    if (!node) return null;
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top, width: box.width };
  };
  return new Promise((resolve) => {
    const frames: AnchorFrame[] = [];
    const start = performance.now();
    button.click();
    const tick = () =>
      setTimeout(() => {
        const frame = read();
        if (frame) frames.push(frame);
        if (performance.now() - start < ms) requestAnimationFrame(tick);
        else resolve(frames);
      }, 0);
    requestAnimationFrame(tick);
  });
}

/** Whether this browser asks for less motion, in which case a fold jumps. */
function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const DetailedFoldKeepsZoomAndPlace: Story = {
  args: {
    graph: { graphSpec: STATIC_CV_SCREENING },
    graphStyle: "detailed",
    initialDirection: "TB",
    initialShowControllers: true,
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await waitForSettledView(canvasElement);
    const zoom = viewportZoom(canvasElement);
    await expect(zoom).toBeGreaterThan(0);
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText(/Back to the suggested folds/)).toBeDisabled();

    // Fold the innermost group the drawing shows: the zoom stays.
    const groups = Array.from(
      canvasElement.querySelectorAll<HTMLElement>(".controller-group-node"),
    );
    const inner = groups[groups.length - 1];
    const groupId = inner.closest<HTMLElement>(".react-flow__node")?.dataset.id;
    if (!groupId) throw new Error("no id on the group");
    const anchor = topMiddleOf(canvasElement, groupId);
    const foldButton = inner.querySelector<HTMLElement>(".controller-group-fold");
    if (!foldButton) throw new Error("no fold button on the group");
    const foldedBefore = canvasElement.querySelectorAll(".pipe-card--controller").length;
    // Read the group's top middle in every frame of the glide: it holds still
    // while the group shrinks into its card, not only once the view settles.
    const frames = await clickAndTrack(canvasElement, foldButton, groupId, 900);
    for (const frame of frames) {
      await expect(Math.abs(frame.x - anchor.x)).toBeLessThan(2);
      await expect(Math.abs(frame.y - anchor.y)).toBeLessThan(2);
    }
    if (!reducedMotion()) {
      // Some frame caught the group mid-glide, between its two widths.
      const first = frames[0].width;
      const last = frames[frames.length - 1].width;
      await expect(
        frames.some(
          (frame) =>
            frame.width < Math.max(first, last) - 1 && frame.width > Math.min(first, last) + 1,
        ),
      ).toBe(true);
    }
    await waitFor(
      () =>
        expect(canvasElement.querySelectorAll(".pipe-card--controller").length).toBeGreaterThan(
          foldedBefore,
        ),
      { timeout: 5000 },
    );
    await waitForSettledView(canvasElement);
    await expect(viewportZoom(canvasElement)).toBeCloseTo(zoom, 6);
    // The folded card keeps the group's place: its top middle has not moved.
    const folded = topMiddleOf(canvasElement, groupId);
    await expect(Math.abs(folded.x - anchor.x)).toBeLessThan(2);
    await expect(Math.abs(folded.y - anchor.y)).toBeLessThan(2);
    await expect(canvas.getByLabelText("Back to the suggested folds")).not.toBeDisabled();

    // Open it again: the zoom still stays, and the steps that reappear are
    // marked as entering, which fades them in unless the reader asks for less
    // motion.
    const expandButton = canvasElement.querySelector<HTMLElement>(".pipe-card-expand");
    if (!expandButton) throw new Error("no expand button on the folded group");
    await userEvent.click(expandButton);
    await waitFor(
      () =>
        expect(canvasElement.querySelectorAll(".pipe-card--controller").length).toBe(foldedBefore),
      { timeout: 5000 },
    );
    await waitForSettledView(canvasElement);
    await expect(viewportZoom(canvasElement)).toBeCloseTo(zoom, 6);
    const reopened = topMiddleOf(canvasElement, groupId);
    await expect(Math.abs(reopened.x - anchor.x)).toBeLessThan(2);
    await expect(Math.abs(reopened.y - anchor.y)).toBeLessThan(2);
    if (!reducedMotion()) {
      await expect(
        canvasElement.querySelectorAll(".react-flow__node.graph-node--entering").length,
      ).toBeGreaterThan(0);
    }
    // The class that drives the glide is dropped once it has played.
    await waitFor(
      () =>
        expect(canvasElement.querySelector(".react-flow-container.graph-fold-motion")).toBeNull(),
      { timeout: 3000 },
    );
  },
};

export const SimpleFoldKeepsZoom: Story = {
  args: {
    graph: { graphSpec: STATIC_CV_BATCH_SCREENING },
    graphStyle: "simple",
    initialDirection: "LR",
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await waitForSettledView(canvasElement);
    const zoom = viewportZoom(canvasElement);
    await expect(zoom).toBeGreaterThan(0);
    const canvas = within(canvasElement);
    const reset = () => canvas.getByLabelText(/Back to the suggested folds/);
    const frames = () => canvasElement.querySelectorAll(".simple-frame").length;
    // The style folds a sub-method it leaves closed (the job offer's
    // preparation here), so count the folded steps rather than expect none.
    const opens = () => canvasElement.querySelectorAll(".simple-step-open").length;
    const suggestedOpens = opens();
    const foldFrame = async () => {
      const fold = canvasElement.querySelector<HTMLElement>(".simple-frame-fold");
      if (!fold) throw new Error('no "for each" frame to fold');
      await userEvent.click(fold);
      await waitFor(() => expect(opens()).toBe(suggestedOpens + 1), { timeout: 5000 });
      await waitForSettledView(canvasElement);
    };
    await expect(frames()).toBeGreaterThan(0);
    await expect(reset()).toBeDisabled();

    // Fold the "for each" frame into one step: the zoom stays.
    const foldedBefore = new Set(
      Array.from(canvasElement.querySelectorAll(".simple-step-open")).map(
        (button) => button.closest<HTMLElement>(".react-flow__node")?.dataset.id,
      ),
    );
    await foldFrame();
    await expect(viewportZoom(canvasElement)).toBeCloseTo(zoom, 6);
    await expect(reset()).not.toBeDisabled();

    // Open it again from its "steps inside" button: the zoom still stays.
    const open = Array.from(canvasElement.querySelectorAll<HTMLElement>(".simple-step-open")).find(
      (button) => !foldedBefore.has(button.closest<HTMLElement>(".react-flow__node")?.dataset.id),
    );
    if (!open) throw new Error("no folded step to open");
    await userEvent.click(open);
    await waitFor(() => expect(opens()).toBe(suggestedOpens), { timeout: 5000 });
    await waitForSettledView(canvasElement);
    await expect(viewportZoom(canvasElement)).toBeCloseTo(zoom, 6);
    await expect(reset()).toBeDisabled();

    // Fold it once more, then go back to the suggested folds: the frame
    // returns and the button says the folds are already the suggested ones.
    await foldFrame();
    await userEvent.click(reset());
    await waitFor(() => expect(opens()).toBe(suggestedOpens), { timeout: 5000 });
    await expect(frames()).toBeGreaterThan(0);
    await expect(reset()).toBeDisabled();
  },
};

/** Expect every node of the drawing to lie inside the canvas, as a fit leaves it. */
async function expectWholeChartInView(canvasElement: HTMLElement): Promise<void> {
  const flow = canvasElement.querySelector<HTMLElement>(".react-flow");
  if (!flow) throw new Error("no canvas");
  const bounds = flow.getBoundingClientRect();
  const nodes = Array.from(canvasElement.querySelectorAll<HTMLElement>(".react-flow__node"));
  await expect(nodes.length).toBeGreaterThan(0);
  for (const node of nodes) {
    const box = node.getBoundingClientRect();
    await expect(box.left).toBeGreaterThanOrEqual(bounds.left - 1);
    await expect(box.right).toBeLessThanOrEqual(bounds.right + 1);
    await expect(box.top).toBeGreaterThanOrEqual(bounds.top - 1);
    await expect(box.bottom).toBeLessThanOrEqual(bounds.bottom + 1);
  }
}

export const FoldAllReframesWholeChart: Story = {
  args: {
    graph: { graphSpec: STATIC_WIDE_PARALLEL },
    graphStyle: "detailed",
    initialDirection: "TB",
    initialShowControllers: true,
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await waitForSettledView(canvasElement);
    const canvas = within(canvasElement);

    // Fold all shrinks the chart to one card, framed whole.
    await userEvent.click(canvas.getByLabelText("Fold all controllers"));
    await waitFor(
      () => expect(canvasElement.querySelectorAll(".controller-group-node").length).toBe(0),
      { timeout: 5000 },
    );
    await waitForSettledView(canvasElement);
    await expectWholeChartInView(canvasElement);

    // Expand all grows it back, and the fit frames the grown chart, not the
    // sizes the glide had reached when it was measured.
    await userEvent.click(canvas.getByLabelText(/Expand all controllers/));
    await waitFor(
      () =>
        expect(canvasElement.querySelectorAll(".controller-group-node").length).toBeGreaterThan(0),
      { timeout: 5000 },
    );
    await waitForSettledView(canvasElement);
    await expectWholeChartInView(canvasElement);
  },
};

/**
 * Every node of the drawing lies below the toolbar, which covers the top of
 * the canvas: the fit left room for it (`fitPadding.ts`).
 */
async function expectDrawingClearOfToolbar(
  canvasElement: HTMLElement,
  after: string,
): Promise<void> {
  const toolbar = canvasElement.querySelector<HTMLElement>(".graph-toolbar-panel");
  if (!toolbar) throw new Error("no toolbar");
  const toolbarBottom = toolbar.getBoundingClientRect().bottom;
  const nodes = Array.from(canvasElement.querySelectorAll<HTMLElement>(".react-flow__node"));
  await expect(nodes.length).toBeGreaterThan(0);
  for (const node of nodes) {
    await expect(
      node.getBoundingClientRect().top,
      `${node.dataset.id} after ${after}`,
    ).toBeGreaterThanOrEqual(toolbarBottom);
  }
  await expectWholeChartInView(canvasElement);
}

/** Where the view and every drawn node stand on screen, as one string. */
function drawingSignature(canvasElement: HTMLElement): string {
  const nodes = Array.from(canvasElement.querySelectorAll<HTMLElement>(".react-flow__node"));
  return [
    viewportTransform(canvasElement),
    ...nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return `${node.dataset.id}:${Math.round(box.left)},${Math.round(box.top)}`;
    }),
  ].join("|");
}

/**
 * Click a toolbar button and wait until the drawing it changes has landed:
 * first a change (the layout runs before anything moves, and the view stays
 * still meanwhile), then the view and every node still on several reads, the
 * glide included.
 */
async function clickAndSettle(canvasElement: HTMLElement, button: HTMLElement): Promise<void> {
  const before = drawingSignature(canvasElement);
  await userEvent.click(button);
  await waitFor(
    () => {
      if (drawingSignature(canvasElement) === before) throw new Error("nothing moved yet");
    },
    { timeout: 8000, interval: 100 },
  );
  let previous = "";
  let stableReads = 0;
  await waitFor(
    () => {
      const current = drawingSignature(canvasElement);
      stableReads = current === previous ? stableReads + 1 : 0;
      previous = current;
      if (stableReads < 4) throw new Error("the drawing is still moving");
    },
    { timeout: 10000, interval: 150 },
  );
}

/**
 * A short canvas, as an inline explorer draws one about 300 pixels tall: the
 * first fit, fold-all, expand-all and "Back to the suggested folds" each fit
 * the drawing below the toolbar, so no step and no stage band's label sits
 * under its buttons.
 */
export const ToolbarClearsDrawingInShortCanvas: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: "100%", height: 300, position: "relative" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    graph: { graphSpec: STATIC_CLAIM_TRIAGE },
    graphStyle: "simple",
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await waitForSettledView(canvasElement);
    await expectDrawingClearOfToolbar(canvasElement, "the first fit");
    const canvas = within(canvasElement);

    for (const label of [
      "Fold all controllers",
      /^Expand all controllers/,
      /^Back to the suggested folds/,
    ]) {
      const button = canvas.getByLabelText(label);
      if ((button as HTMLButtonElement).disabled) continue;
      await clickAndSettle(canvasElement, button);
      await expectDrawingClearOfToolbar(canvasElement, String(label));
    }
  },
};
