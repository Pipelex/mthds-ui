import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import {
  GRAPH_DIRECTION,
  GRAPH_STYLE,
  NODE_TYPE_SIMPLE_BAND,
  TOOLBAR_BUTTON,
  type ToolbarButton,
} from "@graph/types";
import type { SaveFile, SaveFiles } from "@pipelex/mthds-form";
import { GraphViewer, type GraphViewerHandle, type GraphViewerProps } from "../GraphViewer";
import type { GraphToolbarLabelOverrides } from "../toolbarLabels";
import { makeWideParallel } from "./extremeGraphSpecs";
import { STATIC_NDA_REDLINE } from "./staticGraphSpec";
import { waitForGraphRender } from "./storyTestUtils";
import { LIVE_CV_SCREENING } from "./pipelines/specs/_generated/live/pipeline_09";

/**
 * The toolbar a host uses as its own: the buttons it chooses, its labels in
 * the host's language, the Automatic direction, the stage bands, Download as
 * image and Full screen, and the handle a host acts through from outside it.
 * See docs/graph-toolbar.md.
 */
const meta: Meta<typeof GraphViewer> = {
  title: "Misc/Toolbar",
  component: GraphViewer,
};

export default meta;
type Story = StoryObj<typeof GraphViewer>;

/** A box of a given size around the viewer, the canvas Automatic measures. */
function sized(width: string, height: string) {
  return (Story: () => React.ReactElement) => (
    <div style={{ width, height, position: "relative", border: "1px dashed #888" }}>
      <Story />
    </div>
  );
}

const FULL = sized("100%", "100vh");

/** A parallel with many branches: wide drawn top-down, tall drawn left to right. */
const WIDE_PARALLEL = makeWideParallel(12);

/** The Direction button. */
function directionButton(canvasElement: HTMLElement): HTMLButtonElement {
  return within(canvasElement).getByRole("button", { name: /^Direction:/ });
}

/** Wait until the graph is drawn in `direction`, as the Direction button reports it. */
async function drawnIn(canvasElement: HTMLElement, direction: string) {
  await waitFor(
    () => expect(directionButton(canvasElement).dataset.drawnDirection).toBe(direction),
    { timeout: 10000 },
  );
}

// ─── Direction ──────────────────────────────────────────────────────────

/**
 * Automatic in a wide, short canvas: the twelve branches side by side draw
 * larger than stacked, so the graph opens top-down.
 */
export const AutomaticInAWideCanvas: Story = {
  decorators: [sized("1200px", "420px")],
  args: { graph: { graphSpec: WIDE_PARALLEL }, showThemeToggle: false },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);
    expect(directionButton(canvasElement).dataset.direction).toBe("auto");
    expect(directionButton(canvasElement)).toHaveAccessibleName(
      "Direction: Automatic — switch to Top-down",
    );
  },
};

/** The same graph in a narrow, tall canvas: stacked, left to right, draws it larger. */
export const AutomaticInANarrowCanvas: Story = {
  decorators: [sized("420px", "900px")],
  args: { graph: { graphSpec: WIDE_PARALLEL }, showThemeToggle: false },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await drawnIn(canvasElement, GRAPH_DIRECTION.LR);
    expect(directionButton(canvasElement).dataset.direction).toBe("auto");
  },
};

/**
 * The Direction button's three states, Automatic, Top-down and Left-right,
 * each click moving to the next and redrawing the graph that way; Automatic
 * picked again decides again.
 */
export const DirectionCycle: Story = {
  decorators: [sized("1200px", "420px")],
  args: { graph: { graphSpec: WIDE_PARALLEL }, showThemeToggle: false },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);

    await userEvent.click(directionButton(canvasElement));
    expect(directionButton(canvasElement)).toHaveAccessibleName(
      "Direction: Top-down — switch to Left-right",
    );
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);

    await userEvent.click(directionButton(canvasElement));
    expect(directionButton(canvasElement)).toHaveAccessibleName(
      "Direction: Left-right — switch to Automatic",
    );
    await drawnIn(canvasElement, GRAPH_DIRECTION.LR);

    await userEvent.click(directionButton(canvasElement));
    expect(directionButton(canvasElement).dataset.direction).toBe("auto");
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);
  },
};

