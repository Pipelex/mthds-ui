// ─── The simple style's meaning model ────────────────────────────────────────
// One pure, React-free pass over a GraphSpec that says what each piece of the
// method is, so the drawing code only maps facts to visuals.
//
// The readings are the standard's (MTHDS, "Default Readings"): each step's
// stage, task, focus and stakes, each input's role, each value's standing and
// the subject's thread, as the `mthds` package reads them off the method's
// `.mthds` texts and the spec carries them (`spec.readings`), joined to its
// nodes and values by `readingsJoin` (`@graph/defaultReadings`). Every reading
// carries its source: `hint` where the method states it, `guess` and the
// standard's rule id where a rule derives it. A spec carrying no readings has
// none to present, and every step reads as unread (`read: false`).
//
// The rest is presentation, this model's own (docs/graph-styles.md): a step's
// title, whether it calls an AI model, what it produces (a verdict, metrics,
// evidence, a file), an input's weight, a value's intent and file formats, a
// write-and-lay-out pair drawn as one step, and each group's interest score
// and whether it opens on a fresh graph. Its facts are the GraphSpec's meaning
// facts (`ConceptInfo.hints`, `.unit`, `.file_formats`, `.fields`, an input
// slot's `hints` and `file_formats`, a pipe's `action` and `hints`), the
// outcome words, `activity` and the pipe types.

import { routedPath as standardRoutedPath, type StepReadings } from "mthds/readings";

import type {
  ChoiceOptionWords,
  ConceptFieldFacts,
  ConceptInfo,
  GraphSpec,
  GraphSpecNode,
  NodePipeType,
  OutcomeWords,
  PipeBlueprintUnion,
  PipeConditionBlueprint,
  StuffSpecInfo,
} from "@graph/types";
import { PIPE_BATCH_TYPE } from "@graph/types";
import type { PipeControllerType, PipeOperatorType } from "@graph/types";
import { resolveNodeBlueprint } from "@graph/graphAnalysis";
import {
  readingsJoin,
  type DefaultReading,
  type ReadingsJoin,
  type SharedStepReadings,
} from "@graph/defaultReadings";
import { humanizeIdentifier, sentenceCase } from "@graph/styles/humanize";
import {
  firstClause,
  isFileValuedOutput,
  methodOwnWording,
  registryConceptLookup,
  unclosedBracket,
} from "@graph/styles/methodWords";
import type { ConceptLookup } from "@graph/styles/methodWords";

import {
  FILE_FORMATS,
  inVocabulary,
  type FileFormat,
  type PipeFocus,
  type PipeStage,
  type PipeStakes,
  type PipeTask,
  type RoleWord,
} from "./vocabularies";

// ─── Answers and their sources ───────────────────────────────────────────────

/**
 * Where an answer comes from: `hint` where the method states it, the
 * standard's `stated`; `guess` and the rule that gave it otherwise, the
 * standard's `derived` with its rule id (`stage.intake`), or a rule of this
 * model's own presentation (a group's opening), or `NO_READING` where the
 * spec carries no reading for it.
 */
export type MeaningSource = { from: "hint" } | { from: "guess"; rule: string };

export interface Sourced<T> {
  value: T;
  source: MeaningSource;
}

const hinted = <T>(value: T): Sourced<T> => ({ value, source: { from: "hint" } });
const guessed = <T>(value: T, rule: string): Sourced<T> => ({
  value,
  source: { from: "guess", rule },
});

/** The rule an answer names when the spec carries no reading for it: the method's readings are absent, or its sites read it differently. */
export const NO_READING = "no-reading";

/** A default reading in the model's terms: a stated one is a hint, a derived one a guess by the standard's rule. */
function fromDefault<T>(reading: DefaultReading<T>): Sourced<T> {
  return reading.source.from === "stated"
    ? hinted(reading.value)
    : guessed(reading.value, reading.source.rule);
}

/** The four step keys of a node with no reading: no stage, task or stakes, and the plain focus. */
const UNREAD_STEP: StepKeys = {
  stage: guessed(null, NO_READING),
  task: guessed(null, NO_READING),
  focus: guessed("standard", NO_READING),
  stakes: guessed(null, NO_READING),
};

/** The four keys one site reads a step with, in the model's terms. */
export function stepKeysOfSite(site: StepReadings): StepKeys {
  return {
    stage: fromDefault<PipeStage | null>(site.stage),
    task: fromDefault<PipeTask | null>(site.task),
    focus: fromDefault<PipeFocus>(site.focus),
    stakes: fromDefault<PipeStakes | null>(site.stakes),
  };
}

/** A step's four keys, each from the readings its sites share, `NO_READING` where they share none. */
function stepKeysOf(shared: SharedStepReadings | null): StepKeys {
  if (!shared) return UNREAD_STEP;
  return {
    stage: shared.stage ? fromDefault<PipeStage | null>(shared.stage) : UNREAD_STEP.stage,
    task: shared.task ? fromDefault<PipeTask | null>(shared.task) : UNREAD_STEP.task,
    focus: shared.focus ? fromDefault<PipeFocus>(shared.focus) : UNREAD_STEP.focus,
    stakes: shared.stakes ? fromDefault<PipeStakes | null>(shared.stakes) : UNREAD_STEP.stakes,
  };
}

/**
 * A record's own entry under a key the author wrote (an outcome, a slot, a
 * field), or undefined. A plain lookup would reach the object's prototype, so
 * an outcome named `constructor` would read as a function.
 */
export function ownEntry<T>(
  record: Readonly<Record<string, T>> | null | undefined,
  key: string,
): T | undefined {
  return record && Object.hasOwn(record, key) ? record[key] : undefined;
}

// ─── The vocabularies the model answers in ───────────────────────────────────

export type InputRole = RoleWord;

/** How much room an input takes on the chart, from its role: presentation, this model's own. */
export type InputWeight = "primary" | "secondary" | "background";

const WEIGHT_OF_ROLE: Record<InputRole, InputWeight> = {
  subject: "primary",
  context: "secondary",
  guidance: "secondary",
  reference: "background",
  setting: "background",
};

/** What a value is to the reader. */
export type ValueStanding = "deliverable" | "finding" | "working";

/** Where a step's title comes from. */
export type TitleSource = "action" | "activity" | "description" | "code";

// ─── What the model says ─────────────────────────────────────────────────────

export interface VerdictMeaning {
  /** The verdict field of the step's output. */
  field: string;
  /** Its options, in their words and tones; empty for a verdict that is not a choice. */
  options: ChoiceOptionWords[];
}

/** A step's four readings, one per pipe hint key (MTHDS, "The Readings of a Step"). */
export interface StepKeys {
  stage: Sourced<PipeStage | null>;
  task: Sourced<PipeTask | null>;
  focus: Sourced<PipeFocus>;
  stakes: Sourced<PipeStakes | null>;
}

