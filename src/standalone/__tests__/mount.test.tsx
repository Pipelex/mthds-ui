/**
 * The standalone page's mount order: the adapter reads the page's
 * `pipelex-config` before its first render, so the first render React commits
 * already carries the configured direction, controllers and folds, which
 * `GraphViewer` takes only once, as its first state. A first render built from
 * an empty config would keep the defaults whenever React committed it before
 * the config arrived.
 *
 * Node environment, no DOM: the adapter runs against a fake document and a
 * fake React root that records every render it is handed.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOLD_MODE, GRAPH_DIRECTION } from "@graph/types";
import { GraphViewer } from "@graph/react/viewer/GraphViewer";
import {
  StandaloneErrorScreen,
  mountStandalone,
  type StandaloneDocument,
  type StandaloneRoot,
} from "../mount";

const createRootMock = vi.hoisted(() => vi.fn());
vi.mock("react-dom/client", () => ({ createRoot: createRootMock }));

const GRAPHSPEC = {
  meta: { format: "mthds" },
  nodes: [
    {
      id: "n0",
      kind: "operator",
      pipe_code: "summarize",
      pipe_type: "PipeLLM",
      description: "Summarize the text",
      domain_code: "demo",
      status: "succeeded",
      io: { inputs: [], outputs: [] },
    },
  ],
  edges: [],
};

const CONFIG = {
  direction: GRAPH_DIRECTION.TB,
  showControllers: true,
  foldMode: FOLD_MODE.FOLDED,
  styleMenu: true,
};

type RenderedElement = React.ReactElement<Record<string, unknown>>;

/** A React root that records what it is asked to render, in order. */
function recordingRoot(): StandaloneRoot & { renders: RenderedElement[] } {
  const renders: RenderedElement[] = [];
  return {
    renders,
    render(children: React.ReactNode) {
      renders.push(children as RenderedElement);
    },
  };
}

/** A page holding the given embeds by id, with a body the mount can theme. */
function fakePage(embeds: Record<string, string>): StandaloneDocument & {
  readyState: DocumentReadyState;
  addEventListener: (type: string, listener: () => void) => void;
} {
  return {
    readyState: "complete",
    addEventListener: () => undefined,
    getElementById: (id: string) =>
      id === "root" ? { textContent: null } : id in embeds ? { textContent: embeds[id] } : null,
    body: { setAttribute: vi.fn(), style: { setProperty: vi.fn() } },
  };
}

/**
 * The `GraphViewer` element a recorded render resolves to, resolved at once,
 * the way React would if it committed that render before anything else ran.
 * Whatever wrapper component the adapter renders is called with its props, so
 * an adapter that rendered a placeholder first is caught by the direction the
 * placeholder carries, not by the wrapper's name.
 */
function graphViewerElementOf(rendered: RenderedElement): RenderedElement {
  expect(typeof rendered.type).toBe("function");
  const component = rendered.type as (props: Record<string, unknown>) => React.ReactNode;
  const element = component(rendered.props) as RenderedElement;
  expect(element.type).toBe(GraphViewer);
  return element;
}

describe("the standalone adapter", () => {
  let root: ReturnType<typeof recordingRoot>;

  // The adapter mounts on import, and is imported once: the test shares this
  // file's module graph so the elements it renders compare by identity.
  beforeEach(() => {
    root = recordingRoot();
    createRootMock.mockReset();
    createRootMock.mockReturnValue(root);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("commits its first render with the page's configured direction, controllers and folds", async () => {
    vi.stubGlobal(
      "document",
      fakePage({
        "pipelex-config": JSON.stringify(CONFIG),
        "pipelex-graphspec": JSON.stringify(GRAPHSPEC),
      }),
    );

    await import("../adapter");

    expect(createRootMock).toHaveBeenCalledTimes(1);
    // The first render is the configured one: no placeholder render built from
    // an empty config comes before it, and none follows it.
    const viewer = graphViewerElementOf(root.renders[0]);
    expect(viewer.props.initialDirection).toBe(GRAPH_DIRECTION.TB);
    expect(viewer.props.initialShowControllers).toBe(true);
    expect(viewer.props.initialFoldMode).toBe(FOLD_MODE.FOLDED);
    expect(viewer.props.styleMenu).toBe(true);
    expect(viewer.props.graph).toEqual({ graphSpec: GRAPHSPEC });
    expect(root.renders).toHaveLength(1);
  });
});

describe("mountStandalone", () => {
  it("paints the page chrome from the config before it renders", () => {
    const order: string[] = [];
    const setAttribute = vi.fn(() => {
      order.push("chrome");
    });
    const page: StandaloneDocument = {
      ...fakePage({ "pipelex-config": JSON.stringify({ theme: "light" }) }),
      body: { setAttribute, style: { setProperty: vi.fn() } },
    };
    const root: StandaloneRoot = {
      render: () => {
        order.push("render");
      },
    };

    mountStandalone(root, page);

    expect(setAttribute).toHaveBeenCalledWith("data-theme", "light");
    expect(order).toEqual(["chrome", "render"]);
  });

  it("renders the error screen, and never a viewer, when the config is malformed", () => {
    const root = recordingRoot();
    mountStandalone(root, fakePage({ "pipelex-config": JSON.stringify({ styleMenu: "simple" }) }));

    expect(root.renders).toHaveLength(1);
    expect(root.renders[0].type).toBe(StandaloneErrorScreen);
    expect(root.renders[0].props.message).toMatch(/Invalid styleMenu/);
  });

  it("renders the empty viewer with the configured direction when the page embeds no graph", () => {
    const root = recordingRoot();
    mountStandalone(root, fakePage({ "pipelex-config": JSON.stringify({ direction: "BT" }) }));

    expect(root.renders).toHaveLength(1);
    const viewer = graphViewerElementOf(root.renders[0]);
    expect(viewer.props.initialDirection).toBe(GRAPH_DIRECTION.BT);
    expect(viewer.props.graph).toBeNull();
  });
});

describe("the standalone toolbar", () => {
  function toolbarMarkup(config: Record<string, unknown>): string {
    const root = recordingRoot();
    mountStandalone(
      root,
      fakePage({
        "pipelex-config": JSON.stringify(config),
        "pipelex-graphspec": JSON.stringify(GRAPHSPEC),
      }),
    );
    expect(root.renders).toHaveLength(1);
    return renderToStaticMarkup(root.renders[0]);
  }

  it("offers the style menu when the config sets styleMenu: true", () => {
    expect(toolbarMarkup({ styleMenu: true })).toMatch(/aria-label="Graph style: Detailed/);
  });

  it("offers the style menu on the configured style when the page fixes one", () => {
    expect(toolbarMarkup({ styleMenu: true, graphStyle: "simple" })).toMatch(
      /aria-label="Graph style: Simple/,
    );
  });

  it("offers no style menu when the config leaves styleMenu out", () => {
    expect(toolbarMarkup({})).not.toMatch(/Graph style:/);
  });
});
