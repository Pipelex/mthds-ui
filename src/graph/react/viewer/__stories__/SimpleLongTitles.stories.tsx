import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { GraphViewer } from "../GraphViewer";
import { waitForGraphRender } from "./storyTestUtils";

/**
 * Long descriptions in the simple style (docs/graph-styles.md, "What the
 * simple style draws"): a step's title stops at its first clause and at twelve
 * words, two branches sharing one description are told apart by their
 * outcomes, and a support dot's label takes a second line rather than being
 * cut. The method has a panel review's shape.
 */
const PANEL_REVIEW = buildStaticGraphSpecFromToml(`
domain = "panel"
main_pipe = "review_result"
[concept.ReaderReview]
description = "What one reader says"
[concept.ReaderReview.structure]
struck = { type = "text", description = "What struck the reader", required = true }
[concept.PanelReview]
description = "A reader's review"
[concept.PanelReview.structure]
review = { type = "concept", concept_ref = "ReaderReview", description = "The review", required = true }
[pipe.review_result]
type = "PipeSequence"
description = "Have the reader review the result"
inputs = { reader_model = "Text", pages = "Image[]" }
output = "PanelReview"
steps = [{ pipe = "write_review", result = "review" }, { pipe = "assemble_review", result = "panel_review" }]
[pipe.write_review]
type = "PipeCondition"
description = "Route the reader to the pipe that runs on its model, which the CLI names as reader_model; a model no pipe runs on fails the run"
inputs = { reader_model = "Text", pages = "Image[]" }
output = "ReaderReview"
expression = "reader_model.text"
default_outcome = "fail"
[pipe.write_review.outcomes]
"claude-5.5-opus" = "write_review_on_claude"
"gemini-3.5-flash" = "write_review_on_gemini"
[pipe.write_review_on_claude]
type = "PipeLLM"
description = "The reader looks at what came in, its pictures among it, and at the result as the app shows it, and writes what struck it, what fell flat, its blunders, its level and what would make it better"
inputs = { pages = "Image[]" }
output = "ReaderReview"
prompt = "@pages"
[pipe.write_review_on_gemini]
type = "PipeLLM"
description = "The reader looks at what came in, its pictures among it, and at the result as the app shows it, and writes what struck it, what fell flat, its blunders, its level and what would make it better"
inputs = { pages = "Image[]" }
output = "ReaderReview"
prompt = "@pages"
[pipe.assemble_review]
type = "PipeCompose"
description = "Put the reader's review in the panel's output"
inputs = { review = "ReaderReview" }
output = "PanelReview"
[pipe.assemble_review.construct]
review = { from = "review" }
`).spec;

const meta: Meta<typeof GraphViewer> = {
  title: "Graph - styles/Simple long titles",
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

/** Whether an element's text overflows the lines it is drawn in, so the browser cuts it. */
function isCut(element: HTMLElement): boolean {
  return element.scrollHeight > element.clientHeight + 1;
}

function texts(canvasElement: HTMLElement, selector: string): HTMLElement[] {
  return Array.from(canvasElement.querySelectorAll<HTMLElement>(selector));
}

export const PanelReview: Story = {
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const [decision] = texts(canvasElement, ".simple-decision-text");
    await expect(decision.textContent).toBe("Route the reader to the pipe that runs on its model");
    await expect(isCut(decision)).toBe(false);

    const steps = texts(canvasElement, ".simple-step-title");
    const branches = steps.map((title) => title.textContent ?? "").sort();
    await expect(branches).toEqual([
      "The reader looks at what came in, its pictures among it (Claude 5.5 opus)",
      "The reader looks at what came in, its pictures among it (Gemini 3.5 flash)",
    ]);
    for (const title of steps) await expect(isCut(title)).toBe(false);

    const [dot] = texts(canvasElement, ".simple-dot-label");
    await expect(dot.textContent).toBe("Put the reader's review in the panel's output");
    await expect(isCut(dot)).toBe(false);
    await expect(dot.scrollWidth).toBeLessThanOrEqual(dot.clientWidth + 1);
  },
};
