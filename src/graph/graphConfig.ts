import type { GraphConfig, GraphStyleId, GraphTheme, ToolbarPosition } from "./types";
import {
  EDGE_TYPE,
  FOLD_MODE,
  GRAPH_DIRECTION_AUTO,
  GRAPH_STYLE,
  GRAPH_THEME,
  GRAPH_THEME_MODE,
  TOOLBAR_POSITION,
} from "./types";

/**
 * Semantic design tokens consumed by every component CSS file.
 *
 * Component CSS **must never** hardcode raw hex/rgba values. Reference these
 * tokens via `var(--token-name)`. A new theme is just a new set of values.
 * A new component picks up theming for free as long as it only uses tokens.
 *
 * Categories:
 *   surface-*   → backgrounds (page, panels, pills, glass overlays)
 *   border-*    → borders, dividers
 *   text-*      → foreground text
 *   shadow-*    → drop shadows
 *   focus-ring  → focus outline
 *   color-*     → domain-semantic colors (pipe accents, edges, status); kept
 *                 separate because they're meaningful in both themes (a pipe is
 *                 still red), only the *value* shifts for contrast.
 *
 * The tone roles (`--positive`, `--caution`, `--negative`, `--neutral`) are
 * NOT in these palettes, which are set inline and so beat every stylesheet:
 * they are the form kernel's tokens too, which a host sets from its own
 * stylesheet, so their defaults live in CSS at zero specificity instead
 * (`OUTCOME_TONE_COLORS`).
 */
const FONT_TOKENS: Record<string, string> = {
  "--font-sans": '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  "--font-mono": '"JetBrains Mono", "Monaco", "Menlo", monospace',
};

