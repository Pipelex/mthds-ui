import * as React from "react";
import {
  TIMELINE_STYLE,
  TIMELINE_STYLES,
  type TimelineStyleId,
} from "@timeline/styles/timelineStyles";

const ICON_PROPS = {
  viewBox: "0 0 24 24",
  width: 16,
  height: 16,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** Each style's icon. Keyed by `TimelineStyleId`, so a new style does not compile without one. */
export const TIMELINE_STYLE_ICONS: Record<TimelineStyleId, React.ReactElement> = {
  // A checklist: checks, each before a line of words.
  [TIMELINE_STYLE.SIMPLE]: (
    <svg {...ICON_PROPS}>
      <path d="m4 6 1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8" />
    </svg>
  ),
  // The method's arc: three stages along a path, the first two passed.
  [TIMELINE_STYLE.GUIDED]: (
    <svg {...ICON_PROPS}>
      <path d="M7 12h3.5M15 12h2" />
      <circle cx="4.5" cy="12" r="2.5" fill="currentColor" />
      <circle cx="12.5" cy="12" r="2.5" fill="currentColor" />
      <circle cx="19.5" cy="12" r="2.5" />
    </svg>
  ),
  // Bars of different lengths, starting at different times.
  [TIMELINE_STYLE.DETAILED]: (
    <svg {...ICON_PROPS}>
      <path d="M4 5h9M7 10h10M10 15h6M4 20h16" />
    </svg>
  ),
};

export interface TimelineStyleMenuProps {
  value: TimelineStyleId;
  /** The styles offered, in order: two at least. */
  options: readonly TimelineStyleId[];
  onChange: (style: TimelineStyleId) => void;
  /** The element the switch sits in, for `RunTimeline` to focus the chosen button again after a choice redraws it. */
  slotRef?: React.Ref<HTMLDivElement>;
}

/**
 * The style switch at the end of the timeline's header: one icon button per
 * style, side by side in a small segmented group, the current one pressed.
 * Each button's accessible name and tooltip are its style's name. Choosing the
 * pressed one again does nothing.
 */
export function TimelineStyleMenu({ value, options, onChange, slotRef }: TimelineStyleMenuProps) {
  return (
    <div
      className="mthds-run-timeline-header-end mthds-run-timeline-style-switch"
      role="group"
      aria-label="How to show the progress"
      ref={slotRef}
    >
      {options.map((style) => {
        const name = TIMELINE_STYLES[style].name;
        const pressed = style === value;
        return (
          <button
            key={style}
            type="button"
            className="mthds-run-timeline-style-btn"
            aria-pressed={pressed}
            aria-label={name}
            title={name}
            onClick={() => {
              if (!pressed) onChange(style);
            }}
          >
            {TIMELINE_STYLE_ICONS[style]}
          </button>
        );
      })}
    </div>
  );
}
