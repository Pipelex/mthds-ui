import React from "react";
import { createPortal } from "react-dom";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import { GRAPH_STYLE, TOOLBAR_BUTTON } from "@graph/types";
import { GraphViewer, type GraphViewerProps } from "../GraphViewer";
import { waitForGraphRender } from "./storyTestUtils";
import { LIVE_CV_SCREENING } from "./pipelines/specs/_generated/live/pipeline_09";

const PHONE = "phone375";

/**
 * A host that draws its own panel of the picked step: the viewer's is off
 * (`hideDetailPanel`), and the host's follows the chart into full screen
 * through `onFullScreenChange`. See docs/graph-toolbar.md, "Full screen".
 */
const meta: Meta<typeof GraphViewer> = {
  title: "Misc/Host panel",
  component: GraphViewer,
  parameters: {
    layout: "fullscreen",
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

const PANEL_CSS = `
.story-host { display: grid; gap: 14px; padding: 16px; box-sizing: border-box; }
.story-host--picked { grid-template-columns: minmax(0, 1fr) 320px; }
.story-host-chart { position: relative; height: 480px; border: 1px solid #8884; border-radius: 12px; overflow: hidden; }
.story-host-panel { max-height: 480px; overflow: auto; box-sizing: border-box; padding: 16px;
  border: 1px solid #8886; border-radius: 12px; font: 14px/1.5 system-ui, sans-serif; }
.story-host-panel--dark { background: #17171f; color: #f1f1f4; }
.story-host-panel--light { background: #fff; color: #1b1b20; }
.story-host-panel header { display: flex; justify-content: space-between; gap: 8px; }
.story-host-panel h2 { font-size: 16px; margin: 0 0 8px; }
.story-host-panel button { border: 1px solid #8888; border-radius: 6px; padding: 2px 8px; margin: 0 8px 8px 0; white-space: nowrap; }
/* In full screen: beside the chart, below the toolbar; at the foot on a phone. */
.graph-full-screen-box > .story-host-panel { position: absolute; top: 64px; right: 15px; width: 340px;
  max-height: calc(100% - 79px); box-shadow: 0 8px 30px #0006; }
.story-host-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
  padding: 10px 16px; border-radius: 8px; background: #1b1b20; color: #fff; font: 14px system-ui, sans-serif; }
@media (max-width: 700px) {
  .story-host--picked { grid-template-columns: minmax(0, 1fr); }
  .graph-full-screen-box > .story-host-panel { top: auto; left: 12px; right: 12px; bottom: 12px; width: auto; max-height: 45%; }
}
`;

/** A layer of the host's that closes on Escape, when nothing above it took the key. */
function useEscape(open: boolean, close: () => void) {
  const closeRef = React.useRef(close);
  closeRef.current = close;
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      closeRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);
}

/** The chart with the host's panel of the picked step beside it, over it in full screen. */
function HostWithPanel(props: GraphViewerProps) {
  const [picked, setPicked] = React.useState<{ id: string; label: string } | null>(null);
  const [box, setBox] = React.useState<HTMLElement | null>(null);
  const [toast, setToast] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const close = () => setPicked(null);
  useEscape(picked !== null, close);

  const layers = (
    <>
      {picked && (
        <aside
          className={`story-host-panel story-host-panel--${props.theme === "light" ? "light" : "dark"}`}
          aria-label="What this step produced"
        >
          <header>
            <h2>{picked.label}</h2>
            <button type="button" onClick={close}>
              Close
            </button>
          </header>
          <p>The host&apos;s own panel of the picked step.</p>
          <button type="button" onClick={() => setToast(true)}>
            Save the result
          </button>
          <button type="button" onClick={() => setDone(true)}>
            Mark every step done
          </button>
          {Array.from({ length: 30 }, (_, index) => (
            <p key={index}>Line {index + 1} of the result.</p>
          ))}
        </aside>
      )}
      {toast && (
        <div role="status" className="story-host-toast">
          The result could not be saved.
        </div>
      )}
    </>
  );

  return (
    <div className={`story-host${picked && !box ? " story-host--picked" : ""}`}>
      <style>{PANEL_CSS}</style>
      <div className="story-host-chart">
        <GraphViewer
          {...props}
          hideDetailPanel
          statusMap={done ? { screen_candidates: "succeeded" } : undefined}
          onNodeSelect={(id, data, event) => {
            props.onNodeSelect?.(id, data, event);
            setPicked((was) => (was?.id === id ? null : { id, label: data.labelText ?? id }));
          }}
          onPaneClick={close}
          onFullScreenChange={(element) => {
            props.onFullScreenChange?.(element);
            setBox(element);
          }}
        />
      </div>
      {box ? createPortal(layers, box) : layers}
    </div>
  );
}

const onNodeSelect = fn();
const onFullScreenChange = fn();

const HOST_ARGS: GraphViewerProps = {
  graph: { graphSpec: LIVE_CV_SCREENING },
  graphStyle: GRAPH_STYLE.SIMPLE,
  styleMenu: [GRAPH_STYLE.SIMPLE, GRAPH_STYLE.DETAILED],
  theme: "dark",
  showThemeToggle: false,
  onNodeSelect,
  onFullScreenChange,
};

const containerOf = (canvasElement: HTMLElement) =>
  canvasElement.querySelector<HTMLElement>(".react-flow-container")!;
const stepsOf = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll<HTMLElement>(".react-flow__node-simpleStep"));
const viewportOf = (canvasElement: HTMLElement) =>
  canvasElement.querySelector<HTMLElement>(".react-flow__viewport")!.style.transform;
