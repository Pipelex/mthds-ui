/**
 * PLACEHOLDER — wraps the DRY spec as LIVE so Storybook builds
 * without a paid live run. Run `make fixtures-live` for real LIVE data.
 */
import type { GraphSpec } from "@graph/types";
import { DRY_QUARTERLY_REVIEW_DECK } from "../dry/pipeline_39";

export const LIVE_QUARTERLY_REVIEW_DECK = {
  ...DRY_QUARTERLY_REVIEW_DECK,
  meta: { ...DRY_QUARTERLY_REVIEW_DECK.meta, format: "mthds", mode: "live" },
} as GraphSpec;
