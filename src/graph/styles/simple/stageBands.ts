// ─── Stage bands: the method's arc, drawn under its steps ────────────────────
// After the layout, the drawn steps are
// read row by row along the flow (a row being the steps whose extents along
// the flow overlap), each row takes the stage most of its steps are in, and
// consecutive rows of one stage make a band, labelled with the stage, drawn
// under everything else. The layout knows nothing of stages, so a row that
// mixes stages is labelled by its majority, a step on the subject's thread
// counting double, and the bands only move forward along the arc: they say
// where the method's arc runs, not where each step sits. A step that sits in a
// band of another stage is named a stray, so its card can say its own stage.
// Pure and React-free.

import type { GraphNode, GraphSpec } from "@graph/types";
import { NODE_TYPE_SIMPLE_BAND } from "@graph/types";
import { buildMethodMeaning } from "./meaning";
import { marksOf } from "./simpleMarks";
import { PIPE_STAGES, type PipeStage } from "./vocabularies";
import type { FlowAxis } from "./flowPath";

/** What a band node carries in `data.band`. */
export interface StageBandMarks {
  stage: PipeStage;
  label: string;
  /** The flow axis: "y" draws rows, "x" draws columns. */
  axis: FlowAxis;
  /** Its position among the bands, so neighbours alternate in tint. */
  index: number;
}

const STAGE_WORDS: Record<PipeStage, string> = {
  intake: "Intake",
  research: "Research",
  analysis: "Analysis",
  judgment: "Judgment",
  drafting: "Drafting",
  delivery: "Delivery",
  review: "Review",
  support: "Support",
};

/** Room kept for a band's label beside the drawing: left of the rows, above the columns. */
export const BAND_LABEL_ROOM = { y: 112, x: 34 };
/** Room a band keeps around the drawing on its other sides. */
const BAND_MARGIN = 28;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function boxOf(node: GraphNode): Box | null {
  const width = Number(node.data._estimatedWidth);
  const height = Number(node.data._estimatedHeight);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  return { x: node.position.x, y: node.position.y, width, height };
}

/**
 * Whether a stage names a band. Support names none, whether a step or a
 * decision states it: the bands only move forward along the arc, so a Support
 * band would relabel every band after it.
 */
function namesBand(stage: PipeStage | null | undefined): stage is PipeStage {
  return !!stage && stage !== "support";
}

/**
 * Whether these stages make bands: at least two different ones that name a
 * band, since one band under the whole drawing says nothing.
 */
function makeBands(stages: Iterable<PipeStage | null | undefined>): boolean {
  return new Set([...stages].filter(namesBand)).size >= 2;
}

/**
 * Whether a method has stage bands to show or hide: its steps' stages, the ones
 * their hints state or the meaning guesses, make bands. Read from the spec, so
 * it holds whichever steps the folds draw; where it is false no drawing of the
 * method has a band.
 */
export function hasStageBands(spec: GraphSpec): boolean {
  return makeBands(Object.values(buildMethodMeaning(spec).steps).map((step) => step.stage.value));
}

/**
 * A drawn step's or decision's stage when it names a band, and how much it
 * counts in its row: one on the subject's thread counts double.
 */
function stageOf(node: GraphNode): { stage: PipeStage; weight: number } | null {
  const marks = marksOf(node.data);
  const drawn = (marks?.kind === "step" && !marks.dot) || marks?.kind === "decision" ? marks : null;
  if (!drawn || !namesBand(drawn.stage)) return null;
  return { stage: drawn.stage, weight: drawn.onThread ? 2 : 1 };
}

/** The bands, and each step whose stage is not its band's, with its own stage's word. */
export interface StageBandResult {
  bands: GraphNode[];
  strays: ReadonlyMap<string, string>;
}

const NO_BANDS: StageBandResult = { bands: [], strays: new Map() };

/**
 * The band nodes for laid-out content nodes, in absolute positions. Returns no
 * band when fewer than two stages are drawn, since one band says nothing.
 * `reversed` says the flow runs toward smaller coordinates along `axis`
 * (bottom to top, right to left), so the arc is read from the far end.
 */
