/**
 * The hovered step (`StepHover`) on the graph's nodes: which drawn nodes it
 * highlights, and the class that marks them. React-free.
 */
import { DOTTED_BATCH_OVER_SUFFIX } from "@graph/defaultReadings";
import { matchStepSites } from "@graph/stepHover";
import { MERGED_STEPS_PREFIX } from "@graph/styles/flowLength";
import type { GraphSpec } from "@graph/types";
import type { AppNode } from "../rfTypes";

/** The class of a node whose step is hovered, here or in another view (`graph-core.css`). */
export const STEP_HOVER_CLASS = "node-step-hovered";

/**
 * Where a drawn node stands: its site, and for a card several steps were merged
 * into (`maxFlowLength`), which stands at no one site, its own id.
 */
function drawnSiteOf(id: string, nodeSites: ReadonlyMap<string, string>): string | undefined {
  return nodeSites.get(id) ?? (id.startsWith(MERGED_STEPS_PREFIX) ? id : undefined);
}

function isAtOrBeneath(site: string, above: string): boolean {
  return site === above || site.startsWith(`${above}/`);
}

/** The ids of the drawn nodes that stand for a hovered site. */
export function stepHoverNodeIds(
  site: string | null,
  nodes: readonly { id: string }[],
  nodeSites: ReadonlyMap<string, string>,
  graphspec: GraphSpec | null,
  /** The node drawn for a spec node: its folded group, or what the style draws in its place. */
  drawnFor: (nodeId: string) => string,
): ReadonlySet<string> {
  const marked = new Set<string>();
  if (site === null) return marked;
  const idsAt = new Map<string, string[]>();
  // The bindings dotted `batch_over`s make: each comes with the batch it feeds,
  // and never stands for it.
  const bindings: { id: string; at: string }[] = [];
  for (const node of nodes) {
    const at = drawnSiteOf(node.id, nodeSites);
    if (at === undefined) continue;
    if (node.id === `${at}${DOTTED_BATCH_OVER_SUFFIX}`) {
      bindings.push({ id: node.id, at });
      continue;
    }
    const ids = idsAt.get(at);
    if (ids) ids.push(node.id);
    else idsAt.set(at, [node.id]);
  }
  // What is drawn for a step with no node of its own: the step the style draws
  // it inside, as a layout step drawn with the step that wrote the text, or the
  // card it was merged into with its neighbours. A group is drawn as whatever
  // its steps are.
  const standIns = (hovered: string): string[] =>
    (graphspec?.nodes ?? []).flatMap((node) => {
      const at = nodeSites.get(node.id);
      if (at === undefined || !isAtOrBeneath(at, hovered)) return [];
      const drawn = drawnSiteOf(drawnFor(node.id), nodeSites);
      return drawn === undefined ? [] : [drawn];
    });
  const matched = matchStepSites(site, new Set(idsAt.keys()), standIns);
  for (const at of matched) {
    for (const id of idsAt.get(at) ?? []) marked.add(id);
  }
  for (const { id, at } of bindings) {
    const isDrawnWith = matched.some((each) => isAtOrBeneath(each, at));
    if (at === site || (isAtOrBeneath(at, site) && isDrawnWith)) marked.add(id);
  }
  return marked;
}

/** The nodes with the hover class on exactly the marked ones; a node that already stands right is returned as it is. */
export function markStepHover(nodes: AppNode[], marked: ReadonlySet<string>): AppNode[] {
  let changed = false;
  const next = nodes.map((node) => {
    const classes = node.className?.split(/\s+/).filter(Boolean) ?? [];
    const isMarked = classes.includes(STEP_HOVER_CLASS);
    if (isMarked === marked.has(node.id)) return node;
    changed = true;
    const kept = classes.filter((name) => name !== STEP_HOVER_CLASS);
    if (!isMarked) kept.push(STEP_HOVER_CLASS);
    return { ...node, className: kept.length > 0 ? kept.join(" ") : undefined };
  });
  return changed ? next : nodes;
}
