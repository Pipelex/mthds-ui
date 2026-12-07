import React from "react";
import type { GraphSpecModelUsage, PipeBlueprintUnion } from "@graph/types";
import { audioStepFacts } from "@graph/audioSteps";
import { KV, ModelRows, PromptToggle } from "./shared";
import { labelFromLlmChoice } from "./llmChoice";

/** The settings a run spoke with, as the runtime's execution data records them under `job_params`. */
function jobParams(executionData: Record<string, unknown> | undefined): Record<string, unknown> {
  const params = executionData?.job_params;
  return params !== null && typeof params === "object" ? (params as Record<string, unknown>) : {};
}

/**
 * A `PipeSpeechGen`'s section: its model, the text it speaks (the template, and
 * in a run the text as rendered), its voice, its speed and the file format it
 * asks for. The voice and the speed are the step's own, else those its inline
 * model setting names; a voice left to a preset or the deck's default is said
 * to be the model setting's, which the viewer cannot read. In a run, the voice,
 * speed and format the runtime resolved win over the method's, since they are
 * what was spoken with.
 */
export function PipeSpeechGenSection({
  blueprint,
  executionData,
  modelsRan,
  modelHandles,
}: {
  blueprint: Extract<PipeBlueprintUnion, { type: "PipeSpeechGen" }>;
  executionData?: Record<string, unknown>;
  /** Models that actually ran on this node; absent for a dry or static graph. */
  modelsRan?: GraphSpecModelUsage[];
  /** execution_data, ungated: the deck-resolved model handle exists in dry specs too. */
  modelHandles?: Record<string, unknown>;
}) {
  const resolvedModel = modelHandles?.resolved_model as string | undefined;
  const renderedText = executionData?.rendered_text as string | undefined;
  const ran = jobParams(executionData);
  const facts = audioStepFacts(blueprint, executionData);
  const voice =
    facts?.kind === "speech" && facts.voice
      ? facts.voice
      : facts?.kind === "speech" && facts.voiceFrom === "deck"
        ? "set by the model setting"
        : "model default";
  const choice = blueprint.speech_gen_choice;
  const settingSpeed =
    choice !== null && typeof choice === "object" && typeof choice.speed === "number"
      ? choice.speed
      : undefined;
  const speed = typeof ran.speed === "number" ? ran.speed : (blueprint.speed ?? settingSpeed);
  const format =
    typeof ran.output_format === "string" ? ran.output_format : blueprint.output_format;
  return (
    <>
      <ModelRows
        modelsRan={modelsRan}
        authored={labelFromLlmChoice(blueprint.speech_gen_choice)}
        handle={resolvedModel}
      />
      <PromptToggle label="Text" templateText={blueprint.text} renderedText={renderedText} />
      <KV label="Voice" value={voice} />
      <KV label="Speed" value={speed} />
      <KV label="Output Format" value={format} />
    </>
  );
}
