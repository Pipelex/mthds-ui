import type { SlotMarkerReader } from "./slotMarkers";
import { slotSuffix } from "./slotMarkers";
import type {
  CardNode,
  GraphSpecMode,
  GraphSpec,
  GraphSpecNodeIoItem,
  PipeBlueprintUnion,
  PipeCardPayload,
} from "./types";
import { isFailingPipeNode } from "./types";
import { audioStepFacts } from "./audioSteps";

/** A node's io items as card pills: each one's name, and its concept with the markers its pipe declares (`Document[]`, `Image??`). */
function ioPills(
  node: CardNode,
  side: "inputs" | "outputs",
  markers: SlotMarkerReader | undefined,
): { name: string; concept: string }[] {
  return node.io[side].map((item: GraphSpecNodeIoItem) => ({
    name: item.name,
    concept: item.concept
      ? item.concept + slotSuffix(item.multiplicity, markers?.ofItem(node, side, item))
      : "",
  }));
}

/**
 * Build a PipeCardPayload from a card node: a pipe-call node, or a binding
 * node, whose card names its `from` path where a pipe card names its pipe code.
 *
 * `validateGraphSpec` guarantees the node's `pipe_code`, `pipe_type`,
 * `description`, `status`, and `io` are present and well-formed, so this
 * function reads them directly with no fallback synthesis.
 *
 * `blueprint` is the node's pipe as the registry holds it (`resolveNodeBlueprint`),
 * the source of what the card says about the step beyond its node: a
 * `PipeDocGen`'s declared format, an audio step's voice, speakers and language.
 * Without one, the card draws the node alone.
 *
 * `markers` reads what the method writes after each concept (`readSlotMarkers`).
 * Without it, a pill says whether its value is a list and nothing more.
 *
 * `spec` is the graph the node comes from, whose steps tell a controller that
 * failed because of one of them from the pipe at fault (`isFailingPipeNode`).
 * Only the card of a folded controller needs it: any other holds no step.
 */
export function buildPipeCardPayload(
  node: CardNode,
  graphMode?: GraphSpecMode,
  blueprint?: PipeBlueprintUnion,
  markers?: SlotMarkerReader,
  spec?: GraphSpec,
): PipeCardPayload {
  const payload: PipeCardPayload = {
    pipeCode: node.pipe_code,
    pipeType: node.pipe_type,
    description: node.description,
    status: node.status,
    inputs: ioPills(node, "inputs", markers),
    outputs: ioPills(node, "outputs", markers),
  };
  if (graphMode !== undefined) payload.graphMode = graphMode;
  if (node.tags !== undefined) payload.tags = node.tags;
  const docGenFormat = blueprint?.type === "PipeDocGen" ? blueprint.doc_gen_format : undefined;
  // The static builder writes an empty format for a bundle that omits the field,
  // and an empty chip would say less than none.
  if (typeof docGenFormat === "string" && docGenFormat.trim() !== "") {
    payload.docGenFormat = docGenFormat.trim();
  }
  const audio = audioStepFacts(blueprint);
  if (audio) payload.audio = audio;
  if (isFailingPipeNode(node, spec)) payload.failingPipe = true;
  return payload;
}

/** One chip of a static card's row of annotations: what it says, and which kind its style goes by. */
export interface StaticCardChip {
  key: "outcome" | "batch";
  text: string;
}

/**
 * The chips a static graph's card shows above its description: the condition's
 * outcome the step stands for, and how many items a batch step runs on. Empty
 * on any other graph, so the card adds no row. The layout sizes the card by the
 * same list (`elkGraphBuilder`), so the two agree.
 */
export function staticCardChips(
  card: Pick<PipeCardPayload, "graphMode" | "tags">,
): StaticCardChip[] {
  if (card.graphMode !== "static") return [];
  const chips: StaticCardChip[] = [];
  if (card.tags?.outcome) chips.push({ key: "outcome", text: `outcome: ${card.tags.outcome}` });
  if (card.tags?.batch_multiplicity) {
    chips.push({ key: "batch", text: card.tags.batch_multiplicity });
  }
  return chips;
}
