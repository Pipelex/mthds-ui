import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import {
  GRAPH_DIRECTION,
  GRAPH_STYLE,
  NODE_TYPE_SIMPLE_BAND,
  TOOLBAR_BUTTON,
  TOOLBAR_POSITION,
  type GraphSpec,
  type ToolbarButton,
} from "@graph/types";
import type { SaveFile, SaveFiles } from "@pipelex/mthds-form";
import { GraphViewer, type GraphViewerHandle, type GraphViewerProps } from "../GraphViewer";
import type { GraphToolbarLabelOverrides } from "../toolbarLabels";
import { makeWideParallel } from "./extremeGraphSpecs";
import { DEFAULT_GRAPH_CONFIG } from "@graph/graphConfig";
import { STATIC_CANDIDATE_SHORTLIST, STATIC_NDA_REDLINE } from "./staticGraphSpec";
import { expectMenuInsideViewer, waitForGraphRender } from "./storyTestUtils";
import { LIVE_CV_SCREENING } from "./pipelines/specs/_generated/live/pipeline_09";

const PHONE = "phone375";
const PHONE_GLOBALS = { viewport: { value: PHONE, isRotated: false } };

/**
 * The toolbar a host uses as its own: the buttons it chooses, its labels in
 * the host's language, the direction menu, the stage bands, Download as
 * image and Full screen, and the handle a host acts through from outside it.
 * See docs/graph-toolbar.md.
 */
const meta: Meta<typeof GraphViewer> = {
  title: "Misc/Toolbar",
  component: GraphViewer,
  parameters: {
    viewport: {
      options: {
        [PHONE]: {
          name: "Phone 375×812",
          styles: { width: "375px", height: "812px" },
          type: "mobile",
        },
      },
    },
  },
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

/** Open the direction menu. */
async function openDirectionMenu(canvasElement: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(directionButton(canvasElement));
  return within(canvasElement).findByRole("menu", { name: "Direction" });
}

/** Pick a direction by its name in the menu, which closes with the pick. */
async function pickDirection(canvasElement: HTMLElement, name: string) {
  const menu = await openDirectionMenu(canvasElement);
  await userEvent.click(within(menu).getByRole("menuitemradio", { name: new RegExp(`^${name}`) }));
  expect(within(canvasElement).queryByRole("menu")).toBeNull();
}

/** The name and description of each row of a menu, in order, and the checked rows' names. */
function rowsOf(menu: HTMLElement) {
  const rows = within(menu).getAllByRole("menuitemradio");
  const text = (row: HTMLElement, part: string) =>
    row.querySelector(`.graph-toolbar-menu-${part}`)!.textContent;
  return {
    names: rows.map((row) => text(row, "name")),
    descriptions: rows.map((row) => text(row, "description")),
    checked: rows
      .filter((row) => row.getAttribute("aria-checked") === "true")
      .map((row) => text(row, "name")),
  };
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
      "Direction: Automatic — choose which way the graph runs",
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
 * The direction menu: Automatic, Top-down and Left-right by name, the current
 * one checked, Automatic saying which way it drew the graph. A pick closes the
 * menu and redraws the graph that way; Automatic picked again decides again.
 */
export const DirectionMenu: Story = {
  decorators: [sized("1200px", "420px")],
  args: { graph: { graphSpec: WIDE_PARALLEL }, showThemeToggle: false },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);

    const menu = await openDirectionMenu(canvasElement);
    expect(rowsOf(menu)).toEqual({
      names: ["Automatic", "Top-down", "Left-right"],
      descriptions: [
        "Drawn now: Top-down",
        "The graph runs from top to bottom",
        "The graph runs from left to right",
      ],
      checked: ["Automatic"],
    });
    await userEvent.keyboard("{Escape}");

    await pickDirection(canvasElement, "Top-down");
    expect(directionButton(canvasElement)).toHaveAccessibleName(
      "Direction: Top-down — choose which way the graph runs",
    );
    expect(directionButton(canvasElement)).toHaveFocus();
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);

    await pickDirection(canvasElement, "Left-right");
    await drawnIn(canvasElement, GRAPH_DIRECTION.LR);
    expect(rowsOf(await openDirectionMenu(canvasElement)).checked).toEqual(["Left-right"]);
    await userEvent.keyboard("{Escape}");

    await pickDirection(canvasElement, "Automatic");
    expect(directionButton(canvasElement).dataset.direction).toBe("auto");
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);
    // Left open, to look at.
    await openDirectionMenu(canvasElement);
  },
};

