import React from "react";
import { Panel, type PanelPosition } from "@xyflow/react";
import {
  GRAPH_DIRECTION,
  GRAPH_DIRECTION_AUTO,
  GRAPH_STYLE,
  GRAPH_THEME_MODE,
  TOOLBAR_BUTTON,
  TOOLBAR_BUTTONS,
  VALIDATION_STATE,
  toolbarOrientation,
  toolbarSide,
  type GraphDirection,
  type GraphDirectionChoice,
  type GraphStyleId,
  type GraphThemeMode,
  type ToolbarButton,
  type ToolbarPosition,
  type ValidationIssue,
  type ValidationState,
} from "@graph/types";
import { ValidationPanel, validationPanelPlacement } from "./ValidationPanel";
import { ToolbarMenu, type ToolbarMenuEntry } from "./ToolbarMenu";
import { usePopoverDismiss } from "./usePopoverDismiss";
import { directionMenuOptions } from "./autoDirection";
import { DEFAULT_TOOLBAR_LABELS, type GraphToolbarLabels } from "./toolbarLabels";

/**
 * ReactFlow's default `<Panel>` margin (`.react-flow__panel { margin: 15px }`).
 * Its center-anchor rules hardcode a `translate(-15px)` that cancels exactly
 * this margin, so we let ReactFlow own the base margin and only *add* to it for
 * the detail-panel dodge — never override the `margin` shorthand (see below).
 */
const REACTFLOW_PANEL_MARGIN = 15;

// Guarantees our public `ToolbarPosition` enum stays a strict subset of
// ReactFlow's `PanelPosition`, so every value passes straight to `<Panel>`.
// This assertion belongs in the React layer — `types.ts` stays React-free and
// must never import `PanelPosition`.
type _AssertToolbarPositionIsPanelPosition = ToolbarPosition extends PanelPosition ? true : never;
const _toolbarPositionCompat: _AssertToolbarPositionIsPanelPosition = true;
void _toolbarPositionCompat;

