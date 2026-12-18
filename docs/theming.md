# Theming

`GraphViewer` renders in one of two **resolved themes** — `dark` or `light` — chosen by a **theme mode** the user selects. The two concepts are deliberately separate.

## Mode vs resolved theme

- **Mode** (`GraphThemeMode` = `dark | light | system`) is the user's _selection_. It is what the toolbar cycles, what gets persisted, and what `onThemeChange` reports first. Exposed via the `theme` prop / `config.theme`.
- **Resolved theme** (`GraphTheme` = `dark | light`) is the binary value actually used to pick the palette (`getPaletteForTheme`) and the container class. `system` resolves to the environment theme; `dark`/`light` resolve to themselves.

```
mode (dark|light|system) ─┐
                          ├─► resolvedTheme (dark|light) ─► getPaletteForTheme() + container class
systemTheme (dark|light) ─┘    resolvedTheme = mode === "system" ? systemTheme : mode
```

The `dark`/`light` overlap between the two types is intentional: a resolved theme is also a valid mode.

## Default

`DEFAULT_GRAPH_CONFIG.theme` is `system` — the graph follows the host environment out of the box. To pin a fixed appearance, pass `theme: "dark"` (or `"light"`) explicitly.

## The `theme` prop is a reactive default, not a strict controlled value

`GraphViewer` is **hybrid**, not strictly controlled. The `theme` prop (and `config.theme`) **seeds** the mode and **re-seeds** it whenever the prop value _changes_ — but the built-in toolbar can override the mode locally, and re-rendering with the _same_ `theme` value does not snap it back. So a host that holds `theme` constant while the user clicks the toggle will see the displayed theme diverge from the prop.

This is intentional: the toolbar works out of the box, and a host can still steer the theme by changing the prop. Pick the model that fits:

- **Let the graph own it (default).** Pass `theme` once as the initial appearance and let the toolbar drive it thereafter. Persist your own copy from `onThemeChange` if you want the choice to survive reloads.
- **Fully control it from outside.** Set `showThemeToggle={false}` and drive `theme` entirely from your own UI. With the toggle hidden there is no local override, so the prop is the single source of truth.

Mixing the two — holding `theme` constant _and_ leaving the toggle visible — is the one combination that desyncs; pick one model.

## How `system` resolves