/** The direction menu by the keyboard alone, as the style menu is used. */
export const DirectionMenuByKeyboard: Story = {
  decorators: [sized("1200px", "420px")],
  args: { graph: { graphSpec: WIDE_PARALLEL }, showThemeToggle: false },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await drawnIn(canvasElement, GRAPH_DIRECTION.TB);
    const canvas = within(canvasElement);
    const button = directionButton(canvasElement);
    button.focus();
    await userEvent.keyboard("{ArrowDown}");
    const items = within(canvas.getByRole("menu")).getAllByRole("menuitemradio");
    await waitFor(() => expect(items[0]).toHaveFocus());
    await userEvent.keyboard("{ArrowUp}");
    expect(items[2]).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(canvas.queryByRole("menu")).toBeNull();
    expect(button).toHaveFocus();
    expect(button.dataset.direction).toBe("auto");

    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(canvas.getAllByRole("menuitemradio")[0]).toHaveFocus());
    await userEvent.keyboard("{End}{Enter}");
    expect(canvas.queryByRole("menu")).toBeNull();
    await drawnIn(canvasElement, GRAPH_DIRECTION.LR);
  },
};

/** Opening one menu closes the other, pressed or opened by a script or a screen reader. */
export const OneMenuAtATime: Story = {
  decorators: [FULL],
  args: { graph: { graphSpec: LIVE_CV_SCREENING }, styleMenu: true },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    const styleButton = canvas.getByRole("button", { name: /^Graph style:/ });
    await userEvent.click(styleButton);
    expect(canvas.getByRole("menu")).toHaveAccessibleName("Graph style");
    await userEvent.click(directionButton(canvasElement));
    expect(canvas.getByRole("menu")).toHaveAccessibleName("Direction");
    // A click with no pointer press before it, which no outside press announces.
    styleButton.click();
    await waitFor(() => expect(canvas.getByRole("menu")).toHaveAccessibleName("Graph style"));
    directionButton(canvasElement).click();
    await waitFor(() => expect(canvas.getByRole("menu")).toHaveAccessibleName("Direction"));
  },
};

/**
 * A host that opens its graphs bottom-up: the menu has an entry for it,
 * checked, and keeps it after a pick so the reader can come back.
 */
export const HostDirectionOutsideTheThree: Story = {
  decorators: [FULL],
  args: {
    graph: { graphSpec: LIVE_CV_SCREENING },
    initialDirection: GRAPH_DIRECTION.BT,
    showThemeToggle: false,
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const names = ["Automatic", "Top-down", "Left-right", "Bottom-up"];
    const menu = await openDirectionMenu(canvasElement);
    expect(rowsOf(menu)).toMatchObject({ names, checked: ["Bottom-up"] });
    await userEvent.keyboard("{Escape}");
    await pickDirection(canvasElement, "Left-right");
    await drawnIn(canvasElement, GRAPH_DIRECTION.LR);
    expect(rowsOf(await openDirectionMenu(canvasElement))).toMatchObject({
      names,
      checked: ["Left-right"],
    });
    await userEvent.keyboard("{Escape}");
    await pickDirection(canvasElement, "Bottom-up");
    await drawnIn(canvasElement, GRAPH_DIRECTION.BT);
  },
};

// ─── The menus in a small viewer ────────────────────────────────────────

