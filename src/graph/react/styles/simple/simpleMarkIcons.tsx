// The icons the simple style's meaning marks draw. File
// badges as people know them from their desktop, an icon per value intent and
// per step task, and the small marks for stakes, metrics and evidence.

import React from "react";

import type { ChoiceOptionWords } from "@graph/types";
import { isOutcomeTone } from "@graph/types";
import type { FileFormat, IntentWord, PipeTask } from "@graph/styles/simple/vocabularies";
import { hasIntentIcon } from "@graph/styles/simple/vocabularies";
import type { MetricKind } from "@graph/styles/simple/meaning";
import { ICON_PX, fileBadgeSplit, fileMoreWords } from "@graph/styles/simple/simpleMarks";
import { ColorIcon } from "./simpleColorIcons";
import type { FluentColorIconName } from "./fluentColorIcons";

// ─── File badges ────────────────────────────────────────────────────────────

/** What a file looks like inside: the picture its page carries. */
type FileKind = "text" | "sheet" | "slides" | "pdf" | "code" | "image" | "audio";

interface FileLook {
  kind: FileKind;
  /** Its colour, from the light top of its gradient to the dark bottom. */
  light: string;
  dark: string;
  /** The letter on an office document's tile, or the word on another file's band. */
  tile?: string;
  band?: string;
  /** What the badge's tooltip calls it. */
  name: string;
}

const BLUE = { light: "#3b8fe8", dark: "#185abd" };
const GREEN = { light: "#2fbf71", dark: "#107c41" };
const ORANGE = { light: "#ff8a5c", dark: "#c43e1c" };
const RED = { light: "#f2585a", dark: "#c11f2b" };
const GREY = { light: "#8f99aa", dark: "#596476" };
const INK = { light: "#5c6675", dark: "#2c3440" };
const AMBER = { light: "#ffac4d", dark: "#e3600b" };
const TEAL = { light: "#3ad4bf", dark: "#0e7a6c" };
const SKY = { light: "#7cc8ff", dark: "#3b6fe0" };

const FILE_LOOKS: Record<FileFormat, FileLook> = {
  pdf: { kind: "pdf", ...RED, band: "PDF", name: "PDF" },
  docx: { kind: "text", ...BLUE, tile: "W", name: "Word document" },
  xlsx: { kind: "sheet", ...GREEN, tile: "X", name: "Excel workbook" },
  pptx: { kind: "slides", ...ORANGE, tile: "P", name: "PowerPoint deck" },
  csv: { kind: "sheet", ...GREEN, band: "CSV", name: "CSV table" },
  txt: { kind: "text", ...GREY, band: "TXT", name: "text file" },
  md: { kind: "text", ...INK, band: "MD", name: "Markdown file" },
  html: { kind: "code", ...AMBER, band: "HTML", name: "web page" },
  png: { kind: "image", ...SKY, name: "PNG image" },
  jpeg: { kind: "image", ...SKY, name: "JPEG image" },
  webp: { kind: "image", ...SKY, name: "WebP image" },
  gif: { kind: "image", ...SKY, name: "GIF image" },
  svg: { kind: "image", ...SKY, name: "SVG image" },
  mp3: { kind: "audio", ...TEAL, name: "MP3 audio" },
  wav: { kind: "audio", ...TEAL, name: "WAV audio" },
  m4a: { kind: "audio", ...TEAL, name: "M4A audio" },
  ogg: { kind: "audio", ...TEAL, name: "OGG audio" },
};

const PAGE = "M7 1h11.6L26 8.4V28a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z";
const FOLD = "M18.6 1v5.1a2.3 2.3 0 0 0 2.3 2.3H26z";
const BAND = "M4 23h22v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z";