export interface StepMeaning extends StepKeys {
  nodeId: string;
  pipeType: NodePipeType;
  /** The registry entry, when the spec carries one. */
  pipe: PipeBlueprintUnion | null;
  isGroup: boolean;
  /** Whether the spec's readings name the step: false when it carries none, or the step stands at no site. */
  read: boolean;
  /** For a batch: the batch read as one step (MTHDS, "A Batch Read as One Step"); null otherwise or unread. */
  asOneStep: StepKeys | null;
  title: { text: string; source: TitleSource };
  /** Whether the step calls an AI model, from its pipe type. */
  callsModel: boolean;
  /** Whether it reads a subject input or a value derived from one. */
  onThread: boolean;
  verdict: VerdictMeaning | null;
  /** The fields of its output a reader measures by, each with the kind of number it holds. */
  metrics: MetricFact[];
  /** The fields of its output that back its answer up. */
  evidence: string[];
  /** The file it produces, by format, when it produces one. */
  fileOut: FileFormat | null;
  /** For a condition: the verdict field it routes on, when it routes on one. */
  routesOnVerdict: string | null;
  /** For a condition: each outcome's words, by outcome key. */
  outcomes: Record<string, OutcomeWords>;
  /** For a condition: the words of its default outcome, the branch taken when no key matches; null when it gives none. */
  defaultOutcome: OutcomeWords | null;
  /**
   * For a condition routing on a verdict: the question it asks, from the
   * verdict field's description ("What to do with the claim?"); null otherwise.
   */
  question: string | null;
  /**
   * For a condition routing on a verdict: the verdict option each outcome is
   * taken on, by outcome key, when the outcome key names one of the options.
   */
  answers: Record<string, ChoiceOptionWords>;
  /** For a step reaching a verdict: whether a condition routes on it, so the condition shows its options. */
  verdictRouted: boolean;
  /**
   * For a step that writes what one layout step only lays out as a file: that
   * layout step's node id. The pair is drawn as one step showing the file.
   */
  laidOutBy: string | null;
  /** For a layout step that only lays out what one step wrote: that step's node id. */
  laysOut: string | null;
  /**
   * For a writing or layout step of a pair that is its group's whole content:
   * that group's node id. The group folds the pair into one step, so opening
   * it draws the two apart rather than merging them again.
   */
  pairGroup: string | null;
  /**
   * For a group: whether a step inside it thinks (an AI or a judging step), so
   * the group, folded, looks like one rather than like plumbing.
   */
  thinksInside: boolean;
}

export interface InputMeaning {
  name: string;
  digest: string;
  concept: ConceptInfo | null;
  /** Its role, as the method's readings give it; null when the spec carries none. */
  role: Sourced<InputRole> | null;
  /** How much room it takes, from its role; null when it has none. */
  weight: InputWeight | null;
  intent: string | null;
  fileFormats: FileFormat[] | null;
}

export interface ValueMeaning {
  digest: string;
  concept: ConceptInfo | null;
  intent: string | null;
  fileFormats: FileFormat[] | null;
  isFile: boolean;
  /** Its standing, as the method's readings give it; null when they give none. */
  standing: Sourced<ValueStanding> | null;
  onThread: boolean;
}

export interface GroupMeaning {
  nodeId: string;
  interest: number;
  /** What made the score, in a few words each, for the detail panel and the tests. */
  reasons: string[];
  open: Sourced<boolean>;
}

export interface MethodMeaning {
  rootId: string | null;
  steps: Record<string, StepMeaning>;
  inputs: InputMeaning[];
  values: Record<string, ValueMeaning>;
  groups: Record<string, GroupMeaning>;
  /** The digests on the subject's thread. */
  thread: ReadonlySet<string>;
  /**
   * The spec's readings joined to its nodes and values (`readingsJoin`), built
   * once with the model, for a reader that needs them past the meaning, such
   * as the run timeline's; `null` for a spec without readings.
   */
  join: ReadingsJoin | null;
}

// ─── Spec helpers ────────────────────────────────────────────────────────────

// Typed on construction so a misspelled pipe type fails to compile; read as strings.
const CONTROLLER_TYPES: ReadonlySet<string> = new Set<PipeControllerType>([
  "PipeSequence",
  "PipeParallel",
  "PipeCondition",
  "PipeBatch",
]);

/** The steps that think: they write, structure or judge with a model. */
const THINKING_TYPES: ReadonlySet<string> = new Set<PipeOperatorType>([
  "PipeLLM",
  "PipeStructure",
  "PipeJudge",
]);

const MODEL_TYPES: ReadonlySet<string> = new Set<PipeOperatorType>([
  "PipeLLM",
  "PipeExtract",
  "PipeImgGen",
  "PipeSearch",
  "PipeStructure",
  "PipeJudge",
  "PipeTranscribe",
  "PipeSpeechGen",
]);

function blueprintOf(spec: GraphSpec, node: GraphSpecNode): PipeBlueprintUnion | null {
  return resolveNodeBlueprint(spec, node) ?? null;
}

interface Ctx {
  spec: GraphSpec;
  lookup: ConceptLookup;
  byId: Map<string, GraphSpecNode>;
  children: Map<string, string[]>;
  parent: Map<string, string>;
}

/** A concept at its fullest: the registry's entry when it has one. */
function fullConcept(ctx: Ctx, concept: ConceptInfo | null | undefined): ConceptInfo | null {
  if (!concept) return null;
  const ref = `${concept.domain_code}.${concept.code}`;
  return ctx.spec.concept_registry?.[ref] ?? ctx.lookup(ref) ?? concept;
}

/** The concepts a concept refines, itself first, as far as the method declares them. */
function refinementChain(ctx: Ctx, concept: ConceptInfo | null): ConceptInfo[] {
  const chain: ConceptInfo[] = [];
  const seen = new Set<string>();
  let current = concept;
  while (current && !seen.has(`${current.domain_code}.${current.code}`)) {
    seen.add(`${current.domain_code}.${current.code}`);
    chain.push(current);
    const refines = current.refines;
    if (!refines) break;
    const ref = refines.includes(".") ? refines : `${current.domain_code}.${refines}`;
    const found = ctx.lookup(ref);
    if (!found && ref.startsWith("native.")) {
      // A native the method only refines, which no pipe reads or writes.
      chain.push(nativeStub(ref.slice("native.".length)));
      break;
    }
    current = fullConcept(ctx, found ?? null);
  }
  return chain;
}

/** A concept's intent, inherited along its refinements. */
function conceptIntent(ctx: Ctx, concept: ConceptInfo | null): string | null {
  for (const link of refinementChain(ctx, concept)) {
    const intent = link.hints?.intent;
    if (intent !== undefined) return intent;
  }
  return null;
}

function nativeStub(code: string): ConceptInfo {
  return { code, domain_code: "native", description: "", structure_class_name: `${code}Content` };
}

// ─── Metrics and the kind of number they hold ───────────────────────────────

/**
 * The kind of number a metric holds, read off the field's own declaration: a
 * rating (`intent = "rating"`), a percentage (`unit = "percent"`), an amount
 * of money (a currency unit), a count (an integer with no unit), or a plain
 * number when none of these says more.
 */
export type MetricKind =
  | "rating"
  | "percent"
  | "usd"
  | "eur"
  | "gbp"
  | "money"
  | "count"
  | "number";