export interface GraphToolbarProps {
  /** Every label and tooltip, the host's over the English (`resolveToolbarLabels`). */
  labels?: GraphToolbarLabels;
  /** The buttons the host lets show; each still shows only where it applies. */
  buttons?: ReadonlySet<ToolbarButton>;
  /** The direction menu's current choice: Automatic, or the direction picked. */
  directionChoice: GraphDirectionChoice;
  /** The direction the graph is drawn in now, which Automatic resolved to. */
  direction: GraphDirection;
  /**
   * The direction the graph on screen opened in, the host's. The menu offers it beside its
   * own three when it is none of them (bottom-up, right to left).
   */
  openingDirection: GraphDirectionChoice;
  /** Another direction picked in the menu. */
  onDirectionChoiceChange: (choice: GraphDirectionChoice) => void;
  showControllers: boolean;
  /**
   * Toggle handler for the controller frames. The toggle renders only when this
   * is set: a style that decides its own frames leaves it unset.
   */
  onShowControllersChange?: (showControllers: boolean) => void;
  /** Whether the stage bands are drawn. */
  showStageBands?: boolean;
  /** The stage bands' toggle renders when this is set: the style draws bands (`stageBandToggle`). */
  onShowStageBandsChange?: (showStageBands: boolean) => void;
  /** The active graph style, shown on the style menu's button. */
  graphStyle?: GraphStyleId;
  /**
   * The styles the menu offers, in order. The menu renders when this holds at
   * least two styles and `graphStyle` and `onGraphStyleChange` are set.
   */
  styleMenuOptions?: readonly GraphStyleId[];
  /** Style change handler, called with the style chosen in the menu. */
  onGraphStyleChange?: (style: GraphStyleId) => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onFitView?: () => void;
  /** Fold every controller to a card. Renders the fold-all section when set. */
  onFoldAll?: () => void;
  /** Expand every folded controller. Renders the fold-all section when set. */
  onExpandAll?: () => void;
  /** Disable the fold-all button (e.g. everything already folded). */
  foldAllDisabled?: boolean;
  /** Disable the expand-all button (e.g. nothing currently folded). */
  expandAllDisabled?: boolean;
  /**
   * Return every controller to the folds the drawing opened with: the host's
   * fold mode and the style's own suggestion, forgetting the reader's folds.
   * Renders the "Back to the suggested folds" button when set.
   */
  onResetFolds?: () => void;
  /** Disable the reset button (the folds are already the suggested ones). */
  resetFoldsDisabled?: boolean;
  /** Current theme mode. Renders the theme toggle when both this and `onThemeModeChange` are set. */
  themeMode?: GraphThemeMode;
  /** Theme mode change handler. Renders the theme toggle when both this and `themeMode` are set. */
  onThemeModeChange?: (mode: GraphThemeMode) => void;
  /** Download the graph as a picture. Renders the download button when set. */
  onDownload?: () => void;
  /** A picture is being made: the download button is greyed out meanwhile. */
  downloading?: boolean;
  /** Whether the graph is shown over the whole screen. */
  fullScreen?: boolean;
  /** Open or leave the full screen. Renders the full-screen button when set. */
  onFullScreenChange?: (fullScreen: boolean) => void;
  /** The full-screen button, which takes the focus as the full screen opens. */
  fullScreenButtonRef?: React.Ref<HTMLButtonElement>;
  /** Pixel offset from the right edge (e.g. detail panel width when open). */
  rightOffset?: number;
  /**
   * State of the validation widget. Renders the widget (as the toolbar's first
   * section) only when set — `undefined` (the default) hides it entirely.
   */
  validationState?: ValidationState;
  /** Issues listed in the validation dropdown; the badge shows their count. */
  validationIssues?: ValidationIssue[];
  /** Issue row-click handler; the host typically navigates to the issue's source. */
  onValidationIssueClick?: (index: number, issue: ValidationIssue) => void;
  /**
   * Controlled open state of the validation dropdown. GraphViewer owns it so
   * node badges can open the panel; the toolbar still handles the toggle
   * button and outside-click/Escape dismissal through `onValidationOpenChange`.
   */
  validationOpen?: boolean;
  /** Open-state change requests (toggle click, outside click, Escape). */
  onValidationOpenChange?: (open: boolean) => void;
  /**
   * Anchor for the toolbar. The value is forwarded to a ReactFlow
   * `<Panel position=…>`; orientation (row vs column) is derived from it via
   * {@link toolbarOrientation}. Required — `GraphViewer` always resolves it from
   * the prop/config/default chain (see `resolveToolbarPosition`).
   */
  position: ToolbarPosition;
}

const ARROW_RIGHT_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
);

const ARROW_DOWN_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="12" y1="5" x2="12" y2="19" />
    <polyline points="19 12 12 19 5 12" />
  </svg>
);

const ARROW_LEFT_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="19" y1="12" x2="5" y2="12" />
    <polyline points="12 19 5 12 12 5" />
  </svg>
);

const ARROW_UP_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="12" y1="19" x2="12" y2="5" />
    <polyline points="5 12 12 5 19 12" />
  </svg>
);

// The Automatic direction: one arrow running right and one running down from
// the same corner, the two directions it chooses between.
const AUTO_DIRECTION_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="5 19 5 5 19 5" />
    <polyline points="15 1 19 5 15 9" />
    <polyline points="1 15 5 19 9 15" />
  </svg>
);

/**
 * Each style's icon, on the style menu's button (the current style) and in its
 * row. Keyed by `GraphStyleId`, so a new style does not compile without one.
 */
const STYLE_ICONS: Record<GraphStyleId, React.ReactElement> = {
  // Cards with their rows: every pipe with its slots.
  [GRAPH_STYLE.DETAILED]: (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <line x1="14" y1="4" x2="21" y2="4" />
      <line x1="14" y1="9" x2="21" y2="9" />
      <line x1="14" y1="15" x2="21" y2="15" />
      <line x1="14" y1="20" x2="21" y2="20" />
    </svg>
  ),
  // Two steps and the arrow between them: a flowchart.
  [GRAPH_STYLE.SIMPLE]: (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <path d="M7 11v4a2 2 0 0 0 2 2h4" />
      <rect x="13" y="13" width="8" height="8" rx="2" />
    </svg>
  ),
};

// Download as image: a framed picture with a down arrow.
const DOWNLOAD_IMAGE_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7" />
    <path d="m3 17 5-5 4 4 2-2 4 4" />
    <line x1="18" y1="2" x2="18" y2="9" />
    <polyline points="15 6 18 9 21 6" />
  </svg>
);

