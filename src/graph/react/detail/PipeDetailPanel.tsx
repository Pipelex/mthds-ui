import React from "react";
import type {
  GraphSpecModelUsage,
  GraphSpecNode,
  NodePipeType,
  PipeBlueprintUnion,
  GraphSpec,
  PipeStatus,
} from "@graph/types";
import { graphSpecMode, isBindingNode, isFailingPipeNode, specStatusesAreARun } from "@graph/types";
import { PIPE_STATUS_COLOR } from "@graph/react/statusColors";
import { resolveNodeBlueprint } from "@graph/graphAnalysis";
import { readSlotMarkers, slotSuffix } from "@graph/slotMarkers";
import { actionTitle, activityTitle } from "@graph/styles/methodWords";
import {
  formatDuration,
  KV,
  BindingStepSection,
  PipeLLMSection,
  PipeImgGenSection,
  PipeExtractSection,
  PipeSearchSection,
  PipeStructureSection,
  PipeComposeSection,
  PipeDocGenSection,
  PipeTranscribeSection,
  PipeSpeechGenSection,
  PipeConditionSection,
  PipeSequenceSection,
  PipeParallelSection,
  PipeBatchSection,
  ProblemSection,
  UsageCostInline,
  UsageDetails,
  dumpableExecutionData,
  shouldDumpExecutionData,
} from "./sections";

// ─── Badge / Status config ─────────────────────────────────────────────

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
  PipeSequence: "Seq",
  PipeParallel: "Par",
  PipeCondition: "Cond",
  PipeBatch: "Batch",
  BindingStep: "Binding",
};

const CONTROLLER_TYPES = new Set<string>([
  "PipeSequence",
  "PipeParallel",
  "PipeCondition",
  "PipeBatch",
]);

const STATUS_COLORS: Record<string, string> = PIPE_STATUS_COLOR;

// ─── Props ──────────────────────────────────────────────────────────────

export interface PipeDetailPanelProps {
  node: GraphSpecNode;
  spec: GraphSpec;
  onConceptClick?: (conceptRef: string) => void;
  /**
   * The status a host's `statusMap` gave the node on the canvas, which the
   * spec node does not carry. It is a run's status on any graph but a static
   * one, so the panel shows it even on a dry run's graph.
   */
  overlaidStatus?: PipeStatus;
}

// ─── Component ──────────────────────────────────────────────────────────