export interface MetricFact {
  field: string;
  kind: MetricKind;
  /** A rating's scale, from the field's declared bounds, when it declares both. */
  scale: { min: number; max: number } | null;
}

const PERCENT_UNITS = new Set(["percent", "%", "pct"]);
const USD_UNITS = new Set(["USD", "US$", "$", "DOLLAR", "DOLLARS"]);
const EUR_UNITS = new Set(["EUR", "€", "EURO", "EUROS"]);
/** Sterling by its code or its sign; "pounds" alone could be a weight, so it stays a number. */
const GBP_UNITS = new Set(["GBP", "£"]);

/**
 * The ISO 4217 codes the runtime knows, so `GBP` or `JPY` reads as money and `kWh` does not.
 * A code counts only as the author wrote it, in capitals: many codes are also words
 * (`ALL`, `CUP`, `TOP`, `MOP`), and a unit of "cup" or "top" is a measure, not a currency.
 */
const CURRENCY_CODES: ReadonlySet<string> = (() => {
  try {
    return new Set(Intl.supportedValuesOf("currency"));
  } catch {
    return new Set<string>();
  }
})();

/** The kind of number a field holds, from its intent, its unit and its JSON type. */
export function metricKind(concept: ConceptInfo | null, field: string): MetricKind {
  const facts = fieldFacts(concept, field);
  if (facts?.hints?.intent === "rating") return "rating";
  const unit = facts?.unit?.trim();
  if (unit) {
    const upper = unit.toUpperCase();
    if (PERCENT_UNITS.has(unit.toLowerCase())) return "percent";
    if (USD_UNITS.has(upper)) return "usd";
    if (EUR_UNITS.has(upper)) return "eur";
    if (GBP_UNITS.has(upper)) return "gbp";
    if (unit === upper && CURRENCY_CODES.has(unit)) return "money";
    return "number";
  }
  return fieldSchema(concept, field).type === "integer" ? "count" : "number";
}

/** A field's JSON schema, as far as the metrics read it. */
function fieldSchema(
  concept: ConceptInfo | null,
  field: string,
): { type?: unknown; minimum?: unknown; maximum?: unknown } {
  const properties = concept?.json_schema?.properties;
  const schema =
    properties && typeof properties === "object"
      ? ownEntry(properties as Record<string, unknown>, field)
      : undefined;
  return schema && typeof schema === "object"
    ? nonNullBranch(schema as Record<string, unknown>)
    : {};
}

/**
 * The schema of a field's value when it is present. An optional field is
 * declared as either its value or null (`anyOf: [{type: integer}, {type:
 * null}]`, or `type: ["integer", "null"]`), the runtime's shape for one, and
 * its kind of number and its bounds are those of the non-null branch. A field
 * that may be one of several non-null shapes says no one kind, so it is read
 * as it stands.
 */
function nonNullBranch(schema: Record<string, unknown>): {
  type?: unknown;
  minimum?: unknown;
  maximum?: unknown;
} {
  const isNull = (branch: unknown) =>
    typeof branch === "object" && branch !== null && (branch as { type?: unknown }).type === "null";
  for (const key of ["anyOf", "oneOf"] as const) {
    const branches = schema[key];
    if (!Array.isArray(branches)) continue;
    const present = branches.filter((branch) => !isNull(branch));
    if (present.length === 1 && typeof present[0] === "object" && present[0] !== null) {
      return nonNullBranch(present[0] as Record<string, unknown>);
    }
  }
  if (Array.isArray(schema.type)) {
    const types = schema.type.filter((type) => type !== "null");
    if (types.length === 1) return { ...schema, type: types[0] };
  }
  return schema;
}

/** A rating's scale, when its field declares both bounds. */
function ratingScale(concept: ConceptInfo | null, field: string): MetricFact["scale"] {
  const { minimum, maximum } = fieldSchema(concept, field);
  return typeof minimum === "number" && typeof maximum === "number"
    ? { min: minimum, max: maximum }
    : null;
}

/** A metric field's facts: its kind of number, and a rating's scale. */
function metricFact(concept: ConceptInfo | null, field: string): MetricFact {
  const kind = metricKind(concept, field);
  return { field, kind, scale: kind === "rating" ? ratingScale(concept, field) : null };
}

/** What one structure field of a concept states, when it states anything. */
function fieldFacts(concept: ConceptInfo | null, field: string): ConceptFieldFacts | undefined {
  return ownEntry(concept?.fields, field);
}

/** The fields of a concept whose hint `key` is one of `words`, in declaration order. */
function fieldsWithHint(concept: ConceptInfo | null, key: string, words: string[]): string[] {
  return Object.entries(concept?.fields ?? {})
    .filter(([, facts]) => {
      const word = facts.hints?.[key];
      return word !== undefined && words.includes(word);
    })
    .map(([field]) => field);
}

/** The fields of a concept whose `part` hint is one of `parts`. */
function fieldsWithPart(concept: ConceptInfo | null, ...parts: string[]): string[] {
  return fieldsWithHint(concept, "part", parts);
}

/** A choice field's options, in declaration order; none when it declares no choices. */
function fieldChoices(concept: ConceptInfo | null, field: string): ChoiceOptionWords[] {
  return fieldFacts(concept, field)?.choices ?? [];
}

// ─── Titles ──────────────────────────────────────────────────────────────────

/** The words a sentence does not end after, though a full stop follows them, in lower case. */
const ABBREVIATIONS: ReadonlySet<string> = new Set(["vs", "e.g", "i.e", "etc"]);

/**
 * The titles a sentence does not end after, in lower case, counted only when
 * capitalised ("Dr. Smith", "St. Paul"): in lower case, "dr", "st" or "ms" may be
 * a unit that ends a sentence. "No." is no title: before a number ("No. 7") a full
 * stop never looks like a sentence's end, and before a word ("Answer yes or no.
 * Then explain.") it is one.
 */
const TITLE_ABBREVIATIONS: ReadonlySet<string> = new Set(["dr", "mr", "mrs", "ms", "st"]);

/** Whether a full stop after `word` is an abbreviation's rather than a sentence's end. */
function endsAbbreviation(word: string): boolean {
  const bare = word.replace(/^[^\p{L}]+/u, "");
  const lower = bare.toLowerCase();
  if (ABBREVIATIONS.has(lower)) return true;
  return TITLE_ABBREVIATIONS.has(lower) && /^\p{Lu}/u.test(bare);
}

/**
 * A description's first sentence: up to the first `.`, `!` or `?` that a space
 * and an upper-case letter follow, a full stop after a common abbreviation
 * ("vs.", "e.g.", "Dr.") not counting, so "Score the CV vs. the job." stays whole.
 */
export function firstSentence(text: string): string {
  const end = /[.!?](?=\s+\p{Lu})/gu;
  for (let match = end.exec(text); match; match = end.exec(text)) {
    if (match[0] === ".") {
      const word = /(\S+)$/.exec(text.slice(0, match.index))?.[1] ?? "";
      if (endsAbbreviation(word)) continue;
    }
    return text.slice(0, match.index + 1);
  }
  return text;
}

