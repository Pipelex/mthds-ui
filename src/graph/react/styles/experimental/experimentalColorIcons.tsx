// Experimental flowchart branch only: the full-colour icons the experimental
// style draws, in the look of a current desktop. Most are Fluent UI System
// Icons' colour set (vendored in fluentColorIcons.ts); the few that set has no
// drawing for are drawn here in the same manner: soft gradients, no outline.

import React from "react";

import type { PipeStatus, StepCategory } from "@graph/types";
import { FLUENT_COLOR_ICONS, type FluentColorIconName } from "./fluentColorIcons";

/** A prefix that keeps one render's gradient ids from meeting another's. */
function useGradientPrefix(): string {
  return `xi${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
}

function escapeText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** One vendored Fluent colour icon, at any size; labelled when it says something on its own. */
export function ColorIcon({
  name,
  size,
  label,
}: {
  name: FluentColorIconName;
  size: number;
  label?: string;
}) {
  const prefix = useGradientPrefix();
  const drawing = FLUENT_COLOR_ICONS[name];
  const html = React.useMemo(() => {
    const body = drawing.body
      .replaceAll('id="', `id="${prefix}`)
      .replaceAll("url(#", `url(#${prefix}`);
    return label ? `<title>${escapeText(label)}</title>${body}` : body;
  }, [drawing, prefix, label]);
  return (
    <svg
      className="experimental-color-icon"
      width={size}
      height={size}
      viewBox={drawing.viewBox}
      fill="none"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

// ─── Drawn here, in the same manner ─────────────────────────────────────────

/** The AI mark: a warm sparkle, as the desktop's assistants draw it. */
export function AiSparkle({ size, label }: { size: number; label?: string }) {
  const p = useGradientPrefix();
  return (
    <svg
      className="experimental-color-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {label && <title>{label}</title>}
      <defs>
        <linearGradient id={`${p}a`} x1="4" y1="3" x2="18" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffcd0f" />
          <stop offset="0.55" stopColor="#fe8401" />
          <stop offset="1" stopColor="#e3426f" />
        </linearGradient>
        <linearGradient id={`${p}b`} x1="17" y1="1" x2="22" y2="8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffe06b" />
          <stop offset="1" stopColor="#fb9d1d" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${p}a)`}
        d="M10.3 3.6a.75.75 0 0 1 1.4 0l1.55 4.17a3 3 0 0 0 1.78 1.78l4.17 1.55a.75.75 0 0 1 0 1.4l-4.17 1.55a3 3 0 0 0-1.78 1.78l-1.55 4.17a.75.75 0 0 1-1.4 0l-1.55-4.17a3 3 0 0 0-1.78-1.78L2.8 12.5a.75.75 0 0 1 0-1.4l4.17-1.55a3 3 0 0 0 1.78-1.78z"
      />
      <path
        fill={`url(#${p}b)`}
        d="M19.2 1.4a.4.4 0 0 1 .75 0l.5 1.36c.1.27.31.48.58.58l1.36.5a.4.4 0 0 1 0 .75l-1.36.5a1 1 0 0 0-.58.58l-.5 1.36a.4.4 0 0 1-.75 0l-.5-1.36a1 1 0 0 0-.58-.58l-1.36-.5a.4.4 0 0 1 0-.75l1.36-.5a1 1 0 0 0 .58-.58z"
      />
    </svg>
  );
}

/** A decision: the flowchart's diamond, lit from the top left. */
function DecisionDiamond({ size }: { size: number }) {
  const p = useGradientPrefix();
  return (
    <svg
      className="experimental-color-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
    >
      <defs>
        <linearGradient id={`${p}a`} x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#29c3ff" />
          <stop offset="1" stopColor="#2052cb" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${p}a)`}
        d="M10.4 2.66a2.25 2.25 0 0 1 3.2 0l7.74 7.74a2.25 2.25 0 0 1 0 3.2l-7.74 7.74a2.25 2.25 0 0 1-3.2 0L2.66 13.6a2.25 2.25 0 0 1 0-3.2z"
      />
      <path fill="#fff" fillOpacity="0.9" d="M12 7.5 16.5 12 12 16.5 7.5 12z" />
    </svg>
  );
}

/** Skipped or canceled: a grey disc with a bar across. */
function GreyBarDisc({ size, label }: { size: number; label: string }) {
  const p = useGradientPrefix();
  return (
    <svg
      className="experimental-color-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <defs>
        <linearGradient id={`${p}a`} x1="5" y1="2" x2="19" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b9c0ca" />
          <stop offset="1" stopColor="#7a8494" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10" fill={`url(#${p}a)`} />
      <rect x="7" y="11" width="10" height="2" rx="1" fill="#fff" />
    </svg>
  );
}

// ─── What each icon stands for ──────────────────────────────────────────────

type Drawing = FluentColorIconName | "sparkle" | "diamond";

/** Each category's colour icon. Keyed by `StepCategory`, so a new category does not compile without one. */
const CATEGORY_DRAWINGS: Record<StepCategory, Drawing> = {
  ai: "sparkle",
  extract: "scan_type",
  image: "image",
  search: "search_sparkle",
  code: "code_block",
  template: "form",
  document: "document_text",
  judge: "ribbon_star",
  transcription: "mic",
  speech: "megaphone_loud",
  planned: "clock",
  steps: "list_bar",
  parallel: "apps",
  decision: "diamond",
  repeat: "arrow_sync",
  pick: "checkbox",
};

function DrawingIcon({ drawing, size, label }: { drawing: Drawing; size: number; label?: string }) {
  if (drawing === "sparkle") return <AiSparkle size={size} label={label} />;
  if (drawing === "diamond") return <DecisionDiamond size={size} />;
  return <ColorIcon name={drawing} size={size} label={label} />;
}

export function CategoryIcon({ category, size }: { category: StepCategory; size: number }) {
  return <DrawingIcon drawing={CATEGORY_DRAWINGS[category]} size={size} />;
}

/** The run status as the desktop shows it: a green tick, a red cross, a turning arrow, a clock. */
export function StatusIcon({
  status,
  size,
  label,
}: {
  status: PipeStatus;
  size: number;
  label: string;
}) {
  switch (status) {
    case "succeeded":
      return <ColorIcon name="checkmark_circle" size={size} label={label} />;
    case "failed":
      return <ColorIcon name="dismiss_circle" size={size} label={label} />;
    case "running":
      return <ColorIcon name="arrow_sync" size={size} label={label} />;
    case "scheduled":
      return <ColorIcon name="clock" size={size} label={label} />;
    case "skipped":
    case "canceled":
      return <GreyBarDisc size={size} label={label} />;
  }
}
