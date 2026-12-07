// The two audio pipes, PipeTranscribe and PipeSpeechGen, and the natives they
// read and write, Audio, Transcript and TranscriptSegment. A viewer that does
// not know a pipe type refuses the whole graph, so these pin that a static
// graph built from a method holding either pipe, and a live-shaped graph, both
// validate and draw.

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { buildGraph } from "@graph/graphBuilders";
import { resolveNodeBlueprint } from "@graph/graphAnalysis";
import { isPlumbingStep } from "@graph/styles/methodWords";
import { buildSimpleNodeDetail } from "@graph/styles/simpleDetail";
import { STEP_CATEGORY_BY_PIPE_TYPE, STEP_CATEGORY_WORDS } from "@graph/styles/simpleStyle";
import { projectStyle } from "@graph/styles/__tests__/styleTestUtils";
import type { GraphSpec, GraphSpecNode, PipeBlueprintUnion } from "@graph/types";
import { STEP_CATEGORY } from "@graph/types";
import { validateGraphSpec } from "@graph/validateGraphSpec";

import { buildStaticGraphSpecFromToml } from "../buildStaticGraphSpec";

function corpusBundle(entry: string): string {
  return readFileSync(
    path.resolve(__dirname, `../../../data/mthds-corpus/entries/${entry}/bundle.mthds`),
    "utf8",
  );
}

const TRANSCRIBE_BUNDLE = corpusBundle("operator_transcribe_harbour_call");
const SPEECH_GEN_BUNDLE = corpusBundle("operator_speech_gen_ferry_notice");
const SEGMENT_BUNDLE = corpusBundle("native_transcript_segment_key_quote");

/** A method holding both pipes: a notice is spoken, then transcribed back. */
const ROUND_TRIP_BUNDLE = `
domain      = "ferry_checks"
description = "Checking that a spoken notice says what it was given"
main_pipe   = "check_notice"

[pipe.check_notice]
type        = "PipeSequence"
description = "Speaks a notice, then transcribes it back"
inputs      = { ferry_name = "Text" }
output      = "Transcript"
steps       = [
  { pipe = "speak_notice", result = "notice" },
  { pipe = "hear_notice", result = "heard" },
]

[pipe.speak_notice]
type        = "PipeSpeechGen"
description = "Speaks the notice"
inputs      = { ferry_name = "Text" }
output      = "Audio"
text        = "The $ferry_name ferry is boarding."
voice       = "harbour"

[pipe.hear_notice]
type        = "PipeTranscribe"
description = "Transcribes the spoken notice"
inputs      = { notice = "Audio" }
output      = "Transcript"
model       = { model = "transcriber" }
speakers    = true
`;

