// The words of the built-in toolbar: every button's name, which is both its
// tooltip and its accessible label, in English by default. A host passes any
// of them translated through `GraphViewer`'s `toolbarLabels`, and the rest keep
// their English. A label that names a state the toolbar is in is a function.
// See docs/graph-toolbar.md, "Labels".

import {
  GRAPH_DIRECTION,
  GRAPH_DIRECTION_AUTO,
  GRAPH_STYLE,
  GRAPH_THEME_MODE,
  type GraphDirectionChoice,
  type GraphStyleId,
  type GraphThemeMode,
  type ValidationState,
} from "@graph/types";
import { GRAPH_STYLES } from "@graph/styles/graphStyles";
import {
  VALIDATION_FIX_LABEL,
  VALIDATION_PANEL_LABEL,
  validationEmptyText,
  validationLabel,
} from "./ValidationPanel";

export interface GraphToolbarLabels {
  /** The toolbar's own accessible name. */
  toolbar: string;
  /** The style menu's accessible name. */
  styleMenu: string;
  /** The style menu's button, given the current style's name (from `styleNames`). */
  styleButton: (styleName: string) => string;
  /** Each style's name, in the menu and on its button. */
  styleNames: Record<GraphStyleId, string>;
  /** Each style's one-line description, under its name in the menu. */
  styleDescriptions: Record<GraphStyleId, string>;
  /** The controller frames' toggle, while they are hidden. */
  showControllers: string;
  /** The controller frames' toggle, while they are shown. */
  hideControllers: string;
  /** The stage bands' toggle, while they are hidden. */
  showStageBands: string;
  /** The stage bands' toggle, while they are shown. */
  hideStageBands: string;
  /** The direction menu's accessible name. */
  directionMenu: string;
  /** The direction menu's button, given the current choice's name (from `directionNames`). */
  directionButton: (directionName: string) => string;
  /** Each direction's name, in the menu and on its button. */
  directionNames: Record<GraphDirectionChoice, string>;
  /** Each direction's one-line description, under its name in the menu. */
  directionDescriptions: Record<GraphDirectionChoice, string>;
  /**
   * The description of Automatic while it is the choice, in place of its own,
   * given the name of the direction the graph is drawn in now (from `directionNames`).
   */
  directionAutomaticDrawn: (directionName: string) => string;
  /** Fold every group into one card or step. */
  foldAll: string;
  /** The same, greyed out: every group is folded already. */
  foldAllDone: string;
  /** Open every folded group. */
  expandAll: string;
  /** The same, greyed out: nothing is folded. */
  expandAllDone: string;
  /** Return to the folds the drawing opened with. */
  resetFolds: string;
  /** The same, greyed out: the folds are the suggested ones already. */
  resetFoldsDone: string;
  /** Download the whole graph as a PNG picture. */
  download: string;
  zoomOut: string;
  zoomIn: string;
  /** Fit the whole graph in view. */
  fit: string;
  /** Open the graph over the whole screen. */
  fullScreen: string;
  /** Leave the full screen. */
  closeFullScreen: string;
  /** The theme button, given the current mode's name and the next one's (from `themeNames`). */
  theme: (current: string, next: string) => string;
  /** Each theme mode's name. */
  themeNames: Record<GraphThemeMode, string>;
  /** The validation button and its panel's heading, given the state and the issue count. */
  validation: (state: ValidationState, issueCount: number) => string;
  /** The validation panel's accessible name. */
  validationPanel: string;
  /** The validation panel's text when it lists no issue, given the state. */
  validationEmpty: (state: ValidationState) => string;
  /** The words before an issue's suggested fix. */
  validationFix: string;
}

