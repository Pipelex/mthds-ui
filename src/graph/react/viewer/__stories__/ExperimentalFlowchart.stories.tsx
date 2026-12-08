import type { Meta, StoryObj } from "@storybook/react-vite";
import { waitFor } from "storybook/test";

import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { GRAPH_STYLE } from "@graph/types";
import { GraphViewer } from "../GraphViewer";

// The methods the experimental style is tried on: each written to carry the
// meaning a flowchart could draw (input roles, value intents, record parts,
// choice and outcome tones, activities, document formats), each stressing a
// different pattern. Drawn by the static builder, with no pipelex run.
import claimTriage from "../../../../../data/experimental/claim_triage/bundle.mthds?raw";
import candidateShortlist from "../../../../../data/experimental/candidate_shortlist/bundle.mthds?raw";
import ndaRedline from "../../../../../data/experimental/nda_redline/bundle.mthds?raw";
import quarterlyReviewDeck from "../../../../../data/experimental/quarterly_review_deck/bundle.mthds?raw";
import bugReportTriage from "../../../../../data/experimental/bug_report_triage/bundle.mthds?raw";

const meta: Meta<typeof GraphViewer> = {
  title: "Graph - experimental/Meaningful methods",
  component: GraphViewer,
  decorators: [
    (Story) => (
      <div style={{ width: "100%", height: "100vh", position: "relative" }}>
        <Story />
      </div>
    ),
  ],
  argTypes: {
    initialDirection: { control: { type: "inline-radio" }, options: ["LR", "TB"] },
  },
};

export default meta;
type Story = StoryObj<typeof GraphViewer>;

function graphOf(toml: string) {
  return { graphSpec: buildStaticGraphSpecFromToml(toml).spec };
}

/** The graph has drawn at least one node. */
async function playDrawn({ canvasElement }: { canvasElement: HTMLElement }) {
  await waitFor(
    () => {
      if (!canvasElement.querySelector(".react-flow__node")) throw new Error("no node drawn");
    },
    { timeout: 10000 },
  );
}

const BASE_ARGS = {
  graphStyle: GRAPH_STYLE.EXPERIMENTAL,
  styleMenu: true,
  initialDirection: "TB" as const,
};

/**
 * Photos and a scan in, a three-way decision with tones, a different file out
 * of each branch (Word, PDF, PDF). Patterns: intent icons, the subject's
 * thread, the verdict on the chart, tone-coloured branches, file-type icons.
 */
export const ClaimTriage: Story = {
  args: { ...BASE_ARGS, graph: graphOf(claimTriage) },
  play: playDrawn,
};

/**
 * A batch over every CV is the method's heart, with a rating and a verdict per
 * candidate. Patterns: the batch as the spine to unfold, ratings and counts,
 * evidence, a spreadsheet out.
 */
export const CandidateShortlist: Story = {
  args: { ...BASE_ARGS, graph: graphOf(candidateShortlist) },
  play: playDrawn,
};

/**
 * The core is three steps (find clauses, check each, decide); around it sit
 * reading the playbook, two template steps and two binding steps. Patterns:
 * hiding plumbing, the reference tray, focus on the subject-to-verdict spine.
 */
export const NdaRedline: Story = {
  args: { ...BASE_ARGS, graph: graphOf(ndaRedline) },
  play: playDrawn,
};

/**
 * A workbook in, three analyses side by side, a four-tone verdict, a deck built
 * on last quarter's deck and a spreadsheet appendix out. Patterns: file-type
 * icons in and out, metrics, a parallel whose branches are folded by interest.
 */
export const QuarterlyReviewDeck: Story = {
  args: { ...BASE_ARGS, graph: graphOf(quarterlyReviewDeck) },
  play: playDrawn,
};

/**
 * A screenshot, a question, code and a ticket number in; a decision whose
 * crash branch nests a parallel inside a sequence, while the how-to branch is
 * one step. Patterns: the richest intent icons, unfolding the deep branch
 * that matters and folding the trivial one.
 */
export const BugReportTriage: Story = {
  args: { ...BASE_ARGS, graph: graphOf(bugReportTriage) },
  play: playDrawn,
};
