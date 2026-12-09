import type { GraphDirection, GraphSpec, GraphStyleId } from "@graph/types";
import { EDGE_TYPE } from "@graph/types";
import { buildGraph } from "@graph/graphBuilders";
import { applyFolds } from "@graph/graphFolds";
import { getLayoutedElements } from "@graph/graphLayout";
import { DEFAULT_GRAPH_CONFIG } from "@graph/graphConfig";
import { GRAPH_STYLES } from "../graphStyles";
import { GRAPH_STYLE_PIPELINES } from "../stylePipelines";
import type { StyleProjection } from "../stylePipelines";

/**
 * A spec drawn the way the viewer draws it before layout: built, folded by the
 * style's default folds (plus `extraFolds`, less the `opened` ones a reader
 * unfolded), and projected by the style.
 */
export function projectStyle(
  spec: GraphSpec,
  style: GraphStyleId,
  extraFolds: readonly string[] = [],
  opened: readonly string[] = [],
): StyleProjection {
  const { graphData, analysis } = buildGraph(spec, EDGE_TYPE.DEFAULT);
  const pipeline = GRAPH_STYLE_PIPELINES[style];
  const folds = new Set([
    ...(analysis ? pipeline.defaultFolds(spec, analysis) : []),
    ...extraFolds,
  ]);
  for (const id of opened) folds.delete(id);
  const folded =
    analysis && folds.size > 0
      ? applyFolds(graphData, analysis, spec, folds)
      : { nodes: graphData.nodes, edges: graphData.edges, analysis };
  return pipeline.project({
    graphspec: spec,
    nodes: folded.nodes,
    edges: folded.edges,
    analysis: folded.analysis,
    rawAnalysis: analysis,
  });
}

/** The projection laid out the way the viewer lays it out, with the style's own layout config. */
export async function layoutStyle(
  spec: GraphSpec,
  style: GraphStyleId,
  direction: GraphDirection = "LR",
  opened: readonly string[] = [],
) {
  const projected = projectStyle(spec, style, [], opened);
  const layoutConfig = GRAPH_STYLES[style].layout ?? {
    nodesep: DEFAULT_GRAPH_CONFIG.nodesep,
    ranksep: DEFAULT_GRAPH_CONFIG.ranksep,
  };
  const laid = await getLayoutedElements(
    projected.nodes,
    projected.edges,
    direction,
    layoutConfig,
    spec,
    projected.analysis,
  );
  return { ...laid, analysis: projected.analysis };
}

/** Every controller of a spec: passed as `opened`, it draws the spec with every group unfolded. */
export function everyGroup(spec: GraphSpec): string[] {
  return spec.nodes.filter((node) => node.kind === "controller").map((node) => node.id);
}

/** The five methods the meaning marks were designed on, by name, and the fixture each is. */
export const MEANING_METHOD_DIRS = {
  claim_triage: "pipeline_36",
  candidate_shortlist: "pipeline_37",
  nda_redline: "pipeline_38",
  quarterly_review_deck: "pipeline_39",
  bug_report_triage: "pipeline_40",
} as const satisfies Record<string, string>;

export type MeaningMethodName = keyof typeof MEANING_METHOD_DIRS;
