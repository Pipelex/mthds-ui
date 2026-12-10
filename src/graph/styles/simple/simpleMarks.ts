// ─── The simple style's marks: meaning laid onto the projected graph ────────
// The projection (`simpleStyle.ts`) decides what is drawn; this pass reads the
// meaning model (`meaning.ts`) and says how: each node's marks under
// `data.marks`, its title and the size that follows, the subject's thread on
// the arrows, tones on a decision's arrows, plumbing shrunk to a dot. Pure and
// React-free, like every style pass.

import type { ChoiceOptionWords, GraphEdge, GraphNode, GraphSpec, OutcomeTone } from "@graph/types";
import {
  BINDING_STEP_TYPE,
  isOutcomeTone,
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_STEP,
  NODE_TYPE_SIMPLE_TERMINAL,
  PIPE_BATCH_TYPE,
  PIPE_CONDITION_TYPE,
  isStuffNodeId,
  stuffDigestFromId,
} from "@graph/types";

import type {
  InputRole,
  InputWeight,
  MethodMeaning,
  StepMeaning,
  ValueStanding,
  VerdictMeaning,
} from "./meaning";
import type { FileFormat, PipeFocus, PipeStage, PipeStakes, PipeTask } from "./vocabularies";
import { hasIntentIcon } from "./vocabularies";
import {
  authorSpellings,
  isPlumbing,
  ownEntry,
  spellAsAuthor,
  statedEmphasis,
  withBatchHints,
} from "./meaning";
import type { MetricFact } from "./meaning";
import { humanizeName, sentenceCase } from "@graph/styles/humanize";
import { estimateWrap, textWidthPx } from "@graph/styles/textMetrics";
import { branchLabel } from "@graph/styles/methodWords";
import type { SpokenOutcome } from "@graph/styles/methodWords";
import {
  simpleDecisionSize,
  simpleEdgeLabelSize,
  simpleStepSize,
  simpleTerminalSize,
  simpleTitleFit,
} from "@graph/styles/simpleStyle";

/** What the simple node components draw on a step, beyond the simple payload. */
export interface SimpleStepMarks {
  kind: "step";
  stage: PipeStage | null;
  task: PipeTask | null;
  focus: PipeFocus;
  stakes: PipeStakes | null;
  callsModel: boolean;
  onThread: boolean;
  verdict: VerdictMeaning | null;
  metrics: MetricFact[];
  evidence: string[];
  /** The words at the foot beside the metric and evidence icons, when there are any. */
  metricWords: string | null;
  evidenceWords: string | null;
  /** Whether the metric and evidence marks take a row each, their words being too long for one. */
  footSplit: boolean;
  /** For a folded group: whether a step inside it thinks, so it takes the AI step's look. */
  thinksInside: boolean;
  fileOut: FileFormat | null;
  /** Plumbing, drawn as a small dot on the arrow (`support` steps). */
  dot: boolean;
}

export interface SimpleTerminalMarks {
  kind: "terminal";
  role: InputRole | null;
  weight: InputWeight | null;
  intent: string | null;
  fileFormats: FileFormat[] | null;
  isFile: boolean;
  onThread: boolean;
  standing: ValueStanding | null;
}

export interface SimpleDecisionMarks {
  kind: "decision";
  stage: PipeStage | null;
  onThread: boolean;
  routesOnVerdict: boolean;
  /** Whether the diamond holds the question the condition asks, rather than its title. */
  asks: boolean;
  /** The condition's stakes, flagged on the diamond as on a step's card. */
  stakes: PipeStakes | null;
}

/** What the frame of an opened batch draws in its header, beyond its title. */
export interface SimpleFrameMarks {
  kind: "frame";
  /** The batch's stakes, flagged in the header as on its folded card. */
  stakes: PipeStakes | null;
}

export type SimpleMarks =
  | SimpleStepMarks
  | SimpleTerminalMarks
  | SimpleDecisionMarks
  | SimpleFrameMarks;

/** A node's marks, when the simple style laid them. */
export function marksOf(data: Record<string, unknown>): SimpleMarks | undefined {
  return data.marks as SimpleMarks | undefined;
}

/** The size of a plumbing dot with a label of one line. */
export const DOT_SIZE = { width: 196, height: 30 };

/** A dot's label: its font size and line height (`.simple-dot` in the stylesheet), and its lines. */
const DOT_LABEL_FONT_PX = 10.5;
const DOT_LABEL_LINE_PX = 13;
const DOT_LABEL_MAX_LINES = 2;
/**
 * The width a dot's label wraps at: the dot less its padding (8 pixels a
 * side), its border, its mark (8) and the gap after it (6), room for a run's
 * status mark and its gap, and the slack every wrap keeps.
 */
