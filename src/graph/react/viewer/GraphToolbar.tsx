import React from "react";
import { Panel, type PanelPosition } from "@xyflow/react";
import {
  GRAPH_DIRECTION,
  GRAPH_THEME_MODE,
  VALIDATION_STATE,
  toolbarOrientation,
  toolbarSide,
  type GraphDirection,
  type GraphStyleId,
  type GraphThemeMode,
  type ToolbarPosition,
  type ValidationIssue,
  type ValidationState,
} from "@graph/types";
import { ValidationPanel, validationLabel, validationPanelPlacement } from "./ValidationPanel";
import { GRAPH_STYLE_MENU_ENTRIES, StyleMenu, styleMenuLabel } from "./StyleMenu";
import { usePopoverDismiss } from "./usePopoverDismiss";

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
  direction: GraphDirection;
  onDirectionChange: (direction: GraphDirection) => void;
  showControllers: boolean;
  /**
   * Toggle handler for the controller frames. The toggle renders only when this
   * is set: a style that decides its own frames leaves it unset.
   */
  onShowControllersChange?: (showControllers: boolean) => void;
  /** Experimental flowchart branch only: whether the stage bands are drawn. */
  showStageBands?: boolean;
  /** Experimental flowchart branch only: the stage bands' toggle renders when this is set. */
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
   * Return every controller to the folds the drawing opened with: the style's
   * own suggestion and the host's fold mode, undoing the reader's folds.
   * Renders the reset button when set.
   */
  onResetFolds?: () => void;
  /** Disable the reset button (the folds are already the opening ones). */
  resetFoldsDisabled?: boolean;
  /** Current theme mode. Renders the theme toggle when both this and `onThemeModeChange` are set. */
  themeMode?: GraphThemeMode;
  /** Theme mode change handler. Renders the theme toggle when both this and `themeMode` are set. */
  onThemeModeChange?: (mode: GraphThemeMode) => void;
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
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </svg>
);

// Experimental flowchart branch only: the stage bands' toggle, three stacked strips.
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
export function themeModeLabel(mode: GraphThemeMode): string {
  const names: Record<GraphThemeMode, string> = {
    [GRAPH_THEME_MODE.SYSTEM]: "system",
    [GRAPH_THEME_MODE.LIGHT]: "light",
    [GRAPH_THEME_MODE.DARK]: "dark",
  };
  const next = nextThemeMode(mode);
  return `Theme: ${names[mode]} — switch to ${names[next]}`;
}