const BOTH_MENUS = [/^Graph style:/, /^Direction:/] as const;

/** Open each menu of a viewer in turn and hold that it lies inside the viewer. */
async function expectMenusInside(viewer: HTMLElement): Promise<void> {
  const canvas = within(viewer);
  for (const name of BOTH_MENUS) {
    await userEvent.click(canvas.getByRole("button", { name }));
    expectMenuInsideViewer(canvas.getByRole("menu"));
    await userEvent.keyboard("{Escape}");
    expect(canvas.queryByRole("menu")).toBeNull();
  }
}

/** One menu open in the toolbar of a phone, which wraps it into rows. */
function phoneMenuStory(name: RegExp): Story {
  return {
    globals: PHONE_GLOBALS,
    decorators: [FULL],
    parameters: { layout: "fullscreen" },
    args: { graph: { graphSpec: LIVE_CV_SCREENING }, styleMenu: true },
    play: async ({ canvasElement }) => {
      await waitForGraphRender(canvasElement);
      expect(window.innerWidth).toBe(375);
      const canvas = within(canvasElement);
      await userEvent.click(canvas.getByRole("button", { name }));
      expectMenuInsideViewer(canvas.getByRole("menu"));
    },
  };
}

export const PhoneStyleMenu = phoneMenuStory(/^Graph style:/);
export const PhoneDirectionMenu = phoneMenuStory(/^Direction:/);

/** Both menus, at every place a host may put the toolbar, in a viewer a phone wide. */
export const MenusAtEveryPosition: Story = {
  render: (args) => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
      {Object.values(TOOLBAR_POSITION).map((position) => (
        <div
          key={position}
          style={{
            width: 340,
            height: 420,
            position: "relative",
            overflow: "hidden",
            border: "1px dashed #888",
          }}
        >
          <GraphViewer {...args} toolbarPosition={position} />
        </div>
      ))}
    </div>
  ),
  args: { graph: { graphSpec: LIVE_CV_SCREENING }, styleMenu: true },
  play: async ({ canvasElement }) => {
    const viewers = Array.from(
      canvasElement.querySelectorAll<HTMLElement>(".react-flow-container"),
    );
    expect(viewers).toHaveLength(Object.values(TOOLBAR_POSITION).length);
    for (const viewer of viewers) {
      await waitForGraphRender(viewer);
      viewer.scrollIntoView({ block: "center" });
      await expectMenusInside(viewer);
    }
  },
};

/**
 * A drawing with a step's panel open: the menus keep clear of the panel where
 * the rest of the drawing holds them, and lie over it where it does not.
 */
function menusBesideThePanelStory(width: string): Story {
  return {
    decorators: [sized(width, "600px")],
    args: {
      graph: { graphSpec: LIVE_CV_SCREENING },
      graphStyle: GRAPH_STYLE.SIMPLE,
      styleMenu: true,
    },
    play: async ({ canvasElement }) => {
      await waitForGraphRender(canvasElement);
      canvasElement.querySelector<HTMLElement>(".react-flow__node-simpleStep")!.click();
      const viewer = canvasElement.querySelector<HTMLElement>(".react-flow-container")!;
      await waitFor(() =>
        expect(viewer.querySelector(".detail-panel:not(.detail-panel--closed)")).not.toBeNull(),
      );
      await expectMenusInside(viewer);
      await userEvent.click(directionButton(canvasElement));
    },
  };
}

/** A host's pane that scrolls, shorter than the viewer in it, with the host's own words around. */
function ScrollingHost(props: GraphViewerProps) {
  return (
    <div>
      <p>Host: above the pane</p>
      <div data-testid="pane" style={{ width: 600, height: 260, overflow: "auto" }}>
        <div style={{ height: 700, position: "relative" }}>
          <GraphViewer {...props} />
        </div>
      </div>
      <p style={{ height: 800 }}>Host: under the pane</p>
    </div>
  );
}

