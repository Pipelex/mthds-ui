/**
 * Every phrase the guided timeline style shows: the simple style's, since it
 * draws the simple style's lines and head, and its own, which name the
 * method's stages. English only for now, shaped as the simple table is, so a
 * host can pass its own later.
 */
import { STAGE_WORDS } from "@graph/styles/simple/stageBands";
import type { PipeStage } from "@graph/styles/simple/vocabularies";
import type { InputReading } from "@timeline/styles/methodReadings";
import type { SimpleLineState } from "@timeline/styles/simpleProgress";
import {
  DEFAULT_SIMPLE_PROGRESS_STRINGS,
  type SimpleProgressStrings,
} from "@timeline/react/styles/simple/simpleProgressStrings";

export interface GuidedProgressStrings extends SimpleProgressStrings {
  /** Each stage's name, as a chapter and the arc in the head name it: the flowchart's band words. */
  stage: Record<PipeStage, string>;
  /** The accessible name of the arc in the head. */
  arcLabel: string;
  /**
   * A stage of the arc, where it stands and how long it took or has been
   * going, when known, each already worded, for a screen reader:
   * "Analysis, Done, 15.9s".
   */
  stageState: (stage: string, state: string, time: string | null) => string;
  /** A stage's share of the strip of times, on hover. */
  stageTime: (stage: string, time: string) => string;

  /** What a run under way is about, from the input the method is about: "Reviewing your NDA". */
  workingOnSubject: (subject: InputReading) => string;
  /**
   * The headline while the run goes on: what it is about, when known, the
   * high-stakes steps under way, when there are any, and its elapsed time.
   */
  workingAbout: (
    about: string | null,
    highStakes: readonly string[],
    elapsed: string | null,
  ) => string;
  /** The headline of a run that failed at a high-stakes step. */
  failedHighStakes: (title: string, elapsed: string | null) => string;
  /** What the live region says of a high-stakes step that started or failed. */
  announceNowHighStakes: (title: string) => string;
  announceFailedHighStakes: (title: string) => string;

  /** Before the outcomes a decision may still take. */
  couldLeadTo: string;
  /** After a step that ended with its file, given the file's words: "PDF ready". */
  fileReady: (file: string) => string;
  /** The last line, before the result's name. */
  result: string;
  /** What the result's state reads as. */
  resultState: Record<SimpleLineState, string>;
  /** What the result of a dry run that ended well reads as. */
  resultSimulated: string;
}

/** The verb a run's headline takes, by what its subject is. */
const SUBJECT_VERBS: Readonly<Record<string, string>> = {
  question: "Answering",
  photo: "Looking at",
  screenshot: "Looking at",
  scan: "Reviewing",
  prose: "Reviewing",
  code: "Reviewing",
  webpage: "Reviewing",
};

function subjectVerb(subject: InputReading): string {
  if (subject.intent !== null && Object.hasOwn(SUBJECT_VERBS, subject.intent)) {
    return SUBJECT_VERBS[subject.intent];
  }
  // A file that says nothing more of itself is a document to go through.
  return subject.isFile ? "Reviewing" : "Working on";
}

function withElapsed(phrase: string, elapsed: string | null): string {
  return elapsed === null ? phrase : `${phrase} · ${elapsed}`;
}

/** Steps under way at once: the first named, the others counted. */
function firstAndMore(titles: readonly string[]): string {
  return titles.length > 1 ? `${titles[0]} and ${titles.length - 1} more` : titles[0];
}

/** The guided style's English phrases. */
export const DEFAULT_GUIDED_PROGRESS_STRINGS: GuidedProgressStrings = {
  ...DEFAULT_SIMPLE_PROGRESS_STRINGS,
  stage: STAGE_WORDS,
  arcLabel: "Stages of the method",
  stageState: (stage, state, time) =>
    time === null ? `${stage}, ${state}` : `${stage}, ${state}, ${time}`,
  stageTime: (stage, time) => `${stage}: ${time}`,

  workingOnSubject: (subject) => `${subjectVerb(subject)} your ${subject.words}`,
  workingAbout: (about, highStakes, elapsed) => {
    const working = about ?? DEFAULT_SIMPLE_PROGRESS_STRINGS.working(null);
    if (highStakes.length === 0) return withElapsed(working, elapsed);
    const stakes = `High stakes: ${firstAndMore(highStakes)}`;
    // A method that is one high-stakes step is about that step: it is said once.
    const oneStep = highStakes.length === 1 && highStakes[0] === about;
    return withElapsed(oneStep ? stakes : `${working} · ${stakes}`, elapsed);
  },
  failedHighStakes: (title, elapsed) =>
    withElapsed(`Failed at a high-stakes step: ${title}`, elapsed),
  announceNowHighStakes: (title) => `Now, a high-stakes step: ${title}.`,
  announceFailedHighStakes: (title) => `Failed at a high-stakes step: ${title}.`,

  couldLeadTo: "Could lead to",
  fileReady: (file) => `${file} ready`,
  result: "Result:",
  resultState: {
    upcoming: "Still to come",
    running: "Still to come",
    done: "Ready",
    failed: "Not produced",
    skipped: "Not produced",
    stopped: "Not produced",
    notRun: "Not produced",
  },
  resultSimulated: "Simulated",
};