/** The picture on the page, in the format's colour; `bottom` bounds the room it has. */
function FileContent({ look, fill, bottom }: { look: FileLook; fill: string; bottom: number }) {
  const left = look.tile ? 15 : 8;
  const right = 22.5;
  switch (look.kind) {
    case "text":
    case "pdf": {
      const rows: number[] = [];
      for (let y = 11; y + 1.6 <= bottom; y += 3.2) rows.push(y);
      return (
        <>
          {rows.map((y, i) => (
            <rect
              key={y}
              x={left}
              y={y}
              width={(right - left) * (i === rows.length - 1 ? 0.6 : i === 0 ? 0.75 : 1)}
              height={1.6}
              rx={0.8}
              fill={look.kind === "pdf" ? "#c6ccd6" : fill}
              opacity={look.kind === "pdf" ? 1 : 0.85}
            />
          ))}
        </>
      );
    }
    case "sheet": {
      const cols = 3;
      const top = 10.5;
      const rows = Math.max(2, Math.floor((bottom - top) / 3));
      const w = (right - left) / cols;
      const cells: React.ReactNode[] = [];
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++)
          cells.push(
            <rect
              key={`${r}-${c}`}
              x={left + c * w + 0.3}
              y={top + r * 3 + 0.3}
              width={w - 0.6}
              height={2.4}
              rx={0.5}
              fill={fill}
              opacity={r === 0 ? 1 : 0.35}
            />,
          );
      return <>{cells}</>;
    }
    case "slides":
      return (
        <>
          <rect
            x={left - 0.5}
            y={10.5}
            width={right - left + 1}
            height={8}
            rx={1.2}
            fill={fill}
            opacity={0.25}
          />
          <path d={`M${left + 2.2} 16.5v-3.2a2.2 2.2 0 1 0 2.2 2.2h-2.2z`} fill={fill} />
          <rect
            x={left + 1}
            y={20.5}
            width={right - left - 2}
            height={1.6}
            rx={0.8}
            fill={fill}
            opacity={0.6}
          />
          <rect
            x={left + 1}
            y={23.7}
            width={(right - left) * 0.5}
            height={1.6}
            rx={0.8}
            fill={fill}
            opacity={0.6}
          />
        </>
      );
    case "code":
      return (
        <path
          d="M12 12.5 8.8 16l3.2 3.5M18 12.5l3.2 3.5-3.2 3.5M16.2 11.5l-2.4 9"
          fill="none"
          stroke={fill}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case "image":
      return null;
    case "audio": {
      const bars = [3, 6, 10, 7, 12, 8, 4, 6];
      return (
        <>
          {bars.map((h, i) => (
            <rect
              key={i}
              x={7.6 + i * 1.9}
              y={19 - h / 2}
              width={1.2}
              height={h}
              rx={0.6}
              fill={fill}
            />
          ))}
        </>
      );
    }
  }
}

/** A file as a desktop shows it: a page with a folded corner and its format's picture, tile or band. */
export function FileBadge({ format, size = 22 }: { format: FileFormat; size?: number }) {
  const look = FILE_LOOKS[format];
  const raw = React.useId();
  const p = `fb${raw.replace(/[^a-zA-Z0-9]/g, "")}`;
  const ink = `url(#${p}ink)`;
  const isImage = look.kind === "image";
  return (
    <svg
      className="simple-file-badge"
      width={(size * 28) / 32}
      height={size}
      viewBox="0 0 28 32"
      role="img"
      aria-label={look.name}
    >
      <title>{look.name}</title>
      <defs>
        <linearGradient id={`${p}page`} x1="0" y1="1" x2="0" y2="31" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#eef1f6" />
        </linearGradient>
        <linearGradient
          id={`${p}fold`}
          x1="19"
          y1="1"
          x2="25"
          y2="8"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#eef1f5" />
          <stop offset="1" stopColor="#c8d0db" />
        </linearGradient>
        <linearGradient id={`${p}ink`} x1="0" y1="8" x2="0" y2="31" gradientUnits="userSpaceOnUse">
          <stop stopColor={look.light} />
          <stop offset="1" stopColor={look.dark} />
        </linearGradient>
        {isImage && (
          <clipPath id={`${p}clip`}>
            <path d={PAGE} />
          </clipPath>
        )}
      </defs>
      <path d={PAGE} transform="translate(0 0.9)" fill="#0f172a" opacity="0.14" />
      <path
        d={PAGE}
        fill={`url(#${p}page)`}
        stroke="#0f172a"
        strokeOpacity="0.16"
        strokeWidth="0.6"
      />
      {isImage ? (
        <g clipPath={`url(#${p}clip)`}>
          <rect x="4" y="10" width="22" height="21" fill={ink} />
          <circle cx="20" cy="14.5" r="2.4" fill="#ffd54a" />
          <path d="M4 31V24l6.5-7 5.5 6 3-3 7 6.5V31z" fill="#2e9f6b" />
          <path d="M4 31v-4l6.5-6 9 10z" fill="#1f7f55" />
        </g>
      ) : (
        <FileContent look={look} fill={ink} bottom={look.band ? 21.5 : 27} />
      )}
      <path d={FOLD} fill={`url(#${p}fold)`} />
      {look.band && (
        <>
          <path d={BAND} fill={ink} />
          <text
            x="15"
            y="29.4"
            textAnchor="middle"
            fontSize={look.band.length > 3 ? 5.6 : 6.6}
            fontWeight="800"
            letterSpacing="0.2"
            fontFamily="var(--font-sans, system-ui, sans-serif)"
            fill="#fff"
          >
            {look.band}
          </text>
        </>
      )}
      {look.tile && (
        <>
          <rect
            x="0.6"
            y="14.6"
            width="13"
            height="13"
            rx="2.6"
            transform="translate(0 0.6)"
            fill="#0f172a"
            opacity="0.18"
          />
          <rect x="0.6" y="14.6" width="13" height="13" rx="2.6" fill={ink} />
          <text
            x="7.1"
            y="24.5"
            textAnchor="middle"
            fontSize="9.6"
            fontWeight="800"
            fontFamily="var(--font-sans, system-ui, sans-serif)"
            fill="#fff"
          >
            {look.tile}
          </text>
        </>
      )}
    </svg>
  );
}

