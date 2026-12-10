import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PipeCardBase } from "../PipeCardBase";
import { PipeSpeechGenCard, PipeTranscribeCard } from "../PipeAudioCards";
import { getPipeCardComponent } from "../pipeCardRegistry";
import type { PipeCardData } from "../pipeCardTypes";

function renderCard(data: PipeCardData): string {
  return renderToStaticMarkup(React.createElement(PipeCardBase, { data }));
}

const BASE_CARD: PipeCardData = {
  pipeCode: "route_candidate",
  pipeType: "PipeLLM",
  description: "Route the candidate",
  status: "scheduled",
  inputs: [{ name: "candidate", concept: "CandidateProfile" }],
  outputs: [{ name: "decision", concept: "Decision" }],
};

describe("PipeCardBase static chrome", () => {
  it("hides runtime status chrome for static cards and shows authored annotations", () => {
    const html = renderCard({
      ...BASE_CARD,
      graphMode: "static",
      tags: { outcome: "accepted", batch_multiplicity: "xmany" },
    });

    expect(html).toContain("pipe-card--static");
    expect(html).not.toContain("pipe-card-status-dot");
    expect(html).not.toContain("Scheduled");
    expect(html).toContain("outcome: accepted");
    expect(html).toContain("xmany");
  });

  it("keeps runtime status chrome for live and legacy cards", () => {
    for (const graphMode of ["live", undefined] as const) {
      const html = renderCard({ ...BASE_CARD, status: "running", graphMode });

      expect(html).toContain("pipe-card-status-dot");
      expect(html).toContain("pipe-card-status-dot--pulse");
      expect(html).toContain("Running");
    }
  });

  it("hides a dry run's status, which a mock run made up", () => {
    const html = renderCard({ ...BASE_CARD, status: "succeeded", graphMode: "dry" });

    expect(html).not.toContain("pipe-card-status-dot");
    expect(html).not.toContain("Succeeded");
    expect(html).not.toContain("pipe-card--static");
  });

  it("shows the status a host's statusMap gave a dry run's card", () => {
    const html = renderCard({
      ...BASE_CARD,
      status: "running",
      graphMode: "dry",
      statusOverlaid: true,
    });

    expect(html).toContain("pipe-card-status-dot--pulse");
    expect(html).toContain("Running");
  });

  it("paints the status from the palette, so a host's paletteColors re-themes it", () => {
    for (const [status, variable] of [
      ["succeeded", "--color-success"],
      ["failed", "--color-error"],
      ["running", "--color-accent"],
      ["scheduled", "--text-dim"],
    ] as const) {
      const html = renderCard({ ...BASE_CARD, status });
      expect(html, status).toContain(`background:var(${variable},`);
      expect(html, status).not.toMatch(/background:#/);
    }
  });
});

describe("PipeCardBase document format chip", () => {
  const DOC_GEN_CARD: PipeCardData = {
    ...BASE_CARD,
    pipeCode: "print_notice",
    pipeType: "PipeDocGen",
    outputs: [{ name: "notice_pdf", concept: "Document" }],
  };

  it("shows a document step's format in capitals beside its badge, named in its tooltip", () => {
    const html = renderCard({ ...DOC_GEN_CARD, docGenFormat: "xlsx" });

    expect(html).toContain(
      '<span class="pipe-card-format" title="Document format: xlsx">XLSX</span>',
    );
    // In the header, right after the type badge and before the pipe code.
    expect(html.indexOf("DocGen")).toBeLessThan(html.indexOf("XLSX"));
    expect(html.indexOf("XLSX")).toBeLessThan(html.indexOf("print_notice"));
  });

  it("shows the format in every mode, unlike the static-only annotations", () => {
    for (const graphMode of ["static", "dry", "live"] as const) {
      expect(renderCard({ ...DOC_GEN_CARD, graphMode, docGenFormat: "pdf" })).toContain(">PDF<");
    }
  });

  it("shows no chip without a format", () => {
    expect(renderCard(DOC_GEN_CARD)).not.toContain("pipe-card-format");
  });
});

describe("the audio steps' cards", () => {
  const SPEECH_CARD: PipeCardData = {
    ...BASE_CARD,
    pipeCode: "read_aloud",
    pipeType: "PipeSpeechGen",
    inputs: [{ name: "summary", concept: "Text" }],
    outputs: [{ name: "spoken", concept: "Audio" }],
    audio: { kind: "speech", voice: "Emma", voiceFrom: "method" },
  };
  const TRANSCRIBE_CARD: PipeCardData = {
    ...BASE_CARD,
    pipeCode: "transcribe_call",
    pipeType: "PipeTranscribe",
    inputs: [{ name: "call", concept: "Audio" }],
    outputs: [{ name: "transcript", concept: "Transcript" }],
    audio: { kind: "transcription", speakers: true, language: "fr" },
  };

  function render(component: typeof PipeSpeechGenCard, data: PipeCardData): string {
    return renderToStaticMarkup(React.createElement(component, { data }));
  }

  it("are registered for their pipe types in place of the base card", () => {
    expect(getPipeCardComponent("PipeSpeechGen")).toBe(PipeSpeechGenCard);
    expect(getPipeCardComponent("PipeTranscribe")).toBe(PipeTranscribeCard);
    expect(getPipeCardComponent("PipeLLM")).toBe(PipeCardBase);
  });

  it("mark the badge with an icon and the card as an audio step", () => {
    for (const [component, data, word] of [
      [PipeSpeechGenCard, SPEECH_CARD, "SpeechGen"],
      [PipeTranscribeCard, TRANSCRIBE_CARD, "Transcribe"],
    ] as const) {
      const html = render(component, data);
      expect(html).toContain("pipe-card--audio");
      expect(html).toMatch(
        new RegExp(
          `class="pipe-card-badge pipe-card-badge--audio"><svg class="pipe-card-badge-icon"[^]*</svg>${word}</span>`,
        ),
      );
    }
  });

  it("name a speech step's voice, and add no row when it uses the model's default", () => {
    expect(render(PipeSpeechGenCard, SPEECH_CARD)).toContain(">voice: Emma<");
    const unvoiced = render(PipeSpeechGenCard, {
      ...SPEECH_CARD,
      audio: { kind: "speech", voice: null, voiceFrom: "model" },
    });
    expect(unvoiced).not.toContain("pipe-card-audio-facts");
  });

  it("name a transcription step's speakers and language", () => {
    const html = render(PipeTranscribeCard, TRANSCRIBE_CARD);
    expect(html).toContain(">speakers<");
    expect(html).toContain(">language: fr<");
  });

  it("leave the base card unchanged for any other step", () => {
    const html = renderCard(BASE_CARD);
    expect(html).not.toContain("pipe-card--audio");
    expect(html).not.toContain("pipe-card-badge-icon");
    expect(html).toContain('<span class="pipe-card-badge">LLM</span>');
  });
});
