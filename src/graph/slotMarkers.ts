import { parsePipeRef, makePipeRef } from "./pipeRefs";
import { resolveNodeBlueprint } from "./graphAnalysis";
import type {
  GraphSpec,
  GraphSpecNode,
  GraphSpecNodeIoItem,
  PipeBatchBlueprint,
  PipeBlueprintUnion,
  PresenceMarker,
  StuffMultiplicity,
  StuffSpecInfo,
} from "./types";
import { isBindingNode, isPluralMultiplicity, multiplicitySuffix } from "./types";

/**
 * What a method writes after a concept beside its count: the marker of a value
 * that may be absent (`X?`, `X??`) or must be there (`X!`), and that of a list
 * whose items may be missing (`X?[]`).
 *
 * A graph's io items carry none of it, in a run's graph as in a static one. The
 * pipe registry does, in the declaration of each pipe, so the markers a label
 * shows are read there.
 */
export type SlotMarkers = Pick<StuffSpecInfo, "presence" | "optional_items">;

const PRESENCE_SYMBOLS: Readonly<Record<PresenceMarker, string>> = {
  plain: "",
  optional: "?",
  tolerant: "??",
  force: "!",
};

/**
 * What follows a concept, as the method writes it: `?`, `??`, `!`, `[]`,
 * `?[]`, `[3]`, or nothing. A list as a whole is never absent, so its presence
 * is not read, and one with gaps promises no count of items, so it shows none.
 * A presence this version does not know, from a newer runtime, writes nothing.
 */
export function slotSuffix(
  multiplicity: StuffMultiplicity | undefined,
  markers?: SlotMarkers,
): string {
  if (isPluralMultiplicity(multiplicity)) {
    return markers?.optional_items === true ? "?[]" : multiplicitySuffix(multiplicity);
  }
  const presence = markers?.presence ?? "plain";
  return Object.hasOwn(PRESENCE_SYMBOLS, presence) ? PRESENCE_SYMBOLS[presence] : "";
}

/** Reads the markers of one graph's slots and values. */
export interface SlotMarkerReader {
  /** The markers of an io item of a node: what the node's pipe declares for it, else those of its value. */
  ofItem(node: GraphSpecNode, side: "inputs" | "outputs", item: GraphSpecNodeIoItem): SlotMarkers;
  /**
   * The markers of a value, by its digest: what the outermost pipe giving it
   * declares on its output, or, for a value no pipe gives, what the first pipe
   * reading it declares on its input. A pipe whose declaration does not describe
   * the value is passed over for the next. Never `!`, which says how one pipe
   * reads the value and nothing of the value itself.
   */
  ofValue(digest: string | undefined): SlotMarkers;
}

const NO_MARKERS: SlotMarkers = {};

/** The markers of a declaration, when it speaks of the item as the graph holds it. */
function declaredMarkers(
  declared: StuffSpecInfo | undefined,
  item: GraphSpecNodeIoItem,
): SlotMarkers | undefined {
  // The two differ on a step asked for several items (`nb_output`), whose list
  // the pipe's own declaration does not describe, on a condition declared
  // `Anything` whose outcome gives a list, and on the batch a runtime makes for
  // a step's `batch_over`, which nobody declared.
  if (
    !declared ||
    isPluralMultiplicity(declared.multiplicity) !== isPluralMultiplicity(item.multiplicity)
  ) {
    return undefined;
  }
  return { presence: declared.presence, optional_items: declared.optional_items };
}

/**
 * The value a node gives as its own output, which its pipe's declaration
 * describes. A parallel also lists what its branches give, before its own; a
 * node that failed gave nothing of its own, and may still list those.
 */
function ownOutput(node: GraphSpecNode): GraphSpecNodeIoItem | undefined {
  return node.status === "failed" ? undefined : node.io?.outputs?.at(-1);
}

