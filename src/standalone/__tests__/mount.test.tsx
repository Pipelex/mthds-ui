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
import { GraphViewer, type GraphViewerProps } from "@graph/react/viewer/GraphViewer";
import { graphArtifactsFrom } from "@graph/react/viewer/graphArtifacts";
import { LIVE_CV_SCREENING } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/live/pipeline_09";
import { validateGraphSpec } from "@graph/validateGraphSpec";
import { makeMinimalSpec } from "@graph/__tests__/testUtils";
import {
  CONTRACTS_CV_SCREENING,
  INPUT_FORM_CV_SCREENING,
  OUTPUT_FORM_CV_SCREENING,
} from "@form/react/__stories__/contracts/_generated/pipeline_09";
import { serializePipeIoArtifactsEmbed } from "@static-graph/pipeIoArtifactsEmbed";
import {
  StandaloneErrorScreen,
  mountStandalone,
  type StandaloneDocument,
  type StandaloneRoot,
} from "../mount";

const createRootMock = vi.hoisted(() => vi.fn());
vi.mock("react-dom/client", () => ({ createRoot: createRootMock }));

const GRAPHSPEC = makeMinimalSpec(1);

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
    body: {
      setAttribute: vi.fn(),
      classList: { toggle: vi.fn() },
      style: { setProperty: vi.fn() },
    },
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
    expect(viewer.props.graph).toEqual({
      graphSpec: GRAPHSPEC,
      pipeIoContracts: null,
      outputForm: null,
      inputForm: null,
    });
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
      body: { setAttribute, classList: { toggle: vi.fn() }, style: { setProperty: vi.fn() } },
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

  it.each([
    ["dark", true],
    ["light", false],
  ])("gives the values' controls the page's %s theme, and follows a switch", (theme, isDark) => {
    const toggle = vi.fn();
    const page: StandaloneDocument = {
      ...fakePage({ "pipelex-config": JSON.stringify({ theme }) }),
      body: { setAttribute: vi.fn(), classList: { toggle }, style: { setProperty: vi.fn() } },
    };
    const root = recordingRoot();
    mountStandalone(root, page);
    expect(toggle).toHaveBeenLastCalledWith("dark", isDark);

    const onThemeChange = graphViewerElementOf(root.renders[0]).props
      .onThemeChange as GraphViewerProps["onThemeChange"];
    onThemeChange?.(isDark ? "light" : "dark", isDark ? "light" : "dark");
    expect(toggle).toHaveBeenLastCalledWith("dark", !isDark);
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

describe("the standalone page's recorded values", () => {
  const RUN_ARTIFACTS = {
    pipe_io_contracts: CONTRACTS_CV_SCREENING,
    output_form: OUTPUT_FORM_CV_SCREENING,
    input_form: INPUT_FORM_CV_SCREENING,
  };

  function viewerGraph(artifactsText: string): unknown {
    const root = recordingRoot();
    mountStandalone(
      root,
      fakePage({
        "pipelex-graphspec": JSON.stringify(LIVE_CV_SCREENING),
        "mthds-pipe-io-artifacts": artifactsText,
      }),
    );
    expect(root.renders).toHaveLength(1);
    return graphViewerElementOf(root.renders[0]).props.graph;
  }

  it("reach the viewer with the artifacts the page embeds beside the graph", () => {
    expect(viewerGraph(serializePipeIoArtifactsEmbed(RUN_ARTIFACTS))).toEqual(
      graphArtifactsFrom({ graph_spec: validateGraphSpec(LIVE_CV_SCREENING), ...RUN_ARTIFACTS }),
    );
  });

  it("leave the graph drawn without them when their element is malformed", () => {
    expect(viewerGraph("{not json")).toEqual(
      graphArtifactsFrom({ graph_spec: validateGraphSpec(LIVE_CV_SCREENING) }),
    );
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