/**
 * A Direction pick made while Automatic is still laying the first draw out
 * both ways is the one drawn: the first draw, landing later, draws nothing
 * over it.
 */
export const PickDuringFirstLayout: Story = {
  decorators: [sized("420px", "900px")],
  args: { graph: { graphSpec: makeWideParallel(40) }, showThemeToggle: false },
  play: async ({ canvasElement }) => {
    // Automatic would draw this canvas left to right; the reader picks Top-down at once.
    await waitFor(() => expect(directionButton(canvasElement)).toBeInTheDocument());
    await userEvent.click(directionButton(canvasElement));
    expect(directionButton(canvasElement).dataset.direction).toBe(GRAPH_DIRECTION.TB);
    await waitForGraphRender(canvasElement);
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);
    // And it stays so once every layout has landed.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(directionButton(canvasElement).dataset.drawnDirection).toBe(GRAPH_DIRECTION.TB);
    expect(directionButton(canvasElement).dataset.direction).toBe(GRAPH_DIRECTION.TB);
  },
};

/** A host that asks for one direction: the graph opens that way and no measuring decides. */
export const HostDirection: Story = {
  decorators: [sized("1200px", "420px")],
  args: {
    graph: { graphSpec: WIDE_PARALLEL },
    initialDirection: GRAPH_DIRECTION.LR,
    showThemeToggle: false,
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await drawnIn(canvasElement, GRAPH_DIRECTION.LR);
    expect(directionButton(canvasElement).dataset.direction).toBe(GRAPH_DIRECTION.LR);
  },
};

// ─── Stage bands ────────────────────────────────────────────────────────

/** The stage bands' toggle, in the simple style only, named by what a click does. */
export const StageBands: Story = {
  decorators: [FULL],
  args: {
    graph: { graphSpec: STATIC_NDA_REDLINE },
    graphStyle: GRAPH_STYLE.SIMPLE,
    showThemeToggle: false,
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    const bands = () =>
      canvasElement.querySelectorAll(`.react-flow__node-${NODE_TYPE_SIMPLE_BAND}`);
    await waitFor(() => expect(bands().length).toBeGreaterThan(0), { timeout: 10000 });

    await userEvent.click(canvas.getByRole("button", { name: "Hide the stage bands" }));
    await waitFor(() => expect(bands().length).toBe(0));
    const show = canvas.getByRole("button", { name: "Show the stage bands" });
    expect(show).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(show);
    await waitFor(() => expect(bands().length).toBeGreaterThan(0));
  },
};

/** The detailed style draws no stage bands, so it has no such button. */
export const NoStageBandsInDetailed: Story = {
  decorators: [FULL],
  args: { graph: { graphSpec: STATIC_NDA_REDLINE }, graphStyle: GRAPH_STYLE.DETAILED },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    expect(within(canvasElement).queryByRole("button", { name: /stage bands/ })).toBeNull();
  },
};

// ─── Chosen buttons, translated labels ──────────────────────────────────

/** The buttons a method's page shows, in the toolbar's own order. */
const PAGE_BUTTONS: readonly ToolbarButton[] = [
  TOOLBAR_BUTTON.STYLE,
  TOOLBAR_BUTTON.STAGE_BANDS,
  TOOLBAR_BUTTON.DIRECTION,
  TOOLBAR_BUTTON.FOLD_ALL,
  TOOLBAR_BUTTON.EXPAND_ALL,
  TOOLBAR_BUTTON.DOWNLOAD,
  TOOLBAR_BUTTON.ZOOM_OUT,
  TOOLBAR_BUTTON.ZOOM_IN,
  TOOLBAR_BUTTON.FULL_SCREEN,
];

/** French, as a host translating every label it shows would pass them. */
const FRENCH: GraphToolbarLabelOverrides = {
  toolbar: "Outils du flux",
  styleMenu: "Vue",
  styleButton: (style) => `Vue : ${style}`,
  styleNames: { simple: "Simple", detailed: "Détaillée" },
  styleDescriptions: {
    simple: "Les étapes de la méthode en mots simples",
    detailed: "Chaque pipe avec ses entrées, ses sorties et ses réglages",
  },
  showStageBands: "Afficher les bandes d’étapes",
  hideStageBands: "Masquer les bandes d’étapes",
  direction: (current, next) => `Sens : ${current} — passer à ${next}`,
  directionNames: { auto: "Automatique", TB: "De haut en bas", LR: "De gauche à droite" },
  foldAll: "Replier tous les groupes",
  foldAllDone: "Replier tous les groupes",
  expandAll: "Afficher toutes les étapes",
  expandAllDone: "Afficher toutes les étapes",
  download: "Télécharger en image",
  zoomOut: "Dézoomer",
  zoomIn: "Zoomer",
  fullScreen: "Plein écran",
  closeFullScreen: "Quitter le plein écran",
};

