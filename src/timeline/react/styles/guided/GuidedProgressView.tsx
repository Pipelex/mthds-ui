"use client";

import * as React from "react";
import { SIMPLE_LINE_STATE, type SimpleLineState } from "@timeline/styles/simpleProgress";
import { buildGuidedProgress, type GuidedChapter } from "@timeline/styles/guidedProgress";
import {
  ProgressFrame,
  ProgressLines,
  StateMark,
  type SimpleProgressViewProps,
} from "@timeline/react/styles/simple/SimpleProgressView";
import {
  DEFAULT_GUIDED_PROGRESS_STRINGS,
  type GuidedProgressStrings,
} from "./guidedProgressStrings";

/**
 * What `RunTimeline` hands the guided style: what it hands the simple one,
 * since the guided style is built on the same projection, with its own
 * phrases. Its `readings` are what lays the lines out by stage.
 */
export interface GuidedProgressViewProps extends Omit<SimpleProgressViewProps, "strings"> {
  strings?: GuidedProgressStrings;
}

/** The states a stage of the arc carries a mark for, after its name: what ended it. */
const ARC_MARKED: ReadonlySet<SimpleLineState> = new Set([
  SIMPLE_LINE_STATE.DONE,
  SIMPLE_LINE_STATE.FAILED,
  SIMPLE_LINE_STATE.STOPPED,
]);

/** A stage's mark in the arc: a bare check, cross or square, smaller than a line's, drawn rather than a glyph. */
function ArcMark({ state }: { state: SimpleLineState }) {
  let shape: React.ReactNode;
  if (state === SIMPLE_LINE_STATE.DONE) shape = <path d="M2.5 6.4 4.9 8.8 9.5 3.6" />;
  else if (state === SIMPLE_LINE_STATE.FAILED)
    shape = <path d="M3.2 3.2l5.6 5.6M8.8 3.2 3.2 8.8" />;
  else shape = <rect x="3.5" y="3.5" width="5" height="5" rx="0.6" />;
  return (
    <svg
      className={`mthds-guided-progress-arc-mark mthds-guided-progress-arc-mark--${state}`}
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
    >
      {shape}
    </svg>
  );
}

/** The arrow between two stages of the arc. */
function ArcArrow() {
  return (
    <svg
      className="mthds-guided-progress-arc-arrow"
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M1.5 6h8.5M7 3l3 3-3 3" />
    </svg>
  );
}

/**
 * The method's arc, in the head: each stage in the order the method runs
 * through them, a mark after the stages that ended ("Intake ✓ → Analysis ✓ →
 * Judgment → Delivery"), the stage the run is in marked as the current step,
 * and the stages still to come quieter.
 */
function StageArc({
  chapters,
  strings,
}: {
  chapters: GuidedChapter[];
  strings: GuidedProgressStrings;
}) {
  return (
    // Explicit role="list": list-style:none strips implicit list semantics in Safari.
    <ol className="mthds-guided-progress-arc" role="list" aria-label={strings.arcLabel}>
      {chapters.map((chapter, index) => (
        <li
          key={chapter.key}
          className={`mthds-guided-progress-arc-stage mthds-guided-progress-arc-stage--${chapter.state}`}
          data-stage={chapter.stage}
          data-state={chapter.state}
          aria-current={chapter.state === SIMPLE_LINE_STATE.RUNNING ? "step" : undefined}
        >
          {index > 0 && <ArcArrow />}
          <span className="mthds-guided-progress-arc-name" aria-hidden="true">
            {strings.stage[chapter.stage]}
          </span>
          {ARC_MARKED.has(chapter.state) && <ArcMark state={chapter.state} />}
          <span className="mthds-run-timeline-sr">
            {strings.stageState(strings.stage[chapter.stage], strings.state[chapter.state])}
          </span>
        </li>
      ))}
    </ol>
  );
}

interface ChapterViewProps {
  chapter: GuidedChapter;
  /** The id its head is given, which names its list of lines. */
  headId: string;
  nowMs: number | null;
  onToggle: (key: string, expanded: boolean) => void;
  strings: GuidedProgressStrings;
}

/**
 * One stage of the method: its name and where it stands, then its lines, the
 * simple style's, drawn as that style draws them. A chapter is a section the
 * other readings of the method are laid out within, each line keeping its own.
 */
function ChapterView({ chapter, headId, nowMs, onToggle, strings }: ChapterViewProps) {
  return (
    <li
      className={`mthds-guided-progress-chapter mthds-guided-progress-chapter--${chapter.state}`}
      data-key={chapter.key}
      data-stage={chapter.stage}
      data-state={chapter.state}
    >
      <div className="mthds-guided-progress-chapter-head" id={headId}>
        <StateMark state={chapter.state} />
        <span className="mthds-guided-progress-chapter-name">{strings.stage[chapter.stage]}</span>
        <span className="mthds-run-timeline-sr">{`, ${strings.state[chapter.state]}`}</span>
      </div>
      <ProgressLines
        lines={chapter.lines}
        nowMs={nowMs}
        onToggle={onToggle}
        strings={strings}
        labelledBy={headId}
      />
    </li>
  );
}

/**
 * The guided timeline style: the simple style's checklist, laid out by the
 * method's stages. Each stage the run goes through is a chapter of its
 * top-level lines, and the head draws the method's arc, the stages done
 * marked as such. With no readings, or a method that reads as one stage, it
 * draws the simple style's lines as they are, in the method's own words.
 */
export function GuidedProgressView({
  held,
  stream,
  times,
  nowMs,
  ticking,
  clockFollowed,
  expanded,
  onToggle,
  pipeRegistry,
  readings,
  entryPipeRef,
  wideParallelThreshold,
  containerClassName,
  containerStyle,
  headerEnd,
  strings = DEFAULT_GUIDED_PROGRESS_STRINGS,
}: GuidedProgressViewProps) {
  const progress = React.useMemo(
    () =>
      buildGuidedProgress(held, {
        pipeRegistry,
        readings,
        entryPipeRef,
        expanded,
        wideParallelThreshold,
      }),
    [held, pipeRegistry, readings, entryPipeRef, expanded, wideParallelThreshold],
  );
  const idPrefix = React.useId();
  const chapters = progress.chapters;

  let body: React.ReactNode = null;
  if (chapters.length > 0) {
    body = (
      // Explicit role="list": list-style:none strips implicit list semantics in Safari.
      <ol
        className="mthds-guided-progress-chapters"
        role="list"
        aria-label={strings.checklistLabel}
      >
        {chapters.map((chapter) => (
          <ChapterView
            key={chapter.key}
            chapter={chapter}
            headId={`${idPrefix}-${chapter.stage}`}
            nowMs={nowMs}
            onToggle={onToggle}
            strings={strings}
          />
        ))}
      </ol>
    );
  } else if (progress.lines.length > 0) {
    body = (
      <ProgressLines
        lines={progress.lines}
        nowMs={nowMs}
        onToggle={onToggle}
        strings={strings}
        label={strings.checklistLabel}
      />
    );
  }

  return (
    <ProgressFrame
      held={held}
      stream={stream}
      times={times}
      nowMs={nowMs}
      ticking={ticking}
      clockFollowed={clockFollowed}
      progress={progress}
      styleClassName="mthds-guided-progress"
      containerClassName={containerClassName}
      containerStyle={containerStyle}
      headerEnd={headerEnd}
      headExtra={chapters.length > 0 ? <StageArc chapters={chapters} strings={strings} /> : null}
      strings={strings}
    >
      {body}
    </ProgressFrame>
  );
}
