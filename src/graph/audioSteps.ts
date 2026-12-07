import type { AudioStepFacts, PipeBlueprintUnion } from "./types";

// What matters about an audio step, read once from its blueprint for every
// view that shows it: the detailed style's card, and the simple style's detail
// panel. Pure and React-free.

function nonEmpty(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * Whether a speech step's model choice leaves its voice to the model deck: a
 * preset (`$name` or `preset:name`), which may pair its model with a voice, or
 * no choice at all, the deck's default. An inline setting, an alias, a waterfall
 * and a handle name a model and no voice, as the runtime resolves them, so they
 * speak with the model's own default.
 */
function deckMayNameVoice(choice: string | Record<string, unknown> | null | undefined): boolean {
  if (choice === null || choice === undefined) return true;
  if (typeof choice !== "string") return false;
  const ref = choice.trim();
  return ref === "" || ref.startsWith("$") || ref.startsWith("preset:");
}

/**
 * The settings a run spoke with, as its execution data records them under
 * `job_params`, or `null` when it records none. The runtime leaves an unset
 * field out, so settings without a `voice`, for a step naming none, mean the
 * model's own default spoke.
 */
function jobParamsRan(
  executionData: Record<string, unknown> | undefined,
): Record<string, unknown> | null {
  const params = executionData?.job_params;
  if (params === null || typeof params !== "object" || Array.isArray(params)) return null;
  return params as Record<string, unknown>;
}

/**
 * The facts of an audio step (`AudioStepFacts`), or `undefined` for any other
 * blueprint and for none.
 *
 * A speech step's voice is, as the runtime resolves it, its own `voice`, which
 * overrides its model's, else the `voice` an inline model setting names (`model
 * = { model = "…", voice = "…" }`). Naming neither, it speaks with the voice
 * its model setting gives: one the viewer cannot read when the setting is the
 * deck's (a preset, or the deck's default), the model's own default otherwise.
 *
 * `executionData` is a run's, passed only where the view shows a run's data: the
 * voice the run recorded speaking with wins over the method's, and a run that
 * recorded its settings without one, for a step naming none, spoke with the
 * model's own default rather than one the deck might name.
 */
export function audioStepFacts(
  blueprint: PipeBlueprintUnion | null | undefined,
  executionData?: Record<string, unknown>,
): AudioStepFacts | undefined {
  switch (blueprint?.type) {
    case "PipeSpeechGen": {
      const ranParams = jobParamsRan(executionData);
      const ran = ranParams ? nonEmpty(ranParams.voice) : null;
      if (ran) return { kind: "speech", voice: ran, voiceFrom: "run" };
      const choice = blueprint.speech_gen_choice;
      const settingVoice =
        choice !== null && typeof choice === "object" ? nonEmpty(choice.voice) : null;
      const voice = nonEmpty(blueprint.voice) ?? settingVoice;
      if (voice) return { kind: "speech", voice, voiceFrom: "method" };
      // Naming none, a run that recorded its settings without a voice spoke with
      // the model's own default, whatever the deck might have named.
      const fromDeck = !ranParams && deckMayNameVoice(choice);
      return { kind: "speech", voice: null, voiceFrom: fromDeck ? "deck" : "model" };
    }
    case "PipeTranscribe":
      return {
        kind: "transcription",
        speakers: blueprint.speakers === true,
        language: nonEmpty(blueprint.language),
      };
    default:
      return undefined;
  }
}

/** One chip of an audio step's card: which setting it says, and the words it says it in. */
export interface AudioStepChip {
  key: "voice" | "speakers" | "language";
  text: string;
}

/**
 * The chips an audio step's card shows under its outputs, each one setting as
 * the method states it: a speech step's voice when one is named, a
 * transcription step's `speakers` when it asks for them and its language when
 * it states one. Empty when the step states none, so the card adds no row. The
 * layout sizes the card by the same list (`elkGraphBuilder`), so the two agree.
 */
export function audioStepChips(audio: AudioStepFacts | undefined): AudioStepChip[] {
  if (audio?.kind === "speech") {
    return audio.voice ? [{ key: "voice", text: `voice: ${audio.voice}` }] : [];
  }
  if (audio?.kind === "transcription") {
    const chips: AudioStepChip[] = audio.speakers ? [{ key: "speakers", text: "speakers" }] : [];
    if (audio.language) chips.push({ key: "language", text: `language: ${audio.language}` });
    return chips;
  }
  return [];
}
