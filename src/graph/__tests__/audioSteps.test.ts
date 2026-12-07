import { describe, expect, it } from "vitest";

import { audioStepChips, audioStepFacts } from "../audioSteps";
import { estimateNodeDimensions } from "../elkGraphBuilder";
import type { ConceptInfo, GraphNode, PipeBlueprintUnion, PipeCardPayload } from "../types";

const AUDIO: ConceptInfo = {
  code: "Audio",
  domain_code: "native",
  description: "An audio recording",
  structure_class_name: "AudioContent",
  refines: null,
};

const TEXT: ConceptInfo = {
  code: "Text",
  domain_code: "native",
  description: "A text",
  structure_class_name: "TextContent",
  refines: null,
};

type SpeechBlueprint = Extract<PipeBlueprintUnion, { type: "PipeSpeechGen" }>;
type TranscribeBlueprint = Extract<PipeBlueprintUnion, { type: "PipeTranscribe" }>;

function speech(overrides: Partial<SpeechBlueprint> = {}): SpeechBlueprint {
  return {
    type: "PipeSpeechGen",
    pipe_category: "PipeOperator",
    code: "read_aloud",
    domain_code: "briefing",
    description: "Reads the summary",
    inputs: { summary: { concept: TEXT, multiplicity: null } },
    output: { concept: AUDIO, multiplicity: null },
    text: "$summary",
    speech_gen_choice: "speech-model",
    voice: null,
    speed: null,
    output_format: null,
    ...overrides,
  };
}

function transcribe(overrides: Partial<TranscribeBlueprint> = {}): TranscribeBlueprint {
  return {
    type: "PipeTranscribe",
    pipe_category: "PipeOperator",
    code: "transcribe_call",
    domain_code: "calls",
    description: "Transcribes the call",
    inputs: { call: { concept: AUDIO, multiplicity: null } },
    output: { concept: TEXT, multiplicity: null },
    transcription_choice: null,
    language: null,
    vocabulary: null,
    speakers: false,
    ...overrides,
  };
}

describe("audioStepFacts", () => {
  it("reads a speech step's own voice", () => {
    expect(audioStepFacts(speech({ voice: "Emma" }))).toEqual({
      kind: "speech",
      voice: "Emma",
      voiceFrom: "method",
    });
  });

  it("falls back to the voice an inline model setting names, the step's own winning", () => {
    const choice = { model: "azure-neural-voices", voice: "Ryan" };
    expect(audioStepFacts(speech({ speech_gen_choice: choice }))).toEqual({
      kind: "speech",
      voice: "Ryan",
      voiceFrom: "method",
    });
    expect(audioStepFacts(speech({ speech_gen_choice: choice, voice: "Emma" }))).toEqual({
      kind: "speech",
      voice: "Emma",
      voiceFrom: "method",
    });
  });

  it("leaves the voice to the deck for a preset or no model, a blank voice naming none", () => {
    for (const speech_gen_choice of [
      "$speech-narration",
      "preset:speech-narration",
      null,
      undefined,
    ]) {
      expect(audioStepFacts(speech({ speech_gen_choice, voice: "  " }))).toEqual({
        kind: "speech",
        voice: null,
        voiceFrom: "deck",
      });
    }
  });

  it("speaks with the model's own default for a handle, an alias, a waterfall or an inline setting naming no voice", () => {
    for (const speech_gen_choice of [
      "speech-model",
      "@speech-neural",
      "~speech-waterfall",
      "waterfall:speech-waterfall",
      { model: "narrator" },
    ]) {
      expect(audioStepFacts(speech({ speech_gen_choice }))).toEqual({
        kind: "speech",
        voice: null,
        voiceFrom: "model",
      });
    }
  });

  it("takes the voice a run recorded speaking with over the method's", () => {
    const ran = { job_params: { voice: "en-US-AvaNeural" } };
    expect(audioStepFacts(speech({ speech_gen_choice: "$speech-narration" }), ran)).toEqual({
      kind: "speech",
      voice: "en-US-AvaNeural",
      voiceFrom: "run",
    });
    expect(audioStepFacts(speech({ voice: "Emma" }), { job_params: {} })).toEqual({
      kind: "speech",
      voice: "Emma",
      voiceFrom: "method",
    });
  });

  it("says a run that recorded its settings without a voice spoke with the model's default", () => {
    const ran = { job_params: { model: "speech-model" } };
    for (const speech_gen_choice of ["$speech-narration", null]) {
      expect(audioStepFacts(speech({ speech_gen_choice }), ran)).toEqual({
        kind: "speech",
        voice: null,
        voiceFrom: "model",
      });
    }
    expect(audioStepFacts(speech({ speech_gen_choice: "$speech-narration" }), {})).toEqual({
      kind: "speech",
      voice: null,
      voiceFrom: "deck",
    });
  });

  it("reads a transcription step's speakers and language", () => {
    expect(audioStepFacts(transcribe({ speakers: true, language: "fr" }))).toEqual({
      kind: "transcription",
      speakers: true,
      language: "fr",
    });
    expect(audioStepFacts(transcribe())).toEqual({
      kind: "transcription",
      speakers: false,
      language: null,
    });
  });

  it("says nothing of any other step, or of none", () => {
    expect(audioStepFacts(undefined)).toBeUndefined();
    expect(audioStepFacts(null)).toBeUndefined();
    expect(
      audioStepFacts({
        type: "PipeFunc",
        pipe_category: "PipeOperator",
        code: "f",
        domain_code: "d",
        description: "",
        inputs: {},
        output: { concept: TEXT, multiplicity: null },
        function_name: "f",
      } as PipeBlueprintUnion),
    ).toBeUndefined();
  });
});

