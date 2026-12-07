import React from "react";
import type { GraphSpecModelUsage, PipeBlueprintUnion } from "@graph/types";
import { KV, ModelRows } from "./shared";
import { labelFromLlmChoice } from "./llmChoice";

/**
 * A `PipeTranscribe`'s section: its model, whether it asks for speakers to be
 * told apart, the language it states and the words it expects; in a run, the
 * language the transcript came back in and how many segments it holds, as the
 * runtime's execution data records them.
 */
export function PipeTranscribeSection({
  blueprint,
  executionData,
  modelsRan,
  modelHandles,
}: {
  blueprint: Extract<PipeBlueprintUnion, { type: "PipeTranscribe" }>;
  executionData?: Record<string, unknown>;
  /** Models that actually ran on this node; absent for a dry or static graph. */
  modelsRan?: GraphSpecModelUsage[];
  /** execution_data, ungated: the deck-resolved model handle exists in dry specs too. */
  modelHandles?: Record<string, unknown>;
}) {
  const resolvedModel = modelHandles?.resolved_model as string | undefined;
  const vocabulary = blueprint.vocabulary?.length ? blueprint.vocabulary.join(", ") : undefined;
  const detected = executionData?.transcript_language;
  const segments = executionData?.nb_segments;
  return (
    <>
      <ModelRows
        modelsRan={modelsRan}
        authored={labelFromLlmChoice(blueprint.transcription_choice)}
        handle={resolvedModel}
      />
      <KV label="Speakers" value={blueprint.speakers ? "told apart" : "not asked"} />
      <KV label="Language" value={blueprint.language ?? "detected by the model"} />
      <KV label="Vocabulary" value={vocabulary} />
      <KV label="Transcript Language" value={typeof detected === "string" ? detected : undefined} />
      <KV label="Segments" value={typeof segments === "number" ? segments : undefined} />
    </>
  );
}