/**
 * In a host's scrolling pane, an open menu follows its button as the pane
 * scrolls or the host moves it, and closes when the button leaves sight.
 */
export const MenuInAScrollingPane: Story = {
  render: (args) => <ScrollingHost {...args} />,
  args: { graph: { graphSpec: LIVE_CV_SCREENING }, styleMenu: true },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    const pane = canvas.getByTestId("pane");
    const button = directionButton(canvasElement);
    const menu = await openDirectionMenu(canvasElement);
    // The host moves the viewer without resizing it.
    const before = menu.getBoundingClientRect().left;
    pane.style.marginLeft = "40px";
    await waitFor(() => expect(menu.getBoundingClientRect().left).toBeCloseTo(before + 40, 0));

    const top = menu.getBoundingClientRect().top;
    pane.scrollTop = 10;
    await waitFor(() => expect(menu.getBoundingClientRect().top).toBeCloseTo(top - 10, 0));

    pane.scrollTop = 300;
    await waitFor(() => expect(canvas.queryByRole("menu")).toBeNull());
    expect(button).toHaveFocus();
  },
};

/** A drawing too short for the whole menu: it scrolls beside its button, which stays in reach. */
export const MenuInAShortDrawing: Story = {
  decorators: [sized("600px", "160px")],
  args: { graph: { graphSpec: LIVE_CV_SCREENING }, styleMenu: true },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const menu = await openDirectionMenu(canvasElement);
    const button = directionButton(canvasElement);
    expect(menu.getBoundingClientRect().top).toBeGreaterThan(button.getBoundingClientRect().bottom);
    expect(menu.scrollHeight).toBeGreaterThan(menu.clientHeight);
    await userEvent.keyboard("{End}");
    const last = document.activeElement!;
    expect(last).toHaveTextContent("Left-right");
    await waitFor(() =>
      expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        menu.getBoundingClientRect().bottom,
      ),
    );
    button.click();
    await waitFor(() => expect(within(canvasElement).queryByRole("menu")).toBeNull());
  },
};

/** The entry of the direction a graph opened in outlives the host choosing another for the next. */
export const OpeningDirectionChangedByTheHost: Story = {
  render: function Render(args) {
    const [next, setNext] = React.useState<GraphViewerProps["initialDirection"]>("BT");
    return (
      <div style={{ height: "100vh", position: "relative" }}>
        <button type="button" onClick={() => setNext("TB")}>
          Host: open the next graph top-down
        </button>
        <GraphViewer {...args} initialDirection={next} />
      </div>
    );
  },
  args: { graph: { graphSpec: LIVE_CV_SCREENING } },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    await pickDirection(canvasElement, "Left-right");
    within(canvasElement)
      .getByRole("button", { name: /^Host:/, hidden: true })
      .click();
    const menu = await openDirectionMenu(canvasElement);
    expect(rowsOf(menu).names).toContain("Bottom-up");
  },
};

export const MenusBesideThePanel = menusBesideThePanelStory("900px");
export const MenusOverThePanel = menusBesideThePanelStory("520px");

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
    await pickDirection(canvasElement, "Top-down");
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

/** The stage bands' button, whichever way it goes. */
const bandsButton = (canvasElement: HTMLElement) =>
  within(canvasElement).queryByRole("button", { name: /the stage bands$/ });
const bandsOf = (canvasElement: HTMLElement) =>
  canvasElement.querySelectorAll(`.react-flow__node-${NODE_TYPE_SIMPLE_BAND}`);
const separatorsOf = (canvasElement: HTMLElement) =>
  canvasElement.querySelectorAll(".graph-toolbar-separator").length;

/** The buttons of the two stories below: three groups, or two without the bands' own. */
const BANDS_AND_FOLDS: readonly ToolbarButton[] = [
  TOOLBAR_BUTTON.STAGE_BANDS,
  TOOLBAR_BUTTON.FOLD_ALL,
  TOOLBAR_BUTTON.EXPAND_ALL,
  TOOLBAR_BUTTON.FIT,
];