/**
 * A method's page: the buttons it chose and its words in French. No theme
 * button, no fit, no reset of the folds, and the bar is named for a screen
 * reader in the host's language.
 */
export const ChosenButtonsInFrench: Story = {
  decorators: [FULL],
  args: {
    graph: { graphSpec: LIVE_CV_SCREENING },
    graphStyle: GRAPH_STYLE.SIMPLE,
    styleMenu: [GRAPH_STYLE.SIMPLE, GRAPH_STYLE.DETAILED],
    toolbarButtons: PAGE_BUTTONS,
    toolbarLabels: FRENCH,
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    const toolbar = canvas.getByRole("toolbar", { name: "Outils du flux" });
    const names = within(toolbar)
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label"));
    expect(names).toEqual(
      expect.arrayContaining([
        "Vue : Simple",
        "Masquer les bandes d’étapes",
        expect.stringMatching(/^Sens : Automatique — passer à De haut en bas$/),
        "Télécharger en image",
        "Dézoomer",
        "Zoomer",
        "Plein écran",
      ]),
    );
    expect(canvas.queryByRole("button", { name: /Theme/ })).toBeNull();
    expect(canvas.queryByRole("button", { name: "Fit view" })).toBeNull();
    expect(canvas.queryByRole("button", { name: /suggested folds/ })).toBeNull();

    // The style menu speaks French too.
    await userEvent.click(canvas.getByRole("button", { name: "Vue : Simple" }));
    const menu = canvas.getByRole("menu", { name: "Vue" });
    expect(within(menu).getByText("Détaillée")).toBeInTheDocument();
    expect(within(menu).getByText("Les étapes de la méthode en mots simples")).toBeInTheDocument();
  },
};

/** A host that lists no button: the toolbar draws nothing at all. */
export const NoButtons: Story = {
  decorators: [FULL],
  args: { graph: { graphSpec: LIVE_CV_SCREENING }, toolbarButtons: [] },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    expect(canvasElement.querySelector(".graph-toolbar-panel")).toBeNull();
  },
};

// ─── Download as image ──────────────────────────────────────────────────

const savePicture = fn<SaveFiles>(() => Promise.resolve({ failed: [] }));

/**
 * Download as image hands the whole graph, as a PNG under the host's file
 * name, to the host's `saveFiles` (here a spy, as a sandboxed frame's bridge
 * would be); without one, the browser tab saves it.
 */
export const DownloadAsImage: Story = {
  decorators: [FULL],
  args: {
    graph: { graphSpec: LIVE_CV_SCREENING },
    imageFileName: "CV screening",
    saveFiles: savePicture,
  },
  play: async ({ canvasElement }) => {
    savePicture.mockClear();
    await waitForGraphRender(canvasElement);
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Download as image" }));
    await waitFor(() => expect(savePicture).toHaveBeenCalledTimes(1), { timeout: 20000 });
    const [file] = savePicture.mock.calls[0][0] as readonly SaveFile[];
    expect(file.name).toBe("CV screening.png");
    expect(file.mimeType).toBe("image/png");
    expect(file.url?.startsWith("data:image/png;base64,")).toBe(true);
    // The button comes back once the picture went out.
    await waitFor(() =>
      expect(
        within(canvasElement).getByRole("button", { name: "Download as image" }),
      ).toBeEnabled(),
    );
  },
};

// ─── Full screen ────────────────────────────────────────────────────────

/**
 * Full screen where the browser has no Fullscreen API for the drawing (an
 * iPhone): the same drawing lies over the page, its close button takes the
 * focus, and Escape leaves it.
 */