const hostPanel = (canvasElement: HTMLElement) =>
  within(canvasElement).queryByRole("complementary", { name: "What this step produced" });

/** Wait for the fit that follows a change of size to have settled. */
async function settledViewport(canvasElement: HTMLElement): Promise<string> {
  let last = "";
  await waitFor(
    () => {
      const now = viewportOf(canvasElement);
      const same = now === last;
      last = now;
      if (!same) throw new Error("the drawing still moves");
    },
    { interval: 400, timeout: 10000 },
  );
  return last;
}

/** The host to try by hand, in the browser's real full screen. */
export const ByHand: Story = {
  render: (args) => <HostWithPanel {...args} />,
  args: HOST_ARGS,
};

/**
 * The viewer's own panel off: a click on a step calls the host and marks the
 * step, with no panel of the viewer's and no shift of the toolbar. The mark
 * outlives a redraw, a click on an arrow and Backspace; a click on the
 * background takes it off.
 */
export const BuiltInPanelOff: Story = {
  render: (args) => <HostWithPanel {...args} />,
  args: HOST_ARGS,
  play: async ({ canvasElement }) => {
    onNodeSelect.mockClear();
    await waitForGraphRender(canvasElement);
    await settledViewport(canvasElement);
    const canvas = within(canvasElement);
    const toolbar = canvas.getByRole("toolbar").closest<HTMLElement>(".graph-toolbar-panel")!;
    const marginBefore = getComputedStyle(toolbar).marginRight;
    const count = stepsOf(canvasElement).length;

    const step = stepsOf(canvasElement)[0];
    const id = step.dataset.id!;
    const marked = () =>
      Array.from(canvasElement.querySelectorAll<HTMLElement>(".react-flow__node.selected")).map(
        (node) => node.dataset.id,
      );
    await userEvent.click(step);
    expect(onNodeSelect).toHaveBeenCalledTimes(1);
    expect(onNodeSelect.mock.calls[0][0]).toBe(id);
    await waitFor(() => expect(hostPanel(canvasElement)).toBeVisible());
    expect(marked()).toEqual([id]);
    expect(canvasElement.querySelector(".detail-panel")).toBeNull();
    expect(getComputedStyle(toolbar).marginRight).toBe(marginBefore);

    // An arrow opens nothing here, so it takes no click from the picked step.
    const arrow = canvasElement.querySelector<SVGPathElement>(".react-flow__edge-path")!;
    const middle = arrow
      .getPointAtLength(arrow.getTotalLength() / 2)
      .matrixTransform(arrow.getScreenCTM()!);
    // Pressed where the pointer lands, the background if the arrow lets it through.
    await userEvent.click(document.elementFromPoint(middle.x, middle.y)!);
    expect(hostPanel(canvasElement)).toBeVisible();
    expect(marked()).toEqual([id]);

    // Nor does moving another step, or Enter on one, which the host does not
    // hear of: the mark stays on the step its panel shows.
    const other = stepsOf(canvasElement).find((node) => node.dataset.id !== id)!;
    const from = other.getBoundingClientRect();
    const at = { clientX: from.left + 20, clientY: from.top + 10 };
    const drag = { view: window, bubbles: true, cancelable: true, button: 0 };
    other.dispatchEvent(new MouseEvent("mousedown", { ...drag, ...at }));
    [10, 20, 30].forEach((by) =>
      window.dispatchEvent(
        new MouseEvent("mousemove", { ...drag, ...at, clientX: at.clientX + by }),
      ),
    );
    window.dispatchEvent(new MouseEvent("mouseup", { ...drag, ...at, clientX: at.clientX + 30 }));
    await waitFor(() => expect(other.getBoundingClientRect().left).toBeGreaterThan(from.left + 5));
    expect(marked()).toEqual([id]);
    other.focus();
    await userEvent.keyboard("{Enter}");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(marked()).toEqual([id]);
    await userEvent.keyboard("{Backspace}");
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(step).toBeInTheDocument();
    expect(marked()).toEqual([id]);
    await userEvent.click(canvas.getByRole("button", { name: "Mark every step done" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Graph style:/ }));
    await userEvent.click(canvas.getByRole("menuitemradio", { name: /^Detailed/ }));
    await waitFor(() =>
      expect(canvasElement.querySelector(".react-flow__node-simpleStep")).toBeNull(),
    );
    expect(marked()).toEqual([id]);
    await userEvent.click(canvas.getByRole("button", { name: /^Graph style:/ }));
    await userEvent.click(canvas.getByRole("menuitemradio", { name: /^Simple/ }));
    await waitFor(() => expect(stepsOf(canvasElement)).toHaveLength(count));
    expect(marked()).toEqual([id]);

    await userEvent.click(canvasElement.querySelector(".react-flow__pane")!);
    await waitFor(() => expect(hostPanel(canvasElement)).toBeNull());
    expect(marked()).toEqual([]);

    // Escape pressed on the step itself closes the host's panel and takes the
    // mark off, and a redraw does not bring the mark back.
    const again = stepsOf(canvasElement).find((node) => node.dataset.id === id)!;
    await userEvent.click(again);
    await waitFor(() => expect(marked()).toEqual([id]));
    again.focus();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(hostPanel(canvasElement)).toBeNull());
    await userEvent.click(canvas.getByRole("button", { name: /^Graph style:/ }));
    await userEvent.click(canvas.getByRole("menuitemradio", { name: /^Detailed/ }));
    await waitFor(() =>
      expect(canvasElement.querySelector(".react-flow__node-simpleStep")).toBeNull(),
    );
    expect(marked()).toEqual([]);
  },
};