/** Every format a site accepts, in words: "PDF, Word document or Excel workbook". */
export function fileFormatsWords(formats: readonly FileFormat[]): string {
  const names = formats.map((format) => FILE_LOOKS[format].name);
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`
    : (names[0] ?? "");
}

/**
 * The badges of a file-valued site, one per format it accepts. Past
 * `FILE_BADGES_SHOWN`, the last badge gives way to a "+N" mark whose
 * accessible name and tooltip list every format the site accepts.
 */
export function FileBadges({ formats, size }: { formats: readonly FileFormat[]; size?: number }) {
  const { badges, more } = fileBadgeSplit(formats.length);
  const every = fileFormatsWords(formats);
  return (
    <span className="simple-file-badges">
      {formats.slice(0, badges).map((format) => (
        <FileBadge key={format} format={format} size={size} />
      ))}
      {more > 0 && (
        <span className="simple-file-more" role="img" aria-label={`Any of: ${every}`} title={every}>
          {fileMoreWords(more)}
        </span>
      )}
    </span>
  );
}

// ─── Intent and task icons ──────────────────────────────────────────────────

const INTENT_ICONS: Record<IntentWord, { label: string; icon: FluentColorIconName }> = {
  photo: { label: "a photo", icon: "camera" },
  scan: { label: "a scan", icon: "scan_type" },
  screenshot: { label: "a screenshot", icon: "content_view" },
  code: { label: "code", icon: "code" },
  identifier: { label: "an identifier", icon: "number_symbol_square" },
  question: { label: "a question", icon: "question_circle" },
  rating: { label: "a rating", icon: "star" },
  webpage: { label: "a web page", icon: "globe" },
  prose: { label: "prose", icon: "document_text" },
  label: { label: "a label", icon: "bookmark" },
  quantity: { label: "a quantity", icon: "data_bar_vertical_ascending" },
};

/**
 * The icon of a value's intent, or nothing for an intent without one. The
 * word is the author's, so it is checked against the vocabulary before it is
 * looked up: a word such as `constructor` must not reach an object's prototype.
 */
export function IntentIcon({ intent, size = 18 }: { intent: string | null; size?: number }) {
  if (!hasIntentIcon(intent)) return null;
  const look = INTENT_ICONS[intent];
  return <ColorIcon name={look.icon} size={size} label={look.label} />;
}

const TASK_ICONS: Record<PipeTask, { label: string; icon: FluentColorIconName }> = {
  extraction: { label: "pulls facts out", icon: "scan_type" },
  classification: { label: "sorts into kinds", icon: "apps_list" },
  scoring: { label: "rates on a scale", icon: "gauge" },
  comparison: { label: "compares", icon: "poll" },
  decision: { label: "decides", icon: "approvals_app" },
  summarization: { label: "summarizes", icon: "text_bullet_list_square_sparkle" },
  writing: { label: "writes", icon: "drafts" },
  translation: { label: "translates", icon: "chat_multiple" },
  transformation: { label: "reshapes", icon: "design_ideas" },
  planning: { label: "plans", icon: "clipboard_task" },
  verification: { label: "checks", icon: "shield_checkmark" },
  ranking: { label: "ranks", icon: "trophy" },
  calculation: { label: "calculates", icon: "data_pie" },
  inspection: { label: "inspects", icon: "search_visual" },
  consolidation: { label: "consolidates", icon: "circle_multiple_hint_checkmark" },
};

/** The icon of a step's task, or nothing when no task is known. */
export function TaskIcon({ task, size = 16 }: { task: PipeTask | null; size?: number }) {
  if (!task) return null;
  const look = TASK_ICONS[task];
  return <ColorIcon name={look.icon} size={size} label={look.label} />;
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
  consolidation: "Consolidate",
};

/** The high-stakes mark, a flag: where a mistake costs most, not a problem. */
export function StakesMark() {
  return (
    <span className="simple-stakes" title="High stakes: a mistake here costs most">
      <ColorIcon name="flag" size={ICON_PX.header} label="high stakes" />
    </span>
  );
}

/**
 * A quiet line icon in the text's own colour, for the marks at a step's foot.
 * They stay grey on purpose: colour is spent on the file and category icons,
 * and a foot of colourful marks made the chart busy (v05, dropped in v06).
 */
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
      className="simple-line-icon"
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
      {children}
    </svg>
  );
}

/** A rating: a gauge, its needle on the dial. */
export function MetricIcon() {
  return (
    <Line label="rating" size={ICON_PX.foot}>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="m12 17 4-5" />
    </Line>
  );
}

function PercentIcon() {
  return (
    <Line label="percentage" size={ICON_PX.foot}>
      <path d="M19 5 5 19" />
      <circle cx="6.5" cy="6.5" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
    </Line>
  );
}

function DollarIcon() {
  return (
    <Line label="amount in dollars" size={ICON_PX.foot}>
      <path d="M12 2v20" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </Line>
  );
}

function EuroIcon() {
  return (
    <Line label="amount in euros" size={ICON_PX.foot}>
      <path d="M4 10h11" />
      <path d="M4 14h9" />
      <path d="M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2" />
    </Line>
  );
}

function PoundIcon() {
  return (
    <Line label="amount in pounds sterling" size={ICON_PX.foot}>
      <path d="M18 7a4 4 0 0 0-8 0v6.5c0 2.6-1.2 4.4-3 5.5h12" />
      <path d="M6.5 12.5H15" />
    </Line>
  );
}

/** A plain number, or metrics of several kinds: a ruler, for "measured". */
function RulerIcon() {
  return (
    <Line label="measure" size={ICON_PX.foot}>
      <rect x="2.5" y="7.5" width="19" height="9" rx="1.5" />
      <path d="M6.5 7.5v3M10.5 7.5v4.5M14.5 7.5v3M18 7.5v4.5" />
    </Line>
  );
}

/** Money in another currency: a coin, its rim and its face. */
function CoinIcon() {
  return (
    <Line label="amount of money" size={ICON_PX.foot}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
    </Line>
  );
}

function CountIcon() {
  return (
    <Line label="count" size={ICON_PX.foot}>
      <path d="M4 9h16" />
      <path d="M4 15h16" />
      <path d="M10 3 8 21" />
      <path d="m16 3-2 18" />
    </Line>
  );
}

// The gauge is a reading on a dial: a rating on its scale (v10; the star of
// v09 read as a favourite). A plain number gets the ruler.
const METRIC_ICONS: Record<MetricKind, () => React.ReactElement> = {
  rating: MetricIcon,
  percent: PercentIcon,
  usd: DollarIcon,
  eur: EuroIcon,
  gbp: PoundIcon,
  money: CoinIcon,
  count: CountIcon,
  number: RulerIcon,
};

/** A metric's icon by the kind of number it holds; the ruler when it says no more. */
export function MetricKindIcon({ kind }: { kind: MetricKind }) {
  const Glyph = METRIC_ICONS[kind];
  return <Glyph />;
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
    <span className="simple-verdict">
      {options.map((option) => (
        <span
          key={option.value}
          className={`simple-verdict-chip simple-tone--${isOutcomeTone(option.tone) ? option.tone : "neutral"}`}
          title={option.description ?? undefined}
        >
          {option.label ?? option.value.replaceAll("_", " ")}
        </span>
      ))}
    </span>
  );
}
