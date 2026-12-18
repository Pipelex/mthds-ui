/**
 * Pure config parsing for the standalone adapter. Lives in its own module so
 * the wire-through from `pipelex-config` JSON to `GraphViewer` props can be
 * unit-tested without pulling React or CSS side-effects into the test.
 */
import type {
  GraphSpec,
  GraphConfig,
  GraphDirectionChoice,
  FoldMode,
  GraphStyleId,
  GraphThemeMode,
  ToolbarPosition,
  ValidationIssue,
  ValidationState,
} from "@graph/types";
import {
  FOLD_MODE,
  GRAPH_DIRECTION,
  GRAPH_DIRECTION_AUTO,
  GRAPH_THEME_MODE,
  TOOLBAR_POSITION,
} from "@graph/types";
import { GRAPH_STYLE_IDS, isGraphStyleId } from "@graph/styles/graphStyles";
import type { PipeIoArtifacts } from "@static-graph/pipeIoArtifactsEmbed";

export interface StandaloneViewerProps {
  graphspec: GraphSpec | null;
  /** What describes the data of `graphspec`'s pipes, when the page embeds it. */
  pipeIoArtifacts?: PipeIoArtifacts;
  config: GraphConfig;
  initialDirection: GraphDirectionChoice;
  initialShowControllers: boolean;
  initialFoldMode: FoldMode;
  theme: GraphThemeMode;
  /**
   * The toolbar's style menu, from the config's `styleMenu` key: `true` offers
   * every style, a list offers those styles, and an absent key offers none.
   */
  styleMenu?: boolean | readonly GraphStyleId[];
  /** Set only when reading the page's embeds left notes, such as the static builder's. */
  validationState?: ValidationState;
  validationIssues?: ValidationIssue[];
}

/**
 * An absent `foldMode` key legitimately defaults to `expanded`. A *present*
 * but unrecognized value is a malformed config — throw rather than silently
 * coercing, so the host page sees the failure.
 */
function parseFoldMode(raw: unknown): FoldMode {
  if (raw === undefined || raw === null) return FOLD_MODE.EXPANDED;
  if (raw === FOLD_MODE.FOLDED || raw === FOLD_MODE.EXPANDED || raw === FOLD_MODE.AUTO) {
    return raw;
  }
  throw new Error(
    `Invalid foldMode in standalone config: ${JSON.stringify(raw)} — ` +
      `expected one of "folded", "expanded", "auto".`,
  );
}

/**
 * Theme *mode*. The standalone no longer resolves `system` itself — it passes
 * the mode straight through and lets `GraphViewer` (via `useSystemTheme`)
 * resolve it against `prefers-color-scheme`. An absent/null value defaults to
 * `system`, matching `DEFAULT_GRAPH_CONFIG`. A *present* but unrecognized value
 * is a malformed config — throw rather than silently coercing, so the host page
 * sees the failure (the same pattern as `parseFoldMode` / `parseDirection`,
 * which previously `parseTheme` broke by swallowing bad values).
 */
function parseTheme(raw: unknown): GraphThemeMode {
  if (raw === undefined || raw === null) return GRAPH_THEME_MODE.SYSTEM;
  if (
    raw === GRAPH_THEME_MODE.LIGHT ||
    raw === GRAPH_THEME_MODE.DARK ||
    raw === GRAPH_THEME_MODE.SYSTEM
  ) {
    return raw;
  }
  throw new Error(
    `Invalid theme in standalone config: ${JSON.stringify(raw)} — ` +
      `expected one of "dark", "light", "system".`,
  );
}

/**
 * An absent `direction` key legitimately defaults to the Automatic direction
 * (`auto`), as `GraphViewer`'s own default does. A *present* but
 * unrecognized value is a malformed config — throw rather than silently
 * coercing (a bad direction crashes layout when `portSides[direction]` is
 * undefined).
 */