export function GraphToolbar({
  direction,
  onDirectionChange,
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
  rightOffset = 0,
  position,
  validationState,
  validationIssues = [],
  onValidationIssueClick,
  validationOpen = false,
  onValidationOpenChange,
}: GraphToolbarProps) {
  const themeToggleEnabled = themeMode !== undefined && onThemeModeChange !== undefined;
  const orientation = toolbarOrientation(position);

  // The dropdown's open state is controlled by GraphViewer (so node badges can
  // open the panel too); the toolbar owns the toggle button and the
  // outside-click/Escape dismissal, reported through onValidationOpenChange.
  const setValidationOpen = onValidationOpenChange ?? (() => {});
  const setValidationOpenRef = React.useRef(setValidationOpen);
  setValidationOpenRef.current = setValidationOpen;
  const validationRef = React.useRef<HTMLDivElement | null>(null);
  // useId, not a constant: several viewers can coexist on one page (Storybook grids).
  const validationPanelId = React.useId();
  // The widget can be hidden (validationState undefined) while GraphToolbar stays
  // mounted; drop the open state so re-enabling doesn't resurrect the dropdown.
  React.useEffect(() => {
    if (validationState === undefined) setValidationOpenRef.current(false);
  }, [validationState]);
  usePopoverDismiss(validationOpen, validationRef, () => setValidationOpenRef.current(false));
  const styleMenuEnabled =
    graphStyle !== undefined && onGraphStyleChange !== undefined && styleMenuOptions.length >= 2;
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
  const dodgesDetailPanel = toolbarSide(position) === "right" && rightOffset > 0;
  const panelStyle: React.CSSProperties | undefined = dodgesDetailPanel
    ? { marginRight: REACTFLOW_PANEL_MARGIN + rightOffset }
    : undefined;
  const isVertical = direction === GRAPH_DIRECTION.TB || direction === GRAPH_DIRECTION.BT;
  const directionLabel = isVertical ? "Switch to horizontal layout" : "Switch to vertical layout";
  const controllersLabel = showControllers
    ? "Hide pipe controllers"
    : "Show pipe controllers — groups pipes by their controlling pipe";

  const foldAllSection = onFoldAll || onExpandAll || onResetFolds;
  const resetFoldsTitle = resetFoldsDisabled
    ? "Back to the suggested folds (already there)"
    : "Back to the suggested folds";
  const foldAllTitle = foldAllDisabled
    ? "Fold all controllers (nothing to fold)"
    : "Fold all controllers";
  const expandAllTitle = expandAllDisabled
    ? "Expand all controllers (nothing to expand)"
    : "Expand all controllers";

  return (
    <Panel
      position={position}
      className={`graph-toolbar-panel graph-toolbar-panel--${orientation}`}
      style={panelStyle}
    >
      <div className={`graph-toolbar graph-toolbar--${orientation}`}>
        {validationState !== undefined && (
          <>
            <div className="graph-toolbar-validation" ref={validationRef}>
              <button
                type="button"
                className={`graph-toolbar-btn graph-toolbar-validation-btn graph-toolbar-validation-btn--${validationState}`}
                onClick={() => setValidationOpen(!validationOpen)}
                title={validationLabel(validationState, validationIssues.length)}
                aria-label={validationLabel(validationState, validationIssues.length)}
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
                />
              )}
            </div>
            <div className="graph-toolbar-separator" />
          </>
        )}

        {styleMenuEnabled && (
          <>
            <StyleMenu
              value={graphStyle}
              options={styleMenuOptions}
              onChange={onGraphStyleChange}
              placement={validationPanelPlacement(position)}
              entries={GRAPH_STYLE_MENU_ENTRIES}
              menuLabel="Graph style"
              buttonLabel={styleMenuLabel}
              buttonClassName="graph-toolbar-btn"
            />
            <div className="graph-toolbar-separator" />
          </>
        )}

        {onFoldAll && (
          <button
            type="button"
            className="graph-toolbar-btn"
            onClick={onFoldAll}
            disabled={foldAllDisabled}
            title={foldAllTitle}
            aria-label={foldAllTitle}
          >
            {FOLD_ALL_ICON}
          </button>
        )}

        {onExpandAll && (
          <button
            type="button"
            className="graph-toolbar-btn"
            onClick={onExpandAll}
            disabled={expandAllDisabled}
            title={expandAllTitle}
            aria-label={expandAllTitle}
          >
            {EXPAND_ALL_ICON}
          </button>
        )}

        {onResetFolds && (
          <button
            type="button"
            className="graph-toolbar-btn"
            onClick={onResetFolds}
            disabled={resetFoldsDisabled}
            title={resetFoldsTitle}
            aria-label={resetFoldsTitle}
          >
            {RESET_FOLDS_ICON}
          </button>
        )}

        {foldAllSection && <div className="graph-toolbar-separator" />}

        {onShowControllersChange && (
          <button
            type="button"
            className={`graph-toolbar-btn${showControllers ? " graph-toolbar-btn--active" : ""}`}
            onClick={() => onShowControllersChange(!showControllers)}
            title={controllersLabel}
            aria-label={controllersLabel}
          >
            {BOXES_ICON}
          </button>
        )}

        {onShowStageBandsChange && (
          <button
            type="button"
            className={`graph-toolbar-btn${showStageBands ? " graph-toolbar-btn--active" : ""}`}
            onClick={() => onShowStageBandsChange(!showStageBands)}
            title={showStageBands ? "Hide the stage bands" : "Show the stage bands"}
            aria-label={showStageBands ? "Hide the stage bands" : "Show the stage bands"}
            aria-pressed={showStageBands}
          >
            {BANDS_ICON}
          </button>
        )}

        <button
          type="button"
          className="graph-toolbar-btn"
          onClick={() => onDirectionChange(isVertical ? GRAPH_DIRECTION.LR : GRAPH_DIRECTION.TB)}
          title={directionLabel}
          aria-label={directionLabel}
        >
          {isVertical ? ARROW_RIGHT_ICON : ARROW_DOWN_ICON}
        </button>

        {(onZoomOut || onZoomIn || onFitView) && <div className="graph-toolbar-separator" />}

        {onZoomOut && (
          <button
            type="button"
            className="graph-toolbar-btn"
            onClick={onZoomOut}
            title="Zoom out"
            aria-label="Zoom out"
          >
            {MINUS_ICON}
          </button>
        )}

        {onZoomIn && (
          <button
            type="button"
            className="graph-toolbar-btn"
            onClick={onZoomIn}
            title="Zoom in"
            aria-label="Zoom in"
          >
            {PLUS_ICON}
          </button>
        )}

        {onFitView && (
          <button
            type="button"
            className="graph-toolbar-btn"
            onClick={onFitView}
            title="Fit view"
            aria-label="Fit view"
          >
            {FIT_VIEW_ICON}
          </button>
        )}

        {themeToggleEnabled && (
          <>
            <div className="graph-toolbar-separator" />
            <button
              type="button"
              className="graph-toolbar-btn"
              onClick={() => onThemeModeChange(nextThemeMode(themeMode))}
              title={themeModeLabel(themeMode)}
              aria-label={themeModeLabel(themeMode)}
            >
              {themeModeIcon(themeMode)}
            </button>
          </>
        )}
      </div>
    </Panel>
  );
}
