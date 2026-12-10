// The simple style's node components: a step, a method input or final output,
// a decision, a "for each" frame, a junction and a stage band, each drawing the
// marks the meaning model laid on it (`styles/simple/simpleMarks.ts`).
import React from "react";
import { Handle, Position } from "@xyflow/react";
import type {
  GraphNodeData,
  NodeValidationSummary,
  PipeStatus,
  SimpleNodePayload,
} from "@graph/types";
import {
  NODE_TYPE_SIMPLE_BAND,
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_FRAME,
  NODE_TYPE_SIMPLE_JUNCTION,
  NODE_TYPE_SIMPLE_STEP,
  NODE_TYPE_SIMPLE_TERMINAL,
  showsRunStatus,
} from "@graph/types";
import { STEP_CATEGORY_WORDS } from "@graph/styles/simpleStyle";
import { CATEGORY_ICONS, Icon, STATUS_LABELS } from "./simpleIcons";
import { AiSparkle, CategoryIcon, ColorIcon, StatusIcon } from "./simpleColorIcons";
import { fieldWords, ICON_PX, marksOf } from "@graph/styles/simple/simpleMarks";
import type { MetricKind } from "@graph/styles/simple/meaning";
import type { SimpleStepMarks, SimpleTerminalMarks } from "@graph/styles/simple/simpleMarks";
import {
  EvidenceIcon,
  FileBadge,
  FileBadges,
  IntentIcon,
  MetricKindIcon,
  StakesMark,
  TASK_WORDS,
  TaskIcon,
  VerdictChips,
} from "./simpleMarkIcons";
import { NodeValidationBadge, validationRingClass } from "@graph/react/nodes/NodeValidationBadge";
import type { JunctionMarks } from "@graph/styles/simple/junctions";
import type { StageBandMarks } from "@graph/styles/simple/stageBands";
import { hasIntentIcon } from "@graph/styles/simple/vocabularies";

const EXPAND_ICON = (
  <Icon size={12}>
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </Icon>
);

const COLLAPSE_ICON = (
  <Icon size={12}>
    <polyline points="4 14 10 14 10 20" />
    <polyline points="20 10 14 10 14 4" />
    <line x1="14" y1="10" x2="21" y2="3" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </Icon>
);

// ─── Run status ─────────────────────────────────────────────────────────────

/**
 * The run status mark a step shows once the method has run (`showsRunStatus`):
 * nothing in a static graph, which ran nothing, nor in a dry run, which mocked
 * every output, unless a host's `statusMap` gave the node a run's status.
 */
function StatusMark({ status, shown }: { status: PipeStatus; shown: boolean }) {
  if (!shown) return null;
  return (
    <span
      className={`simple-status simple-status--${status}`}
      title={STATUS_LABELS[status]}
      aria-label={STATUS_LABELS[status]}
    >
      <StatusIcon status={status} size={ICON_PX.status} label={STATUS_LABELS[status]} />
    </span>
  );
}

// ─── Shared wrapper pieces ──────────────────────────────────────────────────

interface SimpleRFNodeProps {
  data: GraphNodeData;
  sourcePosition?: Position;
  targetPosition?: Position;
}

function Handles({
  sourcePosition = Position.Right,
  targetPosition = Position.Left,
  children,
}: {
  sourcePosition?: Position;
  targetPosition?: Position;
  children: React.ReactNode;
}) {
  return (
    <>
      <Handle type="target" position={targetPosition} className="simple-handle" />
      {children}
      <Handle type="source" position={sourcePosition} className="simple-handle" />
    </>
  );
}

function ValidationMark({
  validation,
  onClick,
}: {
  validation?: NodeValidationSummary;
  onClick?: () => void;
}) {
  return validation ? <NodeValidationBadge validation={validation} onClick={onClick} /> : null;
}

function payloadOf<K extends SimpleNodePayload["kind"]>(
  data: GraphNodeData,
  kinds: readonly K[],
): Extract<SimpleNodePayload, { kind: K }> | null {
  const simple = data.simple;
  if (!simple || !(kinds as readonly string[]).includes(simple.kind)) return null;
  return simple as Extract<SimpleNodePayload, { kind: K }>;
}

// ─── Step ───────────────────────────────────────────────────────────────────

