/**
 * The hovered step (`StepHover`) on the graph's nodes: which drawn nodes it
 * highlights, and the class that marks them. React-free.
 */
import { matchStepSites } from "@graph/stepHover";
import type { GraphSpec } from "@graph/types";
import type { AppNode } from "../rfTypes";

/** The class of a node whose step is hovered, here or in another view (`graph-core.css`). */
export const STEP_HOVER_CLASS = "node-step-hovered";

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
  for (const node of nodes) {
    const at = nodeSites.get(node.id);
    if (at === undefined) continue;
    const ids = idsAt.get(at);
    if (ids) ids.push(node.id);
    else idsAt.set(at, [node.id]);
  }
  // A step the style draws inside another, such as a layout step drawn with the
  // step that wrote the text, is highlighted as that one. A group is not: what
  // stands for it is one of its own steps, and all of them are its drawing.
  const standIn = (hovered: string): string | undefined => {
    const spec = graphspec?.nodes.find(
      (node) => node.kind !== "controller" && nodeSites.get(node.id) === hovered,
    );
    return spec ? nodeSites.get(drawnFor(spec.id)) : undefined;
  };
  for (const at of matchStepSites(site, new Set(idsAt.keys()), standIn)) {
    for (const id of idsAt.get(at) ?? []) marked.add(id);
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