function parseDirection(raw: unknown): GraphDirectionChoice {
  if (raw === undefined || raw === null) return GRAPH_DIRECTION_AUTO;
  if (
    raw === GRAPH_DIRECTION_AUTO ||
    raw === GRAPH_DIRECTION.LR ||
    raw === GRAPH_DIRECTION.RL ||
    raw === GRAPH_DIRECTION.TB ||
    raw === GRAPH_DIRECTION.BT
  ) {
    return raw;
  }
  throw new Error(
    `Invalid direction in standalone config: ${JSON.stringify(raw)} — ` +
      `expected one of "auto", "TB", "BT", "LR", "RL".`,
  );
}

/**
 * An absent `toolbarPosition` key legitimately defaults (the viewer falls back
 * to `top-right` via `DEFAULT_GRAPH_CONFIG`). A *present* but unrecognized value
 * is a malformed config — throw rather than letting it spread through to
 * ReactFlow's `<Panel position>`, where an unknown anchor silently collapses the
 * toolbar to an unanchored corner with no diagnostic (the same pattern as
 * `parseFoldMode` / `parseDirection` / `parseTheme`).
 */
function parseToolbarPosition(raw: unknown): ToolbarPosition | undefined {
  if (raw === undefined || raw === null) return undefined;
  const positions = Object.values(TOOLBAR_POSITION);
  if (positions.includes(raw as ToolbarPosition)) return raw as ToolbarPosition;
  throw new Error(
    `Invalid toolbarPosition in standalone config: ${JSON.stringify(raw)} — ` +
      `expected one of ${positions.map((p) => `"${p}"`).join(", ")}.`,
  );
}

/**
 * An absent `styleMenu` key offers no menu, as `GraphViewer`'s own default
 * does. A boolean, or a list naming registered styles only, passes through to
 * `GraphViewer`'s `styleMenu` prop. Anything else, a list naming a style this
 * version does not know included, is a malformed config — throw rather than
 * silently dropping the menu, so the host page sees the failure (the same
 * pattern as the other parsers here).
 */
function parseStyleMenu(raw: unknown): boolean | GraphStyleId[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === "boolean") return raw;
  if (Array.isArray(raw) && raw.every(isGraphStyleId)) return [...raw];
  throw new Error(
    `Invalid styleMenu in standalone config: ${JSON.stringify(raw)} — ` +
      `expected true, false or a list of ${GRAPH_STYLE_IDS.map((id) => `"${id}"`).join(", ")}.`,
  );
}

/**
 * Translate the raw `pipelex-config` JSON blob into props for `GraphViewer`.
 *
 * Unknown fields in `rawConfig` are forwarded verbatim (spread) so any future
 * `GraphConfig` key reaches `GraphViewer` without a code change here —
 * eliminating the v0.6.2-shape regression where new fields silently fail to
 * wire through. The explicitly parsed enum fields (`direction`, `foldMode`,
 * `theme`, `toolbarPosition`) override the spread; each throws on a
 * present-but-unrecognized value so a malformed config surfaces on the
 * standalone error screen instead of silently misrendering. `styleMenu` is a
 * `GraphViewer` prop rather than a `GraphConfig` key, so it is parsed the same
 * way and returned at the top level, and kept out of `config`.
 */
export function buildViewerProps(
  rawConfig: unknown,
  graphspec: GraphSpec | null,
): StandaloneViewerProps {
  const { styleMenu: rawStyleMenu, ...cfg } = (
    rawConfig && typeof rawConfig === "object" ? rawConfig : {}
  ) as Record<string, unknown>;
  const direction = parseDirection(cfg.direction);
  const showControllers = Boolean(cfg.showControllers);
  const foldMode = parseFoldMode(cfg.foldMode);
  const theme = parseTheme(cfg.theme);
  const toolbarPosition = parseToolbarPosition(cfg.toolbarPosition);
  const styleMenu = parseStyleMenu(rawStyleMenu);
  return {
    graphspec,
    config: {
      ...cfg,
      direction,
      showControllers,
      foldMode,
      theme,
      toolbarPosition,
    } as GraphConfig,
    initialDirection: direction,
    initialShowControllers: showControllers,
    initialFoldMode: foldMode,
    theme,
    ...(styleMenu === undefined ? {} : { styleMenu }),
  };
}