const DOT_LABEL_WIDTH_PX = DOT_SIZE.width - 2 * 8 - 2 * 1 - (8 + 6) - (18 + 6) - 2;

/**
 * A dot's label for a title followed by the words that tell it from its
 * siblings (`distinguishSiblings`): the title is cut, a word at a time and
 * with an ellipsis, until the whole label fits the dot's two lines, so the
 * words in brackets are never the ones the dot loses.
 */
function dotTitleWithSuffix(title: string, suffix: string): string {
  const fits = (label: string) =>
    !estimateWrap(label, DOT_LABEL_WIDTH_PX, DOT_LABEL_FONT_PX, DOT_LABEL_MAX_LINES).clamped;
  const whole = `${title} (${suffix})`;
  if (fits(whole)) return whole;
  const words = title.split(/\s+/);
  for (let kept = words.length - 1; kept >= 1; kept -= 1) {
    const label = `${words
      .slice(0, kept)
      .join(" ")
      .replace(/[,;:]$/, "")}… (${suffix})`;
    if (fits(label) || kept === 1) return label;
  }
  return whole;
}

/**
 * The size of a plumbing dot for its label: one line, or two when the label
 * needs them, where it is cut with an ellipsis past the second.
 */
export function simpleDotSize(title: string): { width: number; height: number } {
  const wrap = estimateWrap(title, DOT_LABEL_WIDTH_PX, DOT_LABEL_FONT_PX, DOT_LABEL_MAX_LINES);
  return {
    width: DOT_SIZE.width,
    height: DOT_SIZE.height + (Math.max(1, wrap.drawnLines) - 1) * DOT_LABEL_LINE_PX,
  };
}

const THREAD_STROKE = "var(--simple-thread)";

const TONE_STROKE: Record<OutcomeTone, string> = {
  positive: "var(--simple-tone-positive)",
  caution: "var(--simple-tone-caution)",
  negative: "var(--simple-tone-negative)",
  neutral: "var(--simple-tone-neutral)",
};

function stepMarks(step: StepMeaning, everyStepCallsModel: boolean): SimpleStepMarks {
  return {
    kind: "step",
    stage: step.stage.value,
    task: step.task.value,
    focus: step.focus.value,
    stakes: step.stakes.value,
    // The AI mark tells something only where some steps call a model and others do not.
    callsModel: step.callsModel && !everyStepCallsModel,
    onThread: step.onThread,
    // A verdict a condition routes on is drawn by the condition, as its answers.
    verdict: step.verdictRouted ? null : step.verdict,
    metrics: step.metrics,
    evidence: step.evidence,
    metricWords: metricWords(step.metrics),
    evidenceWords: evidenceWords(step.evidence),
    footSplit: false,
    thinksInside: step.isGroup && step.thinksInside,
    fileOut: step.fileOut,
    // Plumbing shrinks to a dot, unless the method asks for emphasis on it.
    dot: isPlumbing(step),
  };
}

/** A metric says its name; several say how many. */
function metricWords(metrics: readonly MetricFact[]): string | null {
  if (metrics.length === 0) return null;
  if (metrics.length > 1) return `${metrics.length} metrics`;
  const [metric] = metrics;
  return metric.scale
    ? `${fieldWords(metric.field)} ${scaleWords(metric.scale)}`
    : fieldWords(metric.field);
}

/** A rating's scale in words: "/10" from 0 or 1, else its range. */
function scaleWords(scale: { min: number; max: number }): string {
  return scale.min === 0 || scale.min === 1 ? `/${scale.max}` : `${scale.min}–${scale.max}`;
}

/** One piece of evidence says what it is; several say "evidence". */
function evidenceWords(evidence: readonly string[]): string | null {
  if (evidence.length === 0) return null;
  return evidence.length === 1 ? fieldWords(evidence[0]) : "evidence";
}

/** A field's name in words, as the foot and its tooltips show it. */
export function fieldWords(field: string): string {
  return field.replaceAll("_", " ");
}

/**
 * The step a batch's branch is drawn as, with the batch's hints laid over it:
 * the branch's step, or for a batch of a batch the innermost step, each
 * enclosing batch overriding, from the inside out, only the keys its own hints
 * state. Null when the branch is a group other than a batch, which is drawn
 * as its own steps.
 */