/**
 * The browser's own full screen, played: a script's click is no press of the
 * reader's, so the real one refuses it. Returns what sends another element full
 * screen over the first, as a video's own button does, and what puts the page back.
 */
function playNativeFullScreen(container: HTMLElement) {
  let shown: Element[] = [];
  const change = (next: Element[]) => {
    shown = next;
    document.dispatchEvent(new Event("fullscreenchange"));
    return Promise.resolve();
  };
  const enter = (element: Element) => change([...shown, element]);
  Object.defineProperties(document, {
    fullscreenEnabled: { value: true, configurable: true },
    fullscreenElement: { get: () => shown.at(-1) ?? null, configurable: true },
    exitFullscreen: { value: () => change(shown.slice(0, -1)), configurable: true },
  });
  container.requestFullscreen = () => enter(container);
  const restore = () => {
    ["fullscreenEnabled", "fullscreenElement", "exitFullscreen"].forEach((name) =>
      Reflect.deleteProperty(document, name),
    );
  };
  return { enter, restore };
}

/**
 * Pick a step, go full screen, and hold that the host's panel is there, seen,
 * scrolled and pressed without the chart hearing it, that Escape closes the
 * viewer's menu, then the host's panel, then the full screen, and that the
 * drawing is the same one throughout.
 */