// Full screen: two arrows pulling opposite corners apart.
const FULL_SCREEN_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </svg>
);

const CLOSE_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const MINUS_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const PLUS_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

// Fit view: the chart in a frame, four corner brackets around a small box.
const FIT_VIEW_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 8V5a2 2 0 0 1 2-2h3" />
    <path d="M16 3h3a2 2 0 0 1 2 2v3" />
    <path d="M21 16v3a2 2 0 0 1-2 2h-3" />
    <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
    <rect x="7.5" y="8.5" width="9" height="7" rx="1" />
  </svg>
);

// The stage bands' toggle: three stacked strips.
const BANDS_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="3" y="3" width="18" height="5" rx="1.5" />
    <rect x="3" y="10" width="18" height="5" rx="1.5" />
    <rect x="3" y="17" width="18" height="4" rx="1.5" />
  </svg>
);

const BOXES_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z" />
    <path d="m7 16.5-4.74-2.85" />
    <path d="m7 16.5 5-3" />
    <path d="M7 16.5v5.17" />
    <path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z" />
    <path d="m17 16.5-5-3" />
    <path d="m17 16.5 4.74-2.85" />
    <path d="M17 16.5v5.17" />
    <path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z" />
    <path d="M12 8 7.26 5.15" />
    <path d="m12 8 4.74-2.85" />
    <path d="M12 13.5V8" />
  </svg>
);

const FOLD_ALL_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="6" y="6" width="12" height="12" rx="2" />
    <polyline points="2 2 6 6 2 6" />
    <polyline points="22 2 18 6 22 6" />
    <polyline points="2 22 6 18 2 18" />
    <polyline points="22 22 18 18 22 18" />
  </svg>
);

const EXPAND_ALL_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="9" y="9" width="6" height="6" rx="1" />
    <polyline points="3 3 7 7 3 7" />
    <polyline points="21 3 17 7 21 7" />
    <polyline points="3 21 7 17 3 17" />
    <polyline points="21 21 17 17 21 17" />
  </svg>
);

const RESET_FOLDS_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <polyline points="3 3 3 8 8 8" />
  </svg>
);

const SUN_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="4" />
    <line x1="12" y1="2" x2="12" y2="4" />
    <line x1="12" y1="20" x2="12" y2="22" />
    <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
    <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
    <line x1="2" y1="12" x2="4" y2="12" />
    <line x1="20" y1="12" x2="22" y2="12" />
    <line x1="4.93" y1="19.07" x2="6.34" y2="17.66" />
    <line x1="17.66" y1="6.34" x2="19.07" y2="4.93" />
  </svg>
);

const MOON_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
);

/** `system` mode — a monitor glyph reading as "follow the system". */
const MONITOR_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <line x1="8" y1="21" x2="16" y2="21" />
    <line x1="12" y1="17" x2="12" y2="21" />
  </svg>
);

/** `validating` — a three-quarter arc, spun by CSS. */
const SPINNER_ICON = (
  <svg
    className="graph-toolbar-validation-spin"
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);

const CHECK_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const X_CIRCLE_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="15" y1="9" x2="9" y2="15" />
    <line x1="9" y1="9" x2="15" y2="15" />
  </svg>
);

const ALERT_TRIANGLE_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

/** `unvalidated` — an information mark: notes from reading, not a verdict. */
const INFO_CIRCLE_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

