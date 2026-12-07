import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { GRAPH_STYLE, GRAPH_THEME } from "@graph/types";
import { GraphViewer } from "../GraphViewer";
import { waitForGraphRender } from "./storyTestUtils";

/**
 * The two audio steps, each with a look of its own: a method that transcribes a
 * meeting and writes its minutes, and one that writes a summary and reads it
 * aloud. In the simple style a transcription step reads "Transcription" under a
 * waveform and a speech step "Speech" under a speaker, and the detail panel
 * names what matters about each: whether speakers are told apart and the
 * language, the voice and the text spoken. In the detailed style each has a
 * card of its own, its badge marked with the same icon, and a row naming those
 * settings (`docs/graph-styles.md`, `docs/static-graph.md`).
 */
const meta = {
  title: "Graph - static/Valid/Audio steps",
  component: GraphViewer,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div style={{ width: "100%", height: "100vh", position: "relative" }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GraphViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A method that transcribes: a meeting's recording becomes its minutes. */
const MINUTES_BUNDLE = `
domain      = "meetings"
description = "Turning a meeting's recording into its minutes"
main_pipe   = "minutes_from_recording"

[concept.Minutes]
description = "What a meeting decided, and who does what next"

[pipe.minutes_from_recording]
type        = "PipeSequence"
description = "Writes the minutes of a recorded meeting"
inputs      = { recording = "Audio" }
output      = "Minutes"
steps       = [
  { pipe = "transcribe_recording", result = "transcript" },
  { pipe = "write_minutes", result = "minutes" },
]

[pipe.transcribe_recording]
type        = "PipeTranscribe"
description = "Transcribe the recording"
inputs      = { recording = "Audio" }
output      = "Transcript"
language    = "fr"
speakers    = true

[pipe.write_minutes]
type        = "PipeLLM"
description = "Write the minutes"
inputs      = { transcript = "Transcript" }
output      = "Minutes"
prompt      = "Write the minutes of this meeting: @transcript"
`;

/** A method that speaks: a policy becomes a summary read aloud. */
const BRIEFING_BUNDLE = `
domain      = "briefing"
description = "Reading a document's summary aloud"
main_pipe   = "spoken_summary"

[pipe.spoken_summary]
type        = "PipeSequence"
description = "Turns a document into a spoken summary"
inputs      = { document = "Text" }
output      = "Audio"
steps       = [
  { pipe = "write_summary", result = "summary" },
  { pipe = "read_aloud", result = "spoken" },
]

[pipe.write_summary]
type        = "PipeLLM"
description = "Write the summary to be read"
inputs      = { document = "Text" }
output      = "Text"
prompt      = "Summarize this document in sentences that sound right aloud: @document"

[pipe.read_aloud]
type        = "PipeSpeechGen"
description = "Read it aloud"
inputs      = { summary = "Text" }
output      = "Audio"
text        = "$summary"
voice       = "Emma"
`;

const MINUTES = { graphSpec: buildStaticGraphSpecFromToml(MINUTES_BUNDLE).spec };
const BRIEFING = { graphSpec: buildStaticGraphSpecFromToml(BRIEFING_BUNDLE).spec };

const simple = {
  graphStyle: GRAPH_STYLE.SIMPLE,
  initialDirection: "LR" as const,
  theme: GRAPH_THEME.LIGHT,
};

const detailed = {
  graphStyle: GRAPH_STYLE.DETAILED,
  initialDirection: "LR" as const,
  initialShowControllers: true,
  theme: GRAPH_THEME.LIGHT,
};

/** The canvas node whose own text holds `title`. */
async function nodeTitled(canvasElement: HTMLElement, title: string): Promise<HTMLElement> {
  await waitForGraphRender(canvasElement);
  return waitFor(() => {
    const node = Array.from(canvasElement.querySelectorAll<HTMLElement>(".react-flow__node")).find(
      (n) => n.textContent?.includes(title),
    );
    if (!node) throw new Error(`no node titled ${title}`);
    return node;
  });
}

/** The open simple detail panel. */
async function simplePanel(canvasElement: HTMLElement) {
  const el = await waitFor(() => {
    const found = canvasElement.querySelector<HTMLElement>(".detail-panel-content .simple-detail");
    if (!found) throw new Error("no simple detail panel");
    return found;
  });
  return within(el);
}

/** The pairs of a definition list, as text. */
function facts(panel: HTMLElement): [string, string][] {
  const list = panel.querySelector(".simple-detail-facts");
  if (!list) return [];
  const terms = Array.from(list.querySelectorAll("dt"));
  return terms.map((dt) => [dt.textContent ?? "", dt.nextElementSibling?.textContent ?? ""]);
}

/** The transcription step reads as one, and its panel says speakers are told apart, in French. */
async function playTranscription({ canvasElement }: { canvasElement: HTMLElement }) {
  const step = await nodeTitled(canvasElement, "Transcribe the recording");
  await expect(step.querySelector(".simple-step--transcription")).not.toBeNull();
  await expect(within(step).getByText("Transcription")).toBeInTheDocument();
  await userEvent.click(step);
  const panel = await simplePanel(canvasElement);
  await expect(panel.getByText("How it works")).toBeInTheDocument();
  const el = canvasElement.querySelector<HTMLElement>(".simple-detail")!;
  await expect(facts(el)).toEqual([
    ["Speakers", "Told apart: each part of the transcript says who spoke"],
    ["Language", "French (fr)"],
  ]);
}

/** The speech step reads as one, and its panel names its voice and folds the text it speaks. */
async function playSpeech({ canvasElement }: { canvasElement: HTMLElement }) {
  const step = await nodeTitled(canvasElement, "Read it aloud");
  await expect(step.querySelector(".simple-step--speech")).not.toBeNull();
  await expect(within(step).getByText("Speech")).toBeInTheDocument();
  await userEvent.click(step);
  const panel = await simplePanel(canvasElement);
  const el = canvasElement.querySelector<HTMLElement>(".simple-detail")!;
  await expect(facts(el)).toEqual([["Voice", "Emma"]]);
  const spoken = panel.getByText("What is spoken");
  await userEvent.click(spoken);
  await expect(panel.getByText("$summary")).toBeInTheDocument();
}

/** A method that transcribes, in the simple style. */
export const TranscriptionSimple: Story = {
  args: { ...simple, graph: MINUTES },
  play: playTranscription,
};

/** The same, in the dark theme. */
export const TranscriptionSimpleDark: Story = {
  args: { ...simple, graph: MINUTES, theme: GRAPH_THEME.DARK },
  play: playTranscription,
};

/** A method that speaks, in the simple style. */
export const SpeechSimple: Story = {
  args: { ...simple, graph: BRIEFING },
  play: playSpeech,
};

/** The same, in the dark theme. */
export const SpeechSimpleDark: Story = {
  args: { ...simple, graph: BRIEFING, theme: GRAPH_THEME.DARK },
  play: playSpeech,
};

/** The pipe card of `pipeCode`, once drawn. */
async function cardOf(canvasElement: HTMLElement, pipeCode: string): Promise<HTMLElement> {
  return waitFor(
    () => {
      const card = Array.from(canvasElement.querySelectorAll<HTMLElement>(".pipe-card")).find(
        (el) => el.textContent?.includes(pipeCode),
      );
      if (!card) throw new Error(`no ${pipeCode} card`);
      return card;
    },
    { timeout: 10000 },
  );
}

/** The detailed style: each audio step on a card of its own, its settings in a row of chips. */
async function playDetailedTranscription({ canvasElement }: { canvasElement: HTMLElement }) {
  const card = await cardOf(canvasElement, "transcribe_recording");
  await expect(card).toHaveClass("pipe-card--audio");
  await expect(card.querySelector(".pipe-card-badge--audio .pipe-card-badge-icon")).not.toBeNull();
  await expect(within(card).getByText("speakers")).toBeInTheDocument();
  await expect(within(card).getByText("language: fr")).toBeInTheDocument();
}

async function playDetailedSpeech({ canvasElement }: { canvasElement: HTMLElement }) {
  const card = await cardOf(canvasElement, "read_aloud");
  await expect(card).toHaveClass("pipe-card--audio");
  await expect(card.querySelector(".pipe-card-badge--audio .pipe-card-badge-icon")).not.toBeNull();
  await expect(within(card).getByText("voice: Emma")).toBeInTheDocument();
}

/** A method that transcribes, in the detailed style. */
export const TranscriptionDetailed: Story = {
  args: { ...detailed, graph: MINUTES },
  play: playDetailedTranscription,
};

/** The same, in the dark theme. */
export const TranscriptionDetailedDark: Story = {
  args: { ...detailed, graph: MINUTES, theme: GRAPH_THEME.DARK },
  play: playDetailedTranscription,
};

/** A method that speaks, in the detailed style. */
export const SpeechDetailed: Story = {
  args: { ...detailed, graph: BRIEFING },
  play: playDetailedSpeech,
};

/** The same, in the dark theme. */
export const SpeechDetailedDark: Story = {
  args: { ...detailed, graph: BRIEFING, theme: GRAPH_THEME.DARK },
  play: playDetailedSpeech,
};