/** The most words a title taken from a description runs to (`descriptionTitle`). */
export const TITLE_MAX_WORDS = 12;

/** The fewest words a title cut at a comma keeps, so a short opening phrase is no title. */
const TITLE_MIN_WORDS = 3;

/**
 * A title taken from a description: its first sentence (`firstSentence`), that
 * sentence's first clause (`firstClause`: up to a semicolon, a colon or a
 * dash), without its closing full stop, and at most `TITLE_MAX_WORDS` words.
 * A longer clause stops at the last comma within them, so "Route the reader
 * to the pipe that runs on its model, which the CLI names…" reads "Route the
 * reader to the pipe that runs on its model"; a clause with no comma there is
 * cut after them with an ellipsis. Neither cut falls inside a bracket: a comma
 * in one is passed over, and a cut that would leave one open is made before
 * it, "Rank the offers (cheapest first, then fastest, …" reading "Rank the
 * offers…", when that leaves `TITLE_MIN_WORDS`. The full description stays in
 * the detail panel.
 */
export function descriptionTitle(description: string): string {
  const clause = firstClause(firstSentence(description.trim()).replace(/[.]$/, ""));
  const words = clause.split(/\s+/);
  if (words.length <= TITLE_MAX_WORDS) return clause;
  const kept = words.slice(0, TITLE_MAX_WORDS);
  for (let last = kept.length - 1; last >= TITLE_MIN_WORDS - 1; last -= 1) {
    if (!kept[last].endsWith(",")) continue;
    const head = kept.slice(0, last + 1).join(" ");
    if (unclosedBracket(head) === null) return head.slice(0, -1);
  }
  const cut = kept.join(" ");
  const open = unclosedBracket(cut);
  const before = open === null ? "" : cut.slice(0, open).trimEnd();
  const head = before.split(/\s+/).length >= TITLE_MIN_WORDS && before !== "" ? before : cut;
  return `${head.replace(/[,;:]$/, "")}…`;
}

/**
 * A step's title: its `action`, the task it does in the imperative, else its
 * `activity`, by the method view's one wording rule (`methodOwnWording`, which
 * the frames, the decisions and the detail panel read too), else its
 * description's title (`descriptionTitle`), else its code in words (MTHDS,
 * "What a Step Does"). None is rewritten: a title is the author's words, never
 * a verb form guessed from another, which would work on English progressives
 * alone.
 */
export function stepTitle(
  node: GraphSpecNode,
  pipe: PipeBlueprintUnion | null,
): { text: string; source: TitleSource } {
  const own = methodOwnWording({
    action: pipe?.action ?? node.action,
    activity: pipe?.activity ?? node.activity,
  });
  if (own) return { text: own.title, source: own.source as "action" | "activity" };
  const description = pipe?.description || node.description;
  if (description && description !== node.pipe_code) {
    return { text: descriptionTitle(description), source: "description" };
  }
  return { text: sentenceCase(humanizeIdentifier(node.pipe_code ?? node.id)), source: "code" };
}

// ─── Merged boxes ────────────────────────────────────────────────────────────

/** How strongly a focus asks for the eye, for choosing among the words several steps state. */
const FOCUS_STRENGTH: Record<PipeFocus, number> = { minor: 0, standard: 1, key: 2 };

/**
 * The focus and stakes of a box that stands for several steps (a writer drawn
 * with the layout step it folds in, a group folded into one such pair): the
 * strongest focus of the box and the steps it stands for, stated or guessed,
 * `key` over `standard` over `minor`, so neither a step's stated `key` nor a
 * writer's guessed `key` is lost to another step's `minor`; on a tie the
 * stated one, so the box says the method stated it. The stakes are `high` when
 * any of them is.
 */
export function statedEmphasis(
  box: StepMeaning,
  merged: readonly StepMeaning[],
): Pick<StepMeaning, "focus" | "stakes"> {
  const all = [box, ...merged];
  const stronger = (best: Sourced<PipeFocus>, next: Sourced<PipeFocus>) => {
    const by = FOCUS_STRENGTH[next.value] - FOCUS_STRENGTH[best.value];
    return by > 0 || (by === 0 && next.source.from === "hint" && best.source.from !== "hint");
  };
  const focus = all
    .map((step) => step.focus)
    .reduce((best, next) => (stronger(best, next) ? next : best));
  const stakes = all.map((step) => step.stakes).find((sourced) => sourced.value === "high");
  return { focus, stakes: stakes ?? box.stakes };
}

/**
 * Whether a step is a quiet support step, which the flowchart draws as a dot
 * on the arrow: a support step that asks for no emphasis and produces no file.
 * A step whose focus is `key` or whose stakes are `high`, or one that shows the
 * file it produces (a layout step, or a writer drawn with the one it
 * absorbed), keeps its card, the only place those marks and the file's badge
 * are drawn.
 *
 * It answers what part a step plays in the method, and is not the run's rule:
 * "plumbing" names only a step a run does not show (`isPlumbingStep`, after
 * the standard's "What a Run Shows"), which asks whether a person waits on the
 * step. The two may treat one step differently (docs/graph-styles.md).
 */
export function isQuietSupportStep(step: StepMeaning): boolean {
  return (
    step.stage.value === "support" &&
    !step.isGroup &&
    step.fileOut === null &&
    step.focus.value !== "key" &&
    step.stakes.value !== "high"
  );
}

// ─── The step a node speaks as ───────────────────────────────────────────────

/** A spec's `contains` tree, indexed once: each node's parent, and each controller's first child. */
export interface ContainsIndex {
  parentOf: ReadonlyMap<string, string>;
  firstChildOf: ReadonlyMap<string, string>;
}

/**
 * Index a spec's `contains` edges, keeping the first edge into each node and
 * out of each controller, as a scan of the edges in order finds them. Built
 * once per spec, so asking each node's parent is not a scan of every edge.
 */
export function containsIndexOf(spec: GraphSpec): ContainsIndex {
  const parentOf = new Map<string, string>();
  const firstChildOf = new Map<string, string>();
  for (const edge of spec.edges) {
    if (edge.kind !== "contains") continue;
    if (!parentOf.has(edge.target)) parentOf.set(edge.target, edge.source);
    if (!firstChildOf.has(edge.source)) firstChildOf.set(edge.source, edge.target);
  }
  return { parentOf, firstChildOf };
}

/**
 * The innermost step a batch's branch is read as: the branch's step, or for a
 * batch of a batch the innermost one's. Null when the branch is a group other
 * than a batch, which is read as its own steps.
 */
function batchLeafStep(
  meaning: MethodMeaning,
  index: ContainsIndex,
  id: string,
): StepMeaning | null {
  const branch = index.firstChildOf.get(id);
  const inner = branch ? meaning.steps[branch] : undefined;
  if (!branch || !inner) return null;
  if (inner.pipeType === PIPE_BATCH_TYPE) return batchLeafStep(meaning, index, branch);
  return inner.isGroup ? null : inner;
}

