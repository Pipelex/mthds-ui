import {
  INVOCATION_STATUS,
  type ProgressInvocation,
  type ProgressSnapshot,
} from "./progressSnapshot";
import {
  PATH_SEGMENT_KIND,
  isOrdinalSegment,
  lastPathSegment,
  parentInvocationPath,
  type PathSegment,
} from "./invocationPath";

/** One invocation of a snapshot, at its place in the tree its paths make. */
export interface InvocationTreeNode {
  invocation: ProgressInvocation;
  /** Its index in the snapshot's `invocations`. */
  order: number;
  /** The last segment of its path, `null` for a root path. */
  segment: PathSegment | null;
  /** The path of the node it nests under: its nearest ancestor the snapshot holds, `null` at the top. */
  parentPath: string | null;
  /** Its children, ordered by the number in their segment, then in snapshot order. */
  children: InvocationTreeNode[];
}

/** The order of two siblings: by the number in their segment, numbered ones first, then in snapshot order. */
export function compareSiblings(a: InvocationTreeNode, b: InvocationTreeNode): number {
  const aOrdinal = isOrdinalSegment(a.segment) ? a.segment.ordinal : null;
  const bOrdinal = isOrdinalSegment(b.segment) ? b.segment.ordinal : null;
  if (aOrdinal !== null && bOrdinal !== null && aOrdinal !== bOrdinal) return aOrdinal - bOrdinal;
  if (aOrdinal !== null && bOrdinal === null) return -1;
  if (aOrdinal === null && bOrdinal !== null) return 1;
  return a.order - b.order;
}

/**
 * The snapshot's invocations as a tree, each under its nearest ancestor the
 * snapshot holds. A whole-run snapshot holds every ancestor, so this is its
 * path tree; a snapshot of part of a run starts at its `root_path`, and an
 * invocation whose parent is missing still nests under what is there rather
 * than being lost. Children are ordered by the number in their segment, and
 * outcome groups, which carry none, keep the snapshot's order, the order they
 * started in. A path the snapshot lists twice keeps its first entry. The roots
 * come in snapshot order.
 */
export function buildInvocationTree(snapshot: ProgressSnapshot): InvocationTreeNode[] {
  const byPath = new Map<string, InvocationTreeNode>();
  snapshot.invocations.forEach((invocation, order) => {
    if (byPath.has(invocation.path)) return;
    byPath.set(invocation.path, {
      invocation,
      order,
      segment: lastPathSegment(invocation.path),
      parentPath: null,
      children: [],
    });
  });

  const roots: InvocationTreeNode[] = [];
  for (const node of byPath.values()) {
    let ancestor = parentInvocationPath(node.invocation.path);
    while (ancestor !== null && !byPath.has(ancestor)) ancestor = parentInvocationPath(ancestor);
    const parent = ancestor === null ? undefined : byPath.get(ancestor);
    if (parent) {
      node.parentPath = parent.invocation.path;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  for (const node of byPath.values()) node.children.sort(compareSiblings);
  roots.sort((a, b) => a.order - b.order);
  return roots;
}

/**
 * The way from a node down to the invocation a failed run failed at, both ends
 * included, or `null` when nothing there says so. The contract's search ("The
 * invocation a failed run failed at"): a `failed` invocation does not say that
 * it ended the run, since a method may tolerate a failure and go on.
 *
 * It enters an invocation that is `failed`, or `canceled`, whose end was never
 * reported; one that ended otherwise went on past what failed below it. Below a
 * sequence it enters the last step alone, since a sequence starts a step only
 * once it has gone on past the one before. Below any other controller it takes
 * the first child that leads to a failure.
 *
 * Among the failed branches of a parallel that is the first, which may be one
 * the method tolerated: no event says that a failure was tolerated.
 */
export function failureTrailFrom(node: InvocationTreeNode): InvocationTreeNode[] | null {
  const { status } = node.invocation;
  if (status !== INVOCATION_STATUS.FAILED && status !== INVOCATION_STATUS.CANCELED) return null;
  const last = node.children.at(-1);
  const entered = last?.segment?.kind === PATH_SEGMENT_KIND.STEP ? [last] : node.children;
  for (const child of entered) {
    const trail = failureTrailFrom(child);
    if (trail) return [node, ...trail];
  }
  return status === INVOCATION_STATUS.FAILED ? [node] : null;
}

/** Whether a node is a batch's item: its path ends in `item_<n>`. */
export function isItemNode(node: InvocationTreeNode): boolean {
  return node.segment?.kind === PATH_SEGMENT_KIND.ITEM;
}

/** Whether a node is a batch: by its type, by the counts it carries, or by its items. */
export function isBatchNode(node: InvocationTreeNode): boolean {
  return (
    node.invocation.pipe_type === "PipeBatch" ||
    node.invocation.batch !== undefined ||
    node.children.some(isItemNode)
  );
}

/** Whether a node is a condition's outcome group: its path ends in `outcome_<key>` or `default`. */
export function isOutcomeNode(node: InvocationTreeNode): boolean {
  return (
    node.segment?.kind === PATH_SEGMENT_KIND.OUTCOME ||
    node.segment?.kind === PATH_SEGMENT_KIND.DEFAULT
  );
}

/**
 * How many steps the run's entry sequence has, as its rows count them (`step 2
 * of 4`), or `null` when the snapshot holds no invocation or its first pipe is
 * no sequence. The snapshot lists every invocation before its descendants, so
 * its first is the entry pipe's.
 */
export function entryStepCount(snapshot: ProgressSnapshot): number | null {
  return snapshot.invocations[0]?.step_count ?? null;
}