/** The icon shown for a validation state. Pure, unit-testable. */
export function validationIcon(state: ValidationState): React.ReactElement {
  switch (state) {
    case VALIDATION_STATE.VALIDATING:
      return SPINNER_ICON;
    case VALIDATION_STATE.VALID:
      return CHECK_ICON;
    case VALIDATION_STATE.INVALID:
      return X_CIRCLE_ICON;
    case VALIDATION_STATE.ERROR:
      return ALERT_TRIANGLE_ICON;
    case VALIDATION_STATE.UNVALIDATED:
      return INFO_CIRCLE_ICON;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}

// ─── Theme-mode toggle: pure cycle + presentation helpers ───────────────────
// Exported so the cycle order and per-state labels/icons are unit-testable
// without rendering. Order: system → light → dark → system.

const THEME_MODE_CYCLE: readonly GraphThemeMode[] = [
  GRAPH_THEME_MODE.SYSTEM,
  GRAPH_THEME_MODE.LIGHT,
  GRAPH_THEME_MODE.DARK,
];

/** Next mode in the system → light → dark → system cycle. */
export function nextThemeMode(current: GraphThemeMode): GraphThemeMode {
  const idx = THEME_MODE_CYCLE.indexOf(current);
  return THEME_MODE_CYCLE[(idx + 1) % THEME_MODE_CYCLE.length];
}

/** The icon shown for the current mode (represents the state, not the next action). */
export function themeModeIcon(mode: GraphThemeMode): React.ReactElement {
  if (mode === GRAPH_THEME_MODE.LIGHT) return SUN_ICON;
  if (mode === GRAPH_THEME_MODE.DARK) return MOON_ICON;
  return MONITOR_ICON;
}

/** Accessible label naming the current mode and the one a click switches to. */
export function themeModeLabel(
  mode: GraphThemeMode,
  labels: GraphToolbarLabels = DEFAULT_TOOLBAR_LABELS,
): string {
  return labels.theme(labels.themeNames[mode], labels.themeNames[nextThemeMode(mode)]);
}

// ─── The menus' entries ─────────────────────────────────────────────────────

/** A direction choice's icon, on the menu's button and in its row. */
export function directionIcon(choice: GraphDirectionChoice): React.ReactElement {
  switch (choice) {
    case GRAPH_DIRECTION_AUTO:
      return AUTO_DIRECTION_ICON;
    case GRAPH_DIRECTION.TB:
      return ARROW_DOWN_ICON;
    case GRAPH_DIRECTION.BT:
      return ARROW_UP_ICON;
    case GRAPH_DIRECTION.LR:
      return ARROW_RIGHT_ICON;
    case GRAPH_DIRECTION.RL:
      return ARROW_LEFT_ICON;
    default: {
      const _exhaustive: never = choice;
      return _exhaustive;
    }
  }
}

/**
 * The direction menu's entries, named and described in the toolbar's labels.
 * While Automatic is the choice, its description says which way it drew the
 * graph (`drawn`).
 */
export function directionMenuEntries(
  labels: GraphToolbarLabels,
  choice: GraphDirectionChoice,
  drawn: GraphDirection,
): Record<GraphDirectionChoice, ToolbarMenuEntry> {
  const entry = (direction: GraphDirectionChoice): ToolbarMenuEntry => ({
    name: labels.directionNames[direction],
    description:
      direction === GRAPH_DIRECTION_AUTO && choice === GRAPH_DIRECTION_AUTO
        ? labels.directionAutomaticDrawn(labels.directionNames[drawn])
        : labels.directionDescriptions[direction],
    icon: directionIcon(direction),
  });
  return {
    [GRAPH_DIRECTION_AUTO]: entry(GRAPH_DIRECTION_AUTO),
    [GRAPH_DIRECTION.TB]: entry(GRAPH_DIRECTION.TB),
    [GRAPH_DIRECTION.LR]: entry(GRAPH_DIRECTION.LR),
    [GRAPH_DIRECTION.BT]: entry(GRAPH_DIRECTION.BT),
    [GRAPH_DIRECTION.RL]: entry(GRAPH_DIRECTION.RL),
  };
}

/** The style menu's entries, named and described in the toolbar's labels. */
export function styleMenuEntries(
  labels: GraphToolbarLabels,
): Record<GraphStyleId, ToolbarMenuEntry> {
  const entry = (style: GraphStyleId): ToolbarMenuEntry => ({
    name: labels.styleNames[style],
    description: labels.styleDescriptions[style],
    icon: STYLE_ICONS[style],
  });
  return {
    [GRAPH_STYLE.DETAILED]: entry(GRAPH_STYLE.DETAILED),
    [GRAPH_STYLE.SIMPLE]: entry(GRAPH_STYLE.SIMPLE),
  };
}

/** The toolbar's menus. One is open at a time. */
type ToolbarMenuName = "style" | "direction";

const ALL_BUTTONS: ReadonlySet<ToolbarButton> = new Set(TOOLBAR_BUTTONS);

/**
 * The floating toolbar. Its buttons come in groups, in this order, a separator
 * between two groups that show: validation; the style menu; how the graph is
 * drawn (controller frames, stage bands, direction); the folds (fold all,
 * expand all, back to the suggested folds); the picture; the zoom and the fit;
 * the full screen; the theme. A button shows when the host lists it in
 * `buttons` and it applies; a toolbar with no button to show draws nothing.
 */
export function GraphToolbar({
  labels = DEFAULT_TOOLBAR_LABELS,
  buttons = ALL_BUTTONS,
  directionChoice,
  direction,
  openingDirection,
  onDirectionChoiceChange,
  showControllers,
  onShowControllersChange,
  showStageBands = true,
  onShowStageBandsChange,
  graphStyle,
  styleMenuOptions = [],
  onGraphStyleChange,
  onZoomIn,
  onZoomOut,
  onFitView,
  onFoldAll,
  onExpandAll,
  foldAllDisabled = false,
  expandAllDisabled = false,
  onResetFolds,
  resetFoldsDisabled = false,
  themeMode,
  onThemeModeChange,
  onDownload,
  downloading = false,
  fullScreen = false,
  onFullScreenChange,
  fullScreenButtonRef,
  rightOffset = 0,
  position,
  validationState,
  validationIssues = [],
  onValidationIssueClick,
  validationOpen = false,
  onValidationOpenChange,
}: GraphToolbarProps) {
  const orientation = toolbarOrientation(position);
  const shows = (button: ToolbarButton) => buttons.has(button);

  // The dropdown's open state is controlled by GraphViewer (so node badges can
  // open the panel too); the toolbar owns the toggle button and the
  // outside-click/Escape dismissal, reported through onValidationOpenChange.
  const setValidationOpen = onValidationOpenChange ?? (() => {});
  const setValidationOpenRef = React.useRef(setValidationOpen);
  setValidationOpenRef.current = setValidationOpen;
  const validationRef = React.useRef<HTMLDivElement | null>(null);
  // useId, not a constant: several viewers can coexist on one page (Storybook grids).
  const validationPanelId = React.useId();
  const validationShown = validationState !== undefined && shows(TOOLBAR_BUTTON.VALIDATION);
  // The widget can be hidden (validationState undefined, or the host leaving it
  // out) while GraphToolbar stays mounted; drop the open state so re-enabling
  // doesn't resurrect the dropdown.
  React.useEffect(() => {
    if (!validationShown) setValidationOpenRef.current(false);
  }, [validationShown]);
  usePopoverDismiss(validationOpen, validationRef, () => setValidationOpenRef.current(false));
  const [openMenu, setOpenMenu] = React.useState<ToolbarMenuName | null>(null);
  // Opening a menu closes the other; a menu closing leaves the other alone.
  const menuState = (name: ToolbarMenuName) => ({
    open: openMenu === name,
    onOpenChange: (open: boolean) =>
      setOpenMenu((current) => (open ? name : current === name ? null : current)),
  });
  // ReactFlow's <Panel> owns all base positioning: the anchor, its default 15px
  // margin, and the center-anchor transforms calibrated to cancel exactly that
  // margin. We deliberately do NOT set the `margin` shorthand here —
  //  - overriding it (e.g. to 8px) leaves ReactFlow's hardcoded -15px center
  //    compensation in place, mis-centering every center anchor; and
  //  - mixing an inline `margin` shorthand with a conditional `marginRight`
  //    longhand defeats React's style reconciliation — clearing the longhand
  //    can't restore the shorthand, so the bar stays stuck at the wrong offset
  //    once the panel closes.
  // The only override is the detail-panel dodge: the panel overlays the right
  // edge, so right-anchored bars shift left by its width. Expressed as
  // `marginRight` alone (base margin + width); when the panel closes the inline
  // value is dropped and the gap falls cleanly back to the stylesheet's margin.
  // The bar's width cap gives the panel's width up too, so a bar too long for
  // the room left of the panel wraps there rather than running off the left.
  const dodgesDetailPanel = toolbarSide(position) === "right" && rightOffset > 0;
  const panelStyle: React.CSSProperties | undefined = dodgesDetailPanel
    ? {
        marginRight: REACTFLOW_PANEL_MARGIN + rightOffset,
        maxWidth: `calc(100% - ${2 * REACTFLOW_PANEL_MARGIN + rightOffset}px)`,
      }
    : undefined;

  const button = (
    key: string,
    label: string,
    icon: React.ReactElement,
    onClick: () => void,
    extra: React.ButtonHTMLAttributes<HTMLButtonElement> & {
      [data: `data-${string}`]: string | undefined;
      active?: boolean;
      ref?: React.Ref<HTMLButtonElement>;
    } = {},
  ) => {
    const { active, ref, ...attributes } = extra;
    return (
      <button
        key={key}
        ref={ref}
        type="button"
        className={`graph-toolbar-btn${active ? " graph-toolbar-btn--active" : ""}`}
        onClick={onClick}
        title={label}
        aria-label={label}
        {...attributes}
      >
        {icon}
      </button>
    );
  };

  const validationGroup: React.ReactNode[] = [];
  if (validationShown) {
    const label = labels.validation(validationState, validationIssues.length);
    validationGroup.push(
      <div key="validation" className="graph-toolbar-validation" ref={validationRef}>
        <button
          type="button"
          className={`graph-toolbar-btn graph-toolbar-validation-btn graph-toolbar-validation-btn--${validationState}`}
          onClick={() => setValidationOpen(!validationOpen)}
          title={label}
          aria-label={label}
          aria-expanded={validationOpen}
          aria-haspopup="true"
          aria-controls={validationPanelId}
        >
          {validationIcon(validationState)}
          {validationIssues.length > 0 && (
            <span className="graph-toolbar-validation-badge">
              {validationIssues.length > 99 ? "99+" : validationIssues.length}
            </span>
          )}
        </button>
        {validationOpen && (
          <ValidationPanel
            id={validationPanelId}
            state={validationState}
            issues={validationIssues}
            onIssueClick={onValidationIssueClick}
            placement={validationPanelPlacement(position)}
            heading={label}
            regionLabel={labels.validationPanel}
            emptyText={labels.validationEmpty}
            fixLabel={labels.validationFix}
          />
        )}
      </div>,
    );
  }

  const styleGroup: React.ReactNode[] = [];
  if (
    shows(TOOLBAR_BUTTON.STYLE) &&
    graphStyle !== undefined &&
    onGraphStyleChange !== undefined &&
    styleMenuOptions.length >= 2
  ) {
    styleGroup.push(
      <ToolbarMenu
        key="style"
        {...menuState("style")}
        value={graphStyle}
        options={styleMenuOptions}
        onChange={onGraphStyleChange}
        placement={validationPanelPlacement(position)}
        entries={styleMenuEntries(labels)}
        menuLabel={labels.styleMenu}
        buttonLabel={labels.styleButton(labels.styleNames[graphStyle])}
      />,
    );
  }

  const drawingGroup: React.ReactNode[] = [];
  if (onShowControllersChange && shows(TOOLBAR_BUTTON.CONTROLLERS)) {
    drawingGroup.push(
      button(
        "controllers",
        showControllers ? labels.hideControllers : labels.showControllers,
        BOXES_ICON,
        () => onShowControllersChange(!showControllers),
        { active: showControllers },
      ),
    );
  }
  if (onShowStageBandsChange && shows(TOOLBAR_BUTTON.STAGE_BANDS)) {
    drawingGroup.push(
      button(
        "stageBands",
        showStageBands ? labels.hideStageBands : labels.showStageBands,
        BANDS_ICON,
        () => onShowStageBandsChange(!showStageBands),
        { active: showStageBands, "aria-pressed": showStageBands },
      ),
    );
  }
  if (shows(TOOLBAR_BUTTON.DIRECTION)) {
    drawingGroup.push(
      <ToolbarMenu
        key="direction"
        {...menuState("direction")}
        value={directionChoice}
        options={directionMenuOptions(directionChoice, openingDirection)}
        onChange={onDirectionChoiceChange}
        placement={validationPanelPlacement(position)}
        entries={directionMenuEntries(labels, directionChoice, direction)}
        menuLabel={labels.directionMenu}
        buttonLabel={labels.directionButton(labels.directionNames[directionChoice])}
        // Which way the graph is drawn, for a test or a host's style.
        buttonData={{ "data-direction": directionChoice, "data-drawn-direction": direction }}
      />,
    );
  }

  const foldGroup: React.ReactNode[] = [];
  if (onFoldAll && shows(TOOLBAR_BUTTON.FOLD_ALL)) {
    foldGroup.push(
      button(
        "foldAll",
        foldAllDisabled ? labels.foldAllDone : labels.foldAll,
        FOLD_ALL_ICON,
        onFoldAll,
        { disabled: foldAllDisabled },
      ),
    );
  }
  if (onExpandAll && shows(TOOLBAR_BUTTON.EXPAND_ALL)) {
    foldGroup.push(
      button(
        "expandAll",
        expandAllDisabled ? labels.expandAllDone : labels.expandAll,
        EXPAND_ALL_ICON,
        onExpandAll,
        { disabled: expandAllDisabled },
      ),
    );
  }
  if (onResetFolds && shows(TOOLBAR_BUTTON.RESET_FOLDS)) {
    foldGroup.push(
      button(
        "resetFolds",
        resetFoldsDisabled ? labels.resetFoldsDone : labels.resetFolds,
        RESET_FOLDS_ICON,
        onResetFolds,
        { disabled: resetFoldsDisabled },
      ),
    );
  }

  const pictureGroup: React.ReactNode[] = [];
  if (onDownload && shows(TOOLBAR_BUTTON.DOWNLOAD)) {
    pictureGroup.push(
      button("download", labels.download, DOWNLOAD_IMAGE_ICON, onDownload, {
        disabled: downloading,
        "aria-busy": downloading || undefined,
      }),
    );
  }

  const zoomGroup: React.ReactNode[] = [];
  if (onZoomOut && shows(TOOLBAR_BUTTON.ZOOM_OUT)) {
    zoomGroup.push(button("zoomOut", labels.zoomOut, MINUS_ICON, onZoomOut));
  }
  if (onZoomIn && shows(TOOLBAR_BUTTON.ZOOM_IN)) {
    zoomGroup.push(button("zoomIn", labels.zoomIn, PLUS_ICON, onZoomIn));
  }
  if (onFitView && shows(TOOLBAR_BUTTON.FIT)) {
    zoomGroup.push(button("fit", labels.fit, FIT_VIEW_ICON, onFitView));
  }

  const fullScreenGroup: React.ReactNode[] = [];
  if (onFullScreenChange && shows(TOOLBAR_BUTTON.FULL_SCREEN)) {
    fullScreenGroup.push(
      button(
        "fullScreen",
        fullScreen ? labels.closeFullScreen : labels.fullScreen,
        fullScreen ? CLOSE_ICON : FULL_SCREEN_ICON,
        () => onFullScreenChange(!fullScreen),
        { ref: fullScreenButtonRef, active: fullScreen, "aria-pressed": fullScreen },
      ),
    );
  }

  const themeGroup: React.ReactNode[] = [];
  if (themeMode !== undefined && onThemeModeChange !== undefined && shows(TOOLBAR_BUTTON.THEME)) {
    themeGroup.push(
      button("theme", themeModeLabel(themeMode, labels), themeModeIcon(themeMode), () =>
        onThemeModeChange(nextThemeMode(themeMode)),
      ),
    );
  }

  // Each group keyed by its name, so one appearing or leaving (the validation
  // widget, the stage bands) remounts none of the others: an open style menu
  // stays open and the focused button keeps the focus.
  const groups = (
    [
      ["validation", validationGroup],
      ["style", styleGroup],
      ["drawing", drawingGroup],
      ["folds", foldGroup],
      ["picture", pictureGroup],
      ["zoom", zoomGroup],
      ["fullScreen", fullScreenGroup],
      ["theme", themeGroup],
    ] as const
  ).filter(([, group]) => group.length > 0);
  if (groups.length === 0) return null;

  return (
    <Panel
      position={position}
      className={`graph-toolbar-panel graph-toolbar-panel--${orientation}`}
      style={panelStyle}
    >
      <div
        className={`graph-toolbar graph-toolbar--${orientation}`}
        role="toolbar"
        aria-label={labels.toolbar}
        aria-orientation={orientation}
      >
        {groups.map(([name, group], index) => (
          <React.Fragment key={name}>
            {index > 0 && <div className="graph-toolbar-separator" />}
            {group}
          </React.Fragment>
        ))}
      </div>
    </Panel>
  );
}