export const FullScreenOverlay: Story = {
  decorators: [sized("600px", "400px")],
  args: { graph: { graphSpec: LIVE_CV_SCREENING } },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const container = canvasElement.querySelector<HTMLElement>(".react-flow-container")!;
    // As on an iPhone: no element but a video goes full screen.
    Object.defineProperty(container, "requestFullscreen", { value: undefined, configurable: true });
    const canvas = within(canvasElement);
    const nodesBefore = canvasElement.querySelectorAll(".react-flow__node").length;

    await userEvent.click(canvas.getByRole("button", { name: "Full screen" }));
    await waitFor(() => expect(container).toHaveClass("react-flow-container--overlay"));
    const close = canvas.getByRole("button", { name: "Close full screen" });
    await waitFor(() => expect(close).toHaveFocus());
    expect(container.getBoundingClientRect().width).toBe(window.innerWidth);
    // The same drawing, not a second one.
    expect(canvasElement.querySelectorAll(".react-flow__node").length).toBe(nodesBefore);

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(container).not.toHaveClass("react-flow-container--full-screen"));
    expect(canvas.getByRole("button", { name: "Full screen" })).toBeInTheDocument();
  },
};

/** The overlay without the Fullscreen API, as on an iPhone. */
function withoutFullscreenApi(canvasElement: HTMLElement): HTMLElement {
  const container = canvasElement.querySelector<HTMLElement>(".react-flow-container")!;
  Object.defineProperty(container, "requestFullscreen", { value: undefined, configurable: true });
  return container;
}

/**
 * In the overlay, an Escape that closes the style menu closes only the menu;
 * the next one leaves the full screen.
 */
export const FullScreenOverlayEscapeClosesTheMenuFirst: Story = {
  decorators: [sized("600px", "400px")],
  args: {
    graph: { graphSpec: LIVE_CV_SCREENING },
    styleMenu: [GRAPH_STYLE.SIMPLE, GRAPH_STYLE.DETAILED],
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const container = withoutFullscreenApi(canvasElement);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Full screen" }));
    await waitFor(() => expect(container).toHaveClass("react-flow-container--overlay"));

    await userEvent.click(canvas.getByRole("button", { name: /^Graph style:/ }));
    await waitFor(() => expect(canvas.getByRole("menu")).toBeInTheDocument());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(canvas.queryByRole("menu")).toBeNull());
    expect(container).toHaveClass("react-flow-container--overlay");

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(container).not.toHaveClass("react-flow-container--full-screen"));
  },
};

/**
 * The style menu opened over an open detail panel: Escape closes the menu,
 * the layer on top, and leaves the panel open; the next Escape closes it.
 */
export const EscapeClosesTheMenuBeforeThePanel: Story = {
  decorators: [FULL],
  args: {
    graph: { graphSpec: LIVE_CV_SCREENING },
    graphStyle: GRAPH_STYLE.SIMPLE,
    styleMenu: [GRAPH_STYLE.SIMPLE, GRAPH_STYLE.DETAILED],
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    const step = canvasElement.querySelector<HTMLElement>(".react-flow__node-simpleStep")!;
    await userEvent.click(step);
    const panel = () => canvasElement.querySelector(".detail-panel:not(.detail-panel--closed)");
    await waitFor(() => expect(panel()).not.toBeNull());

    await userEvent.click(canvas.getByRole("button", { name: /^Graph style:/ }));
    await waitFor(() => expect(canvas.getByRole("menu")).toBeInTheDocument());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(canvas.queryByRole("menu")).toBeNull());
    expect(panel()).not.toBeNull();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(panel()).toBeNull());
  },
};

/**
 * A host that scales and clips the viewer's box: the overlay, in the browser's
 * top layer, still covers the whole window.
 */
export const FullScreenOverlayInATransformedHost: Story = {
  decorators: [
    (Story) => (
      <div style={{ transform: "scale(0.5)", overflow: "hidden", width: 600, height: 400 }}>
        <div style={{ width: "100%", height: "100%", position: "relative" }}>
          <Story />
        </div>
      </div>
    ),
  ],
  args: { graph: { graphSpec: LIVE_CV_SCREENING } },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const container = withoutFullscreenApi(canvasElement);
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Full screen" }));
    await waitFor(() => expect(container).toHaveClass("react-flow-container--overlay"));
    const box = container.getBoundingClientRect();
    expect(box.left).toBe(0);
    expect(box.top).toBe(0);
    expect(box.width).toBe(window.innerWidth);
  },
};

