import React from "react";
import {
  ReactFlow,
  useNodesState,
  useEdgesState,
  Background,
  BackgroundVariant,
  getViewportForBounds,
  type NodeChange,
  type ReactFlowProps,
} from "@xyflow/react";

import type {
  GraphSpec,
  GraphConfig,
  GraphDirection,
  GraphDirectionChoice,
  GraphNode,
  GraphEdge,
  GraphNodeData,
  GraphSpecNodeIoItem,
  DataflowAnalysis,
  FoldMode,
  FoldToggleOptions,
  GraphStyleId,
  GraphTheme,
  GraphThemeMode,
  PipeStatus,
  ConceptInfo,
  ToolbarButton,
  ToolbarPosition,
  ValidationIssue,
  ValidationState,
} from "@graph/types";
import {
  BINDING_STEP_TYPE,
  stuffDigestFromId,
  EDGE_TYPE,
  EDGE_TYPE_ROUTED,
  EDGE_TYPE_SIMPLE_FLOW,
  FOLD_MODE,
  GRAPH_DIRECTION,
  GRAPH_DIRECTION_AUTO,
  GRAPH_THEME_MODE,
  isStuffNodeId,
  NODE_TYPE_SIMPLE_BAND,
  showsRunStatus,
  TOOLBAR_BUTTON,
  TOOLBAR_BUTTONS,
} from "@graph/types";
import { useSystemTheme } from "./useSystemTheme";
import { buildChildToControllerMap, resolveConceptRef } from "@graph/graphAnalysis";
import {
  applyValidationDecorations,
  buildValidationDecorations,
  resolveIssueTargetNodeId,
  visibleNodeId,
} from "@graph/graphValidation";
import { findStuffByDigest } from "@graph/stuffLookup";
import type { LoadText, SaveFiles } from "@pipelex/mthds-form";
import type {
  DownloadDisplay,
  LoadBytes,
  OpenExternal,
  PdfWorkerConfig,
  ReadAbsenceReason,
  ResolveDocumentPdf,
  ResolveRendition,
  ResolveShareUrl,
  ResolveUrl,
} from "@pipelex/mthds-form/react";
import type { GraphArtifacts } from "./graphArtifacts";
import { DetailPanel, escapeBelongsAbove } from "../detail/DetailPanel";
import { useResizable } from "../detail/useResizable";
import { ConceptDetailPanel } from "../detail/ConceptDetailPanel";
import { STYLE_DETAIL_PANELS, selectedNodeId } from "./styleDetailPanels";
import type { DetailSelection, StyleDrawing } from "./styleDetailPanels";
import type { AppNode, AppEdge, AppRFInstance } from "../rfTypes";
import { nodeSitesOf, type StepHover } from "@graph/stepHover";
import { toAppNodes, toAppEdges } from "../rfTypes";
import { useReportStepHover } from "../stepHover";
import { markStepHover, stepHoverNodeIds } from "./stepHoverNodes";
import { FOLD_VIEW_MIN_ZOOM, foldViewport, framedNodes, type Box } from "./foldViewport";
import {
  FOLD_MOTION_CSS_EASE,
  FOLD_MOTION_LIFETIME_MS,
  FOLD_MOTION_MS,
  foldMotionEaseFollowing,
  keepDrawnOrder,
} from "./foldMotion";
import { buildGraph } from "@graph/graphBuilders";
import { applyFolds, findCousinControllers } from "@graph/graphFolds";
import { getLayoutedElements } from "@graph/graphLayout";
import type { ControllerRect } from "@graph/graphControllers";
import { DEFAULT_GRAPH_CONFIG, getPaletteForTheme } from "@graph/graphConfig";
import { GRAPH_STYLES, resolveGraphStyle, resolveStyleMenu } from "@graph/styles/graphStyles";
import { GRAPH_STYLE_PIPELINES } from "@graph/styles/stylePipelines";
import { withMergedStatuses } from "@graph/styles/flowLength";
import type { SimpleValueFlow } from "@graph/styles/simpleStyle";
import { hydrateLabels } from "./renderLabel";
import {
  LAYOUT_FAILURE_ROUTE,
  describeGraphFailure,
  isLayoutStale,
  layoutFailureFor,
  placeCanvasFailure,
  readGraphSpec,
  routeLayoutFailure,
  type LayoutFailure,
} from "./graphFailure";
import { GraphErrorState, GraphFailureBoundary, GraphRelayoutFailure } from "./GraphErrorState";
import { GraphToolbar } from "./GraphToolbar";
import { chooseAutoDirection, fittedZoom, provisionalDirection } from "./autoDirection";
import { graphImage, graphImageFileName, saveGraphImage } from "./graphImage";
import { resolveToolbarLabels, type GraphToolbarLabelOverrides } from "./toolbarLabels";
import {
  FIT_PADDING,
  fitPadding,
  screenScale,
  toolbarClearance,
  type FitFloor,
  type FitPadding,
  type ScreenScale,
} from "./fitPadding";
import { StillFit } from "./StillFit";
import { STILL_PLACEHOLDER_HEIGHT_PX } from "./stillViewport";
import { controllerNodeTypes } from "../nodes/controller/ControllerGroupNode";
import { PipeCardRFNode } from "../nodes/pipe/PipeCardNode";
import { simpleNodeTypes } from "../styles/simple/SimpleNodes";
import { RoutedEdge } from "../edges/RoutedEdge";
import { SimpleFlowEdge } from "../styles/simple/SimpleFlowEdge";

// Stable reference — must be declared outside the component to avoid ReactFlow
// re-mounts. Every style's node components are registered once, here.
const nodeTypes = {
  ...controllerNodeTypes,
  pipeCard: PipeCardRFNode,
  ...simpleNodeTypes,
};

// Likewise for edge components: the built-in curves, plus the edge drawn along
// the layout's route, for the styles that ask the layout to route edges.
const edgeTypes = { [EDGE_TYPE_ROUTED]: RoutedEdge, [EDGE_TYPE_SIMPLE_FLOW]: SimpleFlowEdge };

// The still presentation's flow settings: nothing pans, zooms, drags, connects,
// selects or takes focus, and the wheel scrolls the page the drawing sits in.
// `panOnScroll` and the zoom floor are set beside the canvas's own values.
const STILL_FLOW_PROPS = {
  panOnDrag: false,
  zoomOnScroll: false,
  zoomOnPinch: false,
  zoomOnDoubleClick: false,
  preventScrolling: false,
  nodesDraggable: false,
  nodesConnectable: false,
  nodesFocusable: false,
  edgesFocusable: false,
  elementsSelectable: false,
  disableKeyboardA11y: true,
} satisfies Partial<ReactFlowProps<AppNode, AppEdge>>;

/**
 * The container style that hands the fold's duration and curve
 * (`foldMotion.ts`) to `graph-core.css`, so the steps' glide and the view's
 * move run on one clock. See docs/graph-styles.md, "What a fold does to the view".
 */
const FOLD_MOTION_STYLE = {
  "--graph-fold-motion-ms": `${FOLD_MOTION_MS}ms`,
  "--graph-fold-motion-ease": FOLD_MOTION_CSS_EASE,
} as React.CSSProperties;

/**
 * The view move a fold's rebuild asks for, committed with its nodes and applied
 * as their glide starts: the clicked group's box before and after (null when
 * no one group was clicked, or it is no longer drawn), the whole drawing's box
 * for a re-framing, and whether the move glides.
 */
interface FoldViewRequest {
  graphspec: GraphSpec;
  anchorBefore: Box | null;
  anchorAfter: Box | null;
  drawing: Box | null;
  motion: boolean;
}

/**
 * How long the glide of the nodes in `container` has played, for the view's
 * move to follow (`foldMotionEaseFollowing`): the current time of one node's
 * CSS transition of `transform`, the one this fold started (one still waiting
 * to start, else the latest started, since an older glide's started earlier),
 * picked when first read. Only a node's transition counts, not the panels'
 * around the canvas. Null while none can be read, as in a browser without the
 * Web Animations interfaces, where the view keeps d3's own time.
 */
function glideElapsed(container: HTMLElement | null): () => number | null {
  let followed: Animation | null = null;
  return () => {
    if (
      !followed &&
      container &&
      typeof container.getAnimations === "function" &&
      typeof CSSTransition !== "undefined" &&
      typeof KeyframeEffect !== "undefined"
    ) {
      let latestStart = -Infinity;
      for (const animation of container.getAnimations({ subtree: true })) {
        if (
          !(animation instanceof CSSTransition) ||
          animation.transitionProperty !== "transform" ||
          !(animation.effect instanceof KeyframeEffect) ||
          !animation.effect.target?.classList.contains("react-flow__node")
        ) {
          continue;
        }
        const start = animation.startTime;
        if (typeof start !== "number") {
          followed = animation;
          break;
        }
        if (start > latestStart) {
          latestStart = start;
          followed = animation;
        }
      }
    }
    if (!followed || followed.playState === "idle") return null;
    const played = followed.currentTime;
    return typeof played === "number" ? played : null;
  };
}

/** No fold's motion playing (0), or the phase of the one that is (1 or 2). */
type FoldMotionPhase = 0 | 1 | 2;

/** Whether the reader asked for less motion, in which case a fold jumps. */
function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

/** The nodes of a rebuild, the ones that were not drawn before marked as entering. */
function markEntering(previous: readonly AppNode[], next: AppNode[]): AppNode[] {
  const drawn = new Set(previous.map((node) => node.id));
  return next.map((node) =>
    drawn.has(node.id)
      ? node
      : { ...node, className: [node.className, "graph-node--entering"].filter(Boolean).join(" ") },
  );
}

/**
 * The nodes without the clamp that keeps each child inside its group
 * (`extent: "parent"`), and the ids of the ones that had it. ReactFlow clamps
 * a child with the sizes it measures in the page, which a glide changes every
 * frame, so a clamped step would chase its shrinking group rather than glide to
 * its place. The clamp only matters to a reader dragging a step, and comes back
 * once the glide is over (`withParentExtent`).
 */
function withoutParentExtent(nodes: AppNode[]): { nodes: AppNode[]; released: Set<string> } {
  const released = new Set<string>();
  const unclamped = nodes.map((node) => {
    if (node.extent !== "parent") return node;
    released.add(node.id);
    const unclampedNode = { ...node };
    delete unclampedNode.extent;
    return unclampedNode;
  });
  return { nodes: unclamped, released };
}

/** The nodes with the clamp `withoutParentExtent` took from them back on. */
function withParentExtent(nodes: AppNode[], released: ReadonlySet<string>): AppNode[] {
  return nodes.map((node) =>
    released.has(node.id) && node.parentId && node.extent === undefined
      ? { ...node, extent: "parent" as const }
      : node,
  );
}

/** Whether a node lies inside a group, by the controller chain. */
function isInsideGroup(id: string, groupId: string, childToCtrl: Record<string, string>): boolean {
  let current: string | undefined = childToCtrl[id];
  // The chain is a tree's; the bound only guards against a malformed map.
  for (let depth = 0; current !== undefined && depth < 256; depth += 1) {
    if (current === groupId) return true;
    current = childToCtrl[current];
  }
  return false;
}

/** The canvas's zoom ceiling, ReactFlow's default, named so a fit computed here uses the same one. */
const FLOW_MAX_ZOOM = 2;

/**
 * The flow's size in layout pixels, the ones ReactFlow fits and pans in, with
 * how many screen pixels each takes on each axis: a host that scales the
 * viewer with a CSS `transform`, on one axis or both, shrinks its box on
 * screen and leaves its layout size, `offsetWidth` by `offsetHeight`, alone.
 */
function flowLayout(flow: HTMLElement): {
  box: DOMRect;
  width: number;
  height: number;
  scale: ScreenScale;
} {
  const box = flow.getBoundingClientRect();
  const scale = screenScale(box, { width: flow.offsetWidth, height: flow.offsetHeight });
  return { box, width: box.width / scale.x, height: box.height / scale.y, scale };
}

/**
 * The padding of a fit in this viewer, with room for its toolbar on the side
 * it covers, measured as the fit is made: the toolbar wraps onto more rows in
 * a narrow canvas, so its size is read, never assumed (`fitPadding.ts`).
 * `base` alone when no toolbar is drawn. `bounds`, the drawing being fitted,
 * holds the toolbar's room to what that drawing leaves at the least zoom.
 */
function measuredFitPadding(
  container: HTMLElement | null,
  position: ToolbarPosition,
  base: number = FIT_PADDING,
  bounds?: FitFloor["bounds"] | null,
): FitPadding {
  const flow = container?.querySelector<HTMLElement>(".react-flow");
  const toolbar = flow?.querySelector<HTMLElement>(".graph-toolbar-panel");
  if (!flow || !toolbar) return base;
  const layout = flowLayout(flow);
  const clearance = toolbarClearance(
    position,
    toolbar.getBoundingClientRect(),
    layout.box,
    layout.scale,
  );
  const floor =
    bounds && bounds.width > 0 && bounds.height > 0
      ? { bounds, minZoom: FOLD_VIEW_MIN_ZOOM }
      : undefined;
  return fitPadding(clearance, { width: layout.width, height: layout.height }, base, floor);
}

/**
 * The size of the part of the flow the reader sees, in layout pixels: the
 * flow's own box, less what an open detail panel lying over its right side
 * covers.
 */
function visibleFlowSize(container: HTMLElement): { width: number; height: number } | null {
  const flow = container.querySelector<HTMLElement>(".react-flow");
  if (!flow) return null;
  const { box, scale } = flowLayout(flow);
  const panel = container.querySelector<HTMLElement>(".detail-panel:not(.detail-panel--closed)");
  const panelBox = panel?.getBoundingClientRect();
  const covered =
    panelBox && panelBox.top < box.bottom && panelBox.bottom > box.top
      ? Math.min(box.width, Math.max(0, box.right - panelBox.left))
      : 0;
  return { width: (box.width - covered) / scale.x, height: box.height / scale.y };
}

/**
 * The box a group takes on the canvas, in the chart's coordinates: its own node
 * when it is drawn as one (a detailed group, a simple frame, a folded card or
 * step), else the steps drawn inside it (a simple sequence draws no frame).
 * Values are left out, since they belong to the arrows around the group.
 *
 * Read from the nodes a rebuild hands ReactFlow, never from its store or the
 * page: a node keeping its id (a group opened from its folded card) holds its
 * previous measurement there until its resize observer reports, and a child is
 * kept inside its parent's previous size until then. Every node declares the
 * size the layout gave it (`getLayoutedElements` for the steps and values, the
 * frame pass for the groups), which `toAppNodes` hands over as its `width`
 * and `height`, so the box is known before anything is drawn: the position
 * summed up the parent chain, the size the node declares.
 */
function groupBoxOf(
  nodes: readonly AppNode[],
  groupId: string,
  childToCtrl: Record<string, string>,
): Box | null {
  const ids = nodes.some((node) => node.id === groupId)
    ? [groupId]
    : nodes
        .map((node) => node.id)
        .filter((id) => !isStuffNodeId(id) && isInsideGroup(id, groupId, childToCtrl));
  return drawnBoxOf(nodes, ids);
}

/**
 * The box the whole drawing takes, read the same way as `groupBoxOf`: its
 * top-level nodes, each group holding what it frames. A re-framing fit reads
 * it rather than letting `fitView` read ReactFlow's measurements, which lag a
 * rebuild and, under the glide, catch a group's size mid-transition.
 */
function drawingBoxOf(nodes: readonly AppNode[]): Box | null {
  const ids = nodes.filter((node) => !node.parentId && !node.hidden).map((node) => node.id);
  return drawnBoxOf(nodes, ids);
}

/** The box of the nodes among `nodes` named by `ids`, in the chart's coordinates. */
function drawnBoxOf(nodes: readonly AppNode[], ids: readonly string[]): Box | null {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const id of ids) {
    const node = byId.get(id);
    if (!node) continue;
    const width = node.width ?? 0;
    const height = node.height ?? 0;
    let { x, y } = node.position;
    let parent = node.parentId ? byId.get(node.parentId) : undefined;
    for (let depth = 0; parent && depth < 256; depth += 1) {
      x += parent.position.x;
      y += parent.position.y;
      parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    }
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  }
  return left === Infinity ? null : { x: left, y: top, width: right - left, height: bottom - top };
}