/** A step's meaning with a batch read as one step laid over its four keys, when the batch has that reading. */
function readAsBatch(step: StepMeaning, batch: StepMeaning): StepMeaning {
  return batch.asOneStep ? { ...step, ...batch.asOneStep } : step;
}

/**
 * Whether a batch is read as one step, as the flowchart draws it folded: its
 * branch is a step, or a batch read so in turn. A batch whose branch is any
 * other group is read as that group's own steps.
 */
export function batchReadsAsOneStep(
  meaning: MethodMeaning,
  index: ContainsIndex,
  id: string,
): boolean {
  return (
    meaning.steps[id]?.pipeType === PIPE_BATCH_TYPE && batchLeafStep(meaning, index, id) !== null
  );
}

/**
 * The meaning a node speaks with, where a batch is concerned. A batch read as
 * one step, as the flowchart draws it folded and the run timeline draws it as
 * one line, is worded by the batch's own `action` or `activity` when the author
 * wrote one, which words the whole batch, and otherwise by the inner step's
 * words; its stage, task, focus and stakes are the batch read as one step, as
 * the standard reads it (`asOneStep`: the batch's stated keys over the batched
 * pipe's readings, inside out for a batch of a batch), and its other answers
 * the inner step's. The one step of a batch's branch speaks the same way,
 * since it stands for the batch. Any other node speaks as itself.
 */
export function speakingStep(
  meaning: MethodMeaning,
  index: ContainsIndex,
  id: string,
): StepMeaning | null {
  const step = meaning.steps[id];
  if (!step) return null;
  let speaking = step;
  if (step.pipeType === PIPE_BATCH_TYPE) {
    // A folded batch is drawn as its branch's one step: that step's meaning,
    // with the batch's own words and readings. A batch with no words of its
    // own already carries its branch's title (`buildMethodMeaning`).
    const leaf = batchLeafStep(meaning, index, id);
    if (leaf) speaking = readAsBatch({ ...leaf, nodeId: id, title: step.title }, step);
  }
  // The one step of a batch's branch, a folded inner batch included, stands
  // for that batch: the batch's words and readings lead.
  const parent = index.parentOf.get(id);
  const batch = parent ? meaning.steps[parent] : undefined;
  if (batch?.pipeType !== PIPE_BATCH_TYPE) return speaking;
  const read = readAsBatch(speaking, batch);
  return batch.title.source === "action" || batch.title.source === "activity"
    ? { ...read, title: batch.title }
    : read;
}

// ─── The model ───────────────────────────────────────────────────────────────

/** The format a layout step prints, when it is one the style draws. */
function layoutFormat(pipe: PipeBlueprintUnion | null): FileFormat | null {
  return pipe?.type === "PipeDocGen" && inVocabulary(FILE_FORMATS, pipe.doc_gen_format)
    ? pipe.doc_gen_format
    : null;
}

/**
 * The format tokens of a site's `file_formats` the style draws a badge for, in
 * their order; null when it states none of them. A token outside the
 * standard's table is passed over.
 */
function drawnFormats(formats: readonly string[] | null | undefined): FileFormat[] | null {
  const drawn = [
    ...new Set(
      (formats ?? []).filter((token): token is FileFormat => inVocabulary(FILE_FORMATS, token)),
    ),
  ];
  return drawn.length > 0 ? drawn : null;
}

/**
 * The weight of each input, from its role: the subject large, context and
 * guidance at a middle weight, a reference or a setting small. One subject
 * leads: when several inputs are subjects, the first the method lists is drawn
 * large and the others at a context's weight, so the eye has one place to
 * start, unless an input takes its role by being read alike with the leader
 * (`role.read-alike`), which is drawn as the leader is. They stay on the
 * thread either way.
 */
function weighInputs(inputs: InputMeaning[], join: ReadingsJoin | null): void {
  const leader = inputs.find((input) => input.role?.value === "subject");
  const readAlikeWith = new Map(
    (join?.readings.inputs ?? []).flatMap((input) =>
      input.role.source.from === "derived" && input.role.source.rule === "role.read-alike"
        ? [[input.name, input.role.source.input] as const]
        : [],
    ),
  );
  for (const input of inputs) {
    if (!input.role) continue;
    input.weight = WEIGHT_OF_ROLE[input.role.value];
    if (input.role.value !== "subject" || !leader || input === leader) continue;
    if (readAlikeWith.get(input.name) !== leader.name) input.weight = "secondary";
  }
}