export function stageBands(
  nodes: readonly GraphNode[],
  axis: FlowAxis,
  reversed = false,
): StageBandResult {
  const along = (box: Box) =>
    axis === "y" ? [box.y, box.y + box.height] : [box.x, box.x + box.width];
  const across = (box: Box) =>
    axis === "y" ? [box.x, box.x + box.width] : [box.y, box.y + box.height];

  const items = nodes
    .flatMap((node) => {
      const box = boxOf(node);
      return box ? [{ id: node.id, box, stage: stageOf(node) }] : [];
    })
    .sort((a, b) => along(a.box)[0] - along(b.box)[0]);
  if (items.length === 0) return NO_BANDS;

  // Rows: the nodes whose extents along the flow overlap, in coordinate order.
  const rows: {
    start: number;
    end: number;
    stages: { stage: PipeStage; weight: number }[];
    staged: { id: string; stage: PipeStage }[];
  }[] = [];
  for (const item of items) {
    const [start, end] = along(item.box);
    let row = rows[rows.length - 1];
    if (row && start < row.end) row.end = Math.max(row.end, end);
    else {
      row = { start, end, stages: [], staged: [] };
      rows.push(row);
    }
    if (item.stage) {
      row.stages.push(item.stage);
      row.staged.push({ id: item.id, stage: item.stage.stage });
    }
  }

  // Each row's stage is its weighted majority, ties going to the earlier stage of the arc.
  const rowStage = rows.map((row): PipeStage | null => {
    let best: PipeStage | null = null;
    let bestCount = 0;
    for (const stage of PIPE_STAGES) {
      const count = row.stages
        .filter((candidate) => candidate.stage === stage)
        .reduce((sum, candidate) => sum + candidate.weight, 0);
      if (count > bestCount) [best, bestCount] = [stage, count];
    }
    return best;
  });
  // A row with no stage (the inputs, the outputs) joins the band before it, or
  // the first band; and the bands only move forward along the arc: a row whose
  // stage comes earlier than the band it follows (a branch that analyses after
  // the decision) joins that band, so the bands read as one arc.
  // Read in the order the flow runs, which is the coordinates' own unless reversed.
  const flowOrder = rows.map((_, index) => index);
  if (reversed) flowOrder.reverse();
  const firstStage = flowOrder.map((index) => rowStage[index]).find((stage) => stage !== null);
  if (!firstStage) return NO_BANDS;
  let carried: PipeStage = firstStage;
  const filled: PipeStage[] = new Array<PipeStage>(rows.length);
  for (const index of flowOrder) {
    const stage = rowStage[index];
    if (stage && PIPE_STAGES.indexOf(stage) > PIPE_STAGES.indexOf(carried)) carried = stage;
    filled[index] = carried;
  }
  if (!makeBands(filled)) return NO_BANDS;

  // Bands are built in coordinate order, which their geometry reads; numbered
  // along the flow, so the first band of the arc is band 0 whichever way it runs.
  const bands: { stage: PipeStage; start: number; end: number }[] = [];
  rows.forEach((row, index) => {
    const last = bands[bands.length - 1];
    if (last && last.stage === filled[index]) last.end = Math.max(last.end, row.end);
    else bands.push({ stage: filled[index], start: row.start, end: row.end });
  });
  const strays = new Map<string, string>();
  rows.forEach((row, index) => {
    for (const step of row.staged) {
      if (step.stage !== filled[index]) strays.set(step.id, STAGE_WORDS[step.stage]);
    }
  });

  const crossStart = Math.min(...items.map((item) => across(item.box)[0]));
  const crossEnd = Math.max(...items.map((item) => across(item.box)[1]));
  const bandCrossStart = crossStart - BAND_LABEL_ROOM[axis];
  const bandCrossEnd = crossEnd + BAND_MARGIN;
  const bandNodes = bands.map((band, index): GraphNode => {
    const flowIndex = reversed ? bands.length - 1 - index : index;
    // Neighbouring bands meet halfway across the gap between them.
    const from = index === 0 ? band.start - BAND_MARGIN : (bands[index - 1].end + band.start) / 2;
    const to =
      index === bands.length - 1 ? band.end + BAND_MARGIN : (band.end + bands[index + 1].start) / 2;
    const width = axis === "y" ? bandCrossEnd - bandCrossStart : to - from;
    const height = axis === "y" ? to - from : bandCrossEnd - bandCrossStart;
    return {
      id: `stage-band:${flowIndex}:${band.stage}`,
      type: NODE_TYPE_SIMPLE_BAND,
      position: axis === "y" ? { x: bandCrossStart, y: from } : { x: from, y: bandCrossStart },
      // Scenery: a click or a drag goes through it to the canvas. ReactFlow
      // turns pointer events on for every node once the viewer listens for
      // clicks, so the node's own style turns them off again.
      style: { width: `${width}px`, height: `${height}px`, pointerEvents: "none" },
      data: {
        isPipe: false,
        isStuff: false,
        labelText: STAGE_WORDS[band.stage],
        band: {
          stage: band.stage,
          label: STAGE_WORDS[band.stage],
          axis,
          index: flowIndex,
        } satisfies StageBandMarks,
      },
      zIndex: -1,
      selectable: false,
      draggable: false,
    };
  });
  return { bands: bandNodes, strays };
}