function batchBranchStep(meaning: MethodMeaning, spec: GraphSpec, id: string): StepMeaning | null {
  const batch = meaning.steps[id];
  const branch = spec.edges.find((edge) => edge.kind === "contains" && edge.source === id)?.target;
  const inner = branch ? meaning.steps[branch] : undefined;
  if (!batch || !branch || !inner) return null;
  const leaf =
    inner.pipeType === PIPE_BATCH_TYPE
      ? batchBranchStep(meaning, spec, branch)
      : inner.isGroup
        ? null
        : inner;
  return leaf ? withBatchHints(leaf, batch) : null;
}

/**
 * The meaning a drawn step box speaks with. A batch drawn as one step, folded
 * or as the single step of its branch marked "for each", is worded by the
 * batch's own `action` or `activity` when the author wrote one, which words
 * the whole batch, and otherwise by the inner step's words; its stage, task,
 * focus and stakes are the batch's where the batch's hints state them and the
 * inner step's elsewhere (`withBatchHints`), and its other marks the inner step's.
 */
function speakingStep(meaning: MethodMeaning, spec: GraphSpec, id: string): StepMeaning | null {
  const step = meaning.steps[id];
  if (!step) return null;
  let speaking = step;
  if (step.pipeType === PIPE_BATCH_TYPE) {
    // A folded batch is drawn as its branch's one step: that step's meaning,
    // with the batch's own words and hints. A batch with no words of its own
    // already carries its branch's title (`buildMethodMeaning`).
    const inner = batchBranchStep(meaning, spec, id);
    if (inner) speaking = { ...inner, nodeId: id, title: step.title };
  }
  // The one step of a batch's branch, a folded inner batch included, stands
  // for that batch: the batch's words and hints lead.
  const parent = spec.edges.find((edge) => edge.kind === "contains" && edge.target === id)?.source;
  const batch = parent ? meaning.steps[parent] : undefined;
  if (batch?.pipeType !== PIPE_BATCH_TYPE) return speaking;
  const hinted = withBatchHints(speaking, batch);
  return batch.title.source === "action" || batch.title.source === "activity"
    ? { ...hinted, title: batch.title }
    : hinted;
}

/**
 * Lay the meaning onto a projection. Mutates nothing it receives: returns new
 * nodes and edges.
 */
