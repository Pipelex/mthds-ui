/**
 * Every phrase the guided timeline style shows: the simple style's, since it
 * draws the simple style's lines and head, and its own, which name the
 * method's stages. English only for now, shaped as the simple table is, so a
 * host can pass its own later.
 */
import { STAGE_WORDS } from "@graph/styles/simple/stageBands";
import type { PipeStage } from "@graph/styles/simple/vocabularies";
import {
  DEFAULT_SIMPLE_PROGRESS_STRINGS,
  type SimpleProgressStrings,
} from "@timeline/react/styles/simple/simpleProgressStrings";

export interface GuidedProgressStrings extends SimpleProgressStrings {
  /** Each stage's name, as a chapter and the arc in the head name it: the flowchart's band words. */
  stage: Record<PipeStage, string>;
  /** The accessible name of the arc in the head. */
  arcLabel: string;
  /** A stage of the arc and where it stands, both already worded, for a screen reader: "Analysis, Done". */
  stageState: (stage: string, state: string) => string;
}

/** The guided style's English phrases. */
export const DEFAULT_GUIDED_PROGRESS_STRINGS: GuidedProgressStrings = {
  ...DEFAULT_SIMPLE_PROGRESS_STRINGS,
  stage: STAGE_WORDS,
  arcLabel: "Stages of the method",
  stageState: (stage, state) => `${stage}, ${state}`,
};