/** Compute what each piece of the method is. */
export function buildMethodMeaning(spec: GraphSpec): MethodMeaning {
  const ctx: Ctx = {
    spec,
    lookup: registryConceptLookup(spec.pipe_registry, spec.concept_registry),
    byId: new Map(spec.nodes.map((node) => [node.id, node])),
    children: new Map(),
    parent: new Map(),
  };
  for (const edge of spec.edges) {
    if (edge.kind !== "contains") continue;
    ctx.parent.set(edge.target, edge.source);
    ctx.children.set(edge.source, [...(ctx.children.get(edge.source) ?? []), edge.target]);
  }
  const root = spec.nodes.find((node) => !ctx.parent.has(node.id)) ?? null;
  const rootPipe = root ? blueprintOf(spec, root) : null;
  const join = readingsJoin(spec);

  // ── The method's inputs: their roles are the readings', their weights ours ──
  const inputs: InputMeaning[] = [];
  const rootInputs = root?.io.inputs ?? [];
  const roleOfInput = new Map((join?.readings.inputs ?? []).map((input) => [input.name, input]));
  for (const item of rootInputs) {
    const slot: StuffSpecInfo | undefined = ownEntry(rootPipe?.inputs, item.name);
    const concept = fullConcept(ctx, slot?.concept);
    const read = roleOfInput.get(item.name);
    inputs.push({
      name: item.name,
      digest: item.digest ?? `input:${item.name}`,
      concept,
      role: read ? fromDefault<InputRole>(read.role) : null,
      weight: null,
      intent: slot?.hints?.intent ?? conceptIntent(ctx, concept),
      // The slot's effective list, else its concept's as the registry resolves it.
      fileFormats: drawnFormats(slot?.file_formats ?? concept?.file_formats),
    });
  }
  weighInputs(inputs, join);

  // ── The values ──
  const values: Record<string, ValueMeaning> = {};
  const outputSpecOf = new Map<string, StuffSpecInfo | null>();
  // The file a layout step prints is in its format.
  const printedFormat = new Map<string, FileFormat>();
  // A value is read off the step that produced it: a controller forwarding it
  // (a sequence returning its last step's result) may name a wider concept, so
  // the operator that produced it is read first. Only a producer with a
  // blueprint says anything: a binding step has none, so a value it picks is
  // read off the controller that returns it. When several operators may produce
  // the value, as a condition's branches do, none of them is the one that
  // produced it, so it is read off the controller's own output rather than off
  // whichever branch the spec happens to list first.
  const operatorPipesOf = new Map<string, Set<PipeBlueprintUnion>>();
  const controllerOutputOf = new Map<string, StuffSpecInfo>();
  for (const node of spec.nodes) {
    const pipe = blueprintOf(spec, node);
    for (const item of node.io.outputs) {
      if (!item.digest) continue;
      if (!outputSpecOf.has(item.digest)) outputSpecOf.set(item.digest, null);
      if (!pipe) continue;
      if (!CONTROLLER_TYPES.has(node.pipe_type)) {
        const pipes = operatorPipesOf.get(item.digest) ?? new Set<PipeBlueprintUnion>();
        pipes.add(pipe);
        operatorPipesOf.set(item.digest, pipes);
      } else if (!controllerOutputOf.has(item.digest)) {
        controllerOutputOf.set(item.digest, pipe.output);
      }
    }
  }
  for (const digest of outputSpecOf.keys()) {
    const operators = [...(operatorPipesOf.get(digest) ?? [])];
    const sole = operators.length === 1 ? operators[0] : null;
    outputSpecOf.set(digest, sole?.output ?? controllerOutputOf.get(digest) ?? null);
    const format = layoutFormat(sole);
    if (format) printedFormat.set(digest, format);
  }
  const readingOf = (digest: string) => join?.valueOf(digest) ?? null;
  for (const input of inputs) {
    const read = readingOf(input.digest);
    values[input.digest] = {
      digest: input.digest,
      concept: input.concept,
      intent: input.intent,
      fileFormats: input.fileFormats,
      isFile:
        isFileValuedOutput(ownEntry(rootPipe?.inputs, input.name) ?? null, ctx.lookup) === true,
      standing: read ? fromDefault<ValueStanding>(read.standing) : null,
      onThread: read?.onThread ?? false,
    };
  }
  for (const [digest, outputSpec] of outputSpecOf) {
    if (values[digest]) continue;
    const concept = fullConcept(ctx, outputSpec?.concept);
    const printed = printedFormat.get(digest);
    const read = readingOf(digest);
    values[digest] = {
      digest,
      concept,
      intent: conceptIntent(ctx, concept),
      // The format a layout step prints is the one the file is in; otherwise
      // the formats the output's site, else its concept, allows.
      fileFormats: printed
        ? [printed]
        : drawnFormats(outputSpec?.file_formats ?? concept?.file_formats),
      isFile: isFileValuedOutput(outputSpec, ctx.lookup) === true,
      standing: read ? fromDefault<ValueStanding>(read.standing) : null,
      onThread: read?.onThread ?? false,
    };
  }
  // ── The subject's thread: every value the readings put on it, by digest ──
  // A digest no step makes, such as a batch's item, counts too.
  const thread = new Set<string>();
  const digests = new Set<string>();
  for (const node of spec.nodes) {
    for (const item of [...node.io.inputs, ...node.io.outputs]) {
      if (item.digest) digests.add(item.digest);
    }
  }
  for (const digest of digests) if (readingOf(digest)?.onThread) thread.add(digest);
  for (const input of inputs) if (values[input.digest]?.onThread) thread.add(input.digest);

  // ── The steps ──
  const steps: Record<string, StepMeaning> = {};
  const routedInputs: { node: GraphSpecNode; inputName: string }[] = [];
  for (const node of spec.nodes) {
    const pipe = blueprintOf(spec, node);
    const output = fullConcept(ctx, pipe?.output?.concept);
    const verdictField = fieldsWithPart(output, "verdict")[0] ?? null;
    const routed = pipe?.type === "PipeCondition" ? routedVerdict(ctx, pipe) : null;
    const routesOnVerdict = routed?.field ?? null;
    const shared = join?.stepOf(node.id) ?? null;
    const asOne = join?.asOneStepOf(node.id) ?? null;
    steps[node.id] = {
      nodeId: node.id,
      pipeType: node.pipe_type,
      pipe,
      isGroup: CONTROLLER_TYPES.has(node.pipe_type),
      read: shared !== null,
      ...stepKeysOf(shared),
      asOneStep: asOne ? stepKeysOf(asOne) : null,
      title: stepTitle(node, pipe),
      callsModel: MODEL_TYPES.has(node.pipe_type),
      onThread: join?.onThreadOf(node.id) ?? false,
      verdict: verdictField
        ? { field: verdictField, options: fieldChoices(output, verdictField) }
        : null,
      metrics: fieldsWithPart(output, "metric").map((field) => metricFact(output, field)),
      evidence: fieldsWithPart(output, "evidence"),
      fileOut: layoutFormat(pipe),
      routesOnVerdict,
      outcomes:
        pipe?.type === "PipeCondition"
          ? Object.fromEntries(
              Object.keys(pipe.outcome_map).map((key) => [
                key,
                ownEntry(pipe.outcome_words, key) ?? {},
              ]),
            )
          : {},
      defaultOutcome: pipe?.type === "PipeCondition" ? (pipe.default_outcome_words ?? null) : null,
      question: routed ? questionOf(routed.description) : null,
      answers:
        routed && pipe?.type === "PipeCondition"
          ? Object.fromEntries(
              Object.keys(pipe.outcome_map).flatMap((key) => {
                const option = routed.options.find((candidate) => candidate.value === key);
                return option ? [[key, option]] : [];
              }),
            )
          : {},
      verdictRouted: false,
      laidOutBy: null,
      laysOut: null,
      pairGroup: null,
      thinksInside: false,
    };
    if (routed) routedInputs.push({ node, inputName: routed.inputName });
  }

  // ── A verdict a condition routes on is shown by the condition, not its producer ──
  for (const { node, inputName } of routedInputs) {
    const digest = node.io.inputs.find((item) => item.name === inputName)?.digest;
    if (!digest) continue;
    const producer = spec.nodes.find(
      (candidate) =>
        !(candidate.pipe_type && CONTROLLER_TYPES.has(candidate.pipe_type)) &&
        candidate.io.outputs.some((item) => item.digest === digest),
    );
    const step = producer ? steps[producer.id] : undefined;
    if (step?.verdict) step.verdictRouted = true;
  }

  // ── A layout step that only lays out what one step wrote is drawn as part of it ──
  const mainOutputDigests = new Set(
    (root?.io.outputs ?? []).flatMap((item) => (item.digest ? [item.digest] : [])),
  );
  pairWritingWithLayout(ctx, steps, mainOutputDigests);

  // ── A batch with no words of its own is titled by the step it runs for each item ──
  // Deepest first: a batch whose branch is itself a batch takes that batch's
  // title once it has been resolved, never the description it started with.
  const batchTitled = new Set<string>();
  const titleBatch = (step: StepMeaning): void => {
    if (batchTitled.has(step.nodeId)) return;
    batchTitled.add(step.nodeId);
    if (step.title.source === "action" || step.title.source === "activity") return;
    const branch = (ctx.children.get(step.nodeId) ?? []).map((id) => steps[id]).find(Boolean);
    if (!branch) return;
    if (branch.pipeType === "PipeBatch") titleBatch(branch);
    step.title = { ...branch.title };
  };
  for (const step of Object.values(steps)) if (step.pipeType === "PipeBatch") titleBatch(step);

  // ── The groups, top down, so a group knows whether its parent opens ──
  const groups: Record<string, GroupMeaning> = {};
  const visit = (id: string, parentOpen: boolean) => {
    const step = steps[id];
    if (!step) return;
    if (step.isGroup && id !== root?.id) {
      groups[id] = scoreGroup(ctx, steps, id, parentOpen);
    }
    // A condition is always drawn open (the default folds never fold one), so
    // its branches sit under an open parent whatever it scored.
    const open =
      id === root?.id || step.pipeType === "PipeCondition" || (groups[id]?.open.value ?? true);
    for (const child of ctx.children.get(id) ?? []) visit(child, open);
  };
  if (root) visit(root.id, true);

  // ── A pair that is its group's whole content: the group does the merging ──
  // Folded, the group speaks as the writing step, with the layout step's file;
  // opened, the two are drawn apart, the file on the layout step alone.
  for (const group of Object.values(groups)) {
    const direct = (ctx.children.get(group.nodeId) ?? []).map((id) => steps[id]).filter(Boolean);
    const writer = direct.find((step) => step.laidOutBy !== null);
    const layout = writer?.laidOutBy ? steps[writer.laidOutBy] : undefined;
    if (direct.length !== 2 || !writer || !layout || !direct.includes(layout)) continue;
    writer.pairGroup = group.nodeId;
    layout.pairGroup = group.nodeId;
    // The writer carried the file only to be drawn as the pair; drawn alone, it makes none.
    writer.fileOut = null;
    const step = steps[group.nodeId];
    step.fileOut = layout.fileOut;
    step.callsModel = writer.callsModel;
    if (step.task.source.from !== "hint") step.task = writer.task;
    if (step.stage.source.from !== "hint") step.stage = layout.stage;
    Object.assign(step, statedEmphasis(step, [writer, layout]));
  }

  // ── A folded group looks like what it holds ──
  // A group on whose inside the subject's thread runs is drawn on the thread
  // too, so its colour does not change when it is opened. Set after scoring,
  // which reads the group's own inputs.
  // Likewise a group holding a step that thinks looks like one.
  for (const group of Object.values(groups)) {
    const step = steps[group.nodeId];
    if (!step) continue;
    const inside = descendants(ctx, group.nodeId)
      .map((id) => steps[id])
      .filter((child) => child && !child.isGroup);
    if (!step.onThread) step.onThread = inside.some((child) => child.onThread);
    step.thinksInside = inside.some((child) => THINKING_TYPES.has(child.pipeType));
  }

  return { rootId: root?.id ?? null, steps, inputs, values, groups, thread, join };
}