export function applySimpleMarks(args: {
  graphspec: GraphSpec;
  meaning: MethodMeaning;
  nodes: GraphNode[];
  edges: GraphEdge[];
}): { nodes: GraphNode[]; edges: GraphEdge[]; absorbed: ReadonlyMap<string, string> } {
  const { graphspec, meaning } = args;
  const spellings = authorSpellings(graphspec);
  const spell = (text: string) => spellAsAuthor(text, spellings);
  const inputByDigest = new Map(meaning.inputs.map((input) => [input.digest, input]));
  const onThreadById = new Map<string, boolean>();
  // Read off every working step of the method, not the drawn ones, so folding
  // a group never makes the sparkles come and go.
  // A plumbing step is left out by the rule that draws it as a dot (`isPlumbing`),
  // so a support step kept as a card for its emphasis or its file counts, and
  // so does one kept as a card wherever it is drawn: the one step of a batch's
  // branch, which repeats, and one that failed. Neither depends on the folds.
  const specById = new Map(graphspec.nodes.map((node) => [node.id, node]));
  const batchBranches = new Set(
    graphspec.edges
      .filter(
        (edge) =>
          edge.kind === "contains" && meaning.steps[edge.source]?.pipeType === PIPE_BATCH_TYPE,
      )
      .map((edge) => edge.target),
  );
  const alwaysACard = (step: StepMeaning) =>
    batchBranches.has(step.nodeId) || specById.get(step.nodeId)?.status === "failed";
  const workingSteps = Object.values(meaning.steps).filter(
    (step) =>
      !step.isGroup &&
      step.pipeType !== PIPE_CONDITION_TYPE &&
      (!isPlumbing(step) || alwaysACard(step)),
  );
  const everyStepCallsModel =
    workingSteps.length > 1 && workingSteps.every((step) => step.callsModel);

  // A binding step is named after its field, and a step with no words of its
  // own after its code, both by the projection; the meaning model has nothing better.
  const stepTitleOf = (step: StepMeaning, projected: string): string =>
    spell(
      step.pipeType === BINDING_STEP_TYPE || step.title.source === "code"
        ? projected
        : step.title.text,
    );
  const siblingTitles = distinguishSiblings(args, meaning, (node) => {
    const simple = node.data.simple;
    if (node.type !== NODE_TYPE_SIMPLE_STEP || simple?.kind !== "step") return null;
    const step = speakingStep(meaning, graphspec, node.id);
    return step ? stepTitleOf(step, simple.title) : null;
  });

  // A layout step that only lays out what the step before it wrote is drawn
  // as part of that step, which shows the file (`laidOutBy` in the meaning
  // model), and which keeps what the layout step states (`statedEmphasis`).
  const drawnIds = new Set(args.nodes.map((node) => node.id));
  const absorbed = new Map<string, string>();
  const absorbedInto = new Map<string, StepMeaning[]>();
  for (const node of args.nodes) {
    const writer = node.type === NODE_TYPE_SIMPLE_STEP ? meaning.steps[node.id]?.laysOut : null;
    // Only when every arrow into the layout step comes from its writer, and
    // not when the pair is a group's whole content: that group, folded, is the
    // merged step, and opened, it shows the two.
    const fed = args.edges.filter((edge) => edge.target === node.id);
    const inPairGroup = meaning.steps[node.id]?.pairGroup != null;
    if (
      writer &&
      !inPairGroup &&
      drawnIds.has(writer) &&
      fed.every((edge) => edge.source === writer)
    ) {
      absorbed.set(node.id, writer);
      absorbedInto.set(writer, [...(absorbedInto.get(writer) ?? []), meaning.steps[node.id]]);
    }
  }

  const nodes = args.nodes.map((node): GraphNode => {
    const data = { ...node.data };
    const simple = data.simple;
    if (node.type === NODE_TYPE_SIMPLE_STEP && simple?.kind === "step") {
      const speaking = speakingStep(meaning, graphspec, node.id);
      if (!speaking) return node;
      const merged = absorbedInto.get(node.id);
      const step = merged ? { ...speaking, ...statedEmphasis(speaking, merged) } : speaking;
      // A dot is plumbing only: a step that failed, repeats or holds steps keeps its card,
      // since the card is what carries the status, the "for each" and the open button.
      const plumbing =
        simple.status !== "failed" &&
        simple.forEach === undefined &&
        simple.innerStepCount === undefined;
      const stepped = stepMarks(step, everyStepCallsModel);
      const marks = { ...stepped, dot: stepped.dot && plumbing };
      const sibling = siblingTitles.get(node.id);
      const title = !sibling
        ? stepTitleOf(step, simple.title)
        : marks.dot
          ? dotTitleWithSuffix(sibling.title, sibling.words)
          : `${sibling.title} (${sibling.words})`;
      data.marks = marks;
      data.labelText = title;
      data.simple = { ...simple, title, titleFit: simpleTitleFit(title).fit };
      if (!marks.dot) {
        const size = stepLayoutSize(
          title,
          marks,
          simple.forEach !== undefined,
          simple.innerStepCount,
        );
        marks.footSplit = size.footSplit;
        data.layoutSize = { width: size.width, height: size.height };
      } else data.layoutSize = simpleDotSize(title);
      onThreadById.set(node.id, marks.onThread);
      return { ...node, data };
    }
    if (node.type === NODE_TYPE_SIMPLE_DECISION) {
      const step = meaning.steps[node.id];
      if (!step) return node;
      data.marks = {
        kind: "decision",
        stage: step.stage.value,
        onThread: step.onThread,
        routesOnVerdict: step.routesOnVerdict !== null,
        asks: step.question !== null,
        stakes: step.stakes.value,
      } satisfies SimpleDecisionMarks;
      if (simple?.kind === "decision") {
        // The diamond asks the condition's question; its title, which names
        // what the branches do as a whole, stays in the detail panel.
        const text = spell(step.question ?? step.title.text);
        data.simple = { ...simple, title: text };
        data.labelText = text;
        data.layoutSize = simpleDecisionSize(text);
      }
      onThreadById.set(node.id, step.onThread);
      return { ...node, data };
    }
    if (node.type === NODE_TYPE_SIMPLE_TERMINAL && isStuffNodeId(node.id)) {
      const digest = stuffDigestFromId(node.id);
      const value = meaning.values[digest];
      const input = inputByDigest.get(digest);
      const marks: SimpleTerminalMarks = {
        kind: "terminal",
        role: input?.role.value ?? null,
        weight: input?.weight ?? null,
        intent: value?.intent ?? input?.intent ?? null,
        fileFormats: value?.fileFormats ?? input?.fileFormats ?? null,
        isFile: value?.isFile ?? false,
        onThread: meaning.thread.has(digest),
        standing: value?.standing.value ?? null,
      };
      data.marks = marks;
      if (simple && (simple.kind === "input" || simple.kind === "output")) {
        const title = spell(simple.title);
        data.simple = { ...simple, title };
        data.labelText = title;
        data.layoutSize = terminalLayoutSize(title, simple.subtitle !== undefined, marks);
      }
      onThreadById.set(node.id, marks.onThread);
      return { ...node, data };
    }
    if (simple?.kind === "frame") {
      const title = spell(simple.title);
      data.simple = { ...simple, title };
      data.labelText = title;
      data.marks = {
        kind: "frame",
        stakes: meaning.steps[node.id]?.stakes.value ?? null,
      } satisfies SimpleFrameMarks;
      return { ...node, data };
    }
    return node;
  });

  const decisionIds = new Set(
    nodes.filter((node) => node.type === NODE_TYPE_SIMPLE_DECISION).map((node) => node.id),
  );
  // A decision's arrow answers its question, labelled with the verdict's
  // option, once per branch: a branch with several first steps gets one label,
  // on its first arrow. A branch is known by the outcomes it is taken on, never
  // by its label, which two branches' options could share.
  const labelled = new Set<string>();
  const kept = args.edges.flatMap((edge): GraphEdge[] => {
    if (absorbed.get(edge.target) === edge.source) return [];
    const source = absorbed.get(edge.source);
    return [source ? { ...edge, source } : edge];
  });
  const edges = kept.map((edge): GraphEdge => {
    const next: GraphEdge = { ...edge };
    if (decisionIds.has(edge.source)) {
      const answer = answerLabel(meaning, edge);
      if (answer !== null && edge.label !== undefined) {
        next.label = answer;
        next.labelSize = simpleEdgeLabelSize(answer);
      }
      const key = `${edge.source}\u0000${branchKey(edge) ?? `label:${String(next.label)}`}`;
      if (next.label !== undefined && labelled.has(key)) {
        delete next.label;
        delete next.labelSize;
        delete next.labelStyle;
        delete next.labelBgStyle;
        delete next.labelBgPadding;
        delete next.labelBgBorderRadius;
      } else if (next.label !== undefined) {
        labelled.add(key);
      }
    }
    // The pulse runs where the eye should follow: a decision's branches and the subject's thread.
    if (decisionIds.has(edge.source)) next.flowPulse = true;
    const tone = decisionIds.has(edge.source) ? arrowTone(meaning, edge) : null;
    if (tone) {
      const stroke = TONE_STROKE[tone];
      next.style = { ...edge.style, stroke, strokeWidth: 2 };
      next.markerEnd =
        typeof edge.markerEnd === "object" ? { ...edge.markerEnd, color: stroke } : edge.markerEnd;
      if (next.labelStyle) next.labelStyle = { ...next.labelStyle, fill: stroke };
      return next;
    }
    // On the thread when it carries a value derived from the subject: its ends
    // being on the thread is not enough, since a folded group on the thread can
    // also hand out a value an unrelated inner step wrote.
    const carries = edge.carries ?? [];
    const threaded =
      carries.length > 0
        ? carries.some((digest) => meaning.thread.has(digest))
        : onThreadById.get(edge.source) === true && onThreadById.get(edge.target) === true;
    if (threaded) {
      next.style = { ...edge.style, stroke: THREAD_STROKE, strokeWidth: 2.25 };
      next.markerEnd =
        typeof edge.markerEnd === "object"
          ? { ...edge.markerEnd, color: THREAD_STROKE }
          : edge.markerEnd;
      next.flowPulse = true;
    }
    return next;
  });
  return { nodes: nodes.filter((node) => !absorbed.has(node.id)), edges, absorbed };
}

