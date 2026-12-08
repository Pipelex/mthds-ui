// Experimental flowchart branch only: the icons the meaning marks draw. File
// badges as people know them from their desktop, an icon per value intent and
// per step task, and the small marks for stakes, metrics and evidence.

import React from "react";

import type { ChoiceOptionWords } from "@graph/types";
import { isOutcomeTone } from "@graph/types";
import type { FileFormat, PipeTask } from "@graph/styles/experimental/vocabulary";
import { ICON_PX } from "@graph/styles/experimental/experimentalMarks";

// ─── File badges ────────────────────────────────────────────────────────────

interface FileLook {
  label: string;
  colour: string;
  /** What the badge's tooltip calls it. */
  name: string;
}

const FILE_LOOKS: Record<FileFormat, FileLook> = {
  pdf: { label: "PDF", colour: "#d93025", name: "PDF" },
  docx: { label: "W", colour: "#2b579a", name: "Word document" },
  xlsx: { label: "X", colour: "#217346", name: "Excel workbook" },
  pptx: { label: "P", colour: "#c43e1c", name: "PowerPoint deck" },
  csv: { label: "CSV", colour: "#1e8e3e", name: "CSV table" },
  txt: { label: "TXT", colour: "#5f6368", name: "text file" },
  md: { label: "MD", colour: "#5f6368", name: "Markdown file" },
  html: { label: "</>", colour: "#e37400", name: "web page" },
  png: { label: "PNG", colour: "#8e44ad", name: "PNG image" },
  jpeg: { label: "JPG", colour: "#8e44ad", name: "JPEG image" },
  webp: { label: "WEBP", colour: "#8e44ad", name: "WebP image" },
  gif: { label: "GIF", colour: "#8e44ad", name: "GIF image" },
  svg: { label: "SVG", colour: "#8e44ad", name: "SVG image" },
  mp3: { label: "MP3", colour: "#00897b", name: "MP3 audio" },
  wav: { label: "WAV", colour: "#00897b", name: "WAV audio" },
  m4a: { label: "M4A", colour: "#00897b", name: "M4A audio" },
  ogg: { label: "OGG", colour: "#00897b", name: "OGG audio" },
};

/** A file as its desktop icon: a page with a folded corner, its format's colour and mark. */
export function FileBadge({ format, size = 22 }: { format: FileFormat; size?: number }) {
  const look = FILE_LOOKS[format];
  const fontSize = look.label.length > 2 ? 6.2 : 9;
  return (
    <svg
      className="experimental-file-badge"
      width={(size * 18) / 22}
      height={size}
      viewBox="0 0 18 22"
      role="img"
      aria-label={look.name}
    >
      <title>{look.name}</title>
      <path
        d="M1.5 1.5 H11.5 L16.5 6.5 V20.5 H1.5 Z"
        fill="#fff"
        stroke={look.colour}
        strokeWidth="1.2"
      />
      <path d="M11.5 1.5 V6.5 H16.5" fill="none" stroke={look.colour} strokeWidth="1.2" />
      <rect x="0" y="10" width="15" height="9" rx="1.5" fill={look.colour} />
      <text
        x="7.5"
        y="16.9"
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight="700"
        fontFamily="var(--font-sans, sans-serif)"
        fill="#fff"
      >
        {look.label}
      </text>
    </svg>
  );
}

/** The badges of a file-valued site: its formats, at most three. */
export function FileBadges({ formats, size }: { formats: readonly FileFormat[]; size?: number }) {
  return (
    <span className="experimental-file-badges">
      {formats.slice(0, 3).map((format) => (
        <FileBadge key={format} format={format} size={size} />
      ))}
    </span>
  );
}

// ─── Line icons ─────────────────────────────────────────────────────────────

function Line({
  children,
  label,
  size = 14,
}: {
  children: React.ReactNode;
  label: string;
  size?: number;
}) {
  return (
    <svg
      className="experimental-line-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      {children}
    </svg>
  );
}

const INTENT_PATHS: Record<string, { label: string; d: React.ReactNode }> = {
  photo: {
    label: "a photo",
    d: (
      <>
        <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </>
    ),
  },
  scan: {
    label: "a scan",
    d: (
      <>
        <path d="M6 3h9l3 3v15H6z" />
        <path d="M3 13h18" />
      </>
    ),
  },
  screenshot: {
    label: "a screenshot",
    d: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 9h18M6 6.5h.01M8.5 6.5h.01" />
      </>
    ),
  },
  code: {
    label: "code",
    d: (
      <path d="M8 4c-2 0-2 2-2 4s-2 4-2 4 2 0 2 4 0 4 2 4M16 4c2 0 2 2 2 4s2 4 2 4-2 0-2 4 0 4-2 4" />
    ),
  },
  identifier: { label: "an identifier", d: <path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16" /> },
  question: {
    label: "a question",
    d: (
      <>
        <path d="M9 9a3 3 0 1 1 4 2.8c-.8.4-1 1-1 2.2" />
        <path d="M12 18h.01" />
        <circle cx="12" cy="12" r="10" />
      </>
    ),
  },
  rating: {
    label: "a rating",
    d: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  },
  webpage: {
    label: "a web page",
    d: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
      </>
    ),
  },
  prose: { label: "prose", d: <path d="M4 6h16M4 10h16M4 14h16M4 18h10" /> },
  label: {
    label: "a label",
    d: (
      <>
        <path d="M3 12V4h8l10 10-8 8z" />
        <path d="M7.5 7.5h.01" />
      </>
    ),
  },
  quantity: {
    label: "a quantity",
    d: <path d="M5 8h3v10M5 18h6M13 8h4l-4 5h3a2.5 2.5 0 1 1-2.5 3" />,
  },
};

