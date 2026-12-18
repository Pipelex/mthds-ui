import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import type { TimelineStyleId } from "@timeline/styles/timelineStyles";
import { RunTimeline } from "../RunTimeline";
import { REVIEW_FILINGS_REGISTRY } from "./methodRegistries";
import { WORKED_EXAMPLE_SNAPSHOT } from "./recordedRuns";

/**
 * The timeline header's style switch: opt-in with `styleMenu`, one icon
 * button per style side by side, reporting a choice through
 * `onTimelineStyleChange`. Each story's play test drives one behavior.
 */
const meta: Meta<typeof RunTimeline> = {
  title: "Timeline/RunTimeline/Style menu",
  component: RunTimeline,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 720, padding: 16, fontFamily: "sans-serif" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    theme: "dark",
    snapshot: WORKED_EXAMPLE_SNAPSHOT,
    live: false,
    pipeRegistry: REVIEW_FILINGS_REGISTRY,
    entryPipeRef: "filings.review_filings",
    styleMenu: true,
    onTimelineStyleChange: fn(),
  },
};

export default meta;
type Story = StoryObj<typeof RunTimeline>;

const SWITCH = "How to show the progress";

/** Which style the timeline draws, read from what only that style draws. */
function drawnStyle(canvasElement: HTMLElement): TimelineStyleId | null {
  // The guided style draws the simple style's lines, so it is told apart first.
  if (canvasElement.querySelector(".mthds-guided-progress")) return "guided";
  if (canvasElement.querySelector(".mthds-simple-progress")) return "simple";
  if (canvasElement.querySelector(".mthds-run-timeline-rows")) return "detailed";
  return null;
}

async function chooseStyle(canvasElement: HTMLElement, name: string) {
  const group = within(canvasElement).getByRole("group", { name: SWITCH });
  await userEvent.click(within(group).getByRole("button", { name }));
}

export const ChooseAStyle: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("detailed"));
    // Nothing is reported on mount.
    expect(args.onTimelineStyleChange).not.toHaveBeenCalled();

    const group = canvas.getByRole("group", { name: SWITCH });

    // A button per style, named by it, in registry order, the current one pressed.
    const [simple, guided, detailed, ...others] = within(group).getAllByRole("button");
    expect(others).toHaveLength(0);
    expect(simple).toHaveAccessibleName("Simple");
    expect(simple).toHaveAttribute("aria-pressed", "false");
    expect(guided).toHaveAccessibleName("Guided");
    expect(guided).toHaveAttribute("aria-pressed", "false");
    expect(detailed).toHaveAccessibleName("Detailed");
    expect(detailed).toHaveAttribute("aria-pressed", "true");

    // Pressing the current one changes nothing.
    await userEvent.click(detailed);
    expect(args.onTimelineStyleChange).not.toHaveBeenCalled();

    // Choosing the other redraws the run and reports the choice once.
    await userEvent.click(simple);
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("simple"));
    expect(args.onTimelineStyleChange).toHaveBeenCalledTimes(1);
    expect(args.onTimelineStyleChange).toHaveBeenCalledWith("simple");
    // The choice redrew the header: focus is on the pressed button, not lost to the page.
    await waitFor(() => expect(canvas.getByRole("button", { name: "Simple" })).toHaveFocus());
    expect(canvas.getByRole("button", { name: "Simple" })).toHaveAttribute("aria-pressed", "true");

    // The guided style, then back.
    await chooseStyle(canvasElement, "Guided");
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("guided"));
    expect(args.onTimelineStyleChange).toHaveBeenLastCalledWith("guided");
    await chooseStyle(canvasElement, "Detailed");
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("detailed"));
    expect(args.onTimelineStyleChange).toHaveBeenLastCalledWith("detailed");
  },
};

function headlineOf(canvasElement: HTMLElement): string {
  return canvasElement.querySelector('[data-testid="run-timeline-status"]')?.textContent ?? "";
}

/**
 * A live run switched to the other style and back: the reading clock carries
 * on rather than going back to the snapshot's moment, and what the reader
 * opened is still open.
 */
