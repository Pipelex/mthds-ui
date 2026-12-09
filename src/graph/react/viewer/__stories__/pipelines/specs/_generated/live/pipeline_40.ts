/**
 * PLACEHOLDER — wraps the DRY spec as LIVE so Storybook builds
 * without a paid live run. Run `make fixtures-live` for real LIVE data.
 */
import type { GraphSpec } from "@graph/types";
import { DRY_BUG_REPORT_TRIAGE } from "../dry/pipeline_40";

export const LIVE_BUG_REPORT_TRIAGE = {
  ...DRY_BUG_REPORT_TRIAGE,
  meta: { ...DRY_BUG_REPORT_TRIAGE.meta, format: "mthds", mode: "live" },
} as GraphSpec;
