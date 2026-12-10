import React, { useState } from "react";
import type { NodePipeType, PipeCardData, PipeControllerType, PipeStatus } from "./pipeCardTypes";
import { BINDING_STEP_TYPE, showsRunStatus } from "@graph/types";
import { NodeValidationBadge, validationRingClass } from "../NodeValidationBadge";
import { PIPE_STATUS_COLOR } from "@graph/react/statusColors";

// ─── Pipe type badge labels ──────────────────────────────────────────────

const PIPE_TYPE_BADGES: Record<NodePipeType, string> = {
  PipeLLM: "LLM",
  PipeExtract: "Extract",
  PipeCompose: "Compose",
  PipeImgGen: "ImgGen",
  PipeSearch: "Search",
  PipeFunc: "Func",
  PipeStructure: "Structure",
  PipeJudge: "Judge",
  PipeDocGen: "DocGen",
  PipeTranscribe: "Transcribe",
  PipeSpeechGen: "SpeechGen",
  PipeSignature: "Signature",
  PipeSequence: "Sequence",
  PipeParallel: "Parallel",
  PipeCondition: "Condition",
  PipeBatch: "Batch",
  BindingStep: "Binding",
};

// Derived from `PipeControllerType` so adding a new controller variant in
// `types.ts` produces a compile error here until the table is updated.
const CONTROLLER_TYPE_TABLE: Record<PipeControllerType, true> = {
  PipeSequence: true,
  PipeParallel: true,
  PipeCondition: true,
  PipeBatch: true,
};

function isControllerType(pipeType: NodePipeType): pipeType is PipeControllerType {
  return pipeType in CONTROLLER_TYPE_TABLE;
}

const STATUS_CONFIG: Record<PipeStatus, { color: string; label: string }> = {
  succeeded: { color: PIPE_STATUS_COLOR.succeeded, label: "Succeeded" },
  failed: { color: PIPE_STATUS_COLOR.failed, label: "Failed" },
  running: { color: PIPE_STATUS_COLOR.running, label: "Running" },
  scheduled: { color: PIPE_STATUS_COLOR.scheduled, label: "Scheduled" },
  skipped: { color: PIPE_STATUS_COLOR.skipped, label: "Skipped" },
  canceled: { color: PIPE_STATUS_COLOR.canceled, label: "Canceled" },
};

const MAX_VISIBLE_INPUTS = 4;

function getBadge(pipeType: NodePipeType): string {
  return PIPE_TYPE_BADGES[pipeType];
}

// ─── PipeCardBase — shared card rendering for all pipe types ─────────────

export interface PipeCardBaseProps {
  data: PipeCardData;
  /** Extra content rendered below the I/O section (for per-type customization) */
  children?: React.ReactNode;
  /** An icon drawn inside the badge, before its word, by a card of its own (the audio steps'). */
  badgeIcon?: React.ReactNode;
  /** A class a card of its own adds to the card and its badge, `pipe-card--<variant>` and `pipe-card-badge--<variant>`. */
  variant?: string;
}