/**
 * Pair each layout step (`PipeDocGen`) with the step that wrote what it lays
 * out, when the two are one gesture: every input of the layout step comes from
 * that one writing step, which calls a model, and nothing else reads what it
 * wrote. The writing step then shows the layout step's file.
 */
function pairWritingWithLayout(
  ctx: Ctx,
  steps: Record<string, StepMeaning>,
  mainOutputDigests: ReadonlySet<string>,
): void {
  const isOperator = (node: GraphSpecNode) =>
    !(node.pipe_type && CONTROLLER_TYPES.has(node.pipe_type));
  for (const node of ctx.spec.nodes) {
    if (node.pipe_type !== "PipeDocGen") continue;
    const layout = steps[node.id];
    const digests = node.io.inputs.map((item) => item.digest);
    if (!layout?.fileOut || digests.length === 0 || digests.some((d) => d === undefined)) continue;
    // Every input comes from one step's outputs: none is a method input or a
    // controller's combined result.
    const producerOf = (digest: string | undefined) =>
      ctx.spec.nodes.find(
        (candidate) =>
          isOperator(candidate) && candidate.io.outputs.some((item) => item.digest === digest),
      )?.id;
    const producers = new Set(digests.map(producerOf));
    if (producers.size !== 1 || producers.has(undefined)) continue;
    const [writerId] = producers as Set<string>;
    const writer = steps[writerId];
    const writerNode = ctx.byId.get(writerId);
    if (!writer?.callsModel || !writerNode) continue;
    // What the writer wrote is read by the layout step alone: a condition
    // routing on it, or any other step reading it, keeps the two apart.
    const written = writerNode.io.outputs.flatMap((item) => (item.digest ? [item.digest] : []));
    const readByOthers = ctx.spec.nodes.some(
      (reader) =>
        reader.id !== node.id &&
        (isOperator(reader) || reader.pipe_type === "PipeCondition") &&
        reader.io.inputs.some((item) => item.digest && written.includes(item.digest)),
    );
    if (readByOthers || written.some((digest) => mainOutputDigests.has(digest))) continue;
    writer.laidOutBy = node.id;
    writer.fileOut = layout.fileOut;
    layout.laysOut = writerId;
  }
}

interface RoutedVerdict {
  /** The condition's input holding the verdict (`assessment`). */
  inputName: string;
  /** The verdict field (`decision`). */
  field: string;
  /** The field's description, which the condition's question is made from. */
  description: string | null;
  options: ChoiceOptionWords[];
}

/** A run's `expression`, which the runner wrapped in `{{ … }}`: the path inside, whitespace and markers aside. */
const RUN_WRAPPED_EXPRESSION = /^\s*\{\{-?\s*([\s\S]*?)\s*-?\}\}\s*$/;

/**
 * The input and field a condition's expression reads, when it reads nothing
 * else (`assessment.decision`), or null: the standard's rule (`routedPath` of
 * `mthds/readings`, MTHDS "Terms the Rules Use"), read off the shapes a graph
 * holds a condition in. An `expression_template` is read as written. An
 * `expression` is read as the path it holds; a run's graph holds it wrapped
 * in `{{ … }}` by the runner, which reads the path alone, so it is unwrapped.
 * A condition with no `expression_field` is either the static builder's, which
 * holds a bare path, or a run's stored by an older pipelex, which holds the
 * template it rendered: a text with `{{` in it is read as a template, any
 * other as a path.
 */
export function routedPath(
  pipe: Pick<PipeConditionBlueprint, "expression" | "expression_field">,
): { inputName: string; field: string } | null {
  const text = pipe.expression;
  if (pipe.expression_field === "expression") {
    const wrapped = RUN_WRAPPED_EXPRESSION.exec(text);
    return standardRoutedPath(wrapped ? wrapped[1] : text, "expression");
  }
  if (pipe.expression_field === "expression_template" || text.includes("{{")) {
    return standardRoutedPath(text, "expression_template");
  }
  return standardRoutedPath(text, "expression");
}

/** The verdict field a condition's expression routes on (`assessment.decision`), or null. */
function routedVerdict(
  ctx: Ctx,
  pipe: Extract<PipeBlueprintUnion, { type: "PipeCondition" }>,
): RoutedVerdict | null {
  const path = routedPath(pipe);
  if (!path) return null;
  const { inputName, field } = path;
  const concept = fullConcept(ctx, ownEntry(pipe.inputs, inputName)?.concept);
  if (!concept || fieldFacts(concept, field)?.hints?.part !== "verdict") return null;
  const properties = concept.json_schema?.properties as
    | Record<string, { description?: unknown }>
    | undefined;
  const description = ownEntry(properties, field)?.description;
  return {
    inputName,
    field,
    description: typeof description === "string" ? description : null,
    options: fieldChoices(concept, field),
  };
}

