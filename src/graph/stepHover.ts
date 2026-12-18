// ─── One hovered step, shared by every view of a method ─────────────────────
// The flowchart and the run timeline draw the same steps, and both name a step
// by its site path (MTHDS, "Site Paths"). A `StepHover` holds the site of the
// step the reader points at: a host hands the same one to both components, each
// sets it as the pointer moves over its own steps, and each highlights the step
// it names. It is a small store rather than a controlled prop, so a pointer
// crossing a graph re-renders the steps concerned and not the host's page.
//
// Pure: no React and no DOM, so a host can drive it, or follow it, from
// anywhere.

import { readingsJoin, siteOfRunPath, siteOfStaticNode } from "./defaultReadings";
import type { GraphSpec } from "./types";
import { isStaticGraphSpec } from "./types";

/** The step the reader points at, shared by the views that draw it. */
export interface StepHover {
  /** The hovered step's site path, or `null` when the pointer is on none. */
  getSite: () => string | null;
  /** Set the hovered step by its site path, `null` for none. Listeners are called only when it changes. */
  setSite: (site: string | null) => void;
  /** Call `listener` whenever the hovered step changes, until the returned function is called. */
  subscribe: (listener: () => void) => () => void;
}

/** A new `StepHover`, with no step hovered. In React, `useStepHover` keeps one for a component's life. */
export function createStepHover(): StepHover {
  let current: string | null = null;
  const listeners = new Set<() => void>();
  return {
    getSite: () => current,
    setSite: (site) => {
      if (site === current) return;
      current = site;
      for (const listener of [...listeners]) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * The site path of each node of a spec that stands for a step: a static
 * graph's node id, the binding a dotted `batch_over` makes standing at its
 * batching step's; a run's node by the invocation path it records, every item
 * of a batch at the one site; and a node recorded without one, by the spec's
 * default readings, when they leave it a single site. Any other node has no
 * entry.
 */
export function nodeSitesOf(spec: GraphSpec): Map<string, string> {
  const sites = new Map<string, string>();
  if (isStaticGraphSpec(spec)) {
    for (const node of spec.nodes) sites.set(node.id, siteOfStaticNode(node.id));
    return sites;
  }
  let join: ReturnType<typeof readingsJoin> | undefined;
  for (const node of spec.nodes) {
    if (typeof node.path === "string" && node.path !== "") {
      sites.set(node.id, siteOfRunPath(node.path));
      continue;
    }
    join ??= readingsJoin(spec);
    const found = join?.sitesOf(node.id) ?? [];
    if (found.length === 1) sites.set(node.id, found[0]);
  }
  return sites;
}

/**
 * The sites a view highlights for a hovered one, among those it draws. A view
 * rarely draws every step: a group is folded, a batch is one line, a sequence
 * is drawn as its steps. So, in this order:
 *
 * - the site itself, when it is drawn;
 * - the drawn sites beneath it, for a group drawn as its steps, each group
 *   among them standing for the steps it holds;
 * - what the view draws in its place (`standIns`), when the view says;
 * - the closest drawn site above it, for a step folded away.
 *
 * The root site stands for the whole method, so it is highlighted only when it
 * is the hovered one and is drawn.
 */
export function matchStepSites(
  site: string,
  drawn: ReadonlySet<string>,
  standIns?: (site: string) => readonly string[],
): string[] {
  if (drawn.has(site)) return [site];
  if (!site.includes("/")) return [];
  const beneath = [...drawn].filter((each) => each.startsWith(`${site}/`));
  if (beneath.length > 0) {
    return beneath.filter((each) => !beneath.some((other) => each.startsWith(`${other}/`)));
  }
  const inPlace = (standIns?.(site) ?? []).filter((each) => drawn.has(each));
  if (inPlace.length > 0) return [...new Set(inPlace)];
  for (
    let above = site.slice(0, site.lastIndexOf("/"));
    above.includes("/");
    above = above.slice(0, above.lastIndexOf("/"))
  ) {
    if (drawn.has(above)) return [above];
  }
  return [];
}