export function PipeCardBase({ data, children, badgeIcon, variant }: PipeCardBaseProps) {
  const badge = getBadge(data.pipeType);
  const statusConfig = STATUS_CONFIG[data.status];
  const isRunning = data.status === "running";
  const isController = isControllerType(data.pipeType);
  const isSignature = data.pipeType === "PipeSignature";
  // A binding step runs no pipe: its card names the path it binds, and reads as data plumbing.
  const isBinding = data.pipeType === BINDING_STEP_TYPE;
  const isStatic = data.graphMode === "static";
  // A dry run's statuses are made up as much as a static graph's are absent, so
  // neither shows one, unless a host's `statusMap` gave the card a run's.
  const showsStatus = showsRunStatus(data);
  const outcome = isStatic ? data.tags?.outcome : undefined;
  const batchMultiplicity = isStatic ? data.tags?.batch_multiplicity : undefined;
  const [inputsExpanded, setInputsExpanded] = useState(false);

  const hasMany = data.inputs.length > MAX_VISIBLE_INPUTS;
  const visibleInputs =
    hasMany && !inputsExpanded ? data.inputs.slice(0, MAX_VISIBLE_INPUTS) : data.inputs;
  const hiddenCount = data.inputs.length - MAX_VISIBLE_INPUTS;

  const dirClass = data.direction === "TB" ? "pipe-card--tb" : "pipe-card--lr";
  const controllerClass = isController ? " pipe-card--controller" : "";
  const signatureClass = isSignature ? " pipe-card--signature" : "";
  const bindingClass = isBinding ? " pipe-card--binding" : "";
  const staticClass = isStatic ? " pipe-card--static" : "";
  const failingClass = data.failingPipe ? " pipe-card--failing-pipe" : "";
  const variantClass = variant ? ` pipe-card--${variant}` : "";
  const badgeClass = isController
    ? "pipe-card-badge pipe-card-badge--controller"
    : isSignature
      ? "pipe-card-badge pipe-card-badge--signature"
      : isBinding
        ? "pipe-card-badge pipe-card-badge--binding"
        : variant
          ? `pipe-card-badge pipe-card-badge--${variant}`
          : "pipe-card-badge";

  const ringClass = validationRingClass(data.validation);

  return (
    <div
      className={`pipe-card ${dirClass}${controllerClass}${signatureClass}${bindingClass}${variantClass}${staticClass}${failingClass}${ringClass}`}
    >
      {/* Header: badge + (document format) + pipe code + status + (optional) expand + validation */}
      <div className="pipe-card-header">
        <span className={badgeClass}>
          {badgeIcon}
          {badge}
        </span>
        {/* A document step's format is part of what the step is, so it sits with
            its type rather than in the annotation row, and in every mode. */}
        {data.docGenFormat && (
          <span className="pipe-card-format" title={`Document format: ${data.docGenFormat}`}>
            {data.docGenFormat.toUpperCase()}
          </span>
        )}
        <span className="pipe-card-code" title={data.pipeCode}>
          {data.pipeCode}
        </span>
        {showsStatus && (
          <span
            className="pipe-card-status"
            style={{ color: statusConfig.color }}
            title={
              data.failingPipe ? "Failed here: the run failed in this pipe" : statusConfig.label
            }
          >
            <span
              className={`pipe-card-status-dot ${isRunning ? "pipe-card-status-dot--pulse" : ""}`}
              style={{ background: statusConfig.color }}
            />
          </span>
        )}
        {data.onExpand && (
          <button
            type="button"
            className="pipe-card-expand"
            title="Expand controller (alt/option: only this one)"
            aria-label="Expand controller"
            onClick={(e) => {
              e.stopPropagation();
              data.onExpand?.({ soloMode: e.altKey });
            }}
          >
            ⤢
          </button>
        )}
        {data.validation && (
          <NodeValidationBadge validation={data.validation} onClick={data.onValidationBadgeClick} />
        )}
      </div>

      {(outcome || batchMultiplicity) && (
        <div className="pipe-card-annotations">
          {outcome && (
            <span className="pipe-card-annotation pipe-card-annotation--outcome">
              outcome: {outcome}
            </span>
          )}
          {batchMultiplicity && (
            <span className="pipe-card-annotation pipe-card-annotation--batch">
              {batchMultiplicity}
            </span>
          )}
        </div>
      )}

      {/* Description — clamped via CSS */}
      {data.description && (
        <span className="pipe-card-description" title={data.description}>
          {data.description}
        </span>
      )}

      {/* Inputs */}
      {data.inputs.length > 0 && (
        <div className="pipe-card-io">
          <span className="pipe-card-io-label">INPUTS</span>
          <div className="pipe-card-io-pills">
            {visibleInputs.map((input) => (
              <span
                key={input.name}
                className="pipe-card-io-pill"
                title={`${input.name}: ${input.concept}`}
              >
                <span className="pipe-card-io-pill-name">{input.name}</span>
                <span className="pipe-card-io-pill-concept">{input.concept}</span>
              </span>
            ))}
            {hasMany && (
              <button
                className="pipe-card-io-more"
                onClick={(e) => {
                  e.stopPropagation();
                  setInputsExpanded((v) => !v);
                }}
              >
                {inputsExpanded ? "show less" : `+${hiddenCount} more`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Outputs */}
      {data.outputs.length > 0 && (
        <div className="pipe-card-io">
          <span className="pipe-card-io-label">OUTPUT</span>
          <div className="pipe-card-io-pills">
            {data.outputs.map((output) => (
              <span
                key={output.name}
                className="pipe-card-io-pill"
                title={`${output.name}: ${output.concept}`}
              >
                <span className="pipe-card-io-pill-name">{output.name}</span>
                <span className="pipe-card-io-pill-concept">{output.concept}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Per-type extra content slot */}
      {children}
    </div>
  );
}