/** A step: what the pipe does, in its author's words, with a plain category word. */
export function SimpleStepNode({ data, sourcePosition, targetPosition }: SimpleRFNodeProps) {
  const step = payloadOf(data, ["step"] as const);
  if (!step) return null;
  const statusClass = showsRunStatus(step) ? ` simple-step--${step.status}` : "";
  const found = marksOf(data);
  const marks: SimpleStepMarks | undefined = found?.kind === "step" ? found : undefined;
  if (marks?.dot) {
    return (
      <Handles sourcePosition={sourcePosition} targetPosition={targetPosition}>
        <div
          className={`simple-dot${marks.onThread ? " simple-dot--thread" : ""}${validationRingClass(data.validation)}`}
          title={step.title}
        >
          <span className="simple-dot-mark" aria-hidden="true" />
          <span className="simple-dot-label">{step.title}</span>
          <StatusMark status={step.status} shown={showsRunStatus(step)} />
          <ValidationMark validation={data.validation} onClick={data.onValidationBadgeClick} />
        </div>
      </Handles>
    );
  }
  // A folded group holding a step that thinks takes the AI step's colours,
  // keeping its stack: it looks the same folded as opened.
  const markClasses = marks
    ? `${marks.thinksInside && step.category !== "ai" ? " simple-step--ai" : ""}${marks.onThread ? " simple-step--thread" : ""} simple-step--focus-${marks.focus}${marks.stakes === "high" ? " simple-step--stakes" : ""}${marks.verdict ? " simple-step--verdict" : ""}`
    : "";
  const hasMeasures =
    marks !== undefined && (marks.metrics.length > 0 || marks.evidence.length > 0);
  const folded = step.innerStepCount !== undefined;
  // The file a step produces sits at its foot's right: on the open button's row
  // when the step holds others, else on the measures' row, alone if need be.
  const fileMark = marks?.fileOut ? (
    <span className="simple-foot-file">
      <FileBadge format={marks.fileOut} size={ICON_PX.stepFile} />
    </span>
  ) : null;
  const hasFootRow = hasMeasures || (fileMark !== null && !folded);
  // A step sitting in another stage's band says its own stage, on a tab over
  // its top edge, outside the card so the card's clipping leaves it whole.
  const stray = typeof data.stageStray === "string" ? data.stageStray : null;
  return (
    <Handles sourcePosition={sourcePosition} targetPosition={targetPosition}>
      {stray && (
        <span className="simple-stage-tab" title={`A ${stray.toLowerCase()} step`}>
          {stray}
        </span>
      )}
      <div
        className={`simple-step simple-step--${step.category}${statusClass}${markClasses}${validationRingClass(data.validation)}`}
      >
        <div className="simple-step-header">
          <span className="simple-step-category">
            {marks?.task ? (
              <>
                <TaskIcon task={marks.task} size={ICON_PX.header} />
                {TASK_WORDS[marks.task]}
              </>
            ) : step.category === "ai" && marks ? (
              // An AI step whose task nobody knows: the sparkle says "AI" on
              // the right, as on every card, so the left only names it.
              "AI step"
            ) : (
              <>
                <CategoryIcon category={step.category} size={ICON_PX.header} />
                {STEP_CATEGORY_WORDS[step.category]}
              </>
            )}
          </span>
          {/* The stakes say what the step is, so the flag stands with its task, on the left. */}
          {marks?.stakes === "high" && <StakesMark />}
          {/* The sparkle marks the steps that think: a task's, or an AI step's. */}
          {marks?.callsModel && (marks.task || step.category === "ai") && (
            <span className="simple-ai-mark" title="Calls an AI model">
              <AiSparkle size={ICON_PX.header} label="Calls an AI model" />
            </span>
          )}
          <StatusMark status={step.status} shown={showsRunStatus(step)} />
          <ValidationMark validation={data.validation} onClick={data.onValidationBadgeClick} />
        </div>
        <div
          className="simple-step-title"
          title={step.title}
          style={{
            fontSize: step.titleFit.fontPx,
            lineHeight: `${step.titleFit.lineHeightPx}px`,
            WebkitLineClamp: step.titleFit.maxLines,
          }}
        >
          {step.title}
        </div>
        {marks?.verdict && marks.verdict.options.length > 0 && (
          <VerdictChips options={marks.verdict.options} />
        )}
        {hasFootRow && marks && marks.footSplit && (
          // Names too long to share a row: the metric on one, the evidence and the file below.
          <div className="simple-step-foot">
            <MetricMark marks={marks} />
          </div>
        )}
        {hasFootRow && marks && (
          <div className="simple-step-foot">
            {!marks.footSplit && <MetricMark marks={marks} />}
            <EvidenceMark marks={marks} />
            {!folded && fileMark}
          </div>
        )}
        {step.forEach && (
          <span className="simple-step-foreach">
            <Icon size={12}>{CATEGORY_ICONS.repeat}</Icon>
            {step.forEach}
          </span>
        )}
        {step.innerStepCount !== undefined && (
          <div className="simple-step-foot simple-step-foot--open">
            <button
              type="button"
              className="simple-step-open"
              title="Show the steps inside (alt/option: only this one)"
              onClick={(event) => {
                event.stopPropagation();
                step.onExpand?.({ soloMode: event.altKey });
              }}
              disabled={!step.onExpand}
            >
              {EXPAND_ICON}
              {step.innerStepCount === 1 ? "1 step inside" : `${step.innerStepCount} steps inside`}
            </button>
            {fileMark}
          </div>
        )}
      </div>
    </Handles>
  );
}