export const SwitchKeepsTheReading: Story = {
  args: { timelineStyle: "simple", live: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("simple"));
    // The snapshot's own reading, before the clock first ticks.
    const first = headlineOf(canvasElement);
    const toggle = canvas.getByRole("button", { name: /Show the steps of Summarize a filing/ });
    await userEvent.click(toggle);
    // The headline counts whole seconds: wait for it to move past the snapshot's reading.
    await waitFor(() => expect(headlineOf(canvasElement)).not.toBe(first), { timeout: 3000 });

    await chooseStyle(canvasElement, "Detailed");
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("detailed"));
    await chooseStyle(canvasElement, "Simple");
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("simple"));
    // Read at once: a clock started afresh would show the snapshot's reading again.
    expect(headlineOf(canvasElement)).not.toBe(first);
    expect(
      canvas.getByRole("button", { name: /Hide the steps of Summarize a filing/ }),
    ).toHaveAttribute("aria-expanded", "true");
  },
};

/** The switch in the light theme: it takes the timeline's palette. */
export const OpenedLight: Story = {
  args: { theme: "light", timelineStyle: "simple" },
  decorators: [
    (Story) => (
      <div style={{ background: "#f1f5f9", padding: 16, minHeight: 320 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const group = await canvas.findByRole("group", { name: SWITCH });
    await expect(within(group).getByRole("button", { name: "Simple" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  },
};

/**
 * On a tablet each button is a 44×44 target, and with a mouse on the same width
 * it keeps its compact size. The touch screen is the test runner's, through the
 * DevTools protocol, so the story stays out of Storybook's sidebar.
 */
export const TouchScreen: Story = {
  tags: ["!dev", "!autodocs"],
  play: async ({ canvasElement }) => {
    const group = await within(canvasElement).findByRole("group", { name: SWITCH });
    const sizes = () =>
      within(group)
        .getAllByRole("button")
        .map((button) => button.getBoundingClientRect())
        .map(({ width, height }) => `${width}x${height}`);
    // Wider than a phone, or the phone's rule would answer for the touch screen's.
    expect(window.innerWidth).toBeGreaterThan(640);
    expect(sizes()).toEqual(["30x28", "30x28", "30x28"]);

    const { cdp } = await import("vitest/browser");
    const session = cdp();
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    try {
      await waitFor(() => expect(window.matchMedia("(pointer: coarse)").matches).toBe(true));
      expect(sizes()).toEqual(["44x44", "44x44", "44x44"]);
    } finally {
      // The emulation belongs to the browser page, which the next story reuses.
      await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    }
  },
};

/** No `styleMenu`, no switch; and a list naming one style offers nothing to choose between. */
export const NoMenu: Story = {
  args: { styleMenu: undefined },
  render: (args) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <RunTimeline {...args} />
      <RunTimeline {...args} styleMenu={["simple"]} timelineStyle="simple" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelectorAll("section.mthds-run-timeline")).toHaveLength(2),
    );
    expect(within(canvasElement).queryByRole("group", { name: SWITCH })).toBeNull();
  },
};

/**
 * A host that drives the style itself: the prop is adopted whenever it
 * changes, the menu changes the style in between, and clearing the prop hands
 * the style back to the default.
 */
function HostDriven(props: React.ComponentProps<typeof RunTimeline>) {
  const [style, setStyle] = React.useState<TimelineStyleId | undefined>("simple");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={() => setStyle("detailed")}>
          Host: detailed
        </button>
        <button type="button" onClick={() => setStyle("simple")}>
          Host: simple
        </button>
        <button type="button" onClick={() => setStyle(undefined)}>
          Host: clear
        </button>
      </div>
      <RunTimeline {...props} timelineStyle={style} />
    </div>
  );
}

export const HostDrivenStyle: Story = {
  render: (args) => <HostDriven {...args} />,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("simple"));
    expect(args.onTimelineStyleChange).not.toHaveBeenCalled();

    // The switch changes the style the host passed.
    await chooseStyle(canvasElement, "Detailed");
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("detailed"));
    expect(args.onTimelineStyleChange).toHaveBeenLastCalledWith("detailed");

    // A prop that changes is adopted, and reported.
    await userEvent.click(canvas.getByRole("button", { name: "Host: detailed" }));
    await userEvent.click(canvas.getByRole("button", { name: "Host: simple" }));
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("simple"));
    expect(args.onTimelineStyleChange).toHaveBeenLastCalledWith("simple");

    // Cleared, the style is the default.
    await userEvent.click(canvas.getByRole("button", { name: "Host: clear" }));
    await waitFor(() => expect(drawnStyle(canvasElement)).toBe("detailed"));
    expect(args.onTimelineStyleChange).toHaveBeenLastCalledWith("detailed");
  },
};