/**
 * The titles of a decision's branch steps that would read alike, case aside,
 * each followed by the words its arrow is labelled with, so two branches
 * whose steps share one description ("The reader looks at what came in")
 * read "… (Claude 5.5 opus)" and "… (Gemini 3.5 flash)". The arrow's words
 * are the verdict option it answers with (`answerLabel`), else its outcome
 * words. Only titles that branches with different words share are followed:
 * a branch that fans out to several steps reading alike, a parallel's, gives
 * each the same words, which would tell nothing apart. A step reached by no
 * arrow of the decision, or by arrows of several branches, keeps its title;
 * a dot's title is cut to keep the words (`dotTitleWithSuffix`).
 */
function distinguishSiblings(
  args: { nodes: GraphNode[]; edges: GraphEdge[] },
  meaning: MethodMeaning,
  titleOf: (node: GraphNode) => string | null,
): Map<string, { title: string; words: string }> {
  const byId = new Map(args.nodes.map((node) => [node.id, node]));
  const decisions = new Set(
    args.nodes.filter((node) => node.type === NODE_TYPE_SIMPLE_DECISION).map((node) => node.id),
  );
  const branchWords = new Map<string, Map<string, Set<string>>>();
  for (const edge of args.edges) {
    if (!decisions.has(edge.source)) continue;
    const words = answerLabel(meaning, edge) ?? edge.label;
    if (!words) continue;
    const byTarget = branchWords.get(edge.source) ?? new Map<string, Set<string>>();
    branchWords.set(edge.source, byTarget);
    const said = byTarget.get(edge.target) ?? new Set<string>();
    byTarget.set(edge.target, said);
    said.add(words);
  }
  const titles = new Map<string, { title: string; words: string }>();
  for (const byTarget of branchWords.values()) {
    const alike = new Map<string, { id: string; title: string; words: string }[]>();
    for (const [id, said] of byTarget) {
      const node = byId.get(id);
      const title = node ? titleOf(node) : null;
      if (title === null || said.size !== 1) continue;
      const spoken = title.toLowerCase();
      const group = alike.get(spoken) ?? [];
      alike.set(spoken, group);
      group.push({ id, title, words: [...said][0] });
    }
    for (const group of alike.values()) {
      const told = new Set(group.map(({ words }) => words.toLowerCase()));
      if (told.size < 2) continue;
      for (const { id, title, words } of group) titles.set(id, { title, words });
    }
  }
  return titles;
}

