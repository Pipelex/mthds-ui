import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { GRAPH_STYLE, type GraphSpec } from "@graph/types";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { GraphViewer } from "../GraphViewer";
import {
  STATIC_BUG_REPORT_TRIAGE,
  STATIC_CANDIDATE_SHORTLIST,
  STATIC_CLAIM_TRIAGE,
  STATIC_CV_SCREENING,
  STATIC_DEEP_NESTING,
  STATIC_NDA_REDLINE,
  STATIC_QUARTERLY_REVIEW_DECK,
  STATIC_WIDE_PARALLEL,
} from "./staticGraphSpec";
import { guessedStaticSpec, MEANING_METHOD_BUNDLES } from "./styleReviewFixtures";

// The methods the simple style's meaning marks were designed on
// (pipeline_36 to pipeline_40): each written to carry the meaning a flowchart
// draws (input roles, value intents, record parts, units, choice and outcome
// tones, activities, document formats), each stressing a different pattern.
// Drawn by the static builder, with no pipelex run.

const meta: Meta<typeof GraphViewer> = {
  title: "Graph - simple style/Meaningful methods",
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

function graphOf(spec: GraphSpec) {
  return { graphSpec: spec };
}

/** The same method with every meaning fact removed: what the standard's rules give on their own. */
function guessedGraphOf(name: keyof typeof MEANING_METHOD_BUNDLES) {
  return { graphSpec: guessedStaticSpec(MEANING_METHOD_BUNDLES[name]) };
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
  graphStyle: GRAPH_STYLE.SIMPLE,
  styleMenu: true,
  initialDirection: "TB" as const,
};

/**
 * Photos and a scan in, a three-way decision with tones, a different file out
 * of each branch (Word, PDF, PDF). Patterns: intent icons, the subject's
 * thread, the verdict on the chart, tone-coloured branches, file-type icons.
 */
export const ClaimTriage: Story = {
  args: { ...BASE_ARGS, graph: graphOf(STATIC_CLAIM_TRIAGE) },
  play: playDrawn,
};

/**
 * A batch over every CV is the method's heart, with a rating and a verdict per
 * candidate. Patterns: the batch as the spine to unfold, ratings and counts,
 * evidence, a spreadsheet out.
 */
export const CandidateShortlist: Story = {
  args: { ...BASE_ARGS, graph: graphOf(STATIC_CANDIDATE_SHORTLIST) },
  play: playDrawn,
};

/**
 * The core is three steps (find clauses, check each, decide); around it sit
 * reading the playbook, two template steps and two binding steps. Patterns:
 * hiding plumbing, the reference tray, focus on the subject-to-verdict spine.
 */
export const NdaRedline: Story = {
  args: { ...BASE_ARGS, graph: graphOf(STATIC_NDA_REDLINE) },
  play: playDrawn,
};

/**
 * A workbook in, three analyses side by side, a four-tone verdict, a deck built
 * on last quarter's deck and a spreadsheet appendix out. Patterns: file-type
 * icons in and out, metrics, a parallel whose branches are folded by interest.
 */
export const QuarterlyReviewDeck: Story = {
  args: { ...BASE_ARGS, graph: graphOf(STATIC_QUARTERLY_REVIEW_DECK) },
  play: playDrawn,
};

/**
 * A screenshot, a question, code and a ticket number in; a decision whose
 * crash branch nests a parallel inside a sequence, while the how-to branch is
 * one step. Patterns: the richest intent icons, unfolding the deep branch
 * that matters and folding the trivial one.
 */
export const BugReportTriage: Story = {
  args: { ...BASE_ARGS, graph: graphOf(STATIC_BUG_REPORT_TRIAGE) },
  play: playDrawn,
};

// ─── The same methods, guessed: every meaning fact removed ──────────────────

export const ClaimTriageGuessed: Story = {
  args: { ...BASE_ARGS, graph: guessedGraphOf("CLAIM_TRIAGE") },
  play: playDrawn,
};

export const CandidateShortlistGuessed: Story = {
  args: { ...BASE_ARGS, graph: guessedGraphOf("CANDIDATE_SHORTLIST") },
  play: playDrawn,
};

export const NdaRedlineGuessed: Story = {
  args: { ...BASE_ARGS, graph: guessedGraphOf("NDA_REDLINE") },
  play: playDrawn,
};

export const QuarterlyReviewDeckGuessed: Story = {
  args: { ...BASE_ARGS, graph: guessedGraphOf("QUARTERLY_REVIEW_DECK") },
  play: playDrawn,
};

export const BugReportTriageGuessed: Story = {
  args: { ...BASE_ARGS, graph: guessedGraphOf("BUG_REPORT_TRIAGE") },
  play: playDrawn,
};

// ─── Existing fixtures that state no meaning: what the guesses alone give ───

export const FixtureCvScreening: Story = {
  args: { ...BASE_ARGS, graph: { graphSpec: STATIC_CV_SCREENING } },
  play: playDrawn,
};

export const FixtureDeepNesting: Story = {
  args: { ...BASE_ARGS, graph: { graphSpec: STATIC_DEEP_NESTING } },
  play: playDrawn,
};

export const FixtureWideParallel: Story = {
  args: { ...BASE_ARGS, graph: { graphSpec: STATIC_WIDE_PARALLEL } },
  play: playDrawn,
};

/**
 * A support step the method states high stakes for, and an annex accepted in
 * more formats than the badges shown. Patterns: emphasis survives the support
 * dot; the "+N" mark names every format in its tooltip and accessible name.
 */
const EMPHASIS_AND_FORMATS = buildStaticGraphSpecFromToml(`
domain = "review"
main_pipe = "review_contract"
[concept.Annex]
description = "An annex to the contract"
refines = "Document"
file_formats = ["pdf", "docx", "xlsx", "csv"]
[pipe.review_contract]
type = "PipeSequence"
description = "Reviews a contract with its annex"
action = "Review the contract"
output = "Text"
steps = [
  { pipe = "stamp_contract", result = "stamped" },
  { pipe = "write_review", result = "review" },
]
[pipe.review_contract.inputs]
contract = { concept = "Document", file_formats = ["pdf"] }
annex = "Annex"
[pipe.stamp_contract]
type = "PipeCompose"
description = "Stamps the contract with its reference"
action = "Stamp the contract"
hints = { stakes = "high" }
inputs = { contract = "Document" }
output = "Text"
template = "Contract: $contract"
[pipe.write_review]
type = "PipeLLM"
description = "Writes the review"
action = "Write the review"
inputs = { stamped = "Text", annex = "Annex" }
output = "Text"
prompt = "@stamped $annex"
`).spec;

export const EmphasisAndFormats: Story = {
  args: { ...BASE_ARGS, graph: graphOf(EMPHASIS_AND_FORMATS) },
  play: async ({ canvasElement }) => {
    await playDrawn({ canvasElement });
    const canvas = within(canvasElement);
    const every = "PDF, Word document, Excel workbook or CSV table";
    const more = await canvas.findByRole("img", { name: `Any of: ${every}` });
    await expect(more).toHaveTextContent("+2");
    await expect(more).toHaveAttribute("title", every);
    // The support step stated high stakes keeps its card, flagged, rather than a dot.
    const stamp = await canvas.findByText("Stamp the contract");
    await expect(stamp.closest(".simple-step")).toHaveClass("simple-step--stakes");
    await expect(stamp.closest(".simple-dot")).toBeNull();
  },
};

/**
 * A condition the method states high stakes for. Pattern: the diamond carries
 * the same flag a step's card does, with its accessible name.
 */
const HIGH_STAKES_DECISION = buildStaticGraphSpecFromToml(`
domain = "claims"
main_pipe = "route_claim"
[concept.Claim]
description = "An insurance claim"
[concept.Claim.structure]
kind = { type = "text", description = "simple or complex", required = true }
[pipe.route_claim]
type = "PipeCondition"
description = "Routes the claim"
action = "Route the claim"
hints = { stakes = "high" }
inputs = { claim = "Claim" }
output = "Text"
expression = "claim.kind"
default_outcome = "fail"
[pipe.route_claim.outcomes]
simple = "settle_claim"
complex = "escalate_claim"
[pipe.settle_claim]
type = "PipeLLM"
description = "Settles the claim"
action = "Settle the claim"
inputs = { claim = "Claim" }
output = "Text"
prompt = "Settle $claim"
[pipe.escalate_claim]
type = "PipeLLM"
description = "Escalates the claim"
action = "Escalate the claim"
inputs = { claim = "Claim" }
output = "Text"
prompt = "Escalate $claim"
`).spec;

export const HighStakesDecision: Story = {
  args: { ...BASE_ARGS, graph: graphOf(HIGH_STAKES_DECISION) },
  play: async ({ canvasElement }) => {
    await playDrawn({ canvasElement });
    const canvas = within(canvasElement);
    const diamond = (await canvas.findByText("Route the claim")).closest<HTMLElement>(
      ".simple-decision",
    );
    await expect(diamond).not.toBeNull();
    const marks = (diamond as HTMLElement).querySelector<HTMLElement>(".simple-decision-marks");
    await expect(marks).not.toBeNull();
    await expect(
      within(marks as HTMLElement).getByRole("img", { name: "high stakes" }),
    ).toBeInTheDocument();
  },
};

/**
 * A batch of several steps the method states high stakes for. Pattern: the
 * flag stays on the batch whether it is folded into one card or opened into
 * its frame.
 */
const HIGH_STAKES_BATCH = buildStaticGraphSpecFromToml(`
domain = "review"
main_pipe = "review_pages"
[pipe.review_pages]
type = "PipeSequence"
description = "Reviews every page"
inputs = { pages = "Text[]" }
output = "Text"
steps = [{ pipe = "every_page", result = "readings" }, { pipe = "sum_up", result = "summary" }]
[pipe.every_page]
type = "PipeBatch"
description = "Reads the pages"
action = "Read every page"
hints = { stakes = "high" }
inputs = { pages = "Text[]" }
output = "Text[]"
branch_pipe_code = "page_steps"
input_list_name = "pages"
input_item_name = "page"
[pipe.page_steps]
type = "PipeSequence"
description = "Reads and checks a page"
inputs = { page = "Text" }
output = "Text"
steps = [{ pipe = "read_page", result = "read" }, { pipe = "check_page", result = "checked" }]
[pipe.read_page]
type = "PipeLLM"
description = "Reads a page"
action = "Read the page"
inputs = { page = "Text" }
output = "Text"
prompt = "@page"
[pipe.check_page]
type = "PipeLLM"
description = "Checks a page"
action = "Check the page"
inputs = { read = "Text" }
output = "Text"
prompt = "@read"
[pipe.sum_up]
type = "PipeLLM"
description = "Sums up"
action = "Sum up the readings"
inputs = { readings = "Text[]" }
output = "Text"
prompt = "@readings"
`).spec;

export const HighStakesBatch: Story = {
  args: { ...BASE_ARGS, graph: graphOf(HIGH_STAKES_BATCH) },
  play: async ({ canvasElement }) => {
    await playDrawn({ canvasElement });
    const canvas = within(canvasElement);
    /** The batch's box, as a card or as a frame, once its flag is drawn there. */
    const flaggedBox = async (kind: ".simple-step" | ".simple-frame") => {
      let box: HTMLElement | null = null;
      await waitFor(() => {
        box = canvas.getByText("Read every page").closest<HTMLElement>(kind);
        if (!box) throw new Error(`the batch is not drawn as ${kind}`);
      });
      const found = box as unknown as HTMLElement;
      const flag =
        kind === ".simple-frame"
          ? found.querySelector(".simple-frame-header .simple-stakes")
          : found.querySelector(".simple-stakes");
      await expect(flag).not.toBeNull();
      return found;
    };
    const fold = async (frame: HTMLElement) => {
      await userEvent.click(within(frame).getByLabelText("Fold into one step"));
      return flaggedBox(".simple-step");
    };
    const open = async (card: HTMLElement) => {
      await userEvent.click(within(card).getByRole("button", { name: /steps inside/ }));
      return flaggedBox(".simple-frame");
    };
    // Its interest opens it at first; folded and opened again, it keeps its flag.
    const frame = await flaggedBox(".simple-frame");
    await open(await fold(frame));
  },
};