async function followsIntoFullScreen(canvasElement: HTMLElement, mode: "native" | "overlay") {
  onFullScreenChange.mockClear();
  await waitForGraphRender(canvasElement);
  const container = containerOf(canvasElement);
  // As on an iPhone, for the overlay: no element but a video goes full screen.
  if (mode === "overlay") {
    Object.defineProperty(container, "requestFullscreen", { value: undefined, configurable: true });
  }
  const canvas = within(canvasElement);
  const [first, second] = stepsOf(canvasElement);
  await userEvent.click(first);
  await waitFor(() => expect(hostPanel(canvasElement)).toBeVisible());
  expect(container).not.toContainElement(hostPanel(canvasElement));

  await userEvent.click(canvas.getByRole("button", { name: "Full screen" }));
  await waitFor(() => expect(container).toHaveClass("react-flow-container--full-screen"));
  expect(container.classList.contains("react-flow-container--overlay")).toBe(mode === "overlay");
  expect(document.fullscreenElement === container).toBe(mode === "native");
  await waitFor(() => expect(onFullScreenChange).toHaveBeenCalledTimes(1));
  expect(onFullScreenChange.mock.calls[0][0]).toBe(
    container.querySelector(".graph-full-screen-box"),
  );

  // The same drawing, its picked step still marked, and the panel over it.
  expect(stepsOf(canvasElement)[0]).toBe(first);
  expect(first).toHaveClass("selected");
  const view = await settledViewport(canvasElement);
  const panel = hostPanel(canvasElement)!;
  expect(container).toContainElement(panel);
  const save = within(panel).getByRole("button", { name: "Save the result" });
  const at = save.getBoundingClientRect();
  expect(document.elementFromPoint(at.left + 4, at.top + 4)).toBe(save);

  // The wheel and a drag over the panel stay the panel's.
  const wheel = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
  save.dispatchEvent(wheel);
  expect(wheel.defaultPrevented).toBe(false);
  await userEvent.pointer([
    { keys: "[MouseLeft>]", target: panel, coords: { x: at.left, y: at.top } },
    { target: panel, coords: { x: at.left - 80, y: at.top + 60 } },
    { keys: "[/MouseLeft]" },
  ]);
  expect(viewportOf(canvasElement)).toBe(view);

  // A toast of the host's shows in the box too, and the chart is still pressed
  // wherever the host draws nothing.
  await userEvent.click(save);
  save.focus();
  expect(save).toHaveFocus();
  expect(canvas.getByRole("status")).toBeVisible();
  const beside = second.getBoundingClientRect();
  const hit = document.elementFromPoint(
    beside.left + beside.width / 2,
    beside.top + beside.height / 2,
  );
  expect(second).toContainElement(hit as HTMLElement);
  await userEvent.click(second);
  await waitFor(() => expect(second).toHaveClass("selected"));
  expect(hostPanel(canvasElement)).toBeVisible();

  // The topmost layer first.
  await userEvent.click(canvas.getByRole("button", { name: /^Graph style:/ }));
  await waitFor(() => expect(canvas.getByRole("menu")).toBeInTheDocument());
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(canvas.queryByRole("menu")).toBeNull());
  expect(hostPanel(canvasElement)).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(hostPanel(canvasElement)).toBeNull());
  expect(container).toHaveClass("react-flow-container--full-screen");
  expect(onFullScreenChange).toHaveBeenCalledTimes(1);

  // Picked again, the step keeps its panel as the full screen closes.
  await userEvent.click(first);
  await waitFor(() => expect(hostPanel(canvasElement)).toBeVisible());
  await userEvent.click(canvas.getByRole("button", { name: "Close full screen" }));
  await waitFor(() => expect(container).not.toHaveClass("react-flow-container--full-screen"));
  await waitFor(() => expect(onFullScreenChange).toHaveBeenCalledTimes(2));
  expect(onFullScreenChange.mock.calls[1][0]).toBeNull();
  await waitFor(() => expect(hostPanel(canvasElement)).toBeVisible());
  expect(container).not.toContainElement(hostPanel(canvasElement));
  expect(stepsOf(canvasElement)[0]).toBe(first);
  expect(first).toHaveClass("selected");
}

/** The host's panel in the overlay drawn where the browser has no full screen of its own. */
export const FollowsIntoTheOverlay: Story = {
  render: (args) => <HostWithPanel {...args} />,
  args: HOST_ARGS,
  play: ({ canvasElement }) => followsIntoFullScreen(canvasElement, "overlay"),
};

/**
 * The host's panel in the browser's own full screen, where the viewer asks the
 * browser for Escape so that the key closes the topmost layer first, and leaves
 * the full screen on the Escape nothing above it took.
 */