/** A host that hides the toolbar while the overlay is open takes the reader out of it. */
function HostHidingTheToolbar(props: GraphViewerProps) {
  const [hidden, setHidden] = React.useState(false);
  return (
    <div style={{ width: 600, height: 400, position: "relative" }}>
      <GraphViewer {...props} hideToolbar={hidden} />
      <button type="button" onClick={() => setHidden(true)}>
        Host: hide the toolbar
      </button>
    </div>
  );
}

export const FullScreenLeftWhenItsButtonGoes: Story = {
  render: (args) => <HostHidingTheToolbar {...args} />,
  args: { graph: { graphSpec: LIVE_CV_SCREENING } },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const container = withoutFullscreenApi(canvasElement);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Full screen" }));
    await waitFor(() => expect(container).toHaveClass("react-flow-container--overlay"));
    // The host's own button, under the overlay, pressed as a script would.
    canvas.getByRole("button", { name: "Host: hide the toolbar", hidden: true }).click();
    await waitFor(() => expect(container).not.toHaveClass("react-flow-container--full-screen"));
  },
};

/** The close button leaves the full screen too, whichever way it was opened. */
export const FullScreenClose: Story = {
  decorators: [sized("600px", "400px")],
  args: { graph: { graphSpec: LIVE_CV_SCREENING } },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const container = canvasElement.querySelector<HTMLElement>(".react-flow-container")!;
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Full screen" }));
    await waitFor(() => expect(container).toHaveClass("react-flow-container--full-screen"));
    await userEvent.click(canvas.getByRole("button", { name: "Close full screen" }));
    await waitFor(() => expect(container).not.toHaveClass("react-flow-container--full-screen"));
  },
};

// ─── The host's handle ──────────────────────────────────────────────────

/** A host's own buttons beside the graph, acting through the viewer's handle. */
function HostWithHandle(props: GraphViewerProps) {
  const viewer = React.useRef<GraphViewerHandle>(null);
  return (
    <div style={{ width: "100%", height: "100vh", position: "relative" }}>
      <div style={{ position: "absolute", top: 8, left: 8, zIndex: 10, display: "flex", gap: 4 }}>
        <button type="button" onClick={() => viewer.current?.foldAll()}>
          Host: fold all
        </button>
        <button type="button" onClick={() => viewer.current?.showAll()}>
          Host: show all
        </button>
        <button type="button" onClick={() => viewer.current?.fit()}>
          Host: fit
        </button>
      </div>
      <GraphViewer {...props} ref={viewer} />
    </div>
  );
}

/**
 * Fold all, show all and fit called by the host through `ref`, with no button
 * of the toolbar pressed: the toolbar's own fold buttons follow the state.
 */
export const HostHandle: Story = {
  render: (args) => <HostWithHandle {...args} />,
  args: { graph: { graphSpec: LIVE_CV_SCREENING }, initialShowControllers: true },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    const expandAll = () => canvas.getByRole("button", { name: /^Expand all controllers/ });
    expect(expandAll()).toBeDisabled();

    await userEvent.click(canvas.getByRole("button", { name: "Host: fold all" }));
    await waitFor(() => expect(expandAll()).toBeEnabled(), { timeout: 10000 });

    await userEvent.click(canvas.getByRole("button", { name: "Host: show all" }));
    await waitFor(() => expect(expandAll()).toBeDisabled(), { timeout: 10000 });

    await userEvent.click(canvas.getByRole("button", { name: "Host: fit" }));
  },
};

/**
 * Fold all through the handle in the detailed style with its controller frames
 * hidden, the default: the frames show, so the folded groups can be opened.
 */
export const HostHandleFoldsWithFramesHidden: Story = {
  render: (args) => <HostWithHandle {...args} />,
  args: { graph: { graphSpec: LIVE_CV_SCREENING }, graphStyle: GRAPH_STYLE.DETAILED },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    expect(canvas.queryByRole("button", { name: /^Expand all controllers/ })).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Host: fold all" }));
    await waitFor(
      () => expect(canvas.getByRole("button", { name: /^Expand all controllers/ })).toBeEnabled(),
      { timeout: 10000 },
    );
  },
};