/** A host that passes other graphs, and a status of the run on screen. */
function HostOfSeveralGraphs({
  graphs,
  ...props
}: Omit<GraphViewerProps, "graph"> & { graphs: readonly GraphSpec[] }) {
  const [shown, setShown] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const graph = React.useMemo(() => ({ graphSpec: graphs[shown] }), [graphs, shown]);
  return (
    <div style={{ height: "100vh", position: "relative" }}>
      <button type="button" onClick={() => setShown((was) => (was + 1) % graphs.length)}>
        Host: next graph
      </button>
      <button type="button" onClick={() => setFailed(true)}>
        Host: a status
      </button>
      <GraphViewer {...props} graph={graph} statusMap={failed ? FAILED_STEP : undefined} />
    </div>
  );
}
const FAILED_STEP = { compare_clauses: "failed" } as const;
/** Without bands, with some, without again, and with some the viewer has not drawn yet. */
const GRAPHS: readonly GraphSpec[] = [
  STATIC_CANDIDATE_SHORTLIST,
  STATIC_NDA_REDLINE,
  STATIC_CANDIDATE_SHORTLIST,
  { ...STATIC_NDA_REDLINE },
];

/**
 * The candidate shortlist starts in a late stage, so its drawing has no band
 * in either direction, and no stage bands button though the host lists it, nor
 * a separator for it. The button comes with a graph that has bands, stays while
 * they are hidden, also on the next such graph, and goes with the graph.
 */
export const NoStageBandsWithoutBands: Story = {
  render: ({ graph: _graph, ...args }) => <HostOfSeveralGraphs {...args} graphs={GRAPHS} />,
  args: {
    graphStyle: GRAPH_STYLE.SIMPLE,
    toolbarButtons: [...BANDS_AND_FOLDS, TOOLBAR_BUTTON.DIRECTION],
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const host = (name: string) =>
      within(canvasElement).getByRole("button", { name, hidden: true }).click();
    for (const [name, direction] of [
      ["Top-down", GRAPH_DIRECTION.TB],
      ["Left-right", GRAPH_DIRECTION.LR],
    ]) {
      await pickDirection(canvasElement, name);
      await drawnIn(canvasElement, direction);
      expect(bandsOf(canvasElement)).toHaveLength(0);
      expect(bandsButton(canvasElement)).toBeNull();
    }
    const without = separatorsOf(canvasElement);

    host("Host: next graph");
    await waitFor(() => expect(bandsOf(canvasElement).length).toBeGreaterThan(0), {
      timeout: 10000,
    });
    expect(bandsButton(canvasElement)).toHaveAccessibleName("Hide the stage bands");
    await userEvent.click(bandsButton(canvasElement)!);
    await waitFor(() => expect(bandsOf(canvasElement)).toHaveLength(0));
    expect(bandsButton(canvasElement)).toHaveAccessibleName("Show the stage bands");

    host("Host: next graph");
    await waitFor(() => expect(bandsButton(canvasElement)).toBeNull(), { timeout: 10000 });
    expect(separatorsOf(canvasElement)).toBe(without);

    // Opened with its bands hidden, the graph has its button all the same.
    host("Host: next graph");
    await waitFor(
      () => expect(bandsButton(canvasElement)).toHaveAccessibleName("Show the stage bands"),
      { timeout: 10000 },
    );
    expect(bandsOf(canvasElement)).toHaveLength(0);
  },
};

const FOLDED_GRAPHS: readonly GraphSpec[] = [STATIC_NDA_REDLINE, STATIC_CANDIDATE_SHORTLIST];

/**
 * A method opened folded into one card has no band yet, so no button: opening
 * its groups brings both. Folding it again takes the bands away and leaves the
 * button, which a status, another direction and another style do not move either.
 * Another graph takes it away, and the first one starts over when it is back.
 */