export function PipeDetailPanel({
  node,
  spec,
  onConceptClick,
  overlaidStatus,
}: PipeDetailPanelProps) {
  const pipeType = node.pipe_type;
  const isController = CONTROLLER_TYPES.has(pipeType);
  // A binding step runs no pipe, so the registry holds no blueprint for it: its
  // own section says what it binds, and no "Blueprint not available" is shown.
  const isBinding = isBindingNode(node);
  // A static graph ran nothing and a dry run mocked every output, so neither's
  // own statuses, timings or values are a run's (`specStatusesAreARun`).
  const showsGeneratedData = specStatusesAreARun(graphSpecMode(spec));
  const showsStatus = showsGeneratedData || overlaidStatus !== undefined;
  // A host's status is not the spec's run, so the spec's duration and cost are
  // shown only beside the spec's own status, never beside one a host overlaid.
  const showsRunMetrics = showsGeneratedData && overlaidStatus === undefined;
  const badge = PIPE_TYPE_BADGES[pipeType];
  const status = overlaidStatus ?? node.status;
  const statusColor = STATUS_COLORS[status] ?? PIPE_STATUS_COLOR.scheduled;

  // The same lookup the card makes, so the two never disagree about which pipe
  // a node runs; a binding node has none.
  const blueprint = React.useMemo(() => resolveNodeBlueprint(spec, node), [spec, node]);

  // The markers the card's pills show, read the same way.
  const markers = React.useMemo(() => readSlotMarkers(spec), [spec]);

  const [usageExpanded, setUsageExpanded] = React.useState(false);

  const inputs = node.io?.inputs ?? [];
  const outputs = node.io?.outputs ?? [];
  const description = blueprint?.description ?? node.description;
  // The method's own words for a person, beside the builder's description:
  // the step's `action`, what it does, and its `activity`, what a run shows
  // while it works. A step stating both shows both; neither is derived from
  // the other (MTHDS, "What a Step Does").
  const action = actionTitle(node) ?? actionTitle(blueprint);
  const activity = activityTitle(node) ?? activityTitle(blueprint);

  return (
    <>
      {/* Sticky header: badge, status, description, IO */}
      <div className="detail-sticky-header">
        {/* Header: badge + pipe code */}
        <div className="detail-header">
          <span
            className={`detail-badge ${isController ? "detail-badge--controller" : "detail-badge--operator"}`}
          >
            {badge}
          </span>
          <span
            className={`detail-pipe-code ${isController ? "detail-pipe-code--controller" : ""}`}
          >
            {node.pipe_code}
          </span>
        </div>

        {/* Status + Duration + Cost — three facts about the same run, on one
            line. Duration and cost are gated on showsRunMetrics: a real run's
            own status. A dry run executes nothing, so its timing and usage are
            simulated, and a host's overlaid status brings no timing of its own,
            so the spec's would describe another state than the one shown. */}
        {showsStatus && (
          <div className="detail-status">
            <span className="detail-status-dot" style={{ background: statusColor }} />
            <span className="detail-status-label" style={{ color: statusColor }}>
              {status}
            </span>
            {showsRunMetrics && node.timing?.duration != null && (
              <span className="detail-duration">{formatDuration(node.timing.duration)}</span>
            )}
            {showsRunMetrics && node.usage && (
              <UsageCostInline
                usage={node.usage}
                isController={isController}
                expanded={usageExpanded}
                onToggle={() => setUsageExpanded((value) => !value)}
              />
            )}
          </div>
        )}

        {showsRunMetrics && node.usage && usageExpanded && (
          <UsageDetails usage={node.usage} isController={isController} />
        )}

        {/* Description */}
        {description && <div className="detail-description">{description}</div>}
        {action && (
          <div className="detail-activity">
            <span className="detail-activity-label">What it does</span> {action}
          </div>
        )}
        {activity && (
          <div className="detail-activity">
            <span className="detail-activity-label">During a run</span> {activity}
          </div>
        )}

        {/* Inputs */}
        {inputs.length > 0 && (
          <div>
            <div className="detail-section-label">Inputs</div>
            <div className="detail-io-list">
              {inputs.map((input, idx) => (
                <div
                  key={idx}
                  className="detail-io-pill"
                  style={{ cursor: input.concept && onConceptClick ? "pointer" : undefined }}
                  onClick={() => input.concept && onConceptClick?.(input.concept)}
                >
                  <span className="detail-io-name">{input.name}</span>
                  {input.concept && (
                    <span className="detail-io-concept">
                      {input.concept +
                        slotSuffix(input.multiplicity, markers.ofItem(node, "inputs", input))}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Outputs */}
        {outputs.length > 0 && (
          <div>
            <div className="detail-section-label">Output</div>
            <div className="detail-io-list">
              {outputs.map((output, idx) => (
                <div
                  key={idx}
                  className="detail-io-pill"
                  style={{ cursor: output.concept && onConceptClick ? "pointer" : undefined }}
                  onClick={() => output.concept && onConceptClick?.(output.concept)}
                >
                  <span className="detail-io-name">{output.name}</span>
                  {output.concept && (
                    <span className="detail-io-concept">
                      {output.concept +
                        slotSuffix(output.multiplicity, markers.ofItem(node, "outputs", output))}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Separator after IO */}
        {(inputs.length > 0 || outputs.length > 0) && (
          <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)", margin: "4px 0" }} />
        )}
      </div>

      {/* Why it failed: the node's problem document, first, since it is what a
          reader opens a failed node for */}
      {node.error && (
        <ProblemSection problem={node.error} failedHere={isFailingPipeNode(node, spec)} />
      )}

      {/* What a binding step binds — structural, so shown in every mode */}
      {isBinding && <BindingStepSection node={node} />}

      {/* Blueprint-specific sections */}
      {blueprint && (
        <BlueprintSection
          blueprint={blueprint}
          executionData={showsGeneratedData ? node.execution_data : undefined}
          modelsRan={showsGeneratedData ? node.usage?.by_model : undefined}
          // Model resolution is NOT gated on showsGeneratedData, unlike every other
          // execution_data field. Resolving `@default-general` to `claude-4.6-sonnet`
          // is a deterministic deck lookup, not a measurement of a run — a dry spec
          // carries it too, and hiding it there left the Model row showing an alias
          // with nothing under it.
          modelHandles={node.execution_data}
        />
      )}

      {/* Execution data (runtime-resolved values) — a binding's is its section above */}
      {showsGeneratedData &&
        !isBinding &&
        node.execution_data &&
        Object.keys(node.execution_data).length > 0 && (
          <ExecutionDataSection
            executionData={node.execution_data}
            pipeType={pipeType}
            hasBlueprint={!!blueprint}
          />
        )}

      {/* Metrics */}
      {showsGeneratedData && node.metrics && Object.keys(node.metrics).length > 0 && (
        <div>
          <div className="detail-section-label">Metrics</div>
          {Object.entries(node.metrics).map(([key, value]) => (
            <KV
              key={key}
              label={key}
              value={typeof value === "number" ? value.toLocaleString() : String(value)}
            />
          ))}
        </div>
      )}

      {/* Tags */}
      {node.tags && Object.keys(node.tags).length > 0 && (
        <div>
          <div className="detail-section-label">Tags</div>
          <div className="detail-tags">
            {Object.entries(node.tags).map(([key, value]) => (
              <span key={key} className="detail-tag">
                <span className="detail-tag-key">{key}: </span>
                <span className="detail-tag-value">{value}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Blueprint not available */}
      {!blueprint && !isBinding && (
        <div className="detail-not-available">Blueprint not available</div>
      )}
    </>
  );
}

// ─── Blueprint dispatch ─────────────────────────────────────────────────────

function BlueprintSection({
  blueprint,
  executionData,
  modelsRan,
  modelHandles,
}: {
  blueprint: PipeBlueprintUnion;
  executionData?: Record<string, unknown>;
  /** Models that actually ran on this node — see ModelRows in ./sections/shared. */
  modelsRan?: GraphSpecModelUsage[];
  /** execution_data, ungated: the deck-resolved model handle is available in dry specs too. */
  modelHandles?: Record<string, unknown>;
}) {
  switch (blueprint.type) {
    case "PipeLLM":
      return (
        <PipeLLMSection
          blueprint={blueprint}
          executionData={executionData}
          modelsRan={modelsRan}
          modelHandles={modelHandles}
        />
      );
    case "PipeImgGen":
      return (
        <PipeImgGenSection
          blueprint={blueprint}
          executionData={executionData}
          modelsRan={modelsRan}
          modelHandles={modelHandles}
        />
      );
    case "PipeCompose":
      return <PipeComposeSection blueprint={blueprint} executionData={executionData} />;
    case "PipeDocGen":
      return (
        <PipeDocGenSection
          blueprint={blueprint}
          executionData={executionData}
          modelsRan={modelsRan}
          modelHandles={modelHandles}
        />
      );
    case "PipeExtract":
      return (
        <PipeExtractSection
          blueprint={blueprint}
          modelsRan={modelsRan}
          modelHandles={modelHandles}
        />
      );
    case "PipeSearch":
      return (
        <PipeSearchSection
          blueprint={blueprint}
          executionData={executionData}
          modelsRan={modelsRan}
          modelHandles={modelHandles}
        />
      );
    case "PipeStructure":
      return (
        <PipeStructureSection
          blueprint={blueprint}
          executionData={executionData}
          modelsRan={modelsRan}
          modelHandles={modelHandles}
        />
      );
    case "PipeSequence":
      return <PipeSequenceSection blueprint={blueprint} executionData={executionData} />;
    case "PipeParallel":
      return <PipeParallelSection blueprint={blueprint} executionData={executionData} />;
    case "PipeCondition":
      return <PipeConditionSection blueprint={blueprint} executionData={executionData} />;
    case "PipeBatch":
      return <PipeBatchSection blueprint={blueprint} executionData={executionData} />;
    case "PipeFunc":
      return null;
    case "PipeJudge":
      // No section yet: L-261004-baa62a adds one, with the verdict it answers.
      return null;
    case "PipeTranscribe":
      return (
        <PipeTranscribeSection
          blueprint={blueprint}
          executionData={executionData}
          modelsRan={modelsRan}
          modelHandles={modelHandles}
        />
      );
    case "PipeSpeechGen":
      return (
        <PipeSpeechGenSection
          blueprint={blueprint}
          executionData={executionData}
          modelsRan={modelsRan}
          modelHandles={modelHandles}
        />
      );
    case "PipeSignature":
      return (
        <div className="detail-not-available">
          Signature stub — declared but not yet implemented.
        </div>
      );
    default: {
      // Exhaustive at compile time, so a pipe type added to the union without a
      // section fails here; still defensive at run time, where a blueprint whose
      // `type` this library does not know yet (runtime ahead of it) degrades to
      // no extra section.
      const _unhandled: never = blueprint;
      void _unhandled;
      return null;
    }
  }
}

// ─── Execution data dispatch ────────────────────────────────────────────────

function ExecutionDataSection({
  executionData,
  pipeType,
  hasBlueprint,
}: {
  executionData: Record<string, unknown>;
  pipeType: NodePipeType;
  hasBlueprint: boolean;
}) {
  // Known pipe types merge their runtime data into the blueprint section, so
  // there is nothing extra to render once that section mounted. The raw dump is
  // only shown when the blueprint failed to resolve (so runtime data isn't lost)
  // or for types without a merged section (PipeFunc, PipeSignature, unknown).
  if (!shouldDumpExecutionData(pipeType, hasBlueprint)) return null;
  return <GenericExecutionData entries={dumpableExecutionData(pipeType, executionData)} />;
}

function GenericExecutionData({ entries }: { entries: [string, unknown][] }) {
  if (entries.length === 0) return null;
  return (
    <>
      <div className="detail-section-label">Execution</div>
      {entries.map(([key, value]) => (
        <KV key={key} label={key} value={String(value)} />
      ))}
    </>
  );
}