export const DARK_PALETTE_COLORS: Record<string, string> = {
  ...FONT_TOKENS,

  // Surfaces
  "--surface-page": "#0a0a0a",
  "--surface-panel": "#111118",
  "--surface-overlay": "rgba(17, 17, 24, 0.8)",
  "--surface-overlay-hover": "rgba(30, 30, 40, 0.9)",
  "--surface-overlay-disabled": "rgba(17, 17, 24, 0.6)",
  "--surface-elevated": "rgba(255, 255, 255, 0.06)",
  "--surface-elevated-hover": "rgba(255, 255, 255, 0.1)",
  "--surface-sunken": "rgba(255, 255, 255, 0.03)",
  "--surface-pill": "rgba(255, 255, 255, 0.06)",
  "--surface-pill-border": "rgba(255, 255, 255, 0.08)",

  // Borders
  "--border-subtle": "rgba(255, 255, 255, 0.06)",
  "--border-default": "rgba(255, 255, 255, 0.1)",
  "--border-strong": "rgba(255, 255, 255, 0.18)",
  "--border-dashed": "rgba(255, 255, 255, 0.15)",

  // Text
  "--text-primary": "#f8fafc",
  "--text-default": "#e2e8f0",
  "--text-secondary": "#cbd5e1",
  "--text-muted": "#94a3b8",
  "--text-dim": "#64748b",
  "--text-on-accent": "#0e0e0e",

  // Effects
  "--shadow-sm": "0 2px 8px rgba(0, 0, 0, 0.4)",
  "--shadow-md": "0 4px 16px rgba(0, 0, 0, 0.6)",
  "--shadow-lg": "0 8px 24px rgba(0, 0, 0, 0.5)",
  "--focus-ring": "rgba(59, 130, 246, 0.6)",

  // Domain-semantic colors (graph nodes/edges)
  "--color-pipe": "#ff6b6b",
  "--color-pipe-bg": "rgba(224,108,117,0.18)",
  "--color-pipe-text": "#ffffff",
  "--color-stuff": "#4ECDC4",
  "--color-stuff-bg": "rgba(78,205,196,0.12)",
  "--color-stuff-border": "#9ddcfd",
  "--color-stuff-text": "#98FB98",
  "--color-stuff-text-dim": "#9ddcfd",
  "--color-edge": "#FFFACD",
  "--color-batch-item": "#bd93f9",
  "--color-batch-aggregate": "#50fa7b",
  "--color-parallel-combine": "#d6a4ff",
  "--color-success": "#50FA7B",
  "--color-success-bg": "rgba(80,250,123,0.15)",
  "--color-error": "#FF5555",
  "--color-error-bg": "rgba(255,85,85,0.15)",
  "--color-error-border": "rgba(255,85,85,0.2)",
  "--color-accent": "#8BE9FD",
  "--color-accent-strong": "#3b82f6",
  "--color-warning": "#FFB86C",

  // The simple style's colours (SimpleStyle.css): the subject's thread, a
  // plain arrow, a step whose model makes something, the tones of a verdict
  // and of a decision's branches, which follow the shared tone roles, and its
  // two shadows.
  "--simple-thread": "hsl(213 94% 68%)",
  "--simple-edge": "hsl(220 9% 52%)",
  "--simple-ai-accent": "var(--color-accent)",
  "--simple-ai-border": "color-mix(in srgb, var(--color-accent) 55%, transparent)",
  "--simple-ai-fill": "color-mix(in srgb, var(--color-accent) 7%, var(--surface-panel))",
  "--simple-tone-positive": "var(--positive)",
  "--simple-tone-caution": "var(--caution)",
  "--simple-tone-negative": "var(--negative)",
  "--simple-tone-neutral": "var(--neutral)",
  // The key step's glow and the colour icons' faint shadow, so a host whose
  // design casts no shadow maps them to `none`.
  "--simple-focus-shadow": "0 2px 10px color-mix(in srgb, var(--simple-thread) 22%, transparent)",
  "--simple-icon-shadow": "drop-shadow(0 0.5px 0.5px rgb(15 23 42 / 0.12))",

  // Controller-group palette (tinted borders/backgrounds per controller type)
  "--ctrl-sequence-border": "rgba(148, 163, 184, 0.25)",
  "--ctrl-sequence-bg": "rgba(148, 163, 184, 0.03)",
  "--ctrl-sequence-text": "#94a3b8",
  "--ctrl-parallel-border": "rgba(139, 233, 253, 0.35)",
  "--ctrl-parallel-bg": "rgba(139, 233, 253, 0.03)",
  "--ctrl-parallel-text": "#8be9fd",
  "--ctrl-condition-border": "rgba(251, 191, 36, 0.35)",
  "--ctrl-condition-bg": "rgba(251, 191, 36, 0.03)",
  "--ctrl-condition-text": "#fbbf24",
  "--ctrl-batch-border": "rgba(167, 139, 250, 0.35)",
  "--ctrl-batch-bg": "rgba(167, 139, 250, 0.03)",
  "--ctrl-batch-text": "#a78bfa",
  "--ctrl-folded-bg": "rgba(148, 163, 184, 0.25)",
  "--ctrl-folded-border": "rgba(148, 163, 184, 0.4)",

  // Legacy aliases — kept so existing inline styles in graph builders keep
  // working until they're migrated. New code should use the semantic tokens.
  "--color-bg": "#0a0a0a",
  "--color-bg-dots": "rgba(255, 255, 255, 0.35)",
  "--color-text-muted": "#94a3b8",
  "--color-controller-text": "#94a3b8",
};