/**
 * The branch a decision's arrow is taken on, as a key: its outcomes, in a
 * stable order, the default outcome included; null for an arrow that names none.
 */
function branchKey(edge: GraphEdge): string | null {
  const outcomes = edge.outcomes ?? [];
  if (outcomes.length === 0) return null;
  // The default outcome is the empty key, and every named one starts with `=`.
  return outcomes
    .map((key) => (key === null ? "" : `=${key}`))
    .sort()
    .join("\u0000");
}

/**
 * The words a decision's arrow answers its question with: the verdict
 * option it is taken on, when the condition routes on a verdict and every
 * outcome the arrow carries is one option; null otherwise. Several options
 * are said as `branchLabel` says several outcomes, by their first clauses when
 * those still tell the branch from the other options. The detail panel reads
 * it too, so an arrow whose label went to another arrow of its branch still
 * says its outcome.
 */
export function answerLabel(
  meaning: MethodMeaning,
  edge: Pick<GraphEdge, "source" | "outcomes">,
): string | null {
  const decision = meaning.steps[edge.source];
  const keys = edge.outcomes ?? [];
  if (!decision?.question || keys.length === 0) return null;
  const spoken = (option: ChoiceOptionWords): SpokenOutcome => ({
    words: option.label ?? sentenceCase(humanizeName(option.value)),
    labelled: Boolean(option.label),
  });
  const own: SpokenOutcome[] = [];
  for (const key of keys) {
    const option = key === null ? undefined : ownEntry(decision.answers, key);
    if (!option) return null;
    own.push(spoken(option));
  }
  const taken = new Set(keys);
  const off = Object.entries(decision.answers)
    .filter(([value]) => !taken.has(value))
    .map(([, option]) => spoken(option));
  return branchLabel(own, off);
}

/**
 * The tone a decision's arrow is taken in, when all its outcomes share one: an
 * outcome's own words, else the verdict option it is taken on; the default
 * outcome (a `null` key) by its own words.
 */
function arrowTone(meaning: MethodMeaning, edge: GraphEdge): OutcomeTone | null {
  const decision = meaning.steps[edge.source];
  const keys = edge.outcomes ?? [];
  if (!decision || keys.length === 0) return null;
  const tones = keys.map((key) =>
    key === null
      ? (decision.defaultOutcome?.tone ?? null)
      : (ownEntry(decision.outcomes, key)?.tone ?? ownEntry(decision.answers, key)?.tone ?? null),
  );
  const first = tones[0];
  return isOutcomeTone(first) && tones.every((tone) => tone === first) ? first : null;
}

// ─── Icon sizes ─────────────────────────────────────────────────────────────

/**
 * Every icon's size on the cards, in pixels, in one place, read by
 * `SimpleNodes.tsx`. The layout reserves the rows they sit in
 * (`stepLayoutSize` and `terminalLayoutSize` below, `STEP_HEADER_HEIGHT` in
 * `simpleStyle.ts`), so a size changed here changes there too.
 */
export const ICON_PX = {
  /** A step's task or category icon, and the marks beside it in the header. */
  header: 18,
  /** The run status mark: a full-colour tick, cross, arrow or clock. */
  status: 18,
  /** The metric and evidence icons along a step's foot. */
  foot: 16,
  /** The file a step produces, at the foot's right. */
  stepFile: 28,
  /** An input or output's file badges, and its intent icon. */
  terminalFile: 28,
  terminalIntent: 24,
  /** The same on the method's subject and its final output. */
  primaryFile: 34,
  primaryIntent: 28,
} as const;

