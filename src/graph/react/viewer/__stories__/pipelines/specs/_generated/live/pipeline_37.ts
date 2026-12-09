/**
 * PLACEHOLDER — wraps the DRY spec as LIVE so Storybook builds
 * without a paid live run. Run `make fixtures-live` for real LIVE data.
 */
import type { GraphSpec } from "@graph/types";
import { DRY_CANDIDATE_SHORTLIST } from "../dry/pipeline_37";

export const LIVE_CANDIDATE_SHORTLIST = {
  ...DRY_CANDIDATE_SHORTLIST,
  meta: { ...DRY_CANDIDATE_SHORTLIST.meta, format: "mthds", mode: "live" },
} as GraphSpec;