/** Build a static spec, asserting it holds no error, and return it with its graph. */
function buildStatic(toml: string) {
  const { spec, diagnostics } = buildStaticGraphSpecFromToml(toml);
  expect(diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  expect(() => validateGraphSpec(spec)).not.toThrow();
  const { graphData } = buildGraph(spec, "bezier");
  return { spec, graphData };
}

function blueprintOf(spec: GraphSpec, pipeCode: string): PipeBlueprintUnion | undefined {
  const node = spec.nodes.find((candidate) => candidate.pipe_code === pipeCode);
  expect(node).toBeDefined();
  return resolveNodeBlueprint(spec, node!);
}

describe("a static graph holding a PipeTranscribe", () => {
  it("validates and draws the step as a card, with its speakers and language", () => {
    const { graphData } = buildStatic(TRANSCRIBE_BUNDLE);
    const cards = graphData.nodes.filter((node) => node.data.pipeType === "PipeTranscribe");
    expect(cards).toHaveLength(1);
    expect(cards[0].data.pipeCardData).toMatchObject({
      pipeCode: "transcribe_call",
      inputs: [{ name: "call", concept: "Audio" }],
      outputs: [{ concept: "Transcript" }],
      audio: { kind: "transcription", speakers: true, language: "fr" },
    });
  });

  it("normalizes the authored fields into the runtime's registry shape", () => {
    const { spec } = buildStatic(TRANSCRIBE_BUNDLE);
    expect(blueprintOf(spec, "transcribe_call")).toMatchObject({
      type: "PipeTranscribe",
      pipe_category: "PipeOperator",
      transcription_choice: "$transcribe-speakers",
      language: "fr",
      vocabulary: ["Saint-Malo", "capitainerie"],
      speakers: true,
    });
  });

  it("reads an absent language, vocabulary and speakers as their defaults", () => {
    const bare = TRANSCRIBE_BUNDLE.replace(/^(language|vocabulary|speakers)\s*=.*$/gm, "");
    const { spec } = buildStatic(bare);
    expect(blueprintOf(spec, "transcribe_call")).toMatchObject({
      language: null,
      vocabulary: null,
      speakers: false,
    });
  });

  it("resolves Audio and Transcript to the natives, not stubs", () => {
    const { spec } = buildStatic(TRANSCRIBE_BUNDLE);
    const blueprint = blueprintOf(spec, "transcribe_call");
    expect(blueprint?.inputs.call.concept).toMatchObject({
      code: "Audio",
      domain_code: "native",
      description: "An audio recording",
      structure_class_name: "AudioContent",
    });
    expect(blueprint?.output.concept).toMatchObject({
      code: "Transcript",
      domain_code: "native",
      description: "The text of a recording, in segments",
      structure_class_name: "TranscriptContent",
    });
  });
});

describe("a static graph holding a PipeSpeechGen", () => {
  it("validates and draws the step as a card", () => {
    const { graphData } = buildStatic(SPEECH_GEN_BUNDLE);
    const cards = graphData.nodes.filter((node) => node.data.pipeType === "PipeSpeechGen");
    expect(cards).toHaveLength(1);
    expect(cards[0].data.pipeCardData?.outputs).toEqual([
      expect.objectContaining({ concept: "Audio" }),
    ]);
  });

  it("normalizes the authored fields into the runtime's registry shape", () => {
    const { spec } = buildStatic(SPEECH_GEN_BUNDLE);
    expect(blueprintOf(spec, "announce_departure")).toMatchObject({
      type: "PipeSpeechGen",
      pipe_category: "PipeOperator",
      text: "The $ferry_name ferry now leaves at $departure_time.",
      speech_gen_choice: "$speech-narration",
      voice: null,
      speed: 0.9,
      output_format: "mp3",
    });
  });
});

describe("a static graph holding both audio pipes in a sequence", () => {
  it("draws both steps, joined by the recording the first one speaks", () => {
    const { spec, graphData } = buildStatic(ROUND_TRIP_BUNDLE);
    const pipeTypes = graphData.nodes.map((node) => node.data.pipeType).filter(Boolean);
    expect(pipeTypes).toEqual(expect.arrayContaining(["PipeSpeechGen", "PipeTranscribe"]));
    expect(blueprintOf(spec, "speak_notice")).toMatchObject({ voice: "harbour" });
    expect(blueprintOf(spec, "hear_notice")).toMatchObject({
      transcription_choice: { model: "transcriber" },
      speakers: true,
    });
  });

  it("draws both as steps in the simple style", () => {
    const { spec } = buildStatic(ROUND_TRIP_BUNDLE);
    const { nodes } = projectStyle(spec, "simple");
    const stepIds = nodes
      .filter((node) => node.data.simple?.kind === "step")
      .map((node) => node.id);
    for (const pipeCode of ["speak_notice", "hear_notice"]) {
      const node = spec.nodes.find((candidate) => candidate.pipe_code === pipeCode);
      expect(stepIds).toContain(node?.id);
    }
  });

  it("shows a speech step's text and voice in its simple detail, and a transcription's speakers", () => {
    const { spec } = buildStatic(ROUND_TRIP_BUNDLE);
    const projection = projectStyle(spec, "simple");
    const input = {
      graphspec: spec,
      nodes: projection.nodes,
      edges: projection.edges,
      valueFlows: projection.valueFlows ?? new Map(),
      runs: projection.runs ?? new Map(),
      frameContents: projection.analysis?.containmentTree ?? {},
    };
    const detailFor = (pipeCode: string) => {
      const id = spec.nodes.find((candidate) => candidate.pipe_code === pipeCode)?.id ?? "";
      const detail = buildSimpleNodeDetail(input, { kind: "node", id });
      if (detail?.kind !== "step") throw new Error(`expected a step for ${pipeCode}`);
      return detail;
    };
    const speak = detailFor("speak_notice");
    expect(speak.category).toBe(STEP_CATEGORY.SPEECH);
    expect(speak.instructions).toEqual({
      category: STEP_CATEGORY.SPEECH,
      text: "The $ferry_name ferry is boarding.",
    });
    expect(speak.audio).toEqual({ kind: "speech", voice: "harbour", voiceFrom: "method" });
    const hear = detailFor("hear_notice");
    expect(hear.category).toBe(STEP_CATEGORY.TRANSCRIPTION);
    expect(hear.instructions).toBeUndefined();
    expect(hear.audio).toEqual({ kind: "transcription", speakers: true, language: null });
  });

  it("puts each step's facts on its card", () => {
    const { graphData } = buildStatic(ROUND_TRIP_BUNDLE);
    const byType = new Map(graphData.nodes.map((node) => [node.data.pipeType, node]));
    expect(byType.get("PipeSpeechGen")?.data.pipeCardData?.audio).toEqual({
      kind: "speech",
      voice: "harbour",
      voiceFrom: "method",
    });
    expect(byType.get("PipeTranscribe")?.data.pipeCardData?.audio).toEqual({
      kind: "transcription",
      speakers: true,
      language: null,
    });
  });
});

describe("the TranscriptSegment native", () => {
  it("resolves as a native in a method that picks a segment out of a transcript", () => {
    const { spec } = buildStatic(SEGMENT_BUNDLE);
    expect(blueprintOf(spec, "pick_key_quote")?.output.concept).toMatchObject({
      code: "TranscriptSegment",
      domain_code: "native",
      description: "A stretch of a transcript",
    });
  });
});

// ─── A live-shaped graph, built by hand ─────────────────────────────────────
// No released runtime can run these pipes yet, so `make fixtures` cannot
// generate a run's graph. The registry entries below follow the runtime's
// serialization of both blueprints field for field; replace them with a
// generated pipeline fixture once the runtime is released.

function liveNode(
  id: string,
  pipeCode: string,
  pipeType: "PipeSpeechGen" | "PipeTranscribe",
  io: GraphSpecNode["io"],
): GraphSpecNode {
  return {
    id,
    kind: "operator",
    pipe_code: pipeCode,
    pipe_type: pipeType,
    description: `The ${pipeCode} step`,
    domain_code: "ferry_checks",
    status: "succeeded",
    io,
  };
}

/** A run of the round trip: the spoken notice, then its transcript. */
function makeLiveSpec(): GraphSpec {
  const audio = { name: "notice", concept: "Audio", digest: "audio1" };
  const text = { name: "ferry_name", concept: "Text", digest: "text1" };
  const transcript = { name: "heard", concept: "Transcript", digest: "transcript1" };
  const base = {
    domain_code: "ferry_checks",
    description: "",
    activity: null,
    pipe_category: "PipeOperator" as const,
  };
  const audioSpec = {
    concept: {
      code: "Audio",
      domain_code: "native",
      description: "An audio recording",
      structure_class_name: "AudioContent",
      refines: null,
    },
  };
  const transcriptSpec = {
    concept: {
      code: "Transcript",
      domain_code: "native",
      description: "The text of a recording, in segments",
      structure_class_name: "TranscriptContent",
      refines: null,
    },
  };
  return {
    graph_id: "run1",
    meta: { format: "mthds", mode: "live" },
    nodes: [
      liveNode("run1:speak", "speak_notice", "PipeSpeechGen", {
        inputs: [text],
        outputs: [audio],
      }),
      liveNode("run1:hear", "hear_notice", "PipeTranscribe", {
        inputs: [audio],
        outputs: [transcript],
      }),
    ],
    edges: [{ id: "e1", source: "run1:speak", target: "run1:hear", kind: "data" }],
    pipe_registry: {
      "ferry_checks.speak_notice": {
        ...base,
        type: "PipeSpeechGen",
        code: "speak_notice",
        inputs: {},
        output: audioSpec,
        text: "The $ferry_name ferry is boarding.",
        speech_gen_choice: "speech-model",
        voice: null,
        speed: null,
        output_format: "mp3",
      },
      "ferry_checks.hear_notice": {
        ...base,
        type: "PipeTranscribe",
        code: "hear_notice",
        inputs: { notice: audioSpec },
        output: transcriptSpec,
        transcription_choice: "transcriber",
        language: null,
        vocabulary: null,
        speakers: false,
      },
    },
  };
}

describe("a live-shaped graph holding both audio pipes", () => {
  it("validates instead of refusing the graph", () => {
    expect(() => validateGraphSpec(makeLiveSpec())).not.toThrow();
  });

  it("draws each step as a card of its own, joined by the recording", () => {
    const spec = makeLiveSpec();
    const { graphData } = buildGraph(spec, "bezier");
    const byType = new Map(graphData.nodes.map((node) => [node.data.pipeType, node]));
    expect(byType.get("PipeSpeechGen")?.data.pipeCardData).toMatchObject({
      pipeCode: "speak_notice",
      status: "succeeded",
    });
    expect(byType.get("PipeTranscribe")?.data.pipeCardData).toMatchObject({
      pipeCode: "hear_notice",
      inputs: [{ name: "notice", concept: "Audio" }],
    });
    const audioStuff = graphData.nodes.find((node) => node.id === "stuff_audio1");
    expect(audioStuff).toBeDefined();
  });

  it("finds each step's blueprint in the registry", () => {
    const spec = makeLiveSpec();
    const [speak, hear] = spec.nodes;
    expect(resolveNodeBlueprint(spec, speak)?.type).toBe("PipeSpeechGen");
    expect(resolveNodeBlueprint(spec, hear)?.type).toBe("PipeTranscribe");
  });

  it("names in the simple detail the voice a run spoke with, which its preset chose", () => {
    const spec = makeLiveSpec();
    const [speak] = spec.nodes;
    const registry = spec.pipe_registry ?? {};
    const blueprint = registry["ferry_checks.speak_notice"];
    if (blueprint?.type !== "PipeSpeechGen") throw new Error("expected the speech blueprint");
    registry["ferry_checks.speak_notice"] = {
      ...blueprint,
      speech_gen_choice: "$speech-narration",
    };
    speak.execution_data = { job_params: { voice: "en-US-AvaNeural", output_format: "mp3" } };
    const projection = projectStyle(spec, "simple");
    const detail = buildSimpleNodeDetail(
      {
        graphspec: spec,
        nodes: projection.nodes,
        edges: projection.edges,
        valueFlows: projection.valueFlows ?? new Map(),
        runs: projection.runs ?? new Map(),
        frameContents: projection.analysis?.containmentTree ?? {},
      },
      { kind: "node", id: speak.id },
    );
    if (detail?.kind !== "step") throw new Error("expected a step");
    expect(detail.audio).toEqual({ kind: "speech", voice: "en-US-AvaNeural", voiceFrom: "run" });
  });
});

describe("the words for the audio steps", () => {
  it("shows both as steps of a run, never as plumbing", () => {
    expect(isPlumbingStep("PipeTranscribe")).toBe(false);
    expect(isPlumbingStep("PipeSpeechGen")).toBe(false);
  });

  it("gives each its own category in the simple style, as an image step has", () => {
    expect(STEP_CATEGORY_BY_PIPE_TYPE.PipeTranscribe).toBe(STEP_CATEGORY.TRANSCRIPTION);
    expect(STEP_CATEGORY_BY_PIPE_TYPE.PipeSpeechGen).toBe(STEP_CATEGORY.SPEECH);
    expect(STEP_CATEGORY_WORDS.transcription).toBe("Transcription");
    expect(STEP_CATEGORY_WORDS.speech).toBe("Speech");
  });
});