/** Reads the markers of a graph's slots and values off its pipe registry. */
export function readSlotMarkers(spec: GraphSpec): SlotMarkerReader {
  interface Site {
    node: GraphSpecNode;
    item: GraphSpecNodeIoItem;
  }
  // A controller is listed before the pipes it runs, so the first node giving a
  // value is the outermost, whose declaration is what the rest of the method sees.
  const givenBy = new Map<string, Site[]>();
  const readBy = new Map<string, Site[]>();
  const addSite = (sites: Map<string, Site[]>, node: GraphSpecNode, item: GraphSpecNodeIoItem) => {
    if (!item.digest) return;
    const known = sites.get(item.digest);
    if (known) known.push({ node, item });
    else sites.set(item.digest, [{ node, item }]);
  };
  for (const node of spec.nodes) {
    const output = ownOutput(node);
    if (output) addSite(givenBy, node, output);
    // Read as the panels read it: a host may hand one a spec it did not validate.
    for (const item of node.io?.inputs ?? []) addSite(readBy, node, item);
  }

  const declaredInput = (
    blueprint: PipeBlueprintUnion | undefined,
    name: string,
  ): StuffSpecInfo | undefined =>
    blueprint?.inputs && Object.hasOwn(blueprint.inputs, name) ? blueprint.inputs[name] : undefined;

  function ofItem(
    node: GraphSpecNode,
    side: "inputs" | "outputs",
    item: GraphSpecNodeIoItem,
  ): SlotMarkers {
    if (side === "outputs") {
      const own = item === ownOutput(node) ? givenMarkers(node, item) : undefined;
      return own ?? ofValue(item.digest);
    }
    return readMarkers(node, item) ?? ofValue(item.digest);
  }

  /** The markers a node declares on a value it reads, when it declares it. */
  function readMarkers(node: GraphSpecNode, item: GraphSpecNodeIoItem): SlotMarkers | undefined {
    return declaredMarkers(declaredInput(resolveNodeBlueprint(spec, node), item.name), item);
  }

  /** The markers a node puts on the value it gives as its own output, when it says. */
  function givenMarkers(node: GraphSpecNode, item: GraphSpecNodeIoItem): SlotMarkers | undefined {
    if (isBindingNode(node)) {
      // A bare name binds the whole value under another name; a path binds a
      // part of it, read past the gaps.
      const isRename = !node.pipe_code?.includes(".");
      return isRename ? ofValue(node.io.inputs[0]?.digest) : NO_MARKERS;
    }
    const blueprint = resolveNodeBlueprint(spec, node);
    if (!blueprint) return undefined;
    return declaredMarkers(blueprint.output, item) ?? batchMarkers(node, blueprint);
  }

  /**
   * Whether the list given by a batch that declares none may hold failed items,
   * by the standard's rule: the pipe it runs tolerates its failure, gives such
   * lists itself, or skips the items missing from such a list. The validator
   * does not check a registry entry's shape, so one lacking a part it is read
   * for marks nothing, rather than keeping the graph from being drawn.
   */
  function batchMarkers(node: GraphSpecNode, batch: PipeBlueprintUnion): SlotMarkers | undefined {
    if (batch.type !== "PipeBatch") return undefined;
    const branchRef: unknown = batch.branch_pipe_code;
    const ref = typeof branchRef === "string" ? parsePipeRef(branchRef) : null;
    const domain = ref?.domainPath ?? node.domain_code;
    const branch =
      ref && domain ? spec.pipe_registry?.[makePipeRef(domain, ref.pipeCode)] : undefined;
    const output: StuffSpecInfo | null | undefined = branch?.output;
    const params: PipeBatchBlueprint["batch_params"] | null | undefined = batch.batch_params;
    if (!output || !params) return undefined;
    if (isPluralMultiplicity(output.multiplicity)) {
      return { optional_items: output.optional_items };
    }
    if (output.presence === "tolerant") return { optional_items: true };
    const list = node.io.inputs.find((item) => item.name === params.input_list_stuff_name);
    const slot = declaredInput(branch, params.input_item_stuff_name);
    const skipsMissingItems = slot != null && (slot.presence ?? "plain") === "plain";
    return {
      optional_items:
        list !== undefined &&
        skipsMissingItems &&
        ofItem(node, "inputs", list).optional_items === true,
    };
  }

  /** What the first of these nodes to say anything of its item says. */
  function firstOf(
    sites: Site[],
    markersAt: (node: GraphSpecNode, item: GraphSpecNodeIoItem) => SlotMarkers | undefined,
  ): SlotMarkers | undefined {
    for (const { node, item } of sites) {
      const markers = markersAt(node, item);
      if (markers) return markers;
    }
    return undefined;
  }

  function valueMarkers(digest: string): SlotMarkers {
    const given = givenBy.get(digest);
    if (given) return firstOf(given, givenMarkers) ?? NO_MARKERS;
    const read = firstOf(readBy.get(digest) ?? [], readMarkers) ?? NO_MARKERS;
    return read.presence === "force" ? { ...read, presence: "plain" } : read;
  }

  const known = new Map<string, SlotMarkers>();
  function ofValue(digest: string | undefined): SlotMarkers {
    if (!digest) return NO_MARKERS;
    const markers = known.get(digest);
    if (markers) return markers;
    // Set before the walk, so a graph whose values name each other in a circle ends.
    known.set(digest, NO_MARKERS);
    const read = valueMarkers(digest);
    known.set(digest, read);
    return read;
  }

  return { ofItem, ofValue };
}