export const StageBandsOnceAGroupOpens: Story = {
  render: ({ graph: _graph, ...args }) => <HostOfSeveralGraphs {...args} graphs={FOLDED_GRAPHS} />,
  args: {
    graphStyle: undefined,
    config: { ...DEFAULT_GRAPH_CONFIG, graphStyle: GRAPH_STYLE.SIMPLE },
    styleMenu: [GRAPH_STYLE.SIMPLE, GRAPH_STYLE.DETAILED],
    initialFoldMode: "folded",
    initialDirection: GRAPH_DIRECTION.TB,
    toolbarButtons: [TOOLBAR_BUTTON.STYLE, TOOLBAR_BUTTON.DIRECTION, ...BANDS_AND_FOLDS],
  },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    expect(bandsButton(canvasElement)).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: /^Expand all/ }));
    await waitFor(() => expect(bandsOf(canvasElement).length).toBeGreaterThan(0), {
      timeout: 10000,
    });
    expect(bandsButton(canvasElement)).not.toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: /^Fold all/ }));
    await waitFor(() => expect(bandsOf(canvasElement)).toHaveLength(0), { timeout: 10000 });
    expect(bandsButton(canvasElement)).not.toBeNull();
    canvas.getByRole("button", { name: "Host: a status", hidden: true }).click();
    await pickDirection(canvasElement, "Left-right");
    await drawnIn(canvasElement, GRAPH_DIRECTION.LR);
    expect(bandsButton(canvasElement)).not.toBeNull();

    const pickStyle = async (name: RegExp, drawn: string) => {
      await userEvent.click(canvas.getByRole("button", { name: /^Graph style:/ }));
      await userEvent.click(canvas.getByRole("menuitemradio", { name }));
      await waitFor(() => expect(canvasElement.querySelector(drawn)).not.toBeNull(), {
        timeout: 10000,
      });
    };
    await pickStyle(/^Detailed/, ".react-flow__node-pipeCard");
    expect(bandsButton(canvasElement)).toBeNull();
    await pickStyle(/^Simple/, ".react-flow__node-simpleStep");
    expect(bandsButton(canvasElement)).not.toBeNull();
    expect(bandsOf(canvasElement)).toHaveLength(0);

    const card = () =>
      canvasElement.querySelector<HTMLElement>(".react-flow__node-simpleStep")?.dataset.id;
    const first = card();
    const next = () =>
      canvas.getByRole("button", { name: "Host: next graph", hidden: true }).click();
    next();
    await waitFor(() => expect(card()).not.toBe(first), { timeout: 10000 });
    expect(bandsButton(canvasElement)).toBeNull();
    next();
    await waitFor(() => expect(card()).toBe(first), { timeout: 10000 });
    expect(bandsButton(canvasElement)).toBeNull();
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
  directionMenu: "Sens",
  directionButton: (direction) => `Sens : ${direction}`,
  directionNames: { auto: "Automatique", TB: "De haut en bas", LR: "De gauche à droite" },
  directionDescriptions: {
    auto: "Le sens qui dessine le flux en plus grand",
    TB: "Le flux se lit de haut en bas",
    LR: "Le flux se lit de gauche à droite",
  },
  directionAutomaticDrawn: (direction) => `Sens actuel : ${direction}`,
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
        "Sens : Automatique",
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

    // And so does the direction menu.
    await userEvent.click(canvas.getByRole("button", { name: "Sens : Automatique" }));
    expect(rowsOf(canvas.getByRole("menu", { name: "Sens" }))).toEqual({
      names: ["Automatique", "De haut en bas", "De gauche à droite"],
      descriptions: [
        expect.stringMatching(/^Sens actuel : De /),
        "Le flux se lit de haut en bas",
        "Le flux se lit de gauche à droite",
      ],
      checked: ["Automatique"],
    });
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