export const LIGHT_PALETTE_COLORS: Record<string, string> = {
  ...FONT_TOKENS,

  // Surfaces — chart stays a soft off-white, panels slightly cooler
  "--surface-page": "#f8fafc",
  "--surface-panel": "#ffffff",
  "--surface-overlay": "rgba(255, 255, 255, 0.92)",
  "--surface-overlay-hover": "rgba(241, 245, 249, 0.96)",
  "--surface-overlay-disabled": "rgba(255, 255, 255, 0.7)",
  "--surface-elevated": "rgba(15, 23, 42, 0.05)",
  "--surface-elevated-hover": "rgba(15, 23, 42, 0.09)",
  "--surface-sunken": "rgba(15, 23, 42, 0.03)",
  "--surface-pill": "rgba(15, 23, 42, 0.05)",
  "--surface-pill-border": "rgba(15, 23, 42, 0.1)",

  // Borders
  "--border-subtle": "rgba(15, 23, 42, 0.08)",
  "--border-default": "rgba(15, 23, 42, 0.12)",
  "--border-strong": "rgba(15, 23, 42, 0.22)",
  "--border-dashed": "rgba(15, 23, 42, 0.18)",

  // Text
  "--text-primary": "#020617",
  "--text-default": "#0f172a",
  "--text-secondary": "#1e293b",
  "--text-muted": "#475569",
  "--text-dim": "#64748b",
  "--text-on-accent": "#ffffff",

  // Effects
  "--shadow-sm": "0 2px 8px rgba(15, 23, 42, 0.08)",
  "--shadow-md": "0 4px 16px rgba(15, 23, 42, 0.14)",
  "--shadow-lg": "0 8px 24px rgba(15, 23, 42, 0.15)",
  "--focus-ring": "rgba(2, 132, 199, 0.5)",

  // Domain-semantic colors — darker for contrast on light backgrounds
  "--color-pipe": "#dc2626",
  "--color-pipe-bg": "rgba(220, 38, 38, 0.1)",
  "--color-pipe-text": "#ffffff",
  "--color-stuff": "#0891b2",
  "--color-stuff-bg": "rgba(8, 145, 178, 0.08)",
  "--color-stuff-border": "#0e7490",
  "--color-stuff-text": "#0f172a",
  "--color-stuff-text-dim": "#475569",
  "--color-edge": "#64748b",
  "--color-batch-item": "#7c3aed",
  "--color-batch-aggregate": "#15803d",
  "--color-parallel-combine": "#6d28d9",
  "--color-success": "#15803d",
  "--color-success-bg": "rgba(21, 128, 61, 0.12)",
  "--color-error": "#dc2626",
  "--color-error-bg": "rgba(220, 38, 38, 0.1)",
  "--color-error-border": "rgba(220, 38, 38, 0.25)",
  "--color-accent": "#0284c7",
  "--color-accent-strong": "#0284c7",
  "--color-warning": "#d97706",

  // The simple style's colours (SimpleStyle.css): the subject's thread, a
  // plain arrow, a step whose model makes something, the tones of a verdict
  // and of a decision's branches, which follow the shared tone roles, and its
  // two shadows.
  "--simple-thread": "hsl(221 83% 53%)",
  "--simple-edge": "hsl(220 9% 62%)",
  "--simple-ai-accent": "var(--color-accent)",
  "--simple-ai-border": "color-mix(in srgb, var(--color-accent) 55%, transparent)",
  "--simple-ai-fill": "color-mix(in srgb, var(--color-accent) 7%, var(--surface-panel))",
  "--simple-tone-positive": "var(--positive)",
  "--simple-tone-caution": "var(--caution)",
  "--simple-tone-negative": "var(--negative)",
  "--simple-tone-neutral": "var(--neutral)",
  // The key step's glow and the colour icons' faint shadow, so a host whose
  // design casts no shadow maps them to `none`.
  "--simple-focus-shadow": "0 2px 10px color-mix(in srgb, var(--simple-thread) 22%, transparent)",
  "--simple-icon-shadow": "drop-shadow(0 0.5px 0.5px rgb(15 23 42 / 0.12))",

  // Controller-group palette
  "--ctrl-sequence-border": "rgba(71, 85, 105, 0.3)",
  "--ctrl-sequence-bg": "rgba(71, 85, 105, 0.04)",
  "--ctrl-sequence-text": "#475569",
  "--ctrl-parallel-border": "rgba(8, 145, 178, 0.4)",
  "--ctrl-parallel-bg": "rgba(8, 145, 178, 0.05)",
  "--ctrl-parallel-text": "#0e7490",
  "--ctrl-condition-border": "rgba(217, 119, 6, 0.4)",
  "--ctrl-condition-bg": "rgba(217, 119, 6, 0.05)",
  "--ctrl-condition-text": "#b45309",
  "--ctrl-batch-border": "rgba(124, 58, 237, 0.4)",
  "--ctrl-batch-bg": "rgba(124, 58, 237, 0.05)",
  "--ctrl-batch-text": "#6d28d9",
  "--ctrl-folded-bg": "rgba(71, 85, 105, 0.18)",
  "--ctrl-folded-border": "rgba(71, 85, 105, 0.35)",

  // Legacy aliases
  "--color-bg": "#f8fafc",
  "--color-bg-dots": "rgba(15, 23, 42, 0.18)",
  "--color-text-muted": "#475569",
  "--color-controller-text": "#475569",
};