// ─── Input and output ───────────────────────────────────────────────────────

/** The document shape's outline: a page whose foot is a wave. Stretched to the node. */
const DOCUMENT_PATH = "M1 1 H99 V84 C80 98 62 74 44 86 C28 96 14 96 1 88 Z";

function DocumentShape({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={DOCUMENT_PATH} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A method input or final output: a document, stacked when it is a list. */
export function SimpleTerminalNode({ data, sourcePosition, targetPosition }: SimpleRFNodeProps) {
  const terminal = payloadOf(data, ["input", "output"] as const);
  if (!terminal) return null;
  const found = marksOf(data);
  const marks: SimpleTerminalMarks | undefined = found?.kind === "terminal" ? found : undefined;
  const markClasses = marks
    ? `${marks.weight ? ` simple-terminal--${marks.weight}` : ""}${marks.onThread ? " simple-terminal--thread" : ""}${marks.role ? ` simple-terminal--role-${marks.role}` : ""}`
    : "";
  return (
    <Handles sourcePosition={sourcePosition} targetPosition={targetPosition}>
      <div
        className={`simple-terminal simple-terminal--${terminal.kind}${terminal.isList ? " simple-terminal--list" : ""}${markClasses}`}
      >
        {terminal.isList && (
          <>
            <DocumentShape className="simple-terminal-shape simple-terminal-shape--back2" />
            <DocumentShape className="simple-terminal-shape simple-terminal-shape--back1" />
          </>
        )}
        <DocumentShape className="simple-terminal-shape" />
        <div className="simple-terminal-text">
          {marks && (marks.fileFormats || hasIntentIcon(marks.intent)) && (
            <span className="simple-terminal-icons">
              {hasIntentIcon(marks.intent) && (
                <IntentIcon
                  intent={marks.intent}
                  size={marks.weight === "primary" ? ICON_PX.primaryIntent : ICON_PX.terminalIntent}
                />
              )}
              {marks.fileFormats && (
                <FileBadges
                  formats={marks.fileFormats}
                  size={marks.weight === "primary" ? ICON_PX.primaryFile : ICON_PX.terminalFile}
                />
              )}
            </span>
          )}
          <span className="simple-terminal-title" title={terminal.title}>
            {terminal.title}
          </span>
          {terminal.subtitle && (
            <span className="simple-terminal-subtitle">{terminal.subtitle}</span>
          )}
        </div>
      </div>
    </Handles>
  );
}

// ─── Decision ───────────────────────────────────────────────────────────────

/** A decision: a diamond carrying what the condition decides; its arrows carry the outcomes. */
export function SimpleDecisionNode({ data, sourcePosition, targetPosition }: SimpleRFNodeProps) {
  const decision = payloadOf(data, ["decision"] as const);
  if (!decision) return null;
  const statusClass = showsRunStatus(decision) ? ` simple-decision--${decision.status}` : "";
  const marks = marksOf(data);
  const onThread = marks?.kind === "decision" && marks.onThread;
  const stakes = marks?.kind === "decision" && marks.stakes === "high";
  return (
    <Handles sourcePosition={sourcePosition} targetPosition={targetPosition}>
      <div
        className={`simple-decision${statusClass}${onThread ? " simple-decision--thread" : ""}${validationRingClass(data.validation)}`}
      >
        <svg
          className="simple-decision-shape"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M50 1 L99 50 L50 99 L1 50 Z" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="simple-decision-text" title={decision.title}>
          {decision.title}
        </div>
        <div className="simple-decision-marks">
          {stakes && <StakesMark />}
          <StatusMark status={decision.status} shown={showsRunStatus(decision)} />
          <ValidationMark validation={data.validation} onClick={data.onValidationBadgeClick} />
        </div>
      </div>
    </Handles>
  );
}

// ─── "For each" frame ───────────────────────────────────────────────────────

/** A batch whose branch has several steps: a light frame titled by the batch's activity, else "for each", with a stack behind it. */
export function SimpleFrameNode({ data }: { data: GraphNodeData }) {
  const frame = payloadOf(data, ["frame"] as const);
  if (!frame) return null;
  const marks = marksOf(data);
  const stakes = marks?.kind === "frame" && marks.stakes === "high";
  return (
    <div className={`simple-frame${validationRingClass(data.validation)}`}>
      <div className="simple-frame-header">
        <span className="simple-frame-title" title={frame.title}>
          <ColorIcon name="arrow_sync" size={ICON_PX.header} />
          <span className="simple-frame-title-text">{frame.title}</span>
        </span>
        {/* An opened batch keeps the flag its folded card carries. */}
        {stakes && <StakesMark />}
        <StatusMark status={frame.status} shown={showsRunStatus(frame)} />
        <ValidationMark validation={data.validation} onClick={data.onValidationBadgeClick} />
        {frame.onFold && (
          <button
            type="button"
            className="simple-frame-fold"
            title="Fold into one step (alt/option: only this one)"
            aria-label="Fold into one step"
            onClick={(event) => {
              event.stopPropagation();
              frame.onFold?.({ soloMode: event.altKey });
            }}
          >
            {COLLAPSE_ICON}
          </button>
        )}
      </div>
    </div>
  );
}

/** Where a combined value's arrows meet before they part (`junctions.ts`). */
function JunctionNode({ data, sourcePosition, targetPosition }: SimpleRFNodeProps) {
  const marks = data.junction as JunctionMarks | undefined;
  return (
    <Handles sourcePosition={sourcePosition} targetPosition={targetPosition}>
      <div
        className={`simple-junction${marks?.onThread ? " simple-junction--thread" : ""}${
          sourcePosition === Position.Right ? " simple-junction--lr" : ""
        }`}
        title={marks?.label}
      >
        {marks?.label && <span className="simple-junction-label">{marks.label}</span>}
      </div>
    </Handles>
  );
}

/** A stage band, under the steps of one stage (`stageBands.ts`). */
function StageBandNode({ data }: SimpleRFNodeProps) {
  const band = data.band as StageBandMarks | undefined;
  if (!band) return null;
  return (
    <div
      className={`simple-band simple-band--${band.axis === "y" ? "rows" : "columns"}${
        band.index % 2 === 1 ? " simple-band--alt" : ""
      }`}
      aria-hidden="true"
    >
      <span className="simple-band-label">{band.label}</span>
    </div>
  );
}

// Stable reference — registered once in GraphViewer's module-level node types.
export const simpleNodeTypes = {
  [NODE_TYPE_SIMPLE_JUNCTION]: JunctionNode,
  [NODE_TYPE_SIMPLE_BAND]: StageBandNode,
  [NODE_TYPE_SIMPLE_STEP]: SimpleStepNode,
  [NODE_TYPE_SIMPLE_TERMINAL]: SimpleTerminalNode,
  [NODE_TYPE_SIMPLE_DECISION]: SimpleDecisionNode,
  [NODE_TYPE_SIMPLE_FRAME]: SimpleFrameNode,
};

/** How a metric's tooltip names the kind of number it holds. */
const METRIC_KIND_WORDS: Record<MetricKind, string | null> = {
  rating: "a rating",
  percent: "a percentage",
  usd: "in dollars",
  eur: "in euros",
  gbp: "in pounds sterling",
  money: "an amount of money",
  count: "a count",
  number: null,
};

/**
 * The metrics at a step's foot: one shows its name beside the icon of its kind
 * of number; several show how many, under their shared kind's icon, or under
 * the gauge when their kinds differ.
 */
function MetricMark({ marks }: { marks: SimpleStepMarks }) {
  const { metrics, metricWords } = marks;
  if (metricWords === null) return null;
  const kinds = new Set(metrics.map((metric) => metric.kind));
  const kind: MetricKind = kinds.size === 1 ? metrics[0].kind : "number";
  const title = `Measures: ${metrics
    .map((metric) => {
      const words = METRIC_KIND_WORDS[metric.kind];
      return words ? `${fieldWords(metric.field)} (${words})` : fieldWords(metric.field);
    })
    .join(", ")}`;
  return (
    <span className="simple-foot-mark" title={title}>
      <MetricKindIcon kind={kind} />
      <span className="simple-foot-words">{metricWords}</span>
    </span>
  );
}

/** The evidence at a step's foot: one piece shows its name; several show "evidence". */
function EvidenceMark({ marks }: { marks: SimpleStepMarks }) {
  if (marks.evidenceWords === null) return null;
  return (
    <span
      className="simple-foot-mark"
      title={`Backed by: ${marks.evidence.map(fieldWords).join(", ")}`}
    >
      <EvidenceIcon />
      <span className="simple-foot-words">{marks.evidenceWords}</span>
    </span>
  );
}