export interface GraphViewerProps {
  /**
   * The graph to draw, together with the artifacts that describe its pipes —
   * all four from ONE source: a run's results, or a method's validate report
   * beside the dry or static graph of that same method. `null` draws nothing.
   *
   * A spec `validateGraphSpec` refuses, or one the viewer otherwise fails to
   * draw, draws an error state in place of the graph, naming what was refused,
   * and is never thrown out of render: the host's page stays up. The next spec
   * the host passes is drawn afresh.
   *
   * One object rather than a spec prop and three descriptor props, because the
   * detail panel looks a data node's descriptor up by the `pipe_ref` of the pipe
   * that produced it IN THIS GRAPH. A graph paired with another source's
   * descriptors misses every lookup. See `GraphArtifacts`.
   *
   * Without `pipeIoContracts` and `outputForm`, the panel still works: it shows
   * the concept's structure table and no data tab, which is the honest floor
   * for a graph whose artifacts the host does not hold.
   */
  graph: GraphArtifacts | null;
  config?: GraphConfig;
  /**
   * The direction each graph opens in: `"auto"`, the Automatic direction, or
   * one direction. Automatic lays a graph out both top to bottom and left to
   * right when it first draws it and keeps the one whose fit to the canvas
   * draws the nodes larger, a tie keeping left to right; it is decided once per
   * graph, not again on a resize or a fold, and a still drawing
   * (`interactive={false}`) is drawn left to right. The reader's pick in the
   * toolbar's direction menu holds for the graph on screen; a new graph opens
   * in this direction again. Defaults to `config.direction`, then `"auto"`.
   * See `docs/graph-toolbar.md`.
   */
  initialDirection?: GraphDirectionChoice;
  /** Initial controller-grouping state. Users can toggle this via the built-in toolbar. */
  initialShowControllers?: boolean;
  /**
   * Initial fold state applied once per graphspec. `"folded"` collapses every
   * controller into a pipe card on first render; `"expanded"` leaves them all
   * as group wrappers; `"auto"` is reserved for future heuristics and currently
   * behaves like `"expanded"`. Users can still fold/unfold individually via the
   * built-in toolbar afterwards.
   */
  initialFoldMode?: FoldMode;
  /** Hide the built-in floating toolbar. */
  hideToolbar?: boolean;
  /**
   * The toolbar's buttons the host lets show, by name (`TOOLBAR_BUTTON`): every
   * one by default. A listed button still shows only where it applies, such as
   * the stage bands in a style that draws them; the toolbar keeps its own order
   * and draws nothing when no button is left. Reactive. See
   * `docs/graph-toolbar.md`.
   */
  toolbarButtons?: readonly ToolbarButton[];
  /**
   * The toolbar's labels, which are both its tooltips and its accessible
   * names, translated: any of them, and any entry of a name table, over the
   * English defaults (`DEFAULT_TOOLBAR_LABELS`). The labels that name a state
   * are functions. Reactive.
   */
  toolbarLabels?: GraphToolbarLabelOverrides;
  /**
   * The name the toolbar's Download as image saves the picture under, `.png`
   * added when it lacks it; `"graph.png"` by default. The picture goes through
   * `saveFiles` when the host passes it, else it is saved in the browser tab.
   */
  imageFileName?: string;
  /**
   * Called when Download as image fails to make or save the picture, for the
   * host to tell the reader; without it the failure is only logged.
   */
  onImageDownloadError?: (error: unknown) => void;
  /**
   * Called when the viewer goes full screen, with the element the host draws
   * its own layers in meanwhile (a panel, a toast, a list), and with `null`
   * when it leaves the full screen or unmounts. While the viewer is full screen
   * everything outside that element is behind it, so a host portals into it:
   * `const [box, setBox] = useState<HTMLElement | null>(null)`,
   * `onFullScreenChange={setBox}`, then `box && createPortal(<Panel />, box)`.
   * The element lies over the whole viewer, the toolbar included, lets a press
   * through wherever the host draws nothing, and is the same in the browser's
   * own full screen and in the overlay drawn where that is missing. For Escape
   * to close the host's layer before the full screen, the host takes the key
   * with `preventDefault()`. See `docs/graph-toolbar.md`.
   */
  onFullScreenChange?: (box: HTMLElement | null) => void;
  /**
   * The viewer's handle (`GraphViewerHandle`): fit, fold every group, show
   * every step and zoom, for a host acting on the graph from outside the
   * toolbar. Null while no graph canvas is drawn.
   */
  ref?: React.Ref<GraphViewerHandle>;
  /**
   * `false` draws the graph as a still picture laid in the page, for a host
   * that shows a method's flowchart before anyone asks to explore it: nothing
   * pans, zooms, drags or selects, the drawing is `inert` so no button in it
   * takes a click or the keyboard, a click opens no detail panel and fires no
   * callback, the wheel scrolls the page, and there is no background, no toolbar
   * and no detail panel. The drawing is fitted to the container's width, never
   * past its natural size, and the container takes the height the drawing
   * needs, so the host gives it a width and no height. Defaults to `true`, the
   * interactive canvas. Reactive: a host switching to `true` gets the canvas,
   * fitted to view, and must then size its parent as for any canvas. See
   * `docs/still-presentation.md`.
   */
  interactive?: boolean;
  /**
   * The most items a still picture (`interactive={false}`) in the simple style
   * puts one after the other along the flow, the inputs and the result
   * included, whichever direction it runs. A longer method is drawn with more
   * of its groups folded, then with neighbouring steps drawn as one, and its
   * decisions folded last, only as far as the limit asks, so it stays legible
   * at the width the page gives it. Absent, the drawing is the style's own. The
   * interactive canvas and the detailed style always draw the method whole, and
   * `initialFoldMode="folded"` is already shorter. Reactive. See
   * `docs/still-presentation.md`.
   */
  maxFlowLength?: number;
  /**
   * Theme *mode*: `dark | light | system`. Reactive: passing it as a prop drives
   * the active mode, and clearing it back to `undefined` hands control back to
   * `config.theme` (or the default `system`). Users can also cycle it via the
   * built-in toolbar button (unless `showThemeToggle` is `false`).
   *
   * `system` resolves to the environment theme — the browser's
   * `prefers-color-scheme`, or `systemTheme` when injected.
   *
   * Defaults to `config.theme` or `"system"`.
   */
  theme?: GraphThemeMode;
  /**
   * Anchor for the built-in toolbar. Controlled + reactive: pass a new value to
   * move it, and the viewer reacts immediately. This library does NOT persist the
   * value — the host owns it (read its own state, change it by passing a new prop).
   *
   * Orientation (horizontal row vs vertical column) is derived from the position,
   * not configured separately: only `center-left` / `center-right` render a
   * vertical bar; the four corners plus `top-center` / `bottom-center` are
   * horizontal.
   *
   * Precedence: this prop → `config.toolbarPosition` → `"top-right"`.
   */
  toolbarPosition?: ToolbarPosition;
  /**
   * The style the graph is drawn in: `detailed` (every pipe with its inputs,
   * outputs and settings) or `simple` (the method's steps in plain words).
   * Reactive, like `theme`: passing it drives the active style, and clearing it
   * back to `undefined` hands control to `config.graphStyle`, then the default
   * `detailed`. The toolbar's style menu, when shown, changes it too. A value
   * naming no registered style is treated as unset. This library persists
   * nothing: the host keeps the choice, reported by `onGraphStyleChange`.
   */
  graphStyle?: GraphStyleId;
  /**
   * Called whenever the style changes — from the menu, or from a prop or config
   * update — so the host can persist it. Not called on mount.
   */
  onGraphStyleChange?: (style: GraphStyleId) => void;
  /**
   * Show a style menu in the toolbar. Opt-in: `true` offers every registered
   * style in registry order, a list offers those styles in that order, and the
   * default offers no menu, for a host that fixes the style for its audience.
   * A menu needs two styles to choose between.
   */
  styleMenu?: boolean | readonly GraphStyleId[];
  /**
   * Host-injected environment theme, authoritative when set. Forwarded to the
   * `system` resolver so non-browser hosts (e.g. VS Code webviews, where
   * `prefers-color-scheme` is unreliable) can drive `system` from their own
   * detection. When omitted, `system` follows the browser's `prefers-color-scheme`.
   */
  systemTheme?: GraphTheme;
  /**
   * Whether to render the theme toggle button in the built-in toolbar.
   * Defaults to `true`. Set to `false` to hide it (useful when the host app
   * fully controls `theme` from the outside).
   */
  showThemeToggle?: boolean;
  /**
   * Called whenever the theme changes — from the built-in toggle, from external
   * prop / config updates, or when `system` re-resolves because the environment
   * changed. Receives both the selected `mode` (for persistence) and the
   * `resolvedTheme` (for keeping page chrome outside the container in sync).
   */
  onThemeChange?: (mode: GraphThemeMode, resolvedTheme: GraphTheme) => void;
  onNavigateToPipe?: (pipeCode: string, status?: PipeStatus) => void;
  onStuffNodeClick?: (stuff: GraphSpecNodeIoItem) => void;
  onReactFlowInit?: (instance: AppRFInstance) => void;
  /**
   * Layer 2 execution state: pipe_code → current status. Updates node status dots in real-time.
   * A binding card is never matched: its `pipeCode` is the path it binds, not a pipe's code.
   */
  statusMap?: Record<string, PipeStatus>;
  /**
   * Called when any node is clicked with full node data. Use for detail/inspector panels.
   * In the simple style, a step drawn together with the steps it absorbs (a
   * layout step printing what it wrote) keeps its own id; the absorbed steps'
   * spec node ids are `nodeData.simple.absorbed`, so a panel reads their facts too.
   */
  onNodeSelect?: (nodeId: string, nodeData: GraphNodeData, event: React.MouseEvent) => void;
  /** Called when the graph background (pane) is clicked. Use to dismiss detail panels. */
  onPaneClick?: () => void;
  /**
   * The step the reader points at, shared with another view of the method
   * (`useStepHover`): hand the same one to `RunTimeline` and a step hovered in
   * either is highlighted in both, matched by site path. A step this graph does
   * not draw on its own is highlighted as the closest one it does draw: its
   * folded group, the batch read as one step, or the steps of a group drawn as
   * its steps. Without it a hover changes nothing beyond the step's own shadow.
   * See `docs/graph-styles.md`, "Hovering a step in the graph and in the run's timeline".
   */
  stepHover?: StepHover;
  /**
   * Draw no detail panel, for a host that draws its own from `onNodeSelect`. A
   * node click still fires every callback and marks the node, which stays marked
   * until another node or the background is clicked, or Escape is pressed on it;
   * a second click on it changes nothing here, the host deciding whether it
   * closes its panel. A click on an arrow, which opens nothing but that panel,
   * then does nothing, and `renderDetailExtra` is not called. Reactive. See `docs/graph-styles.md`.
   */
  hideDetailPanel?: boolean;
  /** Render extra content below the built-in detail panel content for the selected node. */
  renderDetailExtra?: (nodeId: string, nodeData: GraphNodeData) => React.ReactNode;
  /**
   * Turns the runtime's own `pipelex-storage://…` reference into a URL a
   * browser can fetch, so files in a result actually paint.
   *
   * Without it the panel falls back to whatever `public_url` the payload
   * carries — which on the hosted platform is a PRESIGNED URL with an hour's
   * life, baked into the stored result. Yesterday's run then shows broken
   * images, and the URL answers `403` in a way that reads as a permissions
   * problem rather than an expiry. A resolver is what makes a stored result
   * durable, so supply one if your storage has an authenticated read path.
   *
   * It is also what decides whether a document is previewed. The panel frames
   * a PDF or picture document only when this answers it on the page's own
   * origin, as a root-relative path (`/api/assets/…`) or an absolute URL
   * there; a URL the payload names, an answer on another origin (a CDN, a
   * presigned storage URL) and an answer that hands the payload's URL back
   * unchanged are shown as the document's link, with no preview. Serve your
   * documents on your own origin to have them previewed.
   */
  resolveUrl?: ResolveUrl;
  /**
   * Reads a stored text, so the result panel can show a `Text`, `Markdown`,
   * `Html` or `JSON` value the runtime stored rather than inlined.
   *
   * Such a value arrives as its reference, `{url, size, mime_type, preview}`.
   * Called with that `url`, resolve to the text as stored (a JSON value's
   * serialized form included), or reject when it cannot be read; the panel
   * shows the reference's `preview` and size until it answers, then the value
   * as if it had arrived inline. It is called when the reader opens the
   * value's node, never while the graph draws, and its identity need not be
   * stable. It goes on the panel's provider beside `resolveUrl`, which
   * replaces an outer provider rather than merging with it, so a `loadText`
   * set around the graph does not reach the panel.
   */
  loadText?: LoadText;
  /**
   * Answers a smaller copy of a picture, so the result panel's gallery tiles
   * and table thumbnails stop loading whole files.
   *
   * Called with the picture's own `url` member, as `resolveUrl` is, and the
   * width the kernel asks for; answer the URL of a copy at least that wide, or
   * `undefined` to have the whole picture drawn. Only those small pictures use
   * it: the viewer a picture opens, "Open the original", the copy control and
   * every download keep the whole picture. It goes on the panel's provider
   * beside `resolveUrl`, which replaces an outer provider rather than merging
   * with it, so a `resolveRendition` set around the graph does not reach the
   * panel.
   */
  resolveRendition?: ResolveRendition;
  /**
   * Answers whether the host has a PDF of a document the browser cannot render,
   * such as a Word, Excel or PowerPoint file, so the result panel can preview
   * that document's pages.
   *
   * Called with the document's own `url` member, as `resolveUrl` is, and what
   * the payload declares about it (`{ filename, mimeType }`); answer
   * `undefined` for a document the host cannot convert, or an ask the panel
   * calls when the reader opens the preview, and again while the host answers
   * `preparing`. Only the preview uses it: the document's name, its copy
   * control and every download keep the original. It goes on the panel's
   * provider beside `resolveUrl`, which replaces an outer provider rather than
   * merging with it, so a `resolveDocumentPdf` set around the graph does not
   * reach the panel.
   *
   * The PDF's URL in a `ready` answer is framed only on the page's own origin,
   * as a root-relative path or an absolute URL there, as `resolveUrl`'s answer
   * is. An answer on another origin, such as a CDN or a presigned storage URL,
   * is drawn page by page from `loadBytes`, asked with that URL, when the host
   * also passes `loadBytes` and `pdfWorker`, and reads as `unavailable`
   * otherwise. A `failed` answer with `final: true` shows no Try again.
   */
  resolveDocumentPdf?: ResolveDocumentPdf;
  /**
   * Reads a document's bytes, so the result panel can draw a PDF it cannot
   * frame (one `resolveUrl` answers on another origin, such as a presigned
   * storage URL) page by page with pdf.js. It takes effect only with
   * `pdfWorker`.
   *
   * Called with the document's own `url` member, as `resolveUrl` is, or with
   * the `url` of the host's own `ready` answer to `resolveDocumentPdf`, and a
   * `{ maxBytes, signal }` request; resolve to the file's bytes as a
   * `Uint8Array` or an `ArrayBuffer`, pass `signal` to your `fetch`, and reject
   * for anything that is not a reference you store yourself: the method chose
   * the URL, so never fetch an arbitrary one with credentials or through your
   * own server. It goes on the panel's provider beside `resolveUrl`, which
   * replaces an outer provider rather than merging with it, so a `loadBytes`
   * set around the graph does not reach the panel.
   */
  loadBytes?: LoadBytes;
  /**
   * Names pdf.js's worker for the PDFs the result panel draws from `loadBytes`:
   * a `workerSrc` URL of `pdf.worker.min.mjs` from the same `pdfjs-dist` the
   * kernel's `react-pdf` resolves, or a `workerPort` the host started, with an
   * optional `version` checked against pdf.js's and the optional data-file
   * directories. Unset, no PDF is drawn and each keeps its link. Keep its
   * identity stable (a constant or a memoized object). It goes on the panel's
   * provider beside `resolveUrl`, so one set around the graph does not reach
   * the panel.
   */
  pdfWorker?: PdfWorkerConfig;
  /**
   * Opens an external link in a PDF the result panel draws, for a host whose
   * view cannot open a tab itself (a sandboxed frame). Called with the link's
   * `http:`, `https:` or `mailto:` URL on a click or a middle click. Unset,
   * such a link opens in a new tab with `noopener noreferrer`. It goes on the
   * panel's provider beside `resolveUrl`, so one set around the graph does
   * not reach the panel.
   */
  openExternal?: OpenExternal;
  /**
   * Mints a URL that works OUTSIDE this page, for the copy control.
   *
   * Distinct from `resolveUrl` because the two answers genuinely differ: a
   * display URL may be a path behind the host's own session — which is what
   * lets a strict `img-src 'self'` stand — and that URL is useless to whoever
   * pastes it. A shared one carries its own credential and is minted per click,
   * since it starts expiring the moment it exists.
   */
  resolveShareUrl?: ResolveShareUrl;
  /**
   * Delivers the files the result panel's downloads hand over: its Download
   * control and each file's own button.
   *
   * Without it the kernel saves them in the browser tab, through an object URL
   * and a clicked link. A host whose view runs in a sandboxed frame is refused
   * both, so its downloads fail without a word unless it supplies this, handing
   * the planned files to its own bridge. It goes on the panel's provider beside
   * `resolveUrl`, which replaces an outer provider rather than merging with it,
   * so a `saveFiles` set around the graph does not reach the panel.
   */
  saveFiles?: SaveFiles;
  /**
   * Which of the result panel's download controls are drawn: the whole-result
   * Download (`result`) and each file's own button (`files`, which also takes
   * the kinds that carry one). Both are drawn by default.
   */
  downloads?: DownloadDisplay;
  /**
   * Answers what the person in front of the graph may read of the reason a
   * value is missing: the reason, the part of it they may read, or `undefined`
   * to leave it out and show the words alone ("Could not be made").
   *
   * Called with the run's own sentence and its kind. That sentence may name the
   * method's inner parts, which tell nothing to someone who only runs the
   * method, so a host shows them the result panel through the rule it reads a
   * failed run with. Unset, every reason is shown. It goes on the panel's
   * provider beside `resolveUrl`, which replaces an outer provider rather than
   * merging with it, so a `readAbsenceReason` set around the graph does not
   * reach the panel. It changes what is drawn, never what is copied or saved.
   */
  readAbsenceReason?: ReadAbsenceReason;
  /**
   * State of the toolbar's validation widget. The widget renders only when this
   * is set — `undefined` (the default) disables the feature entirely. Reactive:
   * a host typically drives `validating → valid | invalid | error` as its
   * validator progresses, without re-mounting the viewer.
   */
  validationState?: ValidationState;
  /**
   * Issues listed in the validation widget's dropdown (the badge shows their
   * count). Presentation-only — the host decides which issues to surface per
   * state (validator errors, static-analysis diagnostics, or a mix; see
   * `staticDiagnosticsToValidationIssues` in `@pipelex/mthds-ui/static-graph`).
   */
  validationIssues?: ValidationIssue[];
  /**
   * Called when an issue row is clicked, with the row's index in
   * `validationIssues`. Wire this to source navigation in the host.
   */
  onValidationIssueClick?: (index: number, issue: ValidationIssue) => void;
}