/** The toolbar's English words, the default of every label. */
export const DEFAULT_TOOLBAR_LABELS: GraphToolbarLabels = {
  toolbar: "Graph tools",
  styleMenu: "Graph style",
  styleButton: (styleName) => `Graph style: ${styleName} — choose how the graph is drawn`,
  styleNames: {
    [GRAPH_STYLE.DETAILED]: GRAPH_STYLES[GRAPH_STYLE.DETAILED].name,
    [GRAPH_STYLE.SIMPLE]: GRAPH_STYLES[GRAPH_STYLE.SIMPLE].name,
  },
  styleDescriptions: {
    [GRAPH_STYLE.DETAILED]: GRAPH_STYLES[GRAPH_STYLE.DETAILED].description,
    [GRAPH_STYLE.SIMPLE]: GRAPH_STYLES[GRAPH_STYLE.SIMPLE].description,
  },
  showControllers: "Show pipe controllers — groups pipes by their controlling pipe",
  hideControllers: "Hide pipe controllers",
  showStageBands: "Show the stage bands",
  hideStageBands: "Hide the stage bands",
  directionMenu: "Direction",
  directionButton: (directionName) =>
    `Direction: ${directionName} — choose which way the graph runs`,
  directionNames: {
    [GRAPH_DIRECTION_AUTO]: "Automatic",
    [GRAPH_DIRECTION.TB]: "Top-down",
    [GRAPH_DIRECTION.LR]: "Left-right",
    [GRAPH_DIRECTION.BT]: "Bottom-up",
    [GRAPH_DIRECTION.RL]: "Right-left",
  },
  directionDescriptions: {
    [GRAPH_DIRECTION_AUTO]: "Whichever way fits the graph best",
    [GRAPH_DIRECTION.TB]: "The graph runs from top to bottom",
    [GRAPH_DIRECTION.LR]: "The graph runs from left to right",
    [GRAPH_DIRECTION.BT]: "The graph runs from bottom to top",
    [GRAPH_DIRECTION.RL]: "The graph runs from right to left",
  },
  directionAutomaticDrawn: (directionName) => `Drawn now: ${directionName}`,
  foldAll: "Fold all controllers",
  foldAllDone: "Fold all controllers (nothing to fold)",
  expandAll: "Expand all controllers",
  expandAllDone: "Expand all controllers (nothing to expand)",
  resetFolds: "Back to the suggested folds",
  resetFoldsDone: "Back to the suggested folds (already there)",
  download: "Download as image",
  zoomOut: "Zoom out",
  zoomIn: "Zoom in",
  fit: "Fit view",
  fullScreen: "Full screen",
  closeFullScreen: "Close full screen",
  theme: (current, next) => `Theme: ${current} — switch to ${next}`,
  themeNames: {
    [GRAPH_THEME_MODE.SYSTEM]: "system",
    [GRAPH_THEME_MODE.LIGHT]: "light",
    [GRAPH_THEME_MODE.DARK]: "dark",
  },
  validation: validationLabel,
  validationPanel: VALIDATION_PANEL_LABEL,
  validationEmpty: validationEmptyText,
  validationFix: VALIDATION_FIX_LABEL,
};

/** The name tables of the labels, each merged key by key over the English. */
type LabelTable =
  | "styleNames"
  | "styleDescriptions"
  | "directionNames"
  | "directionDescriptions"
  | "themeNames";

/**
 * What a host passes as `toolbarLabels`: any label, and any entry of a name
 * table, translated; whatever it leaves out keeps its English.
 */
export type GraphToolbarLabelOverrides = Partial<Omit<GraphToolbarLabels, LabelTable>> & {
  [Table in LabelTable]?: Partial<GraphToolbarLabels[Table]>;
};

/** The entries of `overrides` that say something: an `undefined` one keeps the default. */
function defined<T extends object>(overrides: T | undefined): Partial<T> {
  if (!overrides) return {};
  return Object.fromEntries(
    Object.entries(overrides).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/** The labels a host passes, over the English ones, name tables merged key by key. */
export function resolveToolbarLabels(overrides?: GraphToolbarLabelOverrides): GraphToolbarLabels {
  if (!overrides) return DEFAULT_TOOLBAR_LABELS;
  const defaults = DEFAULT_TOOLBAR_LABELS;
  const {
    styleNames,
    styleDescriptions,
    directionNames,
    directionDescriptions,
    themeNames,
    ...plain
  } = overrides;
  return {
    ...defaults,
    ...defined(plain),
    styleNames: { ...defaults.styleNames, ...defined(styleNames) },
    styleDescriptions: { ...defaults.styleDescriptions, ...defined(styleDescriptions) },
    directionNames: { ...defaults.directionNames, ...defined(directionNames) },
    directionDescriptions: {
      ...defaults.directionDescriptions,
      ...defined(directionDescriptions),
    },
    themeNames: { ...defaults.themeNames, ...defined(themeNames) },
  };
}