- **Browser / standalone:** follows `prefers-color-scheme` **live** via `useSystemTheme`, re-resolving on the media query's `change` event (no reload).
- **Host-injected:** when the `systemTheme` prop is set, it is authoritative — the host owns detection and its re-renders drive updates. Use this where `prefers-color-scheme` is unreliable (e.g. a VS Code webview reading the editor's `vscode-dark` / `vscode-light` body class via a `MutationObserver`).
- **SSR / no `matchMedia`:** defaults to `dark` and never throws — see [SSR](#ssr) below for the hydration-flash caveat and how to avoid it.

`detectSystemTheme()` exposes the one-shot read for non-React callers (e.g. painting initial page chrome before any `onThemeChange` fires).

## SSR

A library can't read the client's `prefers-color-scheme` on the server — there is no correct server-side answer for `system`. `useSystemTheme` therefore returns `dark` from its `useSyncExternalStore` server snapshot, while the client snapshot reads `matchMedia` on hydration.

The consequence: an SSR host (e.g. a Next.js app) that renders `GraphViewer` with `theme="system"` for a **light**-mode client paints `dark` on the server, then flips to `light` on hydration — a brief dark→light flash plus a React hydration-mismatch warning on the container class (`react-flow-container--theme-dark` vs `--theme-light`).

This is an accepted, documented limitation, not a bug: painting a _guess_ that mismatches the client is worse than committing to one default, and a third "unresolved" theme state would ripple through `getPaletteForTheme` and the container class for little gain. A graph viewer is inherently client-side, so the cleanest options when you do SSR are:

- **Pin the theme:** pass `theme="dark"` or `theme="light"` so there is nothing to resolve on the client.
- **Inject the resolved theme:** pass `systemTheme` from a value you already know server-side (a persisted cookie, the host editor's theme class). When set it is authoritative — both the server and client snapshots return it — so there is no flip.
- **Render client-only:** mount the viewer behind `ssr: false` (or an equivalent client-only boundary) so the server never paints it.

## The toolbar toggle

The built-in toolbar cycles `system → light → dark → system`. Each mode shows a distinct icon — monitor (`system`) / sun (`light`) / moon (`dark`) — and an accessible label naming the current mode and the one a click switches to. Hide it with `showThemeToggle={false}` when the host fully controls the theme from outside.

## `onThemeChange`

`onThemeChange?: (mode, resolvedTheme) => void` fires on toggle clicks, on external prop/config updates, and when `system` re-resolves on an environment change. It reports **both** values: `resolvedTheme` keeps page chrome outside the container in sync, `mode` is what a host persists.

## Migrating from the old `onThemeChange`

`onThemeChange` changed signature in this release: `(theme) => void` → `(mode, resolvedTheme) => void`.

- **Before:** the single arg was the resolved `dark | light` theme.
- **After:** arg 1 is the selected **`mode`** (`dark | light | system` — it can now be the string `"system"`), arg 2 is the resolved **`dark | light`** theme.

If your handler persisted or applied the first arg as a binary theme, it will now sometimes receive `"system"`. Update it:

- **Persisting the user's selection?** Keep using arg 1 (`mode`) — `"system"` is exactly what you want to store so the choice round-trips on reload.
- **Applying a concrete light/dark appearance** (e.g. theming chrome outside the viewer)? Switch to arg 2 (`resolvedTheme`), which is always `dark | light`.

```ts
// before
onThemeChange={(theme) => setChromeTheme(theme)}

// after
onThemeChange={(mode, resolvedTheme) => {
  persistPreference(mode); // "dark" | "light" | "system"
  setChromeTheme(resolvedTheme); // "dark" | "light"
}}
```

## The palette is the contract — never re-pin it

`GraphViewer` derives the palette from the resolved theme and applies it as inline CSS vars on its container. `config.paletteColors` is a **sparse override** merged _on top_ of the theme palette (per-key) — never a full palette. Passing a complete palette re-pins node/edge colors to one theme and breaks theme switching (the colors stop following the toggle). Component CSS must reference the semantic tokens (`var(--token)`) and never hardcode hex/rgba — that is what lets a new theme be just a new set of token values. See `src/graph/graphConfig.ts` for the token catalog. A pipe's run status reads the palette too, through `PIPE_STATUS_COLOR` in `src/graph/react/statusColors.ts`: succeeded is `--color-success`, failed `--color-error`, running `--color-accent`, and scheduled, skipped and canceled `--text-dim`, on a card's status dot and in the detail panel alike, and a condition's chosen outcome is `--color-success` on `--color-success-bg`.

## The tone tokens

An outcome of a condition can carry a `tone` in its method, one of `positive`, `caution`, `negative` and `neutral`. Four tokens colour it, `--positive`, `--caution`, `--negative` and `--neutral`, under the same names and values the form kernel's `theme.css` uses, so the graph, the run timeline and a run form read one vocabulary. The simple graph style's decision panel, the detailed style's condition panel and the simple timeline's decision line colour an outcome's name through these tokens and never through a literal colour, by one rule (`outcomeTone`): the tone the method states, else neutral for an outcome the method gives a label, else none. Nothing infers a tone the method did not state.

**They are not in the inline palette, and that is deliberate.** The palette is set inline, so it beats every stylesheet rule; the tone tokens are also the form kernel's, which a host sets from its own stylesheet, on `.mthds-run-panel` as `docs/run-form-panel.md` describes, and an inline value would silently win over that. So their defaults, a dark and a light value each (`OUTCOME_TONE_COLORS` in `graphConfig.ts`), are declared in CSS at zero specificity, per theme, on the containers that draw outcomes: `:where(.react-flow-container)` and `:where(.react-flow-container--theme-light)` in `graph-core.css`, `:where(.mthds-run-timeline--dark)` and `:where(.mthds-run-timeline--light)` in `RunTimeline.css`. They are declared on the container rather than read with a fallback, so a page-wide value meant for one theme, such as the kernel's own `:root` block, never reaches a graph drawn in the other. The run panel declares none and reads the kernel's.

A host recolours a tone in one of two ways. From a stylesheet, on the container, which wins over the defaults in whatever order the sheets load:

```css
.react-flow-container,
.mthds-run-timeline {
  --caution: #b45309;
}
```

Or through `paletteColors` (`{ "--caution": "#b45309" }`), which is inline and wins over both.

## Standalone wrapper

The standalone HTML wrapper has no theme button of its own — the in-graph toolbar is the single toggle. The adapter mirrors each `(mode, resolvedTheme)` onto page chrome: `body[data-theme]` carries the _mode_ (so the CSS chrome/logo rules, including the `system` `prefers-color-scheme` media queries, react) and the body palette is set from the _resolved_ theme. So is the `dark` class on `<body>`, which the form kernel's tokens follow: the bundle's stylesheet carries the kernel's `theme.css`, and without the class a run's values would be drawn in dark ink on the dark panel.

Because pipelex emits `<body data-theme="system">` (its `ReactFlowTheme.SYSTEM`) and the standalone CSS styles `body[data-theme="system"]` statically, page chrome is themed correctly on first paint — before the JS bundle loads, and even if it never does (the HTML is CDN-loaded with SRI and designed to degrade). This is why the mode value is `system` end-to-end, never `auto`.

## The run form panel has a second palette behind it

Everything above governs the graph. `RunPanel` (`@pipelex/mthds-ui/form/react`) sits in **two** token systems at once, and they belong to different owners:

- **The panel chrome is ours.** `RunPanel.css` uses the same semantic tokens as everything else here — `--surface-panel`, `--border-default`, `--text-default`, `--text-primary`; the Run button alone paints literal colours. The panel applies them inline to its own container via `getPaletteForTheme`, merged under the host's `paletteColors`, because the graph's are inline on the ReactFlow container and the panel sits outside it. So it themes correctly standing alone, with no viewer in the tree.
- **The controls inside it are the form kernel's**, styled with Tailwind classes over shadcn's semantic tokens (`--background`, `--foreground`, `--primary`, `--ring`, …) — whole colours, a different naming scheme, and the host's to supply. The CSS those classes compile to is the host's to load as well: a host with Tailwind 4 imports `@pipelex/mthds-ui/tailwind.css` and compiles them, and `@pipelex/mthds-ui/pdf-layers.css` too when it hands the result view a PDF's bytes, while a host without Tailwind imports `@pipelex/mthds-ui/form-kernel.css`, which carries both. See `docs/run-form-panel.md`, "Styling, and the trap in it".

The panel's `theme` prop drives both halves: it picks our palette AND toggles the kernel's `.dark` class on the same container. One prop, because a panel whose chrome and controls disagreed on the theme would look broken in a way no host could fix from outside.

To make the controls follow your brand, scope shadcn overrides to the panel's stable container class:

```css
.mthds-run-panel {
  --primary: hsl(142 71% 45%);
  --ring: hsl(142 71% 45%);
}
```

**Write each token as a complete colour, not a bare HSL triplet.** Since kernel `0.8.0` the controls are a Tailwind 4 build, and a Tailwind 4 theme holds whole colours: the sheet emits `background-color: var(--primary)` where it used to emit `background-color: hsl(var(--primary))`. So `--primary: 142 71% 45%` computes to `background-color: 142 71% 45%`, which is not a colour, and the browser **discards** the declaration rather than overriding with it — the quietest failure CSS has, because the token is defined, inspectable and simply never applied. Any complete colour works: `hsl(…)`, `oklch(…)`, `#6b21a8`.

A team's own colours need more than `--primary`, because a button colour need not read as text. The controls take the accent as text from the optional `--link` and the pale fill of a selected pill, tag or step from the optional `--selected`, each falling back to `--primary` when unset, and draw every focus in shadcn's `--ring`. A host derives the roles behind them itself, readable on each theme's page: the button colour onto `--primary` and its label onto `--primary-foreground`, the accent ink onto `--link` and `--ring`, and the pale fill onto `--selected`. A role the team left unset gets no token, so the host keeps its own. See `docs/run-form-panel.md`, "Brand ink, and a team's own colours".

A team's app style and typeface reach the controls the same way, through optional tokens this package defines none of: every heading the controls draw reads `--font-heading`, `--heading-weight` and `--heading-tracking`, a structure's name in the form reads `--font-heading`, and a designed page's panels and call to action read `--panel-fill`, `--panel-edge`, `--panel-edge-width`, `--panel-shadow` and `--action-shadow`, each falling back to what it painted before. The host derives the values it writes onto them. See `docs/run-form-panel.md`, "A team's style and typeface".

**An automatic bridge between the two systems is deliberately not built.** It no longer needs runtime hex→HSL conversion — whole colours take a hex value directly — so what remains is only the judgement call: it is not obvious the form should follow the graph canvas rather than the host app's design system, since a form living beside a graph is still part of the surrounding product. Left as an open question; ask if you want it.

See [run-form-panel.md](./run-form-panel.md) for the two CSS lanes and the silent-purge trap that comes with them.