export const FollowsIntoFullScreen: Story = {
  render: (args) => <HostWithPanel {...args} />,
  args: HOST_ARGS,
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const container = containerOf(canvasElement);
    const { enter, restore } = playNativeFullScreen(container);
    const lock = fn(() => Promise.resolve());
    const unlock = fn();
    Object.defineProperty(navigator, "keyboard", { value: { lock, unlock }, configurable: true });
    try {
      await followsIntoFullScreen(canvasElement, "native");
      expect(lock).toHaveBeenCalledWith(["Escape"]);
      expect(unlock).toHaveBeenCalledTimes(1);

      await userEvent.click(within(canvasElement).getByRole("button", { name: "Full screen" }));
      await waitFor(() => expect(container).toHaveClass("react-flow-container--full-screen"));
      await waitFor(() => expect(container).toContainElement(hostPanel(canvasElement)));
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(hostPanel(canvasElement)).toBeNull());
      expect(document.fullscreenElement).toBe(container);

      // A video of the host's goes full screen over the viewer and comes back.
      const calls = onFullScreenChange.mock.calls.length;
      const video = document.createElement("video");
      container.querySelector(".graph-full-screen-box")!.append(video);
      await enter(video);
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(document.fullscreenElement).toBe(container));
      expect(video.isConnected).toBe(true);
      expect(onFullScreenChange).toHaveBeenCalledTimes(calls);
      video.remove();

      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(document.fullscreenElement).toBeNull());
      await waitFor(() => expect(container).not.toHaveClass("react-flow-container--full-screen"));
    } finally {
      restore();
      Reflect.deleteProperty(navigator, "keyboard");
    }
  },
};

/** A host that takes the viewer away while it is full screen is told so. */
function HostRemovingTheViewer(props: GraphViewerProps) {
  const [shown, setShown] = React.useState(true);
  const [box, setBox] = React.useState<HTMLElement | null>(null);
  return (
    <div style={{ position: "relative", height: 400 }}>
      {shown && (
        <GraphViewer
          {...props}
          onFullScreenChange={(element) => {
            props.onFullScreenChange?.(element);
            setBox(element);
          }}
        />
      )}
      {box &&
        createPortal(
          <button type="button" onClick={() => setShown(false)}>
            Host: take the viewer away
          </button>,
          box,
        )}
      <output>{box ? "in full screen" : "no box"}</output>
    </div>
  );
}

export const BoxClearedOnUnmount: Story = {
  render: (args) => <HostRemovingTheViewer {...args} />,
  args: { ...HOST_ARGS, toolbarButtons: [TOOLBAR_BUTTON.FULL_SCREEN] },
  play: async ({ canvasElement }) => {
    onFullScreenChange.mockClear();
    await waitForGraphRender(canvasElement);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Full screen" }));
    await userEvent.click(
      await canvas.findByRole("button", { name: "Host: take the viewer away" }),
    );
    await waitFor(() => expect(canvas.getByText("no box")).toBeVisible());
    expect(onFullScreenChange).toHaveBeenLastCalledWith(null);
    expect(canvas.queryByRole("button", { name: "Host: take the viewer away" })).toBeNull();
    await waitFor(() => expect(document.fullscreenElement).toBeNull());
  },
};

/** The same on a phone, where the host draws its panel at the foot of the full screen. */
export const PhoneOverlay: Story = {
  render: (args) => <HostWithPanel {...args} />,
  args: { ...HOST_ARGS, theme: "light" },
  globals: { viewport: { value: PHONE, isRotated: false } },
  play: async ({ canvasElement }) => {
    await waitForGraphRender(canvasElement);
    const container = containerOf(canvasElement);
    Object.defineProperty(container, "requestFullscreen", { value: undefined, configurable: true });
    const canvas = within(canvasElement);
    await userEvent.click(stepsOf(canvasElement)[0]);
    await userEvent.click(canvas.getByRole("button", { name: "Full screen" }));
    await waitFor(() => expect(container).toContainElement(hostPanel(canvasElement)));
    const close = canvas.getByRole("button", { name: "Close full screen" }).getBoundingClientRect();
    const panel = hostPanel(canvasElement)!.getBoundingClientRect();
    expect(panel.top).toBeGreaterThan(close.bottom);
    expect(panel.right).toBeLessThanOrEqual(window.innerWidth);
  },
};