/** The icon of a value's intent, or nothing for an intent without one. */
export function IntentIcon({ intent, size }: { intent: string | null; size?: number }) {
  const look = intent ? INTENT_PATHS[intent] : undefined;
  if (!look) return null;
  return (
    <Line label={look.label} size={size}>
      {look.d}
    </Line>
  );
}

const TASK_PATHS: Record<PipeTask, { label: string; d: React.ReactNode }> = {
  extraction: { label: "pulls facts out", d: <path d="M6 3l6 12M18 3l-6 12M12 15v6M9 21h6" /> },
  classification: { label: "sorts into kinds", d: <path d="M3 4h18l-7 8v7l-4 2v-9z" /> },
  scoring: {
    label: "rates on a scale",
    d: (
      <>
        <path d="M4 17a8 8 0 1 1 16 0" />
        <path d="m12 17 4-5" />
      </>
    ),
  },
  comparison: {
    label: "compares",
    d: <path d="M12 3v18M7 21h10M4 7h16M4 7l-2 6a3 3 0 0 0 6 0zM20 7l-2 6a3 3 0 0 0 6 0z" />,
  },
  decision: {
    label: "decides",
    d: <path d="M12 21V3M12 5h7l2 2.5-2 2.5h-7M12 12H5l-2 2.5L5 17h7" />,
  },
  summarization: { label: "summarizes", d: <path d="M3 6h18M6 11h12M9 16h6M11 21h2" /> },
  writing: { label: "writes", d: <path d="M17 3l4 4L8 20l-5 1 1-5z" /> },
  translation: {
    label: "translates",
    d: <path d="M4 5h8v6H8l-3 3v-3H4zM12 11h8v6h-1v3l-3-3h-4z" />,
  },
  transformation: {
    label: "reshapes",
    d: <path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4" />,
  },
  planning: {
    label: "plans",
    d: <path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" />,
  },
  verification: {
    label: "checks",
    d: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4" />,
  },
  ranking: { label: "ranks", d: <path d="M9 21V10h6v11M3 21v-6h6M15 21v-8h6M3 21h18" /> },
  calculation: {
    label: "calculates",
    d: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01" />
      </>
    ),
  },
  inspection: {
    label: "inspects",
    d: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m15.5 15.5 5 5" />
      </>
    ),
  },
};

/** The icon of a step's task, or nothing when no task is known. */
export function TaskIcon({ task, size }: { task: PipeTask | null; size?: number }) {
  if (!task) return null;
  const look = TASK_PATHS[task];
  return (
    <Line label={look.label} size={size}>
      {look.d}
    </Line>
  );
}

/** The words a task gives a step's header. */
export const TASK_WORDS: Record<PipeTask, string> = {
  extraction: "Extract",
  classification: "Sort",
  scoring: "Score",
  comparison: "Compare",
  decision: "Decide",
  summarization: "Summarize",
  writing: "Write",
  translation: "Translate",
  transformation: "Reshape",
  planning: "Plan",
  verification: "Check",
  ranking: "Rank",
  calculation: "Calculate",
  inspection: "Inspect",
};

/** The high-stakes mark: where a mistake costs most. */
export function StakesMark() {
  return (
    <span className="experimental-stakes" title="High stakes: a mistake here costs most">
      <Line label="high stakes" size={ICON_PX.header}>
        <path d="M12 3 2 20h20zM12 10v4M12 17h.01" />
      </Line>
    </span>
  );
}

export function MetricIcon() {
  return (
    <Line label="metrics" size={ICON_PX.foot}>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="m12 17 4-5" />
    </Line>
  );
}

export function EvidenceIcon() {
  return (
    <Line label="evidence" size={ICON_PX.foot}>
      <path d="M21 11.5 12.5 20a5 5 0 0 1-7-7L14 4.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L16 7.5" />
    </Line>
  );
}

/** A verdict's options in their tones: Approve · Investigate · Deny. */
export function VerdictChips({ options }: { options: readonly ChoiceOptionWords[] }) {
  return (
    <span className="experimental-verdict">
      {options.map((option) => (
        <span
          key={option.value}
          className={`experimental-verdict-chip experimental-tone--${isOutcomeTone(option.tone) ? option.tone : "neutral"}`}
          title={option.description ?? undefined}
        >
          {option.label ?? option.value.replaceAll("_", " ")}
        </span>
      ))}
    </span>
  );
}
