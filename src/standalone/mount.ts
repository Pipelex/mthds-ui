/**
 * The standalone page's one render: read the embeds, paint the page chrome,
 * then render the viewer, or the error screen when an embed is malformed.
 *
 * Kept apart from `./adapter`, the bundle's entry, which runs on import, so the
 * mount order is unit-tested with a fake root and a fake document.
 *
 * The embeds are read BEFORE the first render, never after it. `GraphViewer`
 * takes `initialDirection`, `initialShowControllers` and `initialFoldMode` once,
 * as its first state, so a first render built from an empty config would keep
 * the defaults for good whenever React committed it before the config arrived.
 * The adapter calls this once the document has loaded, when every embed in the
 * page is already there to read.
 *
 * Theming: the in-graph toolbar is the single theme toggle. The library owns
 * the tri-state (`dark | light | system`) and the `prefers-color-scheme`
 * subscription; this module only mirrors the resolved theme onto page chrome
 * (`<body>` palette + `data-theme` for the CSS chrome/logo rules).
 */
import React from "react";
import type { GraphTheme, GraphThemeMode } from "@graph/types";
import { GRAPH_THEME } from "@graph/types";
import { GraphViewer, resolveActiveTheme } from "@graph/react/viewer/GraphViewer";
import { graphArtifactsFrom } from "@graph/react/viewer/graphArtifacts";
import { getPaletteForTheme } from "@graph/graphConfig";
import { detectSystemTheme } from "@graph/react/viewer/useSystemTheme";
import type { StandaloneViewerProps } from "./viewerProps";
import { EMBED_ID, loadStandaloneEmbeds } from "./loadEmbeds";

/** What the mount renders into: a React root, as `createRoot` returns it. */
export interface StandaloneRoot {
  render(children: React.ReactNode): void;
}

/** The part of the page the mount reads and themes; `document` is one. */
export interface StandaloneDocument {
  getElementById(id: string): { textContent: string | null } | null;
  body: {
    setAttribute(name: string, value: string): void;
    classList: { toggle(token: string, force: boolean): unknown };
    style: { setProperty(property: string, value: string): void };
  };
}

interface StandaloneViewerElementProps {
  viewerProps: StandaloneViewerProps;
  onThemeChange: (mode: GraphThemeMode, resolvedTheme: GraphTheme) => void;
}

/**
 * The viewer the page draws: its graph, with the artifacts describing the
 * graph's data when the page embeds them. Without them the detail panel shows
 * a data node's structure and no value.
 */
export function StandaloneViewer({ viewerProps, onThemeChange }: StandaloneViewerElementProps) {
  const { graphspec, pipeIoArtifacts, ...rest } = viewerProps;
  return React.createElement(GraphViewer, {
    ...rest,
    graph: graphArtifactsFrom({ graph_spec: graphspec, ...pipeIoArtifacts }),
    onThemeChange,
  });
}

/**
 * Visible fallback for a malformed embedded config, spec or method. The loader
 * throws by design so the failure surfaces, and the mount runs in a
 * `DOMContentLoaded` listener, where an uncaught throw would leave the page
 * blank with no signal. Styled with explicit colors (not the `--chrome-*`
 * vars) so it stays legible even when the failure is the theme parse itself.
 */
export function StandaloneErrorScreen({ message }: { message: string }) {
  return React.createElement(
    "div",
    { className: "standalone-error", role: "alert" },
    React.createElement(
      "strong",
      { className: "standalone-error-title" },
      "Failed to render method graph",
    ),
    React.createElement("pre", { className: "standalone-error-message" }, message),
  );
}

/**
 * Apply the theme palette to the page's body so page chrome rendered outside
 * the GraphViewer container (e.g. the standalone HTML wrapper) themes with the
 * graph. Sparse `paletteColors` overrides win per-key. Takes the resolved
 * binary theme (not the mode).
 */
function applyBodyPalette(
  body: StandaloneDocument["body"],
  theme: GraphTheme,
  overrides?: Record<string, string>,
): void {
  const themePalette = getPaletteForTheme(theme);
  const palette = overrides ? { ...themePalette, ...overrides } : themePalette;
  for (const [cssVar, value] of Object.entries(palette)) {
    body.style.setProperty(cssVar, value);
  }
}

/**
 * Read the page's embeds, paint its chrome and render it, once.
 *
 * Page chrome mirrors a (mode, resolvedTheme): `body[data-theme]` carries the
 * *mode* so the standalone CSS chrome/logo rules (including the `system`
 * `prefers-color-scheme` media queries) react, and the body palette is set from
 * the *resolved* theme, as is the `dark` class the form kernel's colours follow.
 * It is painted here, before the render, and again on
 * every `onThemeChange` from the GraphViewer (toolbar clicks and `system`
 * re-resolving on a system change), keeping body chrome in sync with the chart
 * in all three states.
 */
export function mountStandalone(root: StandaloneRoot, doc: StandaloneDocument): void {
  const readEmbedText = (id: string): string | null => doc.getElementById(id)?.textContent ?? null;

  let viewerProps: StandaloneViewerProps;
  let applyPageChrome: (mode: GraphThemeMode, resolvedTheme: GraphTheme) => void;
  try {
    const loaded = loadStandaloneEmbeds({
      config: readEmbedText(EMBED_ID.CONFIG),
      graphspec: readEmbedText(EMBED_ID.GRAPHSPEC),
      mthdsSources: readEmbedText(EMBED_ID.MTHDS_SOURCES),
      pipeIoArtifacts: readEmbedText(EMBED_ID.PIPE_IO_ARTIFACTS),
    });
    viewerProps = loaded;
    applyPageChrome = (mode, resolvedTheme) => {
      doc.body.setAttribute("data-theme", mode);
      // The form kernel's colours, which the detail panel's values are drawn in,
      // turn dark under this class. On `<body>`, since the kernel's picture
      // viewer opens outside the graph.
      doc.body.classList.toggle("dark", resolvedTheme === GRAPH_THEME.DARK);
      applyBodyPalette(doc.body, resolvedTheme, loaded.config.paletteColors);
    };

    // `onThemeChange` does not fire on mount, so resolve `system` here through
    // the same library helper the GraphViewer uses (single source of truth — no
    // parallel copy to drift).
    applyPageChrome(loaded.theme, resolveActiveTheme(loaded.theme, detectSystemTheme()));
  } catch (err) {
    // The loader throws on malformed embedded input (a bad theme/direction/
    // foldMode/styleMenu token, invalid JSON, a failed GraphSpec check, a
    // malformed sources embed) and the static builder can throw on hostile
    // input. That is intentional; the page shows it rather than a viewer.
    const message = err instanceof Error ? err.message : String(err);
    root.render(React.createElement(StandaloneErrorScreen, { message }));
    return;
  }

  root.render(
    React.createElement(StandaloneViewer, { viewerProps, onThemeChange: applyPageChrome }),
  );
}
