import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { GraphViewer } from "../GraphViewer";
import { waitForGraphRender } from "./storyTestUtils";

/**
 * Inputs of one concept read by the same steps, none stating a role, are drawn
 * alike in the simple style (the standard's `role.read-alike`, which reads
 * file inputs alike, and docs/graph-styles.md, "What stays presentation"): a
 * panel review's pictures and pages, both `Image[]` and read by both
 * reviewers, take the same weight rather than one large and one dashed.
 */
const PANEL_REVIEW = buildStaticGraphSpecFromToml(`
domain = "panel"
main_pipe = "review_result"
[pipe.review_result]
type = "PipeSequence"
description = "Have the reader review the result"
inputs = { reader = "Text", pictures = "Image[]", pages = "Image[]" }
output = "Text"
steps = [{ pipe = "look", result = "seen" }, { pipe = "judge", result = "review" }]
[pipe.look]
type = "PipeLLM"
description = "Look at what came in and at the result"
inputs = { reader = "Text", pictures = "Image[]", pages = "Image[]" }
output = "Text"
prompt = "@reader @pictures @pages"
[pipe.judge]
type = "PipeLLM"
description = "Write the reader's review"
inputs = { seen = "Text", pictures = "Image[]", pages = "Image[]" }
output = "Text"
prompt = "@seen @pictures @pages"
`).spec;

const meta: Meta<typeof GraphViewer> = {
  title: "Graph - styles/Simple input weights",
  component: GraphViewer,
  decorators: [
    (Story) => (
      <div style={{ width: "100%", height: "100vh", position: "relative" }}>
        <Story />
      </div>
    ),
  ],
  args: { graph: { graphSpec: PANEL_REVIEW }, graphStyle: "simple" },
};

export default meta;
type Story = StoryObj<typeof GraphViewer>;

/** The weight class an input's shape is drawn with, found by its title. */
function weightOf(canvasElement: HTMLElement, title: string): string | undefined {
  const shape = Array.from(canvasElement.querySelectorAll<HTMLElement>(".simple-terminal")).find(
    (element) => element.querySelector(".simple-terminal-title")?.textContent === title,
  );
  if (!shape) throw new Error(`no input titled ${title}`);
  return Array.from(shape.classList).find((name) =>
    /^simple-terminal--(primary|secondary|background)$/.test(name),
  );
}

export const PanelReviewInputs: Story = {
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const pictures = weightOf(canvasElement, "Pictures");
    await expect(pictures).toBe("simple-terminal--primary");
    await expect(weightOf(canvasElement, "Pages")).toBe(pictures);
  },
};
