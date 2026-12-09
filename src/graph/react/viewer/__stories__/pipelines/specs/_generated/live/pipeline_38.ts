/**
 * PLACEHOLDER — wraps the DRY spec as LIVE so Storybook builds
 * without a paid live run. Run `make fixtures-live` for real LIVE data.
 */
import type { GraphSpec } from "@graph/types";
import { DRY_NDA_REDLINE } from "../dry/pipeline_38";

export const LIVE_NDA_REDLINE = {
  ...DRY_NDA_REDLINE,
  meta: { ...DRY_NDA_REDLINE.meta, format: "mthds", mode: "live" },
} as GraphSpec;