function capitalize(text: string): string {
  return text.length > 0 ? text[0].toUpperCase() + text.slice(1) : text;
}

const QUESTION_WORDS = /^(what|which|who|whom|whose|where|when|why|how)\b/i;

/**
 * The question a verdict field's description asks, or null when it has none.
 * A description is written as an indirect question or a noun phrase ("What
 * kind of report it is", "Whether to sign", "What to do with the claim"); the
 * question puts it back in the direct form: the subject and its "is" or
 * "are" are inverted, "whether to" is dropped, and a question mark ends it.
 */
export function questionOf(description: string | null): string | null {
  const text = description?.trim().replace(/[.?!]+$/, "");
  if (!text) return null;
  const whether = /^whether\s+(.+)$/i.exec(text);
  if (whether) {
    const rest = whether[1];
    const toDo = /^to\s+(.+)$/i.exec(rest);
    if (toDo) return `${capitalize(toDo[1])}?`;
    // "whether the clause is acceptable": "Is the clause acceptable?"
    const statement = /^(.+?)\s(is|are|was|were)\s(.+)$/i.exec(rest);
    if (statement)
      return `${capitalize(statement[2].toLowerCase())} ${statement[1]} ${statement[3]}?`;
    return `${capitalize(rest)}?`;
  }
  if (QUESTION_WORDS.test(text)) {
    // "What kind of report it is": "What kind of report is it?"
    let inverted = text.replace(/\s(it|they|this|that)\s(is|are|was|were)$/i, " $2 $1");
    // "How the region is doing against plan": "How is the region doing against plan?"
    inverted = inverted.replace(
      /^(how|what|why|where|when)\s+(the\s+[a-z]+|it|they)\s+(is|are|was|were)\s/i,
      "$1 $3 $2 ",
    );
    return `${capitalize(inverted)}?`;
  }
  return `${capitalize(text)}?`;
}

/** The operator steps a group holds, at any depth, with its nested groups. */
function descendants(ctx: Ctx, id: string): string[] {
  const out: string[] = [];
  for (const child of ctx.children.get(id) ?? []) {
    out.push(child, ...descendants(ctx, child));
  }
  return out;
}

/** A group's interest score must reach this for the group to open on a fresh graph. */
export const OPEN_THRESHOLD = 3;
/** A group this small opens inside an open parent once anything at all makes it interesting. */
export const SMALL_GROUP_STEPS = 3;

function scoreGroup(
  ctx: Ctx,
  steps: Record<string, StepMeaning>,
  id: string,
  parentOpen: boolean,
): GroupMeaning {
  const group = steps[id];
  const inside = descendants(ctx, id)
    .map((child) => steps[child])
    .filter(Boolean);
  const operators = inside.filter((step) => !step.isGroup);
  const reasons: string[] = [];
  let interest = 0;
  const add = (points: number, reason: string) => {
    interest += points;
    reasons.push(`${points > 0 ? "+" : ""}${points} ${reason}`);
  };
  if (operators.some((step) => step.verdict)) add(3, "reaches a verdict");
  if (group.routesOnVerdict) add(2, "routes on a verdict");
  if (inside.some((step) => step.pipeType === "PipeCondition")) add(2, "holds a decision");
  if (inside.some((step) => step.focus.value === "key" && step.focus.source.from === "hint")) {
    add(2, "holds a key step");
  }
  if (inside.some((step) => step.stakes.value === "high")) add(1, "holds a high-stakes step");
  if (operators.some((step) => step.fileOut)) add(1, "produces a file");
  if (group.onThread) add(1, "on the subject's thread");
  if (operators.length > 0 && operators.every((step) => step.focus.value === "minor")) {
    add(-2, "only minor steps");
  }
  const focus = group.focus;
  // A group that is nothing but one step writing and another laying it out is
  // one gesture: drawn folded, as one step showing the file.
  const direct = (ctx.children.get(id) ?? []).map((child) => steps[child]).filter(Boolean);
  const pair =
    direct.length === 2 &&
    direct.some((step) => step.laidOutBy !== null && direct.includes(steps[step.laidOutBy]));
  let open: Sourced<boolean>;
  if (focus.source.from === "hint" && focus.value === "key") open = hinted(true);
  else if (pair && focus.source.from !== "hint") {
    open = guessed(false, "it writes one thing and lays it out as a file");
  } else if (focus.source.from === "hint" && focus.value === "minor") open = hinted(false);
  else if (interest >= OPEN_THRESHOLD) open = guessed(true, `interest ${interest}`);
  else if (parentOpen && operators.length <= SMALL_GROUP_STEPS && interest >= 1) {
    open = guessed(true, `a small group of interest ${interest} inside an open one`);
  } else open = guessed(false, `interest ${interest}`);
  return { nodeId: id, interest, reasons, open };
}

// ─── The author's spelling ───────────────────────────────────────────────────

const PROSE_KEYS: ReadonlySet<string> = new Set(["description", "activity", "action"]);

function proseOf(value: unknown, out: string[], depth = 0): void {
  if (depth > 8 || value === null || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (typeof child === "string" && PROSE_KEYS.has(key)) out.push(child);
    else proseOf(child, out, depth + 1);
  }
}

/**
 * The words the author writes in capitals and never otherwise ("NDA", "PDF",
 * "CV"), read from the method's own prose: its pipes' descriptions, activities
 * and actions, and its concepts' and fields' descriptions. Keyed by the word in
 * lower case, so a title made from an identifier ("Nda") can be spelled back.
 */
export function authorSpellings(spec: GraphSpec): ReadonlyMap<string, string> {
  const prose: string[] = [];
  proseOf(spec.pipe_registry, prose);
  proseOf(spec.concept_registry, prose);
  const capitals = new Map<string, string>();
  const otherwise = new Set<string>();
  for (const text of prose) {
    for (const [word] of text.matchAll(/[A-Za-z]+/g)) {
      const lower = word.toLowerCase();
      if (word.length >= 2 && word === word.toUpperCase()) capitals.set(lower, word);
      // A plural in capitals ("CVs") spells its singular.
      else if (/^[A-Z]{2,}s$/.test(word)) capitals.set(lower.slice(0, -1), word.slice(0, -1));
      else otherwise.add(lower);
    }
  }
  for (const lower of otherwise) capitals.delete(lower);
  return capitals;
}

/** A title with each word the author writes in capitals spelled their way. */
export function spellAsAuthor(text: string, spellings: ReadonlyMap<string, string>): string {
  if (spellings.size === 0) return text;
  return text.replace(/[A-Za-z]+/g, (word) => {
    const lower = word.toLowerCase();
    const plural = lower.endsWith("s") ? spellings.get(lower.slice(0, -1)) : undefined;
    return spellings.get(lower) ?? (plural ? `${plural}s` : word);
  });
}
