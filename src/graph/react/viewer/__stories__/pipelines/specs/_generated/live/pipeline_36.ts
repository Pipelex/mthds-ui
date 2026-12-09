/**
 * PLACEHOLDER — wraps the DRY spec as LIVE so Storybook builds
 * without a paid live run. Run `make fixtures-live` for real LIVE data.
 */
import type { GraphSpec } from "@graph/types";
import { DRY_CLAIM_TRIAGE } from "../dry/pipeline_36";

export const LIVE_CLAIM_TRIAGE = {
  ...DRY_CLAIM_TRIAGE,
  meta: { ...DRY_CLAIM_TRIAGE.meta, format: "mthds", mode: "live" },
} as GraphSpec;