/**
 * What a host can do to the graph from outside the toolbar, through
 * `GraphViewer`'s `ref`: the toolbar's own actions, which work whether or not
 * the host shows their buttons.
 */
export interface GraphViewerHandle {
  /** Fit the whole graph in view, clear of the toolbar. */
  fit: () => void;
  /** Fold every group into one card or step; nothing where the style offers no folds. */
  foldAll: () => void;
  /** Open every folded group; nothing where the style offers no folds. */
  showAll: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

/**
 * Translate a fold mode + the set of available controller IDs into an initial
 * `foldedControllers` Set. `"auto"` is reserved for a future renderer-defined
 * heuristic and currently behaves like `"expanded"`.
 */
function seedFoldedControllers(mode: FoldMode, controllerIds: ReadonlySet<string>): Set<string> {
  if (mode === FOLD_MODE.FOLDED) return new Set(controllerIds);
  return new Set();
}

/**
 * Resolve the externally-driven theme *mode* from `(themeProp, config.theme,
 * default)`. Pure function so the reactivity contract is unit-testable without
 * React.
 *
 * Contract — must hold for every transition (regression-tested in
 * `__tests__/themeResolution.test.ts`):
 * - `themeProp` wins when set
 * - falls back to `config.theme` when `themeProp` is undefined (so a host can
 *   hand theme control back to config after passing it as a prop)
 * - falls back to the library default (`system`) when neither is set
 * - a `themeProp` transition controlled→undefined→same-prior-value still
 *   round-trips through the config fallback rather than silently re-using
 *   the previous prop value
 */
export function resolveExternalThemeMode(
  themeProp: GraphThemeMode | undefined,
  configTheme: GraphThemeMode | undefined,
): GraphThemeMode {
  return themeProp ?? configTheme ?? DEFAULT_GRAPH_CONFIG.theme ?? GRAPH_THEME_MODE.SYSTEM;
}

/**
 * Collapse a theme mode + the detected environment theme into the binary
 * `GraphTheme` that drives the palette and container class. `system` follows the
 * environment; `dark`/`light` are returned as-is. Pure + exported for testing.
 */
export function resolveActiveTheme(mode: GraphThemeMode, systemTheme: GraphTheme): GraphTheme {
  return mode === GRAPH_THEME_MODE.SYSTEM ? systemTheme : mode;
}

/**
 * Resolve the toolbar anchor from `(positionProp, config.toolbarPosition,
 * default)`. Pure + exported so the controlled/reactive precedence is
 * unit-testable without React. Mirrors `resolveExternalThemeMode`:
 * - the `toolbarPosition` prop wins when set,
 * - falls back to `config.toolbarPosition` when the prop is undefined,
 * - falls back to the library default (`top-right`) when neither is set.
 */
export function resolveToolbarPosition(
  positionProp: ToolbarPosition | undefined,
  configPosition: ToolbarPosition | undefined,
): ToolbarPosition {
  // `DEFAULT_GRAPH_CONFIG.toolbarPosition` is the single source of the library
  // default (typed non-optional), so the chain needs no extra literal floor.
  return positionProp ?? configPosition ?? DEFAULT_GRAPH_CONFIG.toolbarPosition;
}

/** A node or an edge, no longer selected. */
function deselect<T extends { selected?: boolean }>(element: T): T {
  return element.selected ? { ...element, selected: false } : element;
}

/** Remove the transient flash class (undefined when nothing else remains). */
function stripFlash(className: string | undefined): string | undefined {
  return className?.replace(/\s*\bnode-validation-flash\b/, "") || undefined;
}

function cloneCachedNodes(nodes: GraphNode[]): GraphNode[] {
  return nodes.map((n) => ({
    ...n,
    position: { ...n.position },
    data: { ...n.data },
    style: n.style ? { ...n.style } : undefined,
  }));
}

/**
 * The run status a node shows, whatever the style: a card's, or a simple-style
 * step's, decision's or frame's. Undefined for data and for a node without one.
 */
export function nodeRunStatus(data: AppNode["data"]): PipeStatus | undefined {
  const simple = data.simple;
  if (simple) return "status" in simple ? simple.status : undefined;
  return data.pipeCardData?.status ?? data.overlaidStatus;
}

/**
 * The run status a node shows a reader, or undefined where it shows none: a
 * static graph's and a dry run's own statuses are not a run's
 * (`showsRunStatus`), so a host told of a click is not handed a mock's status.
 */
export function shownRunStatus(data: AppNode["data"]): PipeStatus | undefined {
  const simple = data.simple;
  const payload = simple ? ("status" in simple ? simple : undefined) : data.pipeCardData;
  if (payload) return showsRunStatus(payload) ? payload.status : undefined;
  return data.overlaidStatus;
}

/**
 * Apply Layer 2 execution state overrides to rendered nodes. An entry marks the
 * node's status as a run's (`statusOverlaid`), so it shows even on a dry run's
 * graph, whose own statuses are mocks; a static graph takes none.
 */
export function applyStatusOverrides(
  nodes: AppNode[],
  statusMap: Record<string, PipeStatus> | undefined,
): AppNode[] {
  if (!statusMap || Object.keys(statusMap).length === 0) return nodes;
  return nodes.map((node) => {
    if (node.data.graphMode === "static" || node.data.pipeCardData?.graphMode === "static") {
      return node;
    }
    // A binding card's `pipeCode` is its `from` path, which a pipe may share
    // (`from = "summary"` beside a pipe coded `summary`): no status keyed by
    // pipe code is about it.
    if (node.data.pipeType === BINDING_STEP_TYPE) return node;
    const pipeCode = node.data.pipeCode;
    if (!pipeCode || !Object.hasOwn(statusMap, pipeCode)) return node;
    const newStatus = statusMap[pipeCode];
    const simple = node.data.simple;
    // The simple style's steps, decisions and frames carry a status; its inputs and outputs do not.
    const simpleWithStatus = simple && "status" in simple ? simple : undefined;
    // An entry that repeats the status already shown changes nothing, but on a
    // dry run's graph the node's own status is hidden, so the entry still marks
    // it as a run's.
    const payload = simpleWithStatus ?? node.data.pipeCardData;
    const alreadyShown = payload === undefined || showsRunStatus(payload);
    if (nodeRunStatus(node.data) === newStatus && alreadyShown) return node;
    // The failing-pipe ring says a failure began in this pipe, so a status saying
    // otherwise takes it off, a card's and a controller group's alike.
    const keepsMark = newStatus === "failed";
    const { failingPipe, ...data } = node.data;
    let pipeCardData = data.pipeCardData;
    if (pipeCardData) {
      const { failingPipe: cardMark, ...card } = pipeCardData;
      pipeCardData = {
        ...card,
        status: newStatus,
        statusOverlaid: true,
        ...(keepsMark && cardMark ? { failingPipe: cardMark } : {}),
      };
    }
    return {
      ...node,
      data: {
        ...data,
        ...(keepsMark && failingPipe ? { failingPipe } : {}),
        // A node with no status payload, an expanded controller group, keeps
        // the host's status on its own data, where its panel reads it.
        ...(payload === undefined ? { overlaidStatus: newStatus } : {}),
        nodeData: node.data.nodeData
          ? { ...node.data.nodeData, status: newStatus }
          : node.data.nodeData,
        pipeCardData,
        simple: simpleWithStatus
          ? { ...simpleWithStatus, status: newStatus, statusOverlaid: true }
          : simple,
      },
    };
  });
}

const ignoreClick = () => undefined;

/**
 * Asks the browser to hand Escape to the page in its own full screen, so it
 * closes the topmost layer first (Firefox and Safari; the others ignore it).
 */
const FULL_SCREEN_OPTIONS = { keyboardLock: "browser" } as FullscreenOptions;

/** Chromium's Keyboard Lock API, which the DOM types leave out. */
type NavigatorWithKeyboardLock = Navigator & {
  keyboard?: { lock?: (keys: readonly string[]) => Promise<void>; unlock: () => void };
};

/**
 * The viewer container's classes: its theme, its mode, the still presentation,
 * the error state drawn in place of the flow (`failed`), and a relayout's
 * failure drawn over it (`relayoutFailed`), which dims the drawing beneath.
 */
function containerClassName(
  theme: GraphTheme,
  mode: GraphThemeMode,
  {
    interactive,
    failed,
    relayoutFailed = false,
    valueArrows = false,
    foldMotion = 0,
    fullScreen = null,
  }: {
    interactive: boolean;
    failed: boolean;
    relayoutFailed?: boolean;
    valueArrows?: boolean;
    foldMotion?: FoldMotionPhase;
    fullScreen?: "native" | "overlay" | null;
  },
): string {
  return (
    `react-flow-container react-flow-container--theme-${theme} react-flow-container--mode-${mode}` +
    (interactive ? "" : " react-flow-container--still") +
    (failed ? " react-flow-container--failed" : "") +
    (relayoutFailed ? " react-flow-container--relayout-failed" : "") +
    (valueArrows && interactive ? " react-flow-container--value-arrows" : "") +
    // While a fold's rearrangement plays (`FOLD_MOTION_MS`, `graph-core.css`).
    (foldMotion !== 0 && interactive
      ? ` graph-fold-motion graph-fold-motion--${foldMotion === 1 ? "a" : "b"}`
      : "") +
    // Over the whole screen, by the browser's Fullscreen API or as an overlay.
    (fullScreen !== null ? " react-flow-container--full-screen" : "") +
    (fullScreen === "overlay" ? " react-flow-container--overlay" : "")
  );
}

/**
 * The viewer. A spec `validateGraphSpec` refuses is drawn as an error state by
 * the canvas itself, which reads the spec as a value (`readGraphSpec`); anything
 * else the canvas throws or reports is caught by the boundary around it, which
 * draws the same error state, so no failure of the graph unmounts the host's
 * tree. A new spec clears either. A layout that fails to redraw a spec already
 * drawn, after a change of direction, folds or style, reaches neither: the
 * canvas draws it over the flow and keeps the toolbar, so the reader can change
 * the view back (`routeLayoutFailure`).
 */
export function GraphViewer(props: GraphViewerProps) {
  return (
    <GraphFailureBoundary
      resetKey={props.graph?.graphSpec ?? null}
      fallback={(failure) => <GraphViewerFailed {...props} failure={failure} />}
    >
      {(fail) => <GraphViewerCanvas {...props} onFailure={fail} />}
    </GraphFailureBoundary>
  );
}

/**
 * The boundary's fallback: the error state in a container themed from the props,
 * since the canvas that held the reader's own theme choice is gone. The palette
 * goes on inline, as the canvas's effect would have put it.
 */
function GraphViewerFailed({
  failure,
  config = DEFAULT_GRAPH_CONFIG,
  theme: themeProp,
  systemTheme: systemThemeProp,
  interactive = true,
}: GraphViewerProps & { failure: string }) {
  const mode = resolveExternalThemeMode(themeProp, config.theme);
  const resolvedTheme = resolveActiveTheme(mode, useSystemTheme(systemThemeProp));
  const palette = { ...getPaletteForTheme(resolvedTheme), ...config.paletteColors };
  return (
    <div
      className={containerClassName(resolvedTheme, mode, { interactive, failed: true })}
      style={palette as React.CSSProperties}
    >
      <GraphErrorState failure={failure} />
    </div>
  );
}

function GraphViewerCanvas(
  props: GraphViewerProps & {
    /**
     * Reports a failure no render sees to the boundary: the failed first layout
     * of a new spec, which is asynchronous.
     */
    onFailure: (error: unknown) => void;
  },
) {
  const {
    graph,
    config = DEFAULT_GRAPH_CONFIG,
    initialDirection,
    initialShowControllers,
    initialFoldMode,
    hideToolbar = false,
    toolbarButtons,
    toolbarLabels,
    imageFileName,
    onImageDownloadError,
    onFullScreenChange,
    ref,
    interactive = true,
    maxFlowLength,
    theme: themeProp,
    graphStyle: graphStyleProp,
    onGraphStyleChange,
    styleMenu,
    toolbarPosition: toolbarPositionProp,
    systemTheme: systemThemeProp,
    showThemeToggle = true,
    onThemeChange,
    onNavigateToPipe,
    onStuffNodeClick,
    onReactFlowInit,
    statusMap,
    onNodeSelect,
    onPaneClick,
    stepHover,
    hideDetailPanel = false,
    renderDetailExtra,
    resolveUrl,
    loadText,
    resolveRendition,
    resolveDocumentPdf,
    loadBytes,
    pdfWorker,
    openExternal,
    resolveShareUrl,
    saveFiles,
    downloads,
    readAbsenceReason,
    validationState,
    validationIssues,
    onValidationIssueClick,
    onFailure,
  } = props;

  // The spec is read out of the `graph` bundle and memoized on ITS identity,
  // not the wrapper's: a host writing `graph={{ graphSpec, … }}` inline hands
  // over a new wrapper every render, and keying the build on that would re-run
  // the ELK layout on every parent render.
  const graphspecProp = graph?.graphSpec ?? null;

  // Single boundary validator for the React render path — mirrors the standalone
  // loader (src/standalone/loadEmbeds.ts). Memoized on prop identity so it runs
  // once per spec; validateGraphSpec normalizes io in place and is idempotent.
  // A refused spec comes back as a value, never a throw: thrown here, inside
  // render, it would unmount the host's whole tree. It draws the error state,
  // and `graphspec` is null, so every effect below clears the graph.
  const { graphspec: graphspecRead, failure: specFailure } = React.useMemo(
    () => readGraphSpec(graphspecProp),
    [graphspecProp],
  );

  // The style follows the same controlled + reactive contract as the theme
  // mode: resolved from (prop, config, default) on every render, adopted when
  // that resolution changes, and changeable from the toolbar menu in between.
  const externalStyle = resolveGraphStyle(graphStyleProp, config.graphStyle);
  const [graphStyle, setGraphStyle] = React.useState<GraphStyleId>(externalStyle);
  const effectiveFoldMode: FoldMode =
    initialFoldMode ?? config.foldMode ?? DEFAULT_GRAPH_CONFIG.foldMode ?? FOLD_MODE.EXPANDED;

  // A still picture's shorter drawing. It comes with a spec of its own, which
  // everything below lays out as it would a new one, and with its own folds:
  // the ones the reader chose on the canvas are kept aside and drawn again when
  // the host switches back (`wholeFoldsRef`). A fully folded method is left
  // alone: the host asked for less than any limit does.
  const shortens =
    !interactive && maxFlowLength !== undefined && effectiveFoldMode !== FOLD_MODE.FOLDED;
  const shortened = React.useMemo(
    () =>
      graphspecRead && shortens
        ? (GRAPH_STYLE_PIPELINES[graphStyle].shorten?.(graphspecRead, maxFlowLength) ?? null)
        : null,
    [graphspecRead, shortens, graphStyle, maxFlowLength],
  );
  const shortenedRef = React.useRef(shortened);
  shortenedRef.current = shortened;
  const graphspecReadRef = React.useRef(graphspecRead);
  graphspecReadRef.current = graphspecRead;
  const graphspec = shortened?.graphspec ?? graphspecRead;
  // The spec drawn now, which an asynchronous layout reads after its await to
  // learn whether the spec it laid out is still the one drawn (`isLayoutStale`).
  const graphspecRef = React.useRef(graphspec);
  graphspecRef.current = graphspec;

  // A relayout's failure: the spec was drawn, and a change of direction, folds
  // or style failed to redraw it. Kept with the spec it belongs to, so a new
  // spec clears it on the render that brings it (`layoutFailureFor`), and the
  // next layout that succeeds clears it too.
  const [layoutFailure, setLayoutFailure] = React.useState<LayoutFailure | null>(null);
  const canvasFailure = placeCanvasFailure({
    specFailure,
    layoutFailure: layoutFailureFor(layoutFailure, graphspec),
    interactive,
  });
  // The error state replaces the flow: a refused spec, or a still drawing's
  // relayout failure, which has no toolbar to change the view back from.
  const failed = canvasFailure.inPlace !== null;

  // The failed first layout of a new spec is reported to the boundary, which
  // draws it in place of the canvas: no render sees it, a blank canvas says
  // nothing, and there is no earlier drawing of that spec to go back to.
  const onFailureRef = React.useRef(onFailure);
  onFailureRef.current = onFailure;

  // The direction each graph opens in, read again for every new graph, so a
  // host's change reaches the next one; the reader's pick holds for the graph
  // on screen (`directionChoice`). `direction` is what the graph is drawn in:
  // the choice, or what Automatic resolved to (`autoDirection.ts`).
  const openingDirection: GraphDirectionChoice =
    initialDirection ?? config.direction ?? DEFAULT_GRAPH_CONFIG.direction ?? GRAPH_DIRECTION_AUTO;
  const openingDirectionRef = React.useRef(openingDirection);
  openingDirectionRef.current = openingDirection;
  const [directionChoice, setDirectionChoice] =
    React.useState<GraphDirectionChoice>(openingDirection);
  // The one the graph on screen opened in, which the direction menu keeps
  // offering when the host has since changed it for the next graph.
  const [openedDirection, setOpenedDirection] = React.useState(openingDirection);
  const directionChoiceRef = React.useRef(directionChoice);
  directionChoiceRef.current = directionChoice;
  const [direction, setDirection] = React.useState<GraphDirection>(() =>
    provisionalDirection(openingDirection),
  );
  // The method (the spec as the host gave it) Automatic last decided for: it
  // decides once per method, on its first interactive draw.
  const autoDecidedForRef = React.useRef<GraphSpec | null>(null);
  // The method Automatic is deciding for now, while its two layouts run: a
  // resize or a switch from the still drawing meanwhile starts no second pair.
  const autoDecidingForRef = React.useRef<GraphSpec | null>(null);
  // Moves on with every request for a direction, the reader's pick and each
  // Automatic decision: a layout that started under an older one, the first
  // draw's included, draws nothing over the newer request when it lands.
  const directionRevisionRef = React.useRef(0);
  // Bumped by every pick of a direction, so the relayout effect runs even
  // when the pick leaves the direction state as it was: the first draw it
  // supersedes draws nothing, and the pick's relayout draws in its place.
  const [directionRequest, setDirectionRequest] = React.useState(0);

  // Resolve the externally-driven mode on every render so prop AND config
  // changes both propagate (regression for PR-41 review comments: prop
  // clearing must fall back through config, and config.theme changes must
  // not stay stale). `resolveExternalThemeMode` is exported + unit-tested.
  const externalMode = resolveExternalThemeMode(themeProp, config.theme);
  const [mode, setMode] = React.useState<GraphThemeMode>(externalMode);
  const prevExternalModeRef = React.useRef<GraphThemeMode>(externalMode);
  React.useEffect(() => {
    if (externalMode !== prevExternalModeRef.current) {
      prevExternalModeRef.current = externalMode;
      setMode(externalMode);
    }
  }, [externalMode]);

  // Resolve `system` to a binary theme via the environment. `systemThemeProp`,
  // when set, is authoritative (host owns detection); otherwise this follows
  // the browser's `prefers-color-scheme` live.
  const systemTheme = useSystemTheme(systemThemeProp);
  const resolvedTheme = resolveActiveTheme(mode, systemTheme);

  // Notify the host whenever the mode OR the resolved theme changes. Covers
  // internal toggle clicks, external prop/config updates, and `system`
  // re-resolving on an environment change — all from one place — and stays
  // correct even if the host re-renders for unrelated reasons. Reports both so
  // chrome-sync uses `resolvedTheme` while persistence uses `mode`.
  const onThemeChangeRef = React.useRef(onThemeChange);
  onThemeChangeRef.current = onThemeChange;
  const prevReportedRef = React.useRef<{ mode: GraphThemeMode; resolvedTheme: GraphTheme }>({
    mode,
    resolvedTheme,
  });
  React.useEffect(() => {
    const prev = prevReportedRef.current;
    if (prev.mode !== mode || prev.resolvedTheme !== resolvedTheme) {
      prevReportedRef.current = { mode, resolvedTheme };
      onThemeChangeRef.current?.(mode, resolvedTheme);
    }
  }, [mode, resolvedTheme]);

  const prevExternalStyleRef = React.useRef<GraphStyleId>(externalStyle);
  React.useEffect(() => {
    if (externalStyle !== prevExternalStyleRef.current) {
      prevExternalStyleRef.current = externalStyle;
      setGraphStyle(externalStyle);
    }
  }, [externalStyle]);
  const onGraphStyleChangeRef = React.useRef(onGraphStyleChange);
  onGraphStyleChangeRef.current = onGraphStyleChange;
  const prevReportedStyleRef = React.useRef<GraphStyleId>(graphStyle);
  React.useEffect(() => {
    if (prevReportedStyleRef.current !== graphStyle) {
      prevReportedStyleRef.current = graphStyle;
      onGraphStyleChangeRef.current?.(graphStyle);
    }
  }, [graphStyle]);
  const graphStyleRef = React.useRef(graphStyle);
  graphStyleRef.current = graphStyle;
  const styleCapabilities = GRAPH_STYLES[graphStyle].capabilities;

  // Folded mode requires showControllers — without it the toolbar's expand-all
  // button is hidden and the user has no global path to unfold the graph.
  const [showControllers, setShowControllers] = React.useState<boolean>(() => {
    if (effectiveFoldMode === FOLD_MODE.FOLDED) return true;
    return (
      initialShowControllers ??
      config.showControllers ??
      DEFAULT_GRAPH_CONFIG.showControllers ??
      false
    );
  });
  // The stage bands are drawn after the layout (`stageBandToggle`), so hiding
  // them filters their nodes out and lays nothing out again.
  const [showStageBands, setShowStageBands] = React.useState(true);
  // Read by the fold's re-framing, which runs outside a render.
  const showStageBandsRef = React.useRef(showStageBands);
  showStageBandsRef.current = showStageBands;
  const foldModeRef = React.useRef(effectiveFoldMode);
  foldModeRef.current = effectiveFoldMode;

  const containerRef = React.useRef<HTMLDivElement>(null);

  // Detail panel state (built-in)
  const [detailSelection, setDetailSelection] = React.useState<DetailSelection | null>(null);
  const [conceptOverride, setConceptOverride] = React.useState<ConceptInfo | null>(null);

  // Panel resize
  const {
    width: panelWidth,
    isDragging: isPanelDragging,
    handleMouseDown: onResizeMouseDown,
  } = useResizable({ defaultWidth: 380, minWidth: 280, maxWidth: 800, containerRef });

  // Reset detail panel when graphspec changes
  React.useEffect(() => {
    setDetailSelection(null);
    setConceptOverride(null);
  }, [graphspec]);

  // Apply palette CSS vars to the container (scoped, auto-cleaned on unmount).
  // Theme-derived palette is the base; explicit `config.paletteColors` wins per-key.
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const themePalette = getPaletteForTheme(resolvedTheme);
    const overrides = config.paletteColors;
    const palette = overrides ? { ...themePalette, ...overrides } : themePalette;

    for (const [cssVar, value] of Object.entries(palette)) {
      el.style.setProperty(cssVar, value);
    }

    return () => {
      for (const cssVar of Object.keys(palette)) {
        el.style.removeProperty(cssVar);
      }
    };
  }, [config.paletteColors, resolvedTheme]);

  // The height a still drawing needs, which `StillFit` reports once the nodes
  // are measured; the placeholder holds the space until then.
  const [stillHeight, setStillHeight] = React.useState<number>(STILL_PLACEHOLDER_HEIGHT_PX);

  const [nodes, setNodes, onNodesChange] = useNodesState<AppNode>([]);
  // A shortened drawing has no stage bands: a card standing for steps of
  // several stages would put all of them under one stage's name.
  const drawsStageBands = showStageBands && !shortened;
  const shownNodes = React.useMemo(
    () =>
      drawsStageBands
        ? nodes
        : nodes
            .filter((node) => node.type !== NODE_TYPE_SIMPLE_BAND)
            // A step's stage tab speaks of its band, so it goes with the bands.
            .map((node) =>
              node.data.stageStray === undefined
                ? node
                : { ...node, data: { ...node.data, stageStray: undefined } },
            ),
    [nodes, drawsStageBands],
  );
  // The spec the nodes on the canvas were laid out for: set by each layout that
  // lands, cleared with the nodes. A failure of a spec with no drawing yet,
  // a new spec's first layout above all, has nothing to go back to.
  const drawnSpecRef = React.useRef<GraphSpec | null>(null);
  // The stage bands' button shows once a drawing of this graph has bands, and
  // then stays for the graph whatever its folds, so that it never shows with
  // nothing to show or hide and never leaves under the reader's pointer.
  // `nodes` holds the bands `stageBands` drew even while the toggle hides them.
  const bandsDrawnForRef = React.useRef<GraphSpec | null>(null);
  if (nodes.some((node) => node.type === NODE_TYPE_SIMPLE_BAND)) {
    bandsDrawnForRef.current = drawnSpecRef.current;
  } else if (bandsDrawnForRef.current !== drawnSpecRef.current) {
    // Another graph is drawn: this one starts over, should it come back.
    bandsDrawnForRef.current = null;
  }
  const offersStageBands =
    styleCapabilities.stageBandToggle &&
    drawnSpecRef.current !== null &&
    bandsDrawnForRef.current === drawnSpecRef.current;
  const [edges, setEdges, onEdgesChange] = useEdgesState<AppEdge>([]);
  const reactFlowRef = React.useRef<AppRFInstance | null>(null);
  const initialDataRef = React.useRef<{
    nodes: GraphNode[];
    edges: GraphEdge[];
    _analysis: DataflowAnalysis | null;
    _graphspec: GraphSpec | null;
    /** The style these nodes were projected for. */
    _graphStyle: GraphStyleId;
    /** What the style draws for each spec node it does not draw. */
    _standIns?: ReadonlyMap<string, string>;
    /** Where each value goes among the drawn nodes, for a style that draws values as arrows. */
    _valueFlows?: ReadonlyMap<string, SimpleValueFlow>;
    /** Every run each drawn node stands for, for a style that draws several runs as one node. */
    _runs?: ReadonlyMap<string, readonly string[]>;
    /** The runs of the steps each drawn node is drawn with besides its own. */
    _absorbedRuns?: ReadonlyMap<string, readonly string[]>;
  } | null>(null);
  /** Un-folded build output, cached so fold-state changes can re-derive without rebuilding. */
  const rawGraphDataRef = React.useRef<{
    nodes: GraphNode[];
    edges: GraphEdge[];
    analysis: DataflowAnalysis | null;
    graphspec: GraphSpec | null;
    /** Containment map derived once per graphspec (pure in graphspec+analysis). */
    childToCtrl: Record<string, string>;
  } | null>(null);
  const layoutCacheRef = React.useRef<{
    nodes: GraphNode[];
    edges: GraphEdge[];
    controllerPositions?: Record<string, { x: number; y: number; width: number; height: number }>;
    /**
     * The graphspec these layouted nodes belong to. Cache-reuse effects must
     * skip when this is not the graphspec in `initialDataRef` — on a graphspec
     * swap the cache is only refreshed after the async layout resolves, and
     * rebuilding controllers from old nodes against the new spec would render
     * garbage (or throw on the id mismatch).
     */
    graphspec: GraphSpec | null;
    /**
     * The style these layouted nodes were drawn in. The same guard as
     * `graphspec`, for a style switch: until the new style's layout resolves,
     * the cache holds the previous style's nodes, and framing them with the new
     * style's pass would render garbage.
     */
    graphStyle: GraphStyleId;
    /** The direction these nodes were laid out in. */
    direction: GraphDirection;
    /**
     * The projection (`initialDataRef`'s value) these nodes were laid out from:
     * a fold or a rebuild of the same spec in the same style replaces it, and
     * until its layout lands the cache holds the previous drawing's nodes.
     */
    source: unknown;
  } | null>(null);

  // Collapse state: tracks which controllers the user explicitly expanded.
  // Parallel/Batch with >5 children are collapsed by default.
  const [expandedControllers, setExpandedControllers] = React.useState<Set<string>>(new Set());

  const toggleCollapse = React.useCallback((controllerId: string) => {
    setExpandedControllers((prev) => {
      const next = new Set(prev);
      if (next.has(controllerId)) next.delete(controllerId);
      else next.add(controllerId);
      return next;
    });
  }, []);

  // Fold state: tracks which controllers the user has folded into pipe cards.
  // Empty by default. Reset when graphspec changes.
  const [foldedControllers, setFoldedControllers] = React.useState<Set<string>>(new Set());
  // The group the reader just folded or opened, which the view keeps in place
  // (`foldViewport`); null for fold-all, expand-all and the reset to the
  // suggested folds, which re-frame the whole chart.
  const foldAnchorRef = React.useRef<string | null>(null);
  // Set while a fold's rearrangement plays (`FOLD_MOTION_LIFETIME_MS`): 0 when
  // none plays, else 1 or 2, alternating with each fold so a fold landing
  // while the last one still plays restarts the arrows' fade.
  const [foldMotion, setFoldMotion] = React.useState<FoldMotionPhase>(0);
  const foldMotionTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  // The view move the last fold's rebuild asked for, committed with its nodes.
  const [foldViewRequest, setFoldViewRequest] = React.useState<FoldViewRequest | null>(null);
  React.useEffect(
    () => () => {
      if (foldMotionTimerRef.current) clearTimeout(foldMotionTimerRef.current);
    },
    [],
  );
  // The folds the current style added on its own, as opposed to the host's fold
  // mode and the reader's: a style switch swaps these and keeps the others.
  // Once the reader folds or opens a controller, the choice is theirs, and a
  // controller they opened stays open whatever a later style folds by itself.
  const styleDefaultFoldsRef = React.useRef<Set<string>>(new Set());
  // The folds the host's fold mode gave the spec when it was first drawn,
  // which "Back to the suggested folds" returns to: a fold mode the host
  // changes later, without a new spec, was never what the drawing opened with.
  const hostSeedFoldsRef = React.useRef<Set<string>>(new Set());
  const readerOpenedRef = React.useRef<Set<string>>(new Set());
  // The method the folds belong to, as the host gave it, and while a shortened
  // drawing is up, the folds the whole one had: null when it was never drawn.
  const foldsMethodRef = React.useRef<GraphSpec | null>(null);
  const drawnShortRef = React.useRef(false);
  const wholeFoldsRef = React.useRef<ReadonlySet<string> | null>(null);
  const markReaderFolds = React.useCallback((ids: Iterable<string>, folded: boolean) => {
    for (const id of ids) {
      styleDefaultFoldsRef.current.delete(id);
      if (folded) readerOpenedRef.current.delete(id);
      else readerOpenedRef.current.add(id);
    }
  }, []);

  const toggleFold = React.useCallback(
    (controllerId: string, options?: FoldToggleOptions) => {
      // The view keeps this group in place rather than re-framing the chart.
      foldAnchorRef.current = controllerId;
      setFoldedControllers((prev) => {
        const next = new Set(prev);
        const shouldFold = !next.has(controllerId);

        // Solo mode (alt/option click) → only the clicked controller.
        // Default → mirror to cousins (controllers sharing the same pipe_code).
        const raw = rawGraphDataRef.current;
        const targets =
          !options?.soloMode && raw?.graphspec && raw.analysis
            ? findCousinControllers(controllerId, raw.graphspec, raw.analysis.controllerNodeIds)
            : new Set<string>([controllerId]);

        for (const id of targets) {
          if (shouldFold) next.add(id);
          else next.delete(id);
        }
        markReaderFolds(targets, shouldFold);
        return next;
      });
    },
    [markReaderFolds],
  );

  const edgeType = config.edgeType || EDGE_TYPE.DEFAULT;
  const layoutConfig = React.useMemo(
    () => ({ nodesep: config.nodesep, ranksep: config.ranksep }),
    [config.nodesep, config.ranksep],
  );

  const showControllersRef = React.useRef(showControllers);
  showControllersRef.current = showControllers;
  const directionRef = React.useRef(direction);
  directionRef.current = direction;
  const layoutConfigRef = React.useRef(layoutConfig);
  layoutConfigRef.current = layoutConfig;
  const initialZoomRef = React.useRef(config.initialZoom);
  initialZoomRef.current = config.initialZoom;
  const panToTopRef = React.useRef(config.panToTop);
  panToTopRef.current = config.panToTop;
  // A still drawing's viewport is `StillFit`'s alone: the fit-to-view that
  // follows each layout would otherwise undo it a moment later.
  const interactiveRef = React.useRef(interactive);
  interactiveRef.current = interactive;
  // Every fit the viewer makes leaves room for its toolbar, measured when the
  // fit is made; the position is read through a ref, since fits run late.
  const toolbarPositionRef = React.useRef<ToolbarPosition>(
    resolveToolbarPosition(toolbarPositionProp, config.toolbarPosition),
  );
  toolbarPositionRef.current = resolveToolbarPosition(toolbarPositionProp, config.toolbarPosition);
  // The drawing a fit is made over, here the visible nodes, as a `fitView`
  // with no `nodes` fits them, or the nodes named; null before ReactFlow is up.
  const fitBounds = React.useCallback((nodeIds?: string[]): FitFloor["bounds"] | null => {
    const flow = reactFlowRef.current;
    if (!flow) return null;
    return flow.getNodesBounds(nodeIds ?? flow.getNodes().filter((n) => !n.hidden));
  }, []);
  const fitPaddingNow = React.useCallback(
    (base: number = FIT_PADDING, bounds: FitFloor["bounds"] | null = fitBounds()): FitPadding =>
      measuredFitPadding(containerRef.current, toolbarPositionRef.current, base, bounds),
    [fitBounds],
  );
  const expandedRef = React.useRef(expandedControllers);
  expandedRef.current = expandedControllers;
  const toggleCollapseRef = React.useRef(toggleCollapse);
  toggleCollapseRef.current = toggleCollapse;
  const foldedRef = React.useRef(foldedControllers);
  foldedRef.current = foldedControllers;
  const toggleFoldRef = React.useRef(toggleFold);
  toggleFoldRef.current = toggleFold;
  // Fold-effect bookkeeping refs. The graphspec effect writes to
  // `skipNextFoldEffectRef`/`prevFoldSizeRef` before the fold-state effect
  // reads them, so they must exist before either effect runs — declare them
  // alongside the other fold-related refs rather than next to the consumer.
  const isFirstFoldEffect = React.useRef(true);
  const prevFoldSizeRef = React.useRef(0);
  const skipNextFoldEffectRef = React.useRef(false);
  const statusMapRef = React.useRef(statusMap);
  statusMapRef.current = statusMap;
  const validationIssuesRef = React.useRef(validationIssues);
  validationIssuesRef.current = validationIssues;
  const selectedNodeIdRef = React.useRef<string | null>(null);
  selectedNodeIdRef.current = selectedNodeId(detailSelection);
  const selectedArrowRef = React.useRef<{ source: string; target: string } | null>(null);
  selectedArrowRef.current = detailSelection?.kind === "arrow" ? detailSelection : null;

  // An arrow stays open only while the drawing holds it: a style that draws no
  // value arrows, or a fold that took its two ends apart, closes the panel
  // rather than leaving it open on nothing.
  React.useEffect(() => {
    if (detailSelection?.kind !== "arrow") return;
    const { source, target } = detailSelection;
    const drawn = edges.some((e) => e.source === source && e.target === target);
    if (!styleCapabilities.valueArrows || !drawn) setDetailSelection(null);
  }, [detailSelection, edges, styleCapabilities.valueArrows]);

  // Validation dropdown open state — owned here (not in GraphToolbar) so node
  // badges can open the panel too. The toolbar reports toggle/dismiss requests
  // through onValidationOpenChange.
  const [validationOpen, setValidationOpen] = React.useState(false);
  const openValidationPanel = React.useCallback(() => setValidationOpen(true), []);
  // Badges only get a click handler while the panel can actually appear —
  // otherwise they'd render as buttons whose click has no visible effect.
  const toolbarButtonSet = React.useMemo(
    () => new Set<ToolbarButton>(toolbarButtons ?? TOOLBAR_BUTTONS),
    [toolbarButtons],
  );
  const labels = React.useMemo(() => resolveToolbarLabels(toolbarLabels), [toolbarLabels]);
  const validationWidgetAvailable =
    validationState !== undefined &&
    !hideToolbar &&
    interactive &&
    toolbarButtonSet.has(TOOLBAR_BUTTON.VALIDATION);
  const validationWidgetAvailableRef = React.useRef(validationWidgetAvailable);
  validationWidgetAvailableRef.current = validationWidgetAvailable;

  // The step hovered here or in another view of the method (`stepHover`), marked
  // on the nodes that draw it. Each node stands for its step by site path.
  // Read through refs, so the pass below stays stable and a hover redraws only
  // the nodes it marks.
  const nodeSites = React.useMemo(
    () => (stepHover && graphspec ? nodeSitesOf(graphspec) : null),
    [stepHover, graphspec],
  );
  const nodeSitesRef = React.useRef(nodeSites);
  nodeSitesRef.current = nodeSites;
  const markHoveredStep = React.useCallback(
    (nodes: AppNode[]): AppNode[] => {
      const sites = nodeSitesRef.current;
      if (!stepHover || !sites) return nodes;
      const raw = rawGraphDataRef.current;
      const marked = stepHoverNodeIds(
        stepHover.getSite(),
        nodes,
        sites,
        raw?.graphspec ?? null,
        (nodeId) =>
          visibleNodeId(
            nodeId,
            raw?.childToCtrl ?? {},
            foldedRef.current,
            initialDataRef.current?._standIns,
          ),
      );
      return markStepHover(nodes, marked);
    },
    [stepHover],
  );
  React.useEffect(() => {
    if (!stepHover) return;
    const unsubscribe = stepHover.subscribe(() => setNodes(markHoveredStep));
    setNodes(markHoveredStep);
    return () => {
      unsubscribe();
      setNodes((nodes) => markStepHover(nodes, new Set()));
    };
  }, [stepHover, markHoveredStep, setNodes]);
  const reportStepHover = useReportStepHover(stepHover);
  const pointedNodeRef = React.useRef<string | null>(null);
  const onNodeMouseEnter = React.useCallback(
    (_event: React.MouseEvent, node: AppNode) => {
      pointedNodeRef.current = node.id;
      reportStepHover(nodeSitesRef.current?.get(node.id) ?? null);
    },
    [reportStepHover],
  );
  const onNodeMouseLeave = React.useCallback(() => {
    pointedNodeRef.current = null;
    reportStepHover(null);
  }, [reportStepHover]);
  // A node that goes away under the pointer, such as a folded group opened from
  // its own button, gets no leave event, so its hover ends with it.
  React.useEffect(() => {
    const pointed = pointedNodeRef.current;
    if (pointed === null) return;
    if (!interactive || !nodes.some((node) => node.id === pointed)) onNodeMouseLeave();
  }, [nodes, interactive, onNodeMouseLeave]);

  // Final per-render node pass, shared by every setNodes site: hydrate labels,
  // apply execution-status overrides, then stamp validation decorations derived
  // from the CURRENT issues + fold state (folded controllers roll up their
  // hidden descendants' issues). Reads refs only, so the callback is stable.
  const decorateNodes = React.useCallback(
    (nodes: GraphNode[]): AppNode[] => {
      const raw = rawGraphDataRef.current;
      const decorations = buildValidationDecorations(
        validationIssuesRef.current,
        raw?.graphspec ?? null,
        raw?.childToCtrl ?? {},
        foldedRef.current,
        initialDataRef.current?._standIns,
      );
      const decorated = applyValidationDecorations(
        applyStatusOverrides(
          toAppNodes(hydrateLabels(nodes)),
          withMergedStatuses(statusMapRef.current, shortenedRef.current?.merged),
        ),
        decorations,
        validationWidgetAvailableRef.current ? openValidationPanel : undefined,
      );
      // The node open in the detail panel stays selected through a rebuild —
      // a style switch, a re-layout — since a node drawn in every style keeps
      // its spec id. One the new style does not draw stays open, unselected.
      const selectedId = selectedNodeIdRef.current;
      const settled = selectedId
        ? decorated.map((n) => (n.id === selectedId ? { ...n, selected: true } : n))
        : decorated;
      return markHoveredStep(settled);
    },
    [openValidationPanel, markHoveredStep],
  );

  // The arrow open in the detail panel stays selected through a rebuild — a
  // status update, a fold, a re-layout — found again by its two ends, as the
  // panel finds it.
  const decorateEdges = React.useCallback((graphEdges: GraphEdge[]): AppEdge[] => {
    const appEdges = toAppEdges(graphEdges);
    const arrow = selectedArrowRef.current;
    if (!arrow) return appEdges;
    return appEdges.map((e) =>
      e.source === arrow.source && e.target === arrow.target ? { ...e, selected: true } : e,
    );
  }, []);

  // The style's frame pass over a laid-out graph: the one place the viewer
  // wraps nodes in frames, shared by every path that re-renders from a layout.
  // Takes the style the layout was drawn in, never the current one, so a path
  // reusing a cached layout frames it the way it was projected.
  const frameLayout = React.useCallback(
    (
      style: GraphStyleId,
      layout: {
        nodes: GraphNode[];
        edges: GraphEdge[];
        controllerPositions?: Record<string, ControllerRect>;
      },
      graphspec: GraphSpec | null,
      analysis: DataflowAnalysis | null,
    ) =>
      GRAPH_STYLE_PIPELINES[style].frame({
        nodes: cloneCachedNodes(layout.nodes),
        edges: layout.edges,
        graphspec,
        analysis,
        controllerPositions: layout.controllerPositions,
        showControllers: showControllersRef.current,
        expandedControllers: expandedRef.current,
        onToggleCollapse: toggleCollapseRef.current,
        onToggleFold: toggleFoldRef.current,
      }),
    [],
  );

  /** Whether the layout cache holds the nodes `initialDataRef` was projected to. */
  const cacheMatchesData = (): boolean => {
    const cache = layoutCacheRef.current;
    const data = initialDataRef.current;
    return (
      cache !== null &&
      data !== null &&
      cache.source === data &&
      cache.graphspec === data._graphspec &&
      cache.graphStyle === data._graphStyle
    );
  };

  // Panel row click → host source-jump AND graph pan/flash to the target node
  // (when the issue targets one). The flash is a transient class on the
  // ReactFlow node wrapper; it is dropped on the next full node rebuild, which
  // is fine — it only needs to outlive its CSS animation.
  const nodesRef = React.useRef<AppNode[]>([]);
  nodesRef.current = nodes;
  const onValidationIssueClickRef = React.useRef(onValidationIssueClick);
  onValidationIssueClickRef.current = onValidationIssueClick;
  const flashTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
    },
    [],
  );

  const handleValidationIssueClick = React.useCallback(
    (index: number, issue: ValidationIssue) => {
      onValidationIssueClickRef.current?.(index, issue);
      const raw = rawGraphDataRef.current;
      if (!raw?.graphspec || !raw.analysis) return;
      const targetId = resolveIssueTargetNodeId(
        issue,
        raw.graphspec,
        raw.childToCtrl,
        foldedRef.current,
        new Set(nodesRef.current.map((n) => n.id)),
        initialDataRef.current?._standIns,
      );
      if (!targetId) return;
      void reactFlowRef.current?.fitView({
        nodes: [{ id: targetId }],
        duration: 500,
        padding: fitPaddingNow(0.4, fitBounds([targetId])),
      });
      if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
      setNodes((nds) =>
        nds.map((n) => {
          const base = stripFlash(n.className);
          if (n.id === targetId) {
            return {
              ...n,
              className: base ? `${base} node-validation-flash` : "node-validation-flash",
            };
          }
          return base === n.className ? n : { ...n, className: base };
        }),
      );
      flashTimeoutRef.current = setTimeout(() => {
        setNodes((nds) =>
          nds.map((n) => {
            const base = stripFlash(n.className);
            return base === n.className ? n : { ...n, className: base };
          }),
        );
      }, 1800);
    },
    [setNodes],
  );

  // Where a failed layout goes (`routeLayoutFailure`): nowhere when it is stale,
  // to the boundary when the canvas has not drawn its spec yet, and otherwise
  // over the canvas, which keeps the toolbar. The drawing beneath stays the
  // last one that succeeded, dimmed, so the reader sees the view they changed
  // from and can undo the change; the layout cache is dropped, since it may
  // hold another projection than the one that failed, and nothing repaints
  // from it until a layout succeeds again. Reads refs only, so it is stable.
  const reportLayoutFailure = React.useCallback(
    (error: unknown, spec: GraphSpec | null, stale: boolean) => {
      // eslint-disable-next-line no-console
      console.error("[GraphViewer] ELK layout failed:", error);
      const route = routeLayoutFailure({ stale, specDrawn: drawnSpecRef.current === spec });
      if (route === LAYOUT_FAILURE_ROUTE.BOUNDARY) {
        onFailureRef.current(error);
      } else if (route === LAYOUT_FAILURE_ROUTE.CANVAS) {
        layoutCacheRef.current = null;
        setLayoutFailure({ spec, message: describeGraphFailure(error) });
      }
    },
    [],
  );

  // The zoom a fit of a laid-out drawing would reach in the part of the canvas
  // the reader sees, as the viewer's own fit makes it: framed by its style,
  // its stage bands drawn or not, the toolbar's room left. Null when the
  // canvas cannot be measured (not mounted, or drawn out of sight).
  const fitZoomOfLayout = React.useCallback(
    (
      style: GraphStyleId,
      layout: {
        nodes: GraphNode[];
        edges: GraphEdge[];
        controllerPositions?: Record<string, ControllerRect>;
      },
      spec: GraphSpec | null,
      analysis: DataflowAnalysis | null,
    ): number | null => {
      const container = containerRef.current;
      const view = container ? visibleFlowSize(container) : null;
      if (!view) return null;
      const framed = frameLayout(style, layout, spec, analysis);
      const bands = showStageBandsRef.current && !shortenedRef.current;
      const box = drawingBoxOf(framedNodes(toAppNodes(framed.nodes), bands));
      if (!box) return null;
      return fittedZoom(
        box,
        view,
        fitPaddingNow(FIT_PADDING, box),
        FOLD_VIEW_MIN_ZOOM,
        FLOW_MAX_ZOOM,
      );
    },
    [frameLayout, fitPaddingNow],
  );

  // The Automatic direction: the drawing laid out both ways, and the direction
  // whose fit draws its nodes larger (`chooseAutoDirection`), with its layout.
  // `measured` is false when the canvas has no size (drawn out of sight), so
  // left to right was kept for want of a comparison.
  const layoutAutomatically = React.useCallback(
    async (
      nodes: GraphNode[],
      edges: GraphEdge[],
      style: GraphStyleId,
      spec: GraphSpec | null,
      analysis: DataflowAnalysis | null,
    ) => {
      const layoutOptions = GRAPH_STYLES[style].layout ?? layoutConfigRef.current;
      const [leftRight, topDown] = await Promise.all([
        getLayoutedElements(nodes, edges, GRAPH_DIRECTION.LR, layoutOptions, spec, analysis),
        getLayoutedElements(nodes, edges, GRAPH_DIRECTION.TB, layoutOptions, spec, analysis),
      ]);
      const leftRightZoom = fitZoomOfLayout(style, leftRight, spec, analysis);
      const topDownZoom = fitZoomOfLayout(style, topDown, spec, analysis);
      const chosen = chooseAutoDirection(leftRightZoom, topDownZoom);
      // A canvas with a size has decided, even for a drawing with nothing to
      // measure; only a canvas out of sight waits for a size to decide in.
      const container = containerRef.current;
      const view = container ? visibleFlowSize(container) : null;
      return {
        direction: chosen,
        layouted: chosen === GRAPH_DIRECTION.TB ? topDown : leftRight,
        measured: view !== null && view.width > 0 && view.height > 0,
      };
    },
    [fitZoomOfLayout],
  );

  // The view a drawing opens with: fitted, then the host's zoom and its pan to
  // the top, when it set them.
  const fitFirstView = React.useCallback(() => {
    const flow = reactFlowRef.current;
    if (!flow) return;
    void flow.fitView({ padding: fitPaddingNow() });
    if (initialZoomRef.current !== undefined && initialZoomRef.current !== null) {
      void flow.zoomTo(initialZoomRef.current);
    }
    if (panToTopRef.current) {
      const vp = flow.getViewport();
      void flow.setViewport({ x: vp.x, y: 20, zoom: vp.zoom });
    }
  }, [fitPaddingNow]);

  // A relayout of the drawing on screen put in place: cached, framed, drawn in
  // the direction it was laid out in, then fitted to view, or given the view a
  // drawing opens with when it is the first the reader sees (`firstView`).
  const showRelayout = React.useCallback(
    (
      data: NonNullable<typeof initialDataRef.current>,
      relayouted: {
        nodes: GraphNode[];
        edges: GraphEdge[];
        controllerPositions?: Record<string, ControllerRect>;
      },
      laidOutDirection: GraphDirection,
      isStale: () => boolean,
      firstView = false,
    ) => {
      layoutCacheRef.current = {
        nodes: relayouted.nodes,
        edges: relayouted.edges,
        controllerPositions: relayouted.controllerPositions,
        graphspec: data._graphspec,
        graphStyle: data._graphStyle,
        direction: laidOutDirection,
        source: data,
      };
      directionRef.current = laidOutDirection;
      setDirection(laidOutDirection);
      const withControllers = frameLayout(
        data._graphStyle,
        relayouted,
        data._graphspec,
        data._analysis,
      );
      setNodes(decorateNodes(withControllers.nodes));
      setEdges(decorateEdges(withControllers.edges));
      drawnSpecRef.current = data._graphspec;
      setLayoutFailure(null);
      setTimeout(() => {
        if (isStale() || !reactFlowRef.current || !interactiveRef.current) return;
        if (firstView) fitFirstView();
        else void reactFlowRef.current.fitView({ padding: fitPaddingNow() });
      }, 50);
    },
    [frameLayout, decorateNodes, decorateEdges, fitPaddingNow, fitFirstView],
  );

  // Automatic decided again for the drawing on screen, at its folds and in the
  // canvas as it stands: when the reader picks Automatic, when a still drawing
  // becomes the canvas, or when a canvas drawn out of sight first gets a size,
  // the last two only for a method not decided yet. `firstView` gives the
  // drawing the view it opens with, for the first one the reader sees.
  const decideAutoNow = React.useCallback(
    (firstView = false) => {
      const data = initialDataRef.current;
      if (!data) return;
      // A decision that supersedes a spec's first draw gives it its opening view.
      const opening = firstView || drawnSpecRef.current !== data._graphspec;
      const method = graphspecReadRef.current;
      const revision = ++directionRevisionRef.current;
      autoDecidingForRef.current = method;
      // Stale once another spec is drawn, the drawing changed (a fold) while
      // both layouts ran, which this one would undo, or a newer direction was
      // asked for meanwhile, the reader's pick included.
      const isStale = () =>
        initialDataRef.current !== data ||
        directionRevisionRef.current !== revision ||
        isLayoutStale(false, data._graphspec, graphspecRef.current);
      void (async () => {
        try {
          const automatic = await layoutAutomatically(
            data.nodes,
            data.edges,
            data._graphStyle,
            data._graphspec,
            data._analysis,
          );
          if (isStale()) return;
          if (automatic.measured) autoDecidedForRef.current = method;
          showRelayout(data, automatic.layouted, automatic.direction, isStale, opening);
        } catch (err) {
          reportLayoutFailure(err, data._graphspec, isStale());
        } finally {
          if (directionRevisionRef.current === revision) autoDecidingForRef.current = null;
        }
      })();
    },
    [layoutAutomatically, showRelayout, reportLayoutFailure],
  );

  // The direction menu: Top-down or Left-right redraws the graph that way;
  // Automatic decides again, now. The pick holds for this graph only.
  const chooseDirection = React.useCallback(
    (choice: GraphDirectionChoice) => {
      directionChoiceRef.current = choice;
      setDirectionChoice(choice);
      if (choice === GRAPH_DIRECTION_AUTO) {
        decideAutoNow();
        return;
      }
      directionRevisionRef.current += 1;
      autoDecidingForRef.current = null;
      setDirection(choice);
      setDirectionRequest((request) => request + 1);
    },
    [decideAutoNow],
  );

  // Re-layout when direction or layout config changes. Neither cancels on a
  // new spec, so the result is checked against the spec drawn once it settles:
  // a relayout of a spec since replaced writes nothing and reports nothing. A
  // direction the drawing is already laid out in (the one the first draw or
  // Automatic just set) asks for nothing.
  const relaidConfigRef = React.useRef(layoutConfig);
  React.useEffect(() => {
    const configChanged = relaidConfigRef.current !== layoutConfig;
    relaidConfigRef.current = layoutConfig;
    const data = initialDataRef.current;
    if (!data) return;
    if (!configChanged && layoutCacheRef.current?.direction === direction && cacheMatchesData()) {
      return;
    }
    let cancelled = false;
    const revision = directionRevisionRef.current;
    // A pick that supersedes a spec's first draw gives it its opening view.
    const opening = drawnSpecRef.current !== data._graphspec;
    const isStale = () =>
      directionRevisionRef.current !== revision ||
      isLayoutStale(cancelled, data._graphspec, graphspecRef.current);

    void (async () => {
      try {
        const relayouted = await getLayoutedElements(
          data.nodes,
          data.edges,
          direction,
          GRAPH_STYLES[data._graphStyle].layout ?? layoutConfig,
          data._graphspec,
          data._analysis,
        );
        if (isStale()) return;
        showRelayout(data, relayouted, direction, isStale, opening);
      } catch (err) {
        reportLayoutFailure(err, data._graphspec, isStale());
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [direction, layoutConfig, directionRequest]);

  // Rebuild controllers when showControllers or collapse state changes (reuses cached layout)
  React.useEffect(() => {
    const cache = layoutCacheRef.current;
    const data = initialDataRef.current;
    // Mid-swap guard: the cache still holds the previous graphspec's (or
    // style's) layout until the async layout lands; the in-flight build will
    // repaint anyway.
    if (!cache || !data || !cacheMatchesData()) return;
    const withControllers = frameLayout(cache.graphStyle, cache, data._graphspec, data._analysis);
    setNodes(decorateNodes(withControllers.nodes));
    setEdges(decorateEdges(withControllers.edges));
  }, [
    showControllers,
    expandedControllers,
    toggleCollapse,
    toggleFold,
    decorateNodes,
    decorateEdges,
  ]);

  // Build + layout when graphspec/edgeType changes
  React.useEffect(() => {
    if (!graphspec) {
      initialDataRef.current = null;
      rawGraphDataRef.current = null;
      layoutCacheRef.current = null;
      drawnSpecRef.current = null;
      foldsMethodRef.current = null;
      setNodes([]);
      setEdges([]);
      setLayoutFailure(null);
      return;
    }

    let cancelled = false;
    const isStale = () => isLayoutStale(cancelled, graphspec, graphspecRef.current);

    // A style or edge-type switch redraws the same spec, and keeps what the
    // reader opened and folded; only a new spec starts afresh. A new spec's
    // failed first layout goes to the boundary, a switch's failure over the
    // canvas, which keeps the toolbar to switch back with (`reportLayoutFailure`).
    const sameSpec = rawGraphDataRef.current?.graphspec === graphspec;
    // A shortened drawing has a spec of its own, but it is the same method, so
    // what the reader opened and folded outlives it.
    const sameMethod = foldsMethodRef.current === graphspecReadRef.current;
    foldsMethodRef.current = graphspecReadRef.current;

    // Reset expand overrides when graph changes. Update the ref synchronously
    // so any in-flight reads see the cleared state, not the previous graphspec's
    // expand set. Fold state is seeded below after we know the controller IDs.
    // The previous spec's relayout failure goes with it.
    if (!sameMethod) {
      setExpandedControllers(new Set());
      expandedRef.current = new Set();
      // A new graph opens in the host's direction again; the reader's pick
      // held for the previous one.
      directionChoiceRef.current = openingDirectionRef.current;
      setDirectionChoice(openingDirectionRef.current);
      setOpenedDirection(openingDirectionRef.current);
      autoDecidedForRef.current = null;
    }
    if (!sameSpec) setLayoutFailure(null);

    const style = graphStyleRef.current;
    const pipeline = GRAPH_STYLE_PIPELINES[style];
    const { graphData, analysis } = buildGraph(graphspec, edgeType);
    rawGraphDataRef.current = {
      nodes: graphData.nodes,
      edges: graphData.edges,
      analysis,
      graphspec,
      childToCtrl: analysis ? buildChildToControllerMap(graphspec, analysis) : {},
    };

    // Apply the host-supplied initial fold mode now that we know which
    // controllers exist for this graph. When seedSet is empty (the
    // expanded/auto cases) or analysis is null (degenerate spec — no
    // controllers to fold), the input is the unfolded graph as-is.
    // The host's fold mode on a new spec, or the folds already there on a
    // switch less the previous style's own, plus whatever this style folds
    // that the reader has not opened.
    const plan = shortenedRef.current;
    const wholeFolds = drawnShortRef.current ? wholeFoldsRef.current : foldedRef.current;
    wholeFoldsRef.current = plan && sameMethod ? wholeFolds : null;
    drawnShortRef.current = plan !== null;
    if (!sameMethod) {
      readerOpenedRef.current = new Set();
      hostSeedFoldsRef.current = analysis
        ? seedFoldedControllers(foldModeRef.current, analysis.controllerNodeIds)
        : new Set();
    }
    let seedSet = new Set<string>();
    if (plan) {
      seedSet = new Set(plan.folds);
    } else {
      const styleDefaults = new Set<string>();
      if (analysis) {
        const kept =
          sameMethod && wholeFolds
            ? [...wholeFolds].filter((id) => !styleDefaultFoldsRef.current.has(id))
            : [...hostSeedFoldsRef.current];
        seedSet = new Set(kept);
        for (const id of pipeline.defaultFolds(graphspec, analysis)) {
          if (seedSet.has(id) || readerOpenedRef.current.has(id)) continue;
          styleDefaults.add(id);
          seedSet.add(id);
        }
      }
      styleDefaultFoldsRef.current = styleDefaults;
    }
    setFoldedControllers(seedSet);
    foldedRef.current = seedSet;
    // The state update above schedules a re-render that would fire the
    // fold-state effect, which would redundantly rebuild + re-layout the
    // graph we are about to lay out with the same seed below. Tell that
    // effect to skip the next run when we already covered it here.
    skipNextFoldEffectRef.current = seedSet.size > 0;
    prevFoldSizeRef.current = seedSet.size;

    // Mirror the mount-time guarantee: a folded graph must have showControllers
    // on, otherwise the toolbar's expand-all button is hidden and the user has
    // no global path to unfold. Needed at graphspec-swap time too — the
    // useState initializer above only runs on the first render.
    // Only a style whose folds are undone from controller frames needs them.
    if (
      seedSet.size > 0 &&
      GRAPH_STYLES[style].capabilities.controllerFrameToggle &&
      !showControllersRef.current
    ) {
      setShowControllers(true);
      showControllersRef.current = true;
    }

    const folded =
      seedSet.size > 0 && analysis
        ? applyFolds(
            { nodes: graphData.nodes, edges: graphData.edges },
            analysis,
            graphspec,
            seedSet,
            toggleFoldRef.current,
          )
        : { nodes: graphData.nodes, edges: graphData.edges, analysis };
    const projected = pipeline.project({
      graphspec,
      nodes: folded.nodes,
      edges: folded.edges,
      analysis: folded.analysis,
      rawAnalysis: analysis,
    });

    const builtData: NonNullable<typeof initialDataRef.current> = {
      nodes: projected.nodes,
      edges: projected.edges,
      _analysis: projected.analysis,
      _graphspec: graphspec,
      _graphStyle: style,
      ...(projected.standIns ? { _standIns: projected.standIns } : {}),
      ...(projected.valueFlows ? { _valueFlows: projected.valueFlows } : {}),
      ...(projected.runs ? { _runs: projected.runs } : {}),
      ...(projected.absorbedRuns ? { _absorbedRuns: projected.absorbedRuns } : {}),
    };
    initialDataRef.current = builtData;

    // The direction: the one picked, else what Automatic decided for this
    // method, else, on the method's first interactive draw, Automatic decides
    // now, laying it out both ways. A still drawing does not decide.
    const method = graphspecReadRef.current;
    const choice = directionChoiceRef.current;
    const decidesAuto =
      choice === GRAPH_DIRECTION_AUTO &&
      interactiveRef.current &&
      autoDecidedForRef.current !== method;
    // A direction asked for while this build runs (the reader's pick, or the
    // Automatic decision of a still drawing that became the canvas) draws
    // instead of it: its own relayout lays out this same drawing.
    const revision = decidesAuto ? ++directionRevisionRef.current : directionRevisionRef.current;
    if (decidesAuto) autoDecidingForRef.current = method;
    const plannedDirection: GraphDirection =
      choice !== GRAPH_DIRECTION_AUTO
        ? choice
        : autoDecidedForRef.current === method
          ? directionRef.current
          : provisionalDirection(choice);

    void (async () => {
      try {
        let currentDirection = plannedDirection;
        const currentLayoutConfig = GRAPH_STYLES[style].layout ?? layoutConfigRef.current;
        const needsLayout = projected.nodes.some(
          (n) => !n.position || (n.position.x === 0 && n.position.y === 0),
        );
        let automatic: Awaited<ReturnType<typeof layoutAutomatically>> | null = null;
        if (needsLayout && decidesAuto) {
          automatic = await layoutAutomatically(
            projected.nodes,
            projected.edges,
            style,
            graphspec,
            projected.analysis,
          );
          currentDirection = automatic.direction;
        }
        const layouted = automatic
          ? automatic.layouted
          : needsLayout
            ? await getLayoutedElements(
                projected.nodes,
                projected.edges,
                currentDirection,
                currentLayoutConfig,
                graphspec,
                projected.analysis,
              )
            : {
                nodes: projected.nodes,
                edges: projected.edges,
                controllerPositions: {} as Record<
                  string,
                  { x: number; y: number; width: number; height: number }
                >,
              };
        if (decidesAuto && directionRevisionRef.current === revision) {
          autoDecidingForRef.current = null;
        }
        if (isStale() || directionRevisionRef.current !== revision) return;
        layoutCacheRef.current = {
          nodes: layouted.nodes,
          edges: layouted.edges,
          controllerPositions: layouted.controllerPositions,
          graphspec,
          graphStyle: style,
          direction: currentDirection,
          source: builtData,
        };
        // Decided only once the drawing is put in place: a run cancelled by a
        // style switch leaves the decision to the run that replaces it.
        if (automatic?.measured) autoDecidedForRef.current = method;
        // Set before the direction state, so the relayout its change starts
        // finds the drawing already laid out that way and asks for nothing.
        directionRef.current = currentDirection;
        setDirection(currentDirection);
        const withControllers = frameLayout(style, layouted, graphspec, projected.analysis);

        setNodes(decorateNodes(withControllers.nodes));
        setEdges(decorateEdges(withControllers.edges));
        drawnSpecRef.current = graphspec;
        setLayoutFailure(null);

        // Fit view after render, then apply zoom/pan overrides
        setTimeout(() => {
          if (!isStale() && reactFlowRef.current && interactiveRef.current) fitFirstView();
        }, 100);
      } catch (err) {
        if (decidesAuto && directionRevisionRef.current === revision) {
          autoDecidingForRef.current = null;
        }
        reportLayoutFailure(err, graphspec, isStale());
      }
    })();

    return () => {
      cancelled = true;
    };
    // A style switch rebuilds like an edge-type change: the same spec, drawn anew.
  }, [graphspec, edgeType, graphStyle]);

  // Re-derive folded data + re-layout when foldedControllers changes (structural change)
  // Skips initial mount AND graphspec-driven resets: the graphspec effect already
  // performs the build+layout against an empty fold set and synchronously clears
  // foldedRef. If both prev and current fold sets are empty, this is a no-op
  // (avoids a redundant ELK layout pass after every graphspec change).
  // skipNextFoldEffectRef covers the non-empty-seed case where the graphspec
  // effect has already laid out the folded graph and we'd otherwise re-layout.
  React.useEffect(() => {
    // The group the reader clicked, taken whether or not this run rebuilds, so
    // a stale anchor never steers a later fold-all or reset.
    const anchorId = foldAnchorRef.current;
    foldAnchorRef.current = null;
    if (isFirstFoldEffect.current) {
      isFirstFoldEffect.current = false;
      prevFoldSizeRef.current = foldedControllers.size;
      return;
    }
    if (skipNextFoldEffectRef.current) {
      skipNextFoldEffectRef.current = false;
      prevFoldSizeRef.current = foldedControllers.size;
      return;
    }
    const prevSize = prevFoldSizeRef.current;
    prevFoldSizeRef.current = foldedControllers.size;
    if (prevSize === 0 && foldedControllers.size === 0) return;
    if (!rawGraphDataRef.current || !rawGraphDataRef.current.analysis) return;
    const raw = rawGraphDataRef.current;
    const currentGraphspec = raw.graphspec;
    const currentAnalysis = raw.analysis;
    if (!currentGraphspec || !currentAnalysis) return;

    // A new spec that is refused, or none, leaves the fold state as it was, so
    // nothing cancels this effect: the result is checked against the spec drawn
    // once it settles, as the direction relayout's is.
    let cancelled = false;
    const isStale = () => isLayoutStale(cancelled, currentGraphspec, graphspecRef.current);

    // The clicked group's box before the rebuild. The viewport is read only
    // when the move is applied, as the new layout's glide starts, so a pan or
    // zoom the reader makes while it is computed is kept.
    const flowBefore = reactFlowRef.current;
    const anchorBefore =
      anchorId && flowBefore ? groupBoxOf(flowBefore.getNodes(), anchorId, raw.childToCtrl) : null;

    const style = graphStyleRef.current;
    const folded = applyFolds(
      { nodes: raw.nodes, edges: raw.edges },
      currentAnalysis,
      currentGraphspec,
      foldedControllers,
      toggleFold,
    );
    const projected = GRAPH_STYLE_PIPELINES[style].project({
      graphspec: currentGraphspec,
      nodes: folded.nodes,
      edges: folded.edges,
      analysis: folded.analysis,
      rawAnalysis: currentAnalysis,
    });
    const foldedData: NonNullable<typeof initialDataRef.current> = {
      nodes: projected.nodes,
      edges: projected.edges,
      _analysis: projected.analysis,
      _graphspec: currentGraphspec,
      _graphStyle: style,
      ...(projected.standIns ? { _standIns: projected.standIns } : {}),
      ...(projected.valueFlows ? { _valueFlows: projected.valueFlows } : {}),
      ...(projected.runs ? { _runs: projected.runs } : {}),
      ...(projected.absorbedRuns ? { _absorbedRuns: projected.absorbedRuns } : {}),
    };
    initialDataRef.current = foldedData;

    // An Automatic decision under way decides again, on the folded drawing:
    // it lays this drawing out itself, so the fold draws nothing of its own.
    if (
      directionChoiceRef.current === GRAPH_DIRECTION_AUTO &&
      autoDecidingForRef.current !== null &&
      autoDecidingForRef.current === graphspecReadRef.current
    ) {
      decideAutoNow();
      return;
    }

    const foldDirection = directionRef.current;
    // A direction asked for while the fold is laid out lays this folded
    // drawing out itself, in its own direction, so the fold draws nothing.
    const foldRevision = directionRevisionRef.current;
    void (async () => {
      try {
        const layouted = await getLayoutedElements(
          projected.nodes,
          projected.edges,
          foldDirection,
          GRAPH_STYLES[style].layout ?? layoutConfigRef.current,
          currentGraphspec,
          projected.analysis,
        );
        if (isStale() || directionRevisionRef.current !== foldRevision) return;
        layoutCacheRef.current = {
          nodes: layouted.nodes,
          edges: layouted.edges,
          controllerPositions: layouted.controllerPositions,
          graphspec: currentGraphspec,
          graphStyle: style,
          direction: foldDirection,
          source: foldedData,
        };
        const withControllers = frameLayout(style, layouted, currentGraphspec, projected.analysis);
        // A fold rearranges rather than redraws: the steps glide to their new
        // places, the new ones fade in, the arrows return once the steps have
        // settled. A reader who asks for less motion gets the jump. The nodes
        // keep the order they are drawn in, or the ones React moves would jump,
        // and glide unclamped (`withoutParentExtent`) until they have arrived.
        const motion = interactiveRef.current && !prefersReducedMotion();
        const nextNodes = decorateNodes(withControllers.nodes);
        if (motion) {
          const { nodes: gliding, released } = withoutParentExtent(nextNodes);
          setFoldMotion((phase) => (phase === 1 ? 2 : 1));
          if (foldMotionTimerRef.current) clearTimeout(foldMotionTimerRef.current);
          foldMotionTimerRef.current = setTimeout(() => {
            setFoldMotion(0);
            setNodes((settled) => withParentExtent(settled, released));
          }, FOLD_MOTION_LIFETIME_MS);
          setNodes((previous) => keepDrawnOrder(previous, markEntering(previous, gliding)));
        } else setNodes(nextNodes);
        setEdges(decorateEdges(withControllers.edges));
        drawnSpecRef.current = currentGraphspec;
        setLayoutFailure(null);
        // The view moves with these nodes, on the glide's clock
        // (`foldViewRequest`'s effect).
        setFoldViewRequest({
          graphspec: currentGraphspec,
          anchorBefore,
          anchorAfter: anchorId ? groupBoxOf(nextNodes, anchorId, raw.childToCtrl) : null,
          drawing: drawingBoxOf(framedNodes(nextNodes, showStageBandsRef.current)),
          motion,
        });
      } catch (err) {
        reportLayoutFailure(err, currentGraphspec, isStale());
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [foldedControllers, toggleFold]);

  // A fold's view move, issued from the commit that draws its nodes, on the
  // clock and the curve of their glide: the clicked group then holds still on
  // screen all along. ReactFlow takes its `nodes` prop into its store in an
  // effect of its own, which runs before this one, a child's, and writes the
  // nodes' new places, and the browser starts their CSS transitions a frame or
  // two later. The move is asked for in the next frame, and its curve follows
  // the time a step's transition has played (`glideElapsed`,
  // `foldMotionEaseFollowing`), since d3, which moves the view, would count
  // from the call. One group folded or opened keeps it in place at the same
  // zoom, with the guardrails of `foldViewport`; anything else, and a group no
  // longer drawn, re-frames the chart. The viewport is read then, as it stands,
  // so a pan the reader made while the layout was computed is kept.
  React.useEffect(() => {
    const request = foldViewRequest;
    if (!request) return;
    const frame = requestAnimationFrame(() => {
      const instance = reactFlowRef.current;
      if (!instance || !interactiveRef.current) return;
      if (request.graphspec !== graphspecRef.current) return;
      // A straight move: d3's default path between two views zooms out and
      // back in on the way, which a move that keeps the zoom must not.
      const move = request.motion
        ? {
            duration: FOLD_MOTION_MS,
            ease: foldMotionEaseFollowing(glideElapsed(containerRef.current)),
            interpolate: "linear" as const,
          }
        : { interpolate: "linear" as const };
      const container = containerRef.current;
      const view = container ? visibleFlowSize(container) : null;
      if (request.anchorBefore && request.anchorAfter && view) {
        const next = foldViewport({
          before: request.anchorBefore,
          after: request.anchorAfter,
          viewport: instance.getViewport(),
          view,
          direction: directionRef.current,
        });
        void instance.setViewport(next.viewport, move);
        return;
      }
      const flow = container?.querySelector<HTMLElement>(".react-flow");
      if (request.drawing && flow) {
        // `fitBounds` as ReactFlow computes it, with the toolbar's padding on
        // its side, which `fitBounds`'s options do not take, in the layout
        // pixels `setViewport` works in, whatever scale the host draws at.
        const { width, height } = flowLayout(flow);
        const next = getViewportForBounds(
          request.drawing,
          width,
          height,
          FOLD_VIEW_MIN_ZOOM,
          FLOW_MAX_ZOOM,
          fitPaddingNow(FIT_PADDING, request.drawing),
        );
        void instance.setViewport(next, move);
      } else void instance.fitView({ padding: fitPaddingNow(), ...move });
    });
    return () => cancelAnimationFrame(frame);
  }, [foldViewRequest, fitPaddingNow]);

  // Apply Layer 2 execution state when statusMap changes (reuses cached layout).
  // On mount, statusMap is applied inline by the graphspec build effect above.
  // This effect handles runtime changes only (SSE updates arriving after initial render).
  React.useEffect(() => {
    const cache = layoutCacheRef.current;
    const data = initialDataRef.current;
    // Mid-swap guard — see the layoutCacheRef.graphspec doc comment.
    if (!cache || !data || !cacheMatchesData()) return;
    const withControllers = frameLayout(cache.graphStyle, cache, data._graphspec, data._analysis);
    setNodes(decorateNodes(withControllers.nodes));
    setEdges(decorateEdges(withControllers.edges));
  }, [statusMap, decorateNodes, decorateEdges]);

  // Re-stamp validation decorations when the issues change (reuses cached
  // layout — a verdict flip must never re-run ELK or reset the viewport).
  React.useEffect(() => {
    const cache = layoutCacheRef.current;
    const data = initialDataRef.current;
    // Mid-swap guard: when graphspec and validationIssues change in the same
    // commit (a host delivering a new file plus its known issues at once), the
    // cache still holds the OLD graphspec's nodes until the async layout lands
    // — rebuilding from it against the new spec would render garbage. The
    // in-flight graphspec build stamps the fresh issues itself via
    // decorateNodes, so skipping here loses nothing.
    if (!cache || !data || !cacheMatchesData()) return;
    const withControllers = frameLayout(cache.graphStyle, cache, data._graphspec, data._analysis);
    setNodes(decorateNodes(withControllers.nodes));
    // validationWidgetAvailable: badge clickability must follow widget
    // visibility (validationState / hideToolbar flips re-stamp the handler).
  }, [validationIssues, validationWidgetAvailable, decorateNodes]);

  // Handle node click — opens detail panel + fires external callbacks
  const onNodeClick = React.useCallback(
    (event: React.MouseEvent, node: AppNode) => {
      // A node the style made unselectable (a stage band, a junction) is
      // scenery: ReactFlow still reports a click on it, which must neither
      // select it nor close what is open.
      if (node.selectable === false) return;
      const nodeData = node.data;

      // Fire external callbacks
      onNodeSelect?.(node.id, nodeData, event);
      // A binding card names the path it binds, not a pipe, so there is no pipe to navigate to.
      if ((nodeData.isController || nodeData.isPipe) && nodeData.pipeType !== BINDING_STEP_TYPE) {
        const code = nodeData.pipeCode || nodeData.labelText;
        if (code && onNavigateToPipe) {
          onNavigateToPipe(code, shownRunStatus(nodeData));
        }
      } else if (nodeData.isStuff && onStuffNodeClick && graphspec) {
        const found = findStuffByDigest(graphspec, stuffDigestFromId(node.id));
        if (found) onStuffNodeClick(found.item);
      }

      // Update detail panel (toggle off if same node clicked again). With the
      // panel hidden the selection only keeps the node marked through a
      // rebuild, so there is nothing to toggle off.
      setConceptOverride(null);
      if (!hideDetailPanel && selectedNodeId(detailSelection) === node.id && !conceptOverride) {
        setDetailSelection(null);
      } else if (nodeData.isPipe || nodeData.isController) {
        setDetailSelection({ kind: "pipe", nodeId: node.id, nodeData });
      } else if (nodeData.isStuff && graphspec) {
        const found = findStuffByDigest(graphspec, stuffDigestFromId(node.id));
        setDetailSelection({
          kind: "stuff",
          nodeId: node.id,
          nodeData,
          stuffData: found?.item,
          producerPipeRef: found?.producerPipeRef,
          itemPipeRef: found?.itemPipeRef,
          consumer: found?.consumer,
        });
      }

      setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === node.id })));
      // The node is what is open now, not an arrow a click opened before it.
      setEdges((eds) => (eds.some((e) => e.selected) ? eds.map(deselect) : eds));
    },
    [
      setNodes,
      setEdges,
      onNavigateToPipe,
      onNodeSelect,
      onStuffNodeClick,
      graphspec,
      detailSelection,
      conceptOverride,
      hideDetailPanel,
    ],
  );

  // With the panel hidden, the mark is the node the host was told of. ReactFlow
  // also marks a node that is dragged, or on Enter, without a click the host
  // hears: the mark then stays on the picked node. Escape on that node takes the
  // mark off, and its record with it, or a rebuild would bring it back.
  const handleNodesChange = React.useCallback(
    (changes: NodeChange<AppNode>[]) => {
      const picked = selectedNodeIdRef.current;
      const marks = changes.some((change) => change.type === "select" && change.selected);
      if (hideDetailPanel && marks) {
        onNodesChange(
          changes.map((change) =>
            change.type === "select" ? { ...change, selected: change.id === picked } : change,
          ),
        );
        return;
      }
      onNodesChange(changes);
      const unmarked = changes.some((change) => change.type === "select" && change.id === picked);
      if (hideDetailPanel && unmarked) setDetailSelection(null);
    },
    [onNodesChange, hideDetailPanel],
  );

  // An arrow of a style that draws values as arrows opens the values it
  // carries (toggled off by a second click, as a node is). It is found again by
  // its two ends, which a relayout keeps, rather than by its id, which a new
  // projection may give another arrow.
  const onEdgeClick = React.useCallback(
    (_event: React.MouseEvent, edge: AppEdge) => {
      setConceptOverride(null);
      const open =
        detailSelection?.kind === "arrow" &&
        detailSelection.source === edge.source &&
        detailSelection.target === edge.target;
      setDetailSelection(
        open ? null : { kind: "arrow", edgeId: edge.id, source: edge.source, target: edge.target },
      );
      setNodes((nds) => (nds.some((n) => n.selected) ? nds.map(deselect) : nds));
      setEdges((eds) => eds.map((e) => ({ ...e, selected: !open && e.id === edge.id })));
    },
    [setNodes, setEdges, detailSelection],
  );

  // A link in the panel opens the node it names as a click on it would, then
  // brings it into view at the reader's zoom or wider, never closer.
  const onOpenNodeFromPanel = React.useCallback(
    (nodeId: string, event: React.MouseEvent) => {
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node) return;
      onNodeClick(event, node);
      const flow = reactFlowRef.current;
      if (!flow) return;
      void flow.fitView({
        nodes: [{ id: nodeId }],
        duration: 400,
        padding: fitPaddingNow(0.4, fitBounds([nodeId])),
        maxZoom: flow.getZoom(),
      });
    },
    [onNodeClick, fitPaddingNow, fitBounds],
  );

  const onInit = React.useCallback(
    (reactFlowInstance: AppRFInstance) => {
      reactFlowRef.current = reactFlowInstance;
      if (onReactFlowInit) {
        onReactFlowInit(reactFlowInstance);
      }
    },
    [onReactFlowInit],
  );

  // A switch between the presentations: the canvas opens fitted to view, as
  // after a layout, and the still drawing keeps no detail panel or dropdown open.
  const prevInteractiveRef = React.useRef(interactive);
  React.useEffect(() => {
    if (prevInteractiveRef.current === interactive) return;
    prevInteractiveRef.current = interactive;
    if (!interactive) {
      setDetailSelection(null);
      setConceptOverride(null);
      setValidationOpen(false);
      return;
    }
    // A still drawing is drawn left to right: the canvas it becomes decides
    // Automatic, as a first interactive draw does.
    if (
      directionChoiceRef.current === GRAPH_DIRECTION_AUTO &&
      autoDecidedForRef.current !== graphspecReadRef.current
    ) {
      if (autoDecidingForRef.current !== graphspecReadRef.current) decideAutoNow(true);
      return;
    }
    const timer = setTimeout(() => {
      void reactFlowRef.current?.fitView({ padding: fitPaddingNow() });
    }, 50);
    return () => clearTimeout(timer);
  }, [interactive]);

  // A canvas drawn out of sight (behind another view, in a closed panel) has
  // no size to compare the two directions in, so Automatic kept left to right
  // and decides once the canvas first shows. Never again after that: a resize
  // does not change the direction.
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container || !interactive || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (
        directionChoiceRef.current !== GRAPH_DIRECTION_AUTO ||
        autoDecidedForRef.current === graphspecReadRef.current ||
        autoDecidingForRef.current === graphspecReadRef.current ||
        !initialDataRef.current ||
        initialDataRef.current._graphspec !== drawnSpecRef.current
      ) {
        return;
      }
      const view = visibleFlowSize(container);
      if (view && view.width > 0 && view.height > 0) decideAutoNow(true);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [interactive, decideAutoNow]);

  // Dismiss detail panel on pane click
  // The panel's close button and Escape come here too, so the open arrow's
  // highlight goes with it, as ReactFlow's own pane click takes it off.
  const handlePaneClick = React.useCallback(() => {
    setDetailSelection(null);
    setConceptOverride(null);
    setEdges((eds) => (eds.some((e) => e.selected) ? eds.map(deselect) : eds));
    onPaneClick?.();
  }, [onPaneClick, setEdges]);

  // Navigate from pipe IO concept → concept detail
  const handleConceptClick = React.useCallback(
    (conceptCode: string) => {
      if (!graphspec) return;
      const info = resolveConceptRef(graphspec, conceptCode);
      if (info) setConceptOverride(info);
    },
    [graphspec],
  );

  const detailOpen = !hideDetailPanel && (detailSelection !== null || conceptOverride !== null);
  // An arrow's click opens nothing but the viewer's own panel. With the panel
  // hidden the arrow still takes it, or it would fall through to the background
  // and close the host's panel.
  const arrowsOpen = styleCapabilities.valueArrows && !hideDetailPanel;
  const arrowClick = arrowsOpen ? onEdgeClick : hideDetailPanel ? ignoreClick : undefined;

  // The panel the active style opens, and what its projection says beyond the
  // nodes, read once the drawing of that style is the one in place: until a
  // switch of style is laid out, the projection is still the previous style's.
  const StylePanel = STYLE_DETAIL_PANELS[graphStyle];
  const projectedData = initialDataRef.current;
  const drawing = React.useMemo<StyleDrawing | null>(
    () =>
      projectedData &&
      projectedData._graphStyle === graphStyle &&
      projectedData._valueFlows &&
      projectedData._runs
        ? {
            edges: projectedData.edges,
            valueFlows: projectedData._valueFlows,
            runs: projectedData._runs,
            absorbedRuns: projectedData._absorbedRuns ?? new Map(),
            frameContents: projectedData._analysis?.containmentTree ?? {},
          }
        : null,
    [projectedData, graphStyle],
  );
  const valueOptions = React.useMemo(
    () => ({
      resolveUrl,
      loadText,
      resolveRendition,
      resolveDocumentPdf,
      loadBytes,
      pdfWorker,
      openExternal,
      resolveShareUrl,
      saveFiles,
      downloads,
      readAbsenceReason,
    }),
    [
      resolveUrl,
      loadText,
      resolveRendition,
      resolveDocumentPdf,
      loadBytes,
      pdfWorker,
      openExternal,
      resolveShareUrl,
      saveFiles,
      downloads,
      readAbsenceReason,
    ],
  );

  // Controlled + reactive: resolved on every render (no local state) so a new
  // `toolbarPosition` prop or `config.toolbarPosition` propagates immediately.
  const effectiveToolbarPosition = resolveToolbarPosition(
    toolbarPositionProp,
    config.toolbarPosition,
  );

  // The fit ReactFlow makes when the nodes first appear takes its options from
  // a prop, read before any of the viewer's own fits: the toolbar's room is
  // measured once it is laid out, before the browser paints.
  const [initialFitOptions, setInitialFitOptions] = React.useState<{ padding: FitPadding }>({
    padding: FIT_PADDING,
  });
  React.useLayoutEffect(() => {
    const padding = fitPaddingNow();
    setInitialFitOptions((current) =>
      JSON.stringify(current.padding) === JSON.stringify(padding) ? current : { padding },
    );
    // The drawing's count, so the padding is measured again once there is one.
  }, [
    fitPaddingNow,
    interactive,
    hideToolbar,
    toolbarButtonSet,
    effectiveToolbarPosition,
    nodes.length,
  ]);

  // ─── Fold-all / Expand-all toolbar wiring ────────────────────────────
  // Use the RAW analysis (pre-fold) so we can refold already-folded controllers.
  const rawAnalysis = rawGraphDataRef.current?.analysis;
  const allControllerIds = rawAnalysis?.controllerNodeIds;
  // Fold-all and expand-all, where the style supports them (`foldActions`, which
  // the host's handle calls); a style whose folds are undone from controller
  // frames offers them in the toolbar only while those are shown.
  const foldControlsAvailable =
    styleCapabilities.foldAll && (!styleCapabilities.controllerFrameToggle || showControllers);
  const foldActions = React.useMemo(() => {
    if (!styleCapabilities.foldAll || !allControllerIds || allControllerIds.size === 0) {
      return {
        onFoldAll: undefined as undefined | (() => void),
        onExpandAll: undefined as undefined | (() => void),
        onResetFolds: undefined as undefined | (() => void),
        foldAllDisabled: false,
        expandAllDisabled: false,
        resetFoldsDisabled: false,
      };
    }
    // The suggested folds, the ones a fresh drawing opens with: the host's fold
    // mode, plus what the style folds on its own. The reset returns to them and
    // forgets the reader's choices, so a later style switch treats the style's
    // folds as the style's again. Fold-all, expand-all and the reset re-frame
    // the whole chart, so none of them leaves a fold anchor behind.
    const graphspecNow = rawGraphDataRef.current?.graphspec;
    const hostFolds = new Set(
      [...hostSeedFoldsRef.current].filter((id) => allControllerIds.has(id)),
    );
    const styleFolds = new Set<string>();
    if (graphspecNow && rawAnalysis) {
      for (const id of GRAPH_STYLE_PIPELINES[graphStyle].defaultFolds(graphspecNow, rawAnalysis)) {
        if (!hostFolds.has(id)) styleFolds.add(id);
      }
    }
    const suggestedFolds = new Set([...hostFolds, ...styleFolds]);
    const atSuggested =
      suggestedFolds.size === foldedControllers.size &&
      [...suggestedFolds].every((id) => foldedControllers.has(id));
    return {
      onFoldAll: () => {
        markReaderFolds(allControllerIds, true);
        foldAnchorRef.current = null;
        setFoldedControllers(new Set(allControllerIds));
      },
      onExpandAll: () => {
        markReaderFolds(allControllerIds, false);
        foldAnchorRef.current = null;
        setFoldedControllers(new Set());
      },
      onResetFolds: () => {
        readerOpenedRef.current = new Set();
        styleDefaultFoldsRef.current = new Set(styleFolds);
        foldAnchorRef.current = null;
        setFoldedControllers(new Set(suggestedFolds));
      },
      foldAllDisabled: foldedControllers.size === allControllerIds.size,
      expandAllDisabled: foldedControllers.size === 0,
      resetFoldsDisabled: atSuggested,
    };
  }, [
    styleCapabilities.foldAll,
    allControllerIds,
    rawAnalysis,
    graphStyle,
    foldedControllers,
    markReaderFolds,
  ]);
  const foldAllProps = React.useMemo(
    () =>
      foldControlsAvailable
        ? foldActions
        : {
            ...foldActions,
            onFoldAll: undefined,
            onExpandAll: undefined,
            onResetFolds: undefined,
          },
    [foldControlsAvailable, foldActions],
  );

  const styleMenuOptions = React.useMemo(() => resolveStyleMenu(styleMenu), [styleMenu]);

  // ─── Download as image ───────────────────────────────────────────────
  const [downloading, setDownloading] = React.useState(false);
  const imageFileNameRef = React.useRef(imageFileName);
  imageFileNameRef.current = imageFileName;
  const saveFilesRef = React.useRef(saveFiles);
  saveFilesRef.current = saveFiles;
  const onImageDownloadErrorRef = React.useRef(onImageDownloadError);
  onImageDownloadErrorRef.current = onImageDownloadError;
  const downloadImage = React.useCallback(async () => {
    const container = containerRef.current;
    const flow = reactFlowRef.current;
    if (!container || !flow) return;
    // The picture goes where the host said when it was asked for: a graph the
    // host draws in its place meanwhile neither renames nor reroutes it, and
    // a picture of a graph since replaced is not saved at all.
    // Only a drawing of the spec the host gives now: while a new spec is laid
    // out, the canvas still shows the previous one.
    const drawn = drawnSpecRef.current;
    if (drawn === null || drawn !== graphspecRef.current) return;
    const fileName = graphImageFileName(imageFileNameRef.current);
    const save = saveFilesRef.current;
    setDownloading(true);
    try {
      const picture = await graphImage(container, flow);
      if (drawnSpecRef.current !== drawn || graphspecRef.current !== drawn) return;
      await saveGraphImage(picture, fileName, save);
    } catch (error) {
      const report = onImageDownloadErrorRef.current;
      if (report) report(error);
      // eslint-disable-next-line no-console
      else console.error("[GraphViewer] Download as image failed:", error);
    } finally {
      setDownloading(false);
    }
  }, []);

  // ─── Full screen ─────────────────────────────────────────────────────
  // The same drawing, its folds, zoom and selection kept, over the whole
  // screen: through the browser's Fullscreen API on the viewer's container,
  // or, where that is missing (an iPhone), as a fixed overlay over the page.
  // Escape leaves either, once no layer above wants the key; the toolbar's
  // button turns into its close button, which takes the focus as the full
  // screen opens.
  const [fullScreen, setFullScreen] = React.useState<"native" | "overlay" | null>(null);
  const fullScreenButtonRef = React.useRef<HTMLButtonElement>(null);
  const changeFullScreen = React.useCallback((open: boolean) => {
    const container = containerRef.current;
    if (!container) return;
    if (open) {
      if (document.fullscreenEnabled && typeof container.requestFullscreen === "function") {
        // The `fullscreenchange` listener below records it once the browser grants it.
        container.requestFullscreen(FULL_SCREEN_OPTIONS).catch(() => setFullScreen("overlay"));
      } else {
        setFullScreen("overlay");
      }
      return;
    }
    // Leaving the browser's own full screen is recorded by `fullscreenchange`,
    // once the canvas has its size back, so the fit that follows reads it.
    // A video of the host's full screen over the viewer is the topmost, so it
    // is the one that leaves.
    if (container.contains(document.fullscreenElement)) {
      document.exitFullscreen().catch(() => setFullScreen(null));
      return;
    }
    setFullScreen(null);
  }, []);
  React.useEffect(() => {
    const container = containerRef.current;
    const onChange = () => {
      const element = document.fullscreenElement;
      setFullScreen((current) => {
        if (container && element === container) return "native";
        // A video in the host's layer went full screen over the viewer, which
        // is still full screen beneath it.
        if (current === "native" && !container?.contains(element)) return null;
        return current;
      });
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (container && document.fullscreenElement === container) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);
  // The overlay is put in the browser's top layer, where a host's transform,
  // clipping or stacking cannot reach it, through the Popover API where the
  // browser has it; elsewhere it stays a fixed overlay. The container is the
  // same element either way, so the drawing keeps its state.
  React.useEffect(() => {
    const container = containerRef.current;
    if (fullScreen !== "overlay" || !container || typeof container.showPopover !== "function") {
      return;
    }
    container.setAttribute("popover", "manual");
    try {
      container.showPopover();
    } catch {
      container.removeAttribute("popover");
      return;
    }
    return () => {
      if (container.matches(":popover-open")) container.hidePopover();
      container.removeAttribute("popover");
    };
  }, [fullScreen]);
  // The browser's own full screen leaves on Escape before the page hears the
  // key, unless the page asks for it: Firefox and Safari through the request's
  // `FULL_SCREEN_OPTIONS`, Chromium through its Keyboard Lock API. A browser
  // with neither leaves on the first Escape whatever is open above.
  React.useEffect(() => {
    if (fullScreen !== "native") return;
    const { keyboard } = navigator as NavigatorWithKeyboardLock;
    if (typeof keyboard?.lock !== "function") return;
    keyboard.lock(["Escape"]).catch(() => undefined);
    return () => keyboard.unlock();
  }, [fullScreen]);
  // Heard on the window, so every layer above (a menu, the detail panel, a
  // dialog, a layer of the host's) has had the chance to take the key.
  React.useEffect(() => {
    if (fullScreen === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || escapeBelongsAbove(event, containerRef.current)) return;
      // Taken, so a host's dialog holding the viewer does not close with it.
      event.preventDefault();
      changeFullScreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullScreen, changeFullScreen]);
  // A still drawing or an error state has no full screen, and neither has a
  // toolbar whose full-screen button the host took away, which would leave a
  // reader on a touch screen no way out.
  const fullScreenClosable = !hideToolbar && toolbarButtonSet.has(TOOLBAR_BUTTON.FULL_SCREEN);
  React.useEffect(() => {
    if ((!interactive || failed || !fullScreenClosable) && fullScreen !== null) {
      changeFullScreen(false);
    }
  }, [interactive, failed, fullScreenClosable, fullScreen, changeFullScreen]);
  // Opening or leaving it fits the drawing to its new size, once the canvas
  // has taken that size, and opening hands the focus to the close button.
  const prevFullScreenRef = React.useRef(fullScreen);
  React.useEffect(() => {
    const was = prevFullScreenRef.current;
    prevFullScreenRef.current = fullScreen;
    if ((was === null) === (fullScreen === null)) return;
    if (fullScreen !== null) fullScreenButtonRef.current?.focus();
    const container = containerRef.current;
    if (!container) return;
    let fitted = false;
    let frame = 0;
    const fit = () => {
      if (fitted) return;
      fitted = true;
      void reactFlowRef.current?.fitView({ padding: fitPaddingNow() });
    };
    const resized = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    resized.observe(container);
    // A canvas whose size did not change (already as large as the screen) is
    // fitted all the same.
    const fallback = setTimeout(fit, 300);
    return () => {
      resized.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(fallback);
    };
  }, [fullScreen, fitPaddingNow]);
  // The host draws its own layers in the box while the viewer is full screen.
  // Told after the close button took the focus, so a layer of the host's that
  // takes it as it opens keeps it.
  const fullScreenBoxRef = React.useRef<HTMLDivElement>(null);
  const onFullScreenChangeRef = React.useRef(onFullScreenChange);
  onFullScreenChangeRef.current = onFullScreenChange;
  const isFullScreen = fullScreen !== null;
  React.useEffect(() => {
    if (!isFullScreen) return;
    onFullScreenChangeRef.current?.(fullScreenBoxRef.current);
    return () => onFullScreenChangeRef.current?.(null);
  }, [isFullScreen]);

  // ─── The host's handle ───────────────────────────────────────────────
  const foldActionsRef = React.useRef(foldActions);
  foldActionsRef.current = foldActions;
  const styleCapabilitiesRef = React.useRef(styleCapabilities);
  styleCapabilitiesRef.current = styleCapabilities;
  React.useImperativeHandle(
    ref,
    () => ({
      // A still drawing's viewport is `StillFit`'s alone.
      fit: () => {
        if (!interactiveRef.current) return;
        void reactFlowRef.current?.fitView({ padding: fitPaddingNow() });
      },
      // Folded groups are opened again from their frames, so folding in a style
      // that draws frames on request shows them, as a folded first draw does.
      foldAll: () => {
        const actions = foldActionsRef.current;
        if (actions.foldAllDisabled || !actions.onFoldAll) return;
        if (styleCapabilitiesRef.current.controllerFrameToggle && !showControllersRef.current) {
          showControllersRef.current = true;
          setShowControllers(true);
        }
        actions.onFoldAll();
      },
      showAll: () => {
        const actions = foldActionsRef.current;
        if (!actions.expandAllDisabled) actions.onExpandAll?.();
      },
      zoomIn: () => {
        if (interactiveRef.current) void reactFlowRef.current?.zoomIn();
      },
      zoomOut: () => {
        if (interactiveRef.current) void reactFlowRef.current?.zoomOut();
      },
    }),
    [fitPaddingNow],
  );

  // The error state unmounts the flow, so its instance goes with it: nothing
  // may fit or zoom a dead instance before the next one calls `onInit`.
  React.useEffect(() => {
    if (failed) reactFlowRef.current = null;
  }, [failed]);

  // The container stays whether the graph or the error state is drawn in it, so
  // the palette its effect applied themes either.
  return (
    <div
      ref={containerRef}
      className={containerClassName(resolvedTheme, mode, {
        interactive,
        failed,
        relayoutFailed: canvasFailure.overFlow !== null,
        valueArrows: arrowsOpen,
        foldMotion,
        fullScreen,
      })}
      // A still error state takes the height of its message, not a drawing's.
      style={interactive ? FOLD_MOTION_STYLE : failed ? undefined : { height: stillHeight }}
      // A still drawing is inert: the flow's own settings reach only its node
      // wrappers, and a button drawn inside a node (a fold, "N steps inside",
      // a card's expander) would otherwise still take a click or the Tab key
      // and change the picture. An error state is not, since an inert alert
      // would be hidden from a screen reader.
      inert={!interactive && !failed}
    >
      {canvasFailure.inPlace !== null ? (
        <GraphErrorState failure={canvasFailure.inPlace} />
      ) : (
        <>
          <ReactFlow
            nodes={shownNodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={handleNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={interactive ? onNodeClick : undefined}
            onEdgeClick={interactive ? arrowClick : undefined}
            onPaneClick={interactive ? handlePaneClick : undefined}
            onNodeMouseEnter={interactive && stepHover ? onNodeMouseEnter : undefined}
            onNodeMouseLeave={interactive && stepHover ? onNodeMouseLeave : undefined}
            onInit={onInit}
            fitView={interactive}
            fitViewOptions={initialFitOptions}
            // With the panel hidden a click on an arrow must not take the mark
            // off the node the host's panel shows.
            defaultEdgeOptions={
              hideDetailPanel ? { type: edgeType, selectable: false } : { type: edgeType }
            }
            panOnScroll={interactive}
            // A still drawing wider than its container is scaled down to fit it,
            // as far as it takes (`StillFit`).
            minZoom={interactive ? FOLD_VIEW_MIN_ZOOM : 0.01}
            maxZoom={FLOW_MAX_ZOOM}
            proOptions={{ hideAttribution: true }}
            // Disable pan-on-space: the default Space activation key attaches a
            // window-level keydown handler that can swallow spacebar input in
            // text editors embedded alongside the graph (e.g. Monaco).
            panActivationKeyCode={null}
            // Nor may Backspace, heard on the whole document, take the picked
            // node out of the drawing.
            deleteKeyCode={null}
            {...(interactive ? {} : STILL_FLOW_PROPS)}
          >
            {interactive ? (
              <Background
                variant={BackgroundVariant.Dots}
                gap={20}
                size={1}
                color="var(--color-bg-dots)"
              />
            ) : (
              <StillFit onHeight={setStillHeight} />
            )}
            {canvasFailure.overFlow !== null && (
              // Inside the flow, beneath the toolbar: the toolbar stays on top
              // and usable, so the reader can change the view back.
              <GraphRelayoutFailure
                failure={canvasFailure.overFlow}
                toolbarShown={!hideToolbar}
                rightOffset={detailOpen ? panelWidth : 0}
              />
            )}
            {interactive && !hideToolbar && (
              <GraphToolbar
                labels={labels}
                buttons={toolbarButtonSet}
                directionChoice={directionChoice}
                direction={direction}
                openingDirection={openedDirection}
                onDirectionChoiceChange={chooseDirection}
                showControllers={showControllers}
                onShowControllersChange={
                  styleCapabilities.controllerFrameToggle ? setShowControllers : undefined
                }
                showStageBands={showStageBands}
                onShowStageBandsChange={offersStageBands ? setShowStageBands : undefined}
                graphStyle={graphStyle}
                styleMenuOptions={styleMenuOptions}
                onGraphStyleChange={setGraphStyle}
                onZoomIn={() => {
                  void reactFlowRef.current?.zoomIn();
                }}
                onZoomOut={() => {
                  void reactFlowRef.current?.zoomOut();
                }}
                onFitView={() => {
                  void reactFlowRef.current?.fitView({ padding: fitPaddingNow() });
                }}
                onFoldAll={foldAllProps.onFoldAll}
                onExpandAll={foldAllProps.onExpandAll}
                foldAllDisabled={foldAllProps.foldAllDisabled}
                expandAllDisabled={foldAllProps.expandAllDisabled}
                onResetFolds={foldAllProps.onResetFolds}
                resetFoldsDisabled={foldAllProps.resetFoldsDisabled}
                themeMode={showThemeToggle ? mode : undefined}
                onThemeModeChange={showThemeToggle ? setMode : undefined}
                onDownload={() => void downloadImage()}
                downloading={downloading}
                fullScreen={fullScreen !== null}
                onFullScreenChange={changeFullScreen}
                fullScreenButtonRef={fullScreenButtonRef}
                rightOffset={detailOpen ? panelWidth : 0}
                position={effectiveToolbarPosition}
                validationState={validationState}
                validationIssues={validationIssues}
                // Always the wrapped handler: it optionally calls the host's
                // source-jump and, independently, pans/flashes to the issue's target
                // node — a built-in that works without a host handler, so rows stay
                // interactive whether or not the host wired `onValidationIssueClick`.
                onValidationIssueClick={handleValidationIssueClick}
                validationOpen={validationOpen}
                onValidationOpenChange={setValidationOpen}
              />
            )}
          </ReactFlow>
          {interactive && !hideDetailPanel && (
            <DetailPanel
              isOpen={detailOpen}
              onClose={handlePaneClick}
              width={panelWidth}
              isDragging={isPanelDragging}
              onResizeHandleMouseDown={onResizeMouseDown}
            >
              {conceptOverride ? (
                <ConceptDetailPanel concept={conceptOverride} />
              ) : detailSelection ? (
                <StylePanel
                  selection={detailSelection}
                  graphspec={graphspec}
                  artifacts={graph}
                  theme={resolvedTheme}
                  valueOptions={valueOptions}
                  nodes={nodes}
                  drawing={drawing}
                  onConceptClick={handleConceptClick}
                  onOpenNode={onOpenNodeFromPanel}
                />
              ) : null}
              {renderDetailExtra &&
                detailSelection &&
                detailSelection.kind !== "arrow" &&
                !conceptOverride &&
                renderDetailExtra(detailSelection.nodeId, detailSelection.nodeData)}
            </DetailPanel>
          )}
        </>
      )}
      {fullScreen !== null && <div ref={fullScreenBoxRef} className="graph-full-screen-box" />}
    </div>
  );
}
