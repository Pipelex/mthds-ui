import React from "react";
import type { AudioStepFacts } from "@graph/types";
import { audioStepChips } from "@graph/audioSteps";
import type { PipeCardBaseProps } from "./PipeCardBase";
import { PipeCardBase } from "./PipeCardBase";

// The cards of the two audio steps: the base card, its badge marked with what
// the step listens to or makes, and a row naming what matters about it, a
// speech step's voice, a transcription step's speakers and language, read from
// the blueprint into the payload's `audio` (`audioStepFacts`).

const BADGE_ICON_PROPS = {
  className: "pipe-card-badge-icon",
  viewBox: "0 0 24 24",
  width: 10,
  height: 10,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** A waveform: what a transcription step listens to. */
const WAVEFORM_ICON = (
  <svg {...BADGE_ICON_PROPS}>
    <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4" />
  </svg>
);

/** A speaker sending sound out: what a speech step makes. */
const SPEAKER_ICON = (
  <svg {...BADGE_ICON_PROPS}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
  </svg>
);

function AudioChips({ audio }: { audio: AudioStepFacts | undefined }) {
  const chips = audioStepChips(audio);
  if (chips.length === 0) return null;
  return (
    <div className="pipe-card-annotations pipe-card-audio-facts">
      {chips.map((chip) => (
        <span
          key={chip.key}
          className={`pipe-card-annotation pipe-card-annotation--audio pipe-card-annotation--${chip.key}`}
          title={chip.text}
        >
          <span className="pipe-card-annotation-text">{chip.text}</span>
        </span>
      ))}
    </div>
  );
}

/** A `PipeTranscribe`'s card: a waveform on its badge, and whether it tells speakers apart and in which language. */
export function PipeTranscribeCard({ data, children }: PipeCardBaseProps) {
  return (
    <PipeCardBase data={data} badgeIcon={WAVEFORM_ICON} variant="audio">
      <AudioChips audio={data.audio} />
      {children}
    </PipeCardBase>
  );
}

/** A `PipeSpeechGen`'s card: a speaker on its badge, and the voice it speaks with when the method names one. */
export function PipeSpeechGenCard({ data, children }: PipeCardBaseProps) {
  return (
    <PipeCardBase data={data} badgeIcon={SPEAKER_ICON} variant="audio">
      <AudioChips audio={data.audio} />
      {children}
    </PipeCardBase>
  );
}
