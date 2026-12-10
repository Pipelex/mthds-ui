import { describe, it, expect } from "vitest";
import type { GraphStyleId } from "@graph/types";
import {
  REVIEW_FIXTURE_IDS,
  reviewSpec,
  type ReviewFixtureId,
} from "@graph/react/viewer/__stories__/styleReviewFixtures";
import { SIMPLE_STEP_TITLE_FITS } from "../simpleStyle";
import { styleMetrics, type StyleMetrics } from "../styleMetrics";
import { layoutStyle } from "./styleTestUtils";

/**
 * The automated half of the graph styles' review rubric (R1 to R5), over every
 * fixture of the review set, laid out the way the viewer lays it out. The
 * visual half is scored on the captures of `make style-review`.
 */

/** Where the detailed drawing has nothing to drop: the simple one has as many nodes, never more. */
const SAME_NODE_COUNT: readonly ReviewFixtureId[] = [
  // An input, one step and the output: nothing in between to elide.
  "SINGLE_PIPE",
  // The one intermediate value becomes the decision that reads it.
  "SIMPLE_CONDITION",
];

/** Fixtures with an authored description too long even for the smallest title fit: cut with a tooltip, by design. */
const LONG_DESCRIPTIONS: readonly ReviewFixtureId[] = ["CV_BATCH_SCREENING"];

/**
 * Methods larger than one screen holds legibly at fit view, left to right: the
 * methods the meaning marks were designed on, with and without their facts,
 * and the controller catalog, whose marks widen its steps. A reader zooms in on
 * them; their titles are held to a lower floor at fit view (R4), so a drawing
 * that grows further still fails. Whether the simple style should fit a large
 * method to its screen differently is open.
 *
 * The quarterly review deck is here only with its facts: its method states
 * `focus = "key"` on "Analyse the quarter", and a group stated key opens, which
 * is the drawing the meaningful-flowchart design keeps (its D1: "Analyse the
 * quarter" opens only because it is key). Open, its parallel branches alone
 * take the drawing past the full-size floor, even with the sequence inside it
 * folded, so no tuning of the group scores keeps the stricter floor without
 * folding the group the method asks to open. On its guesses alone, it folds and
 * keeps the stricter floor.
 */
const LARGER_THAN_FIT_VIEW: readonly ReviewFixtureId[] = [
  "ALL_CONTROLLER_TYPES",
  "CLAIM_TRIAGE",
  "CANDIDATE_SHORTLIST",
  "NDA_REDLINE",
  "QUARTERLY_REVIEW_DECK",
  "BUG_REPORT_TRIAGE",
  "CLAIM_TRIAGE_GUESSED",
  "CANDIDATE_SHORTLIST_GUESSED",
  "NDA_REDLINE_GUESSED",
  "BUG_REPORT_TRIAGE_GUESSED",
];

/** The fit-view floor, in pixels, for a full-size step title of a method larger than the screen (R4). */
const MIN_EFFECTIVE_LARGE_METHOD_TITLE_PX = 7.5;

/** The legibility floor at fit view, in pixels, for a step title set at full size (R4). */
const MIN_EFFECTIVE_TITLE_PX = 11;

/**
 * The lower floor at fit view, in pixels, for a long title set smaller than full size (R4).
 * It sits above what the full-size floor already implies for the smallest fit (11 × 12 / 15,
 * 8.8 pixels), so a smaller fit added to `SIMPLE_STEP_TITLE_FITS` fails here instead of passing.
 */
const MIN_EFFECTIVE_SMALL_TITLE_PX = 9;

async function measure(id: ReviewFixtureId, style: GraphStyleId): Promise<StyleMetrics> {
  const { nodes, edges, controllerPositions } = await layoutStyle(reviewSpec(id, "static"), style);
  return styleMetrics(nodes, edges, "LR", Object.values(controllerPositions));
}

describe.each(REVIEW_FIXTURE_IDS)("the review rubric on %s", (id) => {
  let simple: StyleMetrics;
  let detailed: StyleMetrics;

  it("lays out in both styles", async () => {
    [simple, detailed] = await Promise.all([measure(id, "simple"), measure(id, "detailed")]);
    expect(simple.counts.content).toBeGreaterThan(0);
  });

  it("R1: draws no identifier in the simple style", () => {
    expect(simple.identifierTexts).toEqual([]);
  });

  it("R2: draws fewer nodes than the detailed style, with one output", () => {
    expect(simple.counts.outputs).toBe(1);
    if (SAME_NODE_COUNT.includes(id)) {
      expect(simple.counts.content).toBe(detailed.counts.content);
    } else {
      expect(simple.counts.content).toBeLessThan(detailed.counts.content);
    }
  });

  it("R3: sets every step title whole, unless its author wrote more than the smallest fit holds", () => {
    if (LONG_DESCRIPTIONS.includes(id)) {
      expect(simple.cutTitles.length).toBeGreaterThan(0);
    } else {
      expect(simple.cutTitles).toEqual([]);
    }
  });

  // A long title set smaller than full size falls below the full-size bar at fit
  // view by design, and is held to the lower one instead.
  it("R4: keeps step titles legible at fit view", () => {
    expect(simple.fitZoom * SIMPLE_STEP_TITLE_FITS[0].fontPx).toBeGreaterThanOrEqual(
      LARGER_THAN_FIT_VIEW.includes(id)
        ? MIN_EFFECTIVE_LARGE_METHOD_TITLE_PX
        : MIN_EFFECTIVE_TITLE_PX,
    );
    if (LARGER_THAN_FIT_VIEW.includes(id)) return;
    // A drawing with no step has no smaller title: full size stands in.
    const smallestTitlePx = simple.smallestTitlePx ?? SIMPLE_STEP_TITLE_FITS[0].fontPx;
    expect(simple.fitZoom * smallestTitlePx).toBeGreaterThanOrEqual(MIN_EFFECTIVE_SMALL_TITLE_PX);
  });

  it("R5: overlaps nothing and crosses no more arrows than the detailed style", () => {
    expect(simple.overlaps).toBe(0);
    expect(simple.crossings).toBeLessThanOrEqual(detailed.crossings);
  });
});