/** A row of measures below a step's title: the gap above it and its line. */
const MARK_ROW_PX = 22;
/** The gap above a foot row, which `MARK_ROW_PX` includes. */
const ROW_GAP_PX = 6;
/** The open button's row, which `simpleStepSize` reserves for a folded step. */
const OPEN_ROW_PX = 22;
/** How much wider a key step's box is than its title's fit. */
const KEY_EXTRA_WIDTH = 40;
/** A step's padding across, and the widest border it may take (a key step's). */
const STEP_INSET_PX = 12;
const KEY_BORDER_PX = 2.5;
/** How much wider bold type runs than the regular weight the glyph table measures. */
const BOLD_WIDTH_FACTOR = 1.08;
/** A verdict chip: its font size, its padding and border across, and the gap between chips. */
const CHIP_FONT_PX = 10.5;
const CHIP_INSET_PX = 16;
const CHIP_GAP_PX = 4;

/** The foot's type size, and the gap between its marks and after each mark's icon. */
const FOOT_FONT_PX = 11;
const FOOT_GAP_PX = 8;
const FOOT_ICON_GAP_PX = 4;

/** A foot mark's width: its icon, the gap after it, its words. */
function footMarkWidth(words: string): number {
  return ICON_PX.foot + FOOT_ICON_GAP_PX + textWidthPx(words, FOOT_FONT_PX);
}

/**
 * Whether the metric and evidence marks, side by side with the file a step
 * produces, overflow the foot: then each takes its own row, and the file the
 * second, rather than either name being cut short.
 */
function footSplits(marks: SimpleStepMarks, innerWidth: number, folded: boolean): boolean {
  if (marks.metricWords === null || marks.evidenceWords === null) return false;
  const file = marks.fileOut && !folded ? (ICON_PX.stepFile * 28) / 32 + FOOT_GAP_PX : 0;
  const both =
    footMarkWidth(marks.metricWords) + FOOT_GAP_PX + footMarkWidth(marks.evidenceWords) + file;
  return both > innerWidth;
}

/**
 * The rows a verdict's chips take in a width, as the browser's flex wrap lays
 * them out, each chip sized by its label: a chip wider than the row is capped
 * to it (`.simple-verdict-chip`'s `max-width`) and its label wraps, taking a
 * row for each of its lines.
 */
export function chipRows(options: readonly ChoiceOptionWords[], innerWidth: number): number {
  let rows = 0;
  let used = 0;
  for (const option of options) {
    const words = option.label ?? option.value.replaceAll("_", " ");
    const chip = textWidthPx(words, CHIP_FONT_PX) * BOLD_WIDTH_FACTOR + CHIP_INSET_PX;
    if (chip > innerWidth) {
      // On rows of its own, its label wrapped to the row's width.
      rows += Math.ceil((chip - CHIP_INSET_PX) / (innerWidth - CHIP_INSET_PX));
      used = 0;
    } else if (used > 0 && used + CHIP_GAP_PX + chip <= innerWidth) {
      used += CHIP_GAP_PX + chip;
    } else {
      rows += 1;
      used = chip;
    }
  }
  return Math.max(rows, 1);
}

function stepLayoutSize(
  title: string,
  marks: SimpleStepMarks,
  forEach: boolean,
  innerStepCount: number | undefined,
): { width: number; height: number; footSplit: boolean } {
  const key = marks.focus === "key";
  // A key step's title is bold and its box wider; the fit is the simple one's, so
  // the width grows rather than the title shrinking.
  const base = simpleStepSize(title, { forEach, innerSteps: innerStepCount !== undefined });
  const width = key ? base.width + KEY_EXTRA_WIDTH : base.width;
  let height = base.height + (key ? 8 : 0);
  if (key) {
    // The wider box takes the title on fewer lines, even in bold: the height
    // the narrow box's lines reserved and the wide one does not need goes.
    const { fit, wrap } = simpleTitleFit(title);
    const wide = estimateWrap(
      title,
      (width - 2 * (STEP_INSET_PX + KEY_BORDER_PX)) / BOLD_WIDTH_FACTOR,
      fit.fontPx,
      fit.maxLines,
    );
    height -= Math.max(0, wrap.drawnLines - Math.max(1, wide.drawnLines)) * fit.lineHeightPx;
  }
  const options = marks.verdict?.options ?? [];
  if (options.length > 0) {
    const inner = width - 2 * (STEP_INSET_PX + KEY_BORDER_PX);
    height += chipRows(options, inner) * (MARK_ROW_PX + 2);
  }
  const measures = marks.metrics.length > 0 || marks.evidence.length > 0;
  if (measures) height += MARK_ROW_PX;
  const footSplit = footSplits(
    marks,
    width - 2 * (STEP_INSET_PX + KEY_BORDER_PX),
    innerStepCount !== undefined,
  );
  if (footSplit) height += MARK_ROW_PX;
  if (marks.fileOut) {
    // The file sits on the open button's row when the step holds others, and
    // on the measures' row otherwise: the row grows to the badge's height.
    if (innerStepCount !== undefined) height += Math.max(0, ICON_PX.stepFile - OPEN_ROW_PX);
    else if (measures) height += ICON_PX.stepFile - (MARK_ROW_PX - ROW_GAP_PX);
    else height += ROW_GAP_PX + ICON_PX.stepFile;
  }
  return { width, height, footSplit };
}