describe("audioStepChips", () => {
  it("names a speech step's voice, and nothing when the model's default is used", () => {
    expect(audioStepChips({ kind: "speech", voice: "Emma", voiceFrom: "method" })).toEqual([
      { key: "voice", text: "voice: Emma" },
    ]);
    expect(audioStepChips({ kind: "speech", voice: null, voiceFrom: "model" })).toEqual([]);
    expect(audioStepChips({ kind: "speech", voice: null, voiceFrom: "deck" })).toEqual([]);
  });

  it("names a transcription step's speakers when asked and its language when stated", () => {
    expect(audioStepChips({ kind: "transcription", speakers: true, language: "fr" })).toEqual([
      { key: "speakers", text: "speakers" },
      { key: "language", text: "language: fr" },
    ]);
    expect(audioStepChips({ kind: "transcription", speakers: false, language: null })).toEqual([]);
  });

  it("is empty for a card with no audio facts", () => {
    expect(audioStepChips(undefined)).toEqual([]);
  });
});

describe("the layout's size for an audio step's card", () => {
  function cardNode(pipeCardData: PipeCardPayload): GraphNode {
    return {
      id: pipeCardData.pipeCode,
      type: "pipeCard",
      data: { isPipe: true, isStuff: false, labelText: pipeCardData.pipeCode, pipeCardData },
      position: { x: 0, y: 0 },
    };
  }

  const CARD: PipeCardPayload = {
    pipeCode: "read_aloud",
    pipeType: "PipeSpeechGen",
    status: "scheduled",
    inputs: [{ name: "summary", concept: "Text" }],
    outputs: [{ name: "spoken", concept: "Audio" }],
  };

  it("makes room for the row of chips, and only when there is one", () => {
    for (const horizontal of [true, false]) {
      const bare = estimateNodeDimensions(cardNode(CARD), horizontal).height;
      const noChip = estimateNodeDimensions(
        cardNode({ ...CARD, audio: { kind: "speech", voice: null, voiceFrom: "deck" } }),
        horizontal,
      ).height;
      const voiced = estimateNodeDimensions(
        cardNode({ ...CARD, audio: { kind: "speech", voice: "Emma", voiceFrom: "method" } }),
        horizontal,
      ).height;
      expect(noChip).toBe(bare);
      expect(voiced).toBe(bare + 8 + 18);
    }
  });
});
