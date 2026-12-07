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
 * The facts of an audio step (`AudioStepFacts`), or `undefined` for any other
 * blueprint and for none.
 *
 * A speech step's voice is its own `voice`, which overrides its model's, else
 * the `voice` an inline model setting names (`model = { model = "…", voice =
 * "…" }`), as the runtime resolves it; a handle names no voice the viewer can
 * read, so a step naming neither speaks with the model's default voice.
 */
export function audioStepFacts(
  blueprint: PipeBlueprintUnion | null | undefined,
): AudioStepFacts | undefined {
  switch (blueprint?.type) {
    case "PipeSpeechGen": {
      const choice = blueprint.speech_gen_choice;
      const settingVoice =
        choice !== null && typeof choice === "object" ? nonEmpty(choice.voice) : null;
      return { kind: "speech", voice: nonEmpty(blueprint.voice) ?? settingVoice };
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