/** The gap under a terminal's icon row. */
const ICON_ROW_GAP_PX = 4;

/**
 * How many badges a file-valued site draws at most. A site accepting more
 * draws one fewer and a "+N" mark for the rest, whose accessible name and
 * tooltip list every format, so none is dropped silently.
 */
export const FILE_BADGES_SHOWN = 3;
/** The "+N" mark's type size, and its padding and border across, as `SimpleStyle.css` sets them. */
export const FILE_MORE_FONT_PX = 11;
const FILE_MORE_INSET_PX = 10;
/** The gap between two badges (`.simple-file-badges`), and before the intent icon (`.simple-terminal-icons`). */
const BADGE_GAP_PX = 3;
const TERMINAL_ICON_GAP_PX = 6;
/** A terminal's padding across, the widest of its weights (`.simple-terminal-text`). */
const TERMINAL_INSET_PX = 12;

/** The badges a site with these many formats draws, and how many the "+N" mark stands for. */
export function fileBadgeSplit(count: number): { badges: number; more: number } {
  if (count <= FILE_BADGES_SHOWN) return { badges: count, more: 0 };
  return { badges: FILE_BADGES_SHOWN - 1, more: count - (FILE_BADGES_SHOWN - 1) };
}

/** The "+N" mark's words. */
export function fileMoreWords(more: number): string {
  return `+${more}`;
}

/** The width of a terminal's icon row: its intent icon, its badges and its "+N" mark. */
function terminalIconsWidth(marks: SimpleTerminalMarks, iconPx: number, intentPx: number): number {
  const parts: number[] = [];
  if (hasIntentIcon(marks.intent)) parts.push(intentPx);
  const { badges, more } = fileBadgeSplit(marks.fileFormats?.length ?? 0);
  if (badges > 0) {
    const badgeRow =
      badges * ((iconPx * 28) / 32) +
      (badges - 1) * BADGE_GAP_PX +
      (more > 0
        ? BADGE_GAP_PX +
          textWidthPx(fileMoreWords(more), FILE_MORE_FONT_PX) * BOLD_WIDTH_FACTOR +
          FILE_MORE_INSET_PX
        : 0);
    parts.push(badgeRow);
  }
  if (parts.length === 0) return 0;
  return parts.reduce((sum, width) => sum + width, 0) + (parts.length - 1) * TERMINAL_ICON_GAP_PX;
}

function terminalLayoutSize(
  title: string,
  hasSubtitle: boolean,
  marks: SimpleTerminalMarks,
): { width: number; height: number } {
  const base = simpleTerminalSize(title, hasSubtitle);
  const primary = marks.weight === "primary";
  const iconPx = primary ? ICON_PX.primaryFile : ICON_PX.terminalFile;
  const icons = marks.fileFormats || hasIntentIcon(marks.intent) ? iconPx + ICON_ROW_GAP_PX : 0;
  // The box is never narrower than its icon row, so every badge shows whole.
  const iconRow =
    terminalIconsWidth(marks, iconPx, primary ? ICON_PX.primaryIntent : ICON_PX.terminalIntent) +
    2 * TERMINAL_INSET_PX;
  const sized = (size: { width: number; height: number }) => ({
    width: Math.max(size.width, Math.ceil(iconRow)),
    height: size.height,
  });
  if (primary) {
    return sized({ width: base.width + 40, height: base.height + 18 + icons });
  }
  if (marks.weight === "secondary" || marks.weight === "background") {
    return sized({ width: base.width, height: Math.max(34, base.height - 10) + icons });
  }
  return sized({ width: base.width + (marks.isFile ? 20 : 0), height: base.height + icons });
}