/**
 * The tone roles' default values per theme: how a condition's outcome reads
 * to a person (MTHDS "tone"), never a brand colour. Named and valued as the
 * form kernel's status tokens in its `theme.css`, so one value a host sets
 * serves the form, the graph and the timeline: the 400 shades on the dark
 * page, the 700 shades and zinc-600 on the light one.
 *
 * These are documentation and the tests' reference, not applied from here.
 * The defaults are declared in CSS at zero specificity on the graph's and the
 * timeline's containers (`:where(...)` in `graph-core.css` and
 * `RunTimeline.css`), so a host's stylesheet rule on a container wins over
 * them, and `paletteColors` still wins over both, being inline.
 */
export const OUTCOME_TONE_COLORS: Readonly<Record<GraphTheme, Readonly<Record<string, string>>>> = {
  [GRAPH_THEME.DARK]: {
    "--positive": "hsl(142 69% 58%)",
    "--caution": "hsl(43 96% 56%)",
    "--negative": "hsl(0 91% 71%)",
    "--neutral": "hsl(240 5% 64.9%)",
  },
  [GRAPH_THEME.LIGHT]: {
    "--positive": "hsl(142 72% 29%)",
    "--caution": "hsl(26 90% 37%)",
    "--negative": "hsl(0 74% 42%)",
    "--neutral": "hsl(240 5.2% 33.9%)",
  },
};

export function getPaletteForTheme(theme: GraphTheme): Record<string, string> {
  return theme === GRAPH_THEME.LIGHT ? LIGHT_PALETTE_COLORS : DARK_PALETTE_COLORS;
}

// `toolbarPosition` and `graphStyle` are narrowed to required: the default
// always sets them, so `resolveToolbarPosition` and `resolveGraphStyle` can
// terminate their fallback chains here without a redundant literal floor.
export const DEFAULT_GRAPH_CONFIG: GraphConfig & {
  toolbarPosition: ToolbarPosition;
  graphStyle: GraphStyleId;
} = {
  // Each graph opens in the direction that draws it larger in its canvas.
  direction: GRAPH_DIRECTION_AUTO,
  showControllers: false,
  foldMode: FOLD_MODE.EXPANDED,
  // `system` follows the host environment (OS/browser, or editor theme) out of
  // the box — the least-surprising default for an embedded component. Hosts
  // that want a fixed appearance pass `theme: "dark"` / `"light"` explicitly.
  theme: GRAPH_THEME_MODE.SYSTEM,
  // Backward-compatible default: the toolbar stays pinned top-right unless the
  // host overrides it via `config.toolbarPosition` or the `toolbarPosition` prop.
  toolbarPosition: TOOLBAR_POSITION.TOP_RIGHT,
  // Today's drawing stays the default, so no existing host sees a change.
  graphStyle: GRAPH_STYLE.DETAILED,
  nodesep: 50,
  ranksep: 100,
  edgeType: EDGE_TYPE.DEFAULT,
  initialZoom: null,
  panToTop: true,
  // `paletteColors` intentionally omitted from the default. The viewer derives
  // the palette from the active `theme`. Consumers only set `paletteColors` to
  // override specific tokens (sparse merge on top of the theme palette).
};

export function getPaletteColors(): Record<string, string> {
  return DARK_PALETTE_COLORS;
}
