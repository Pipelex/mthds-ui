import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { GraphDirection, GraphEdge, GraphNode, GraphPoint } from "@graph/types";
import { GRAPH_STYLE, NODE_TYPE_SIMPLE_STEP } from "@graph/types";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { SHARED_RUN_GAP_PX, separateSharedRuns } from "@graph/styles/simple/sharedRuns";
import { GRAPH_STYLE_PIPELINES } from "../stylePipelines";
import { layoutStyle, MEANING_METHOD_DIRS, type MeaningMethodName } from "./styleTestUtils";

// Two arrows that share neither a source nor
// a target never run down the same line, or the drawing shows a flow the
// method does not have.

function edge(id: string, source: string, target: string, points: GraphPoint[]): GraphEdge {
  return { id, source, target, route: { points } } as GraphEdge;
}

function node(id: string, x: number, y: number, width: number, height: number): GraphNode {
  return {
    id,
    type: NODE_TYPE_SIMPLE_STEP,
    position: { x, y },
    data: {
      isPipe: false,
      isStuff: false,
      labelText: id,
      _estimatedWidth: width,
      _estimatedHeight: height,
    },
  } as GraphNode;
}

describe("separateSharedRuns", () => {
  // The NDA's case, top to bottom: a long arrow jogs onto the line of a straight one.
  const straight = edge("straight", "brief", "decide", [
    { x: 227, y: 362 },
    { x: 227, y: 694 },
  ]);
  const long = edge("long", "counterparty", "cover", [
    { x: 75, y: 250 },
    { x: 75, y: 411 },
    { x: 227, y: 411 },
    { x: 227, y: 664 },
    { x: 95, y: 664 },
    { x: 95, y: 893 },
  ]);

  it("moves the long arrow's shared run aside, towards the side it comes from", () => {
    const [kept, moved] = separateSharedRuns([], [straight, long], "y");
    expect(kept.route?.points).toEqual(straight.route?.points);
    expect(moved.route?.points.slice(2, 4)).toEqual([
      { x: 227 - SHARED_RUN_GAP_PX, y: 411 },
      { x: 227 - SHARED_RUN_GAP_PX, y: 664 },
    ]);
  });

  it("moves it the other way when a node stands on that side", () => {
    const blocker = node("blocker", 180, 450, 30, 100);
    const [, moved] = separateSharedRuns([blocker], [straight, long], "y");
    expect(moved.route?.points[2].x).toBe(227 + SHARED_RUN_GAP_PX);
  });

  it("leaves arrows that share a source or a target together", () => {
    const fan = edge("fan", "brief", "elsewhere", long.route?.points ?? []);
    const result = separateSharedRuns([], [straight, fan], "y");
    expect(result[1].route?.points).toEqual(fan.route?.points);
  });

  it("leaves a run that ends at a port on both arrows", () => {
    const other = edge("other", "a", "b", [
      { x: 227, y: 400 },
      { x: 227, y: 600 },
    ]);
    const result = separateSharedRuns([], [straight, other], "y");
    expect(result.map((e) => e.route?.points)).toEqual([
      straight.route?.points,
      other.route?.points,
    ]);
  });
});

const ROOT = join(__dirname, "../../../../data/pipelines");
const METHODS: MeaningMethodName[] = [
  "nda_redline",
  "claim_triage",
  "candidate_shortlist",
  "quarterly_review_deck",
  "bug_report_triage",
];

/** Every pair of unrelated arrows that run down one line for a stretch. */
function sharedRuns(edges: readonly GraphEdge[], axis: "x" | "y"): string[] {
  const runs = edges.flatMap((e, edgeIndex) => {
    const points = e.route?.points ?? [];
    return points.slice(1).flatMap((b, index) => {
      const a = points[index];
      const [ca, cb, la, lb] = axis === "y" ? [a.x, b.x, a.y, b.y] : [a.y, b.y, a.x, b.x];
      if (Math.abs(ca - cb) > 0.5) return [];
      return [{ edgeIndex, across: ca, from: Math.min(la, lb), to: Math.max(la, lb) }];
    });
  });
  const found: string[] = [];
  for (const [i, a] of runs.entries()) {
    for (const b of runs.slice(i + 1)) {
      const ea = edges[a.edgeIndex];
      const eb = edges[b.edgeIndex];
      if (a.edgeIndex === b.edgeIndex || ea.source === eb.source || ea.target === eb.target)
        continue;
      if (Math.abs(a.across - b.across) > 2) continue;
      if (Math.min(a.to, b.to) - Math.max(a.from, b.from) < 6) continue;
      found.push(`${ea.source}→${ea.target} / ${eb.source}→${eb.target}`);
    }
  }
  return found;
}

describe("the meaning methods' arrows", () => {
  for (const name of METHODS) {
    for (const direction of ["TB", "LR"] as GraphDirection[]) {
      it(`${name} ${direction}: no two unrelated arrows share a line`, async () => {
        const spec = buildStaticGraphSpecFromToml(
          readFileSync(join(ROOT, MEANING_METHOD_DIRS[name], "bundle.mthds"), "utf8"),
        ).spec;
        const laid = await layoutStyle(spec, GRAPH_STYLE.SIMPLE, direction);
        const framed = GRAPH_STYLE_PIPELINES[GRAPH_STYLE.SIMPLE].frame({
          nodes: laid.nodes,
          edges: laid.edges,
          graphspec: spec,
          analysis: laid.analysis,
          controllerPositions: laid.controllerPositions,
          showControllers: true,
        });
        expect(sharedRuns(framed.edges, direction === "TB" ? "y" : "x")).toEqual([]);
      });
    }
  }
});
