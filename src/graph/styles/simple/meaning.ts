// ─── The simple style's meaning model ────────────────────────────────────────
// One pure, React-free pass over a GraphSpec that says what each piece of the
// method is, so the drawing code only maps facts to visuals. Every answer
// carries its source: the method's own hint, or the guess and the rule that
// made it (guessing comes first, the hint corrects it). The facts it reads are
// the GraphSpec's meaning facts (`ConceptInfo.hints`, `.unit`,
// `.file_formats`, `.fields`, an input slot's `hints` and `file_formats`, a
// pipe's `action` and `hints`), the outcome words, `activity` and the pipe
// types; the guesses are written down in docs/graph-styles.md.
//
// For each step: its stage, task, focus and stakes; its title; whether it calls
// an AI model; whether it lies on the subject's thread; what it produces (a
// verdict, metrics, evidence, a file). For each input of the method: its role
// and weight. For each value: its intent, its file formats, and whether it is
// the deliverable, a finding or working material. For each group: an interest
// score from what it contains, and whether it opens on a fresh graph.

import type {
  ChoiceOptionWords,
  ConceptFieldFacts,
  ConceptInfo,
  GraphSpec,
  GraphSpecNode,
  GraphSpecNodeIoItem,
  NodePipeType,
  OutcomeWords,
  PipeBlueprintUnion,
  PipeConditionBlueprint,
  StuffSpecInfo,
} from "@graph/types";
import { BINDING_STEP_TYPE, PIPE_BATCH_TYPE } from "@graph/types";
import type { PipeControllerType, PipeOperatorType } from "@graph/types";
import { resolveNodeBlueprint } from "@graph/graphAnalysis";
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
  PIPE_FOCUSES,
  PIPE_STAGES,
  PIPE_STAKES,
  PIPE_TASKS,
  ROLE_WORDS,
  inVocabulary,
  type FileFormat,
  type PipeFocus,
  type PipeStage,
  type PipeStakes,
  type PipeTask,
  type RoleWord,
} from "./vocabularies";

// ─── Answers and their sources ───────────────────────────────────────────────

/** Where an answer comes from: the method's hint, or a guess and the rule that made it. */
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

/** How much room an input takes on the chart, from its role. */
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

export interface StepMeaning {
  nodeId: string;
  pipeType: NodePipeType;
  /** The registry entry, when the spec carries one. */
  pipe: PipeBlueprintUnion | null;
  isGroup: boolean;
  stage: Sourced<PipeStage | null>;
  task: Sourced<PipeTask | null>;
  focus: Sourced<PipeFocus>;
  stakes: Sourced<PipeStakes | null>;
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
  role: Sourced<InputRole>;
  weight: InputWeight;
  intent: string | null;
  fileFormats: FileFormat[] | null;
}

export interface ValueMeaning {
  digest: string;
  concept: ConceptInfo | null;
  intent: string | null;
  fileFormats: FileFormat[] | null;
  isFile: boolean;
  standing: Sourced<ValueStanding>;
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

function fieldsWithIntent(concept: ConceptInfo | null, ...intents: string[]): string[] {
  return fieldsWithHint(concept, "intent", intents);
}

/** A choice field's options, in declaration order; none when it declares no choices. */
function fieldChoices(concept: ConceptInfo | null, field: string): ChoiceOptionWords[] {
  return fieldFacts(concept, field)?.choices ?? [];
}

function isNative(concept: ConceptInfo | null, ...codes: string[]): boolean {
  return concept?.domain_code === "native" && codes.includes(concept.code);
}

/** The natives that hold a document, or the pages read off one. */
const DOCUMENT_NATIVES = ["Document", "PDF", "Page", "TextAndImages"];

/** A concept of the method's own with fields: what an extraction fills in. */
function isStructure(concept: ConceptInfo | null): boolean {
  if (!concept || concept.domain_code === "native") return false;
  const properties = concept.json_schema?.properties;
  return (
    typeof properties === "object" && properties !== null && Object.keys(properties).length > 0
  );
}

/** Working-material natives: what a step reads off a file on the way to the content. */
const WORKING_NATIVES = ["Page", "TextAndImages", "SearchResult", "Html", "JSON"];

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

// ─── Guesses ─────────────────────────────────────────────────────────────────

interface StepFacts {
  node: GraphSpecNode;
  pipe: PipeBlueprintUnion | null;
  output: ConceptInfo | null;
  readsReference: boolean;
  readsImage: boolean;
  /** Whether it reads a document: a file, a PDF, or the pages read off one. */
  readsDocument: boolean;
  verdictField: string | null;
  isMainOutput: boolean;
  /** Whether its output reaches a deliverable: a PipeDocGen step, or the main output. */
  feedsDelivery: boolean;
  routesOnVerdict: string | null;
}

function guessStage(facts: StepFacts): Sourced<PipeStage | null> {
  const type = facts.node.pipe_type;
  if (type === BINDING_STEP_TYPE) return guessed("support", "a binding step");
  if (type === "PipeCompose") return guessed("support", "a PipeCompose step");
  if (type === "PipeCondition") {
    return facts.routesOnVerdict
      ? guessed("judgment", "a condition routing on a verdict")
      : guessed(null, "a condition routing on no verdict");
  }
  if (CONTROLLER_TYPES.has(type)) return guessed(null, "a group");
  if (facts.verdictField) return guessed("judgment", "its output holds a verdict field");
  if (type === "PipeDocGen") return guessed("delivery", "a PipeDocGen step");
  if (type === "PipeSpeechGen") return guessed("delivery", "a PipeSpeechGen step");
  if (type === "PipeSearch") return guessed("research", "a PipeSearch step");
  if (type === "PipeJudge") return guessed("judgment", "a PipeJudge step");
  if (type === "PipeExtract" || type === "PipeTranscribe") {
    return facts.readsReference
      ? guessed("support", "it reads a reference input")
      : guessed("intake", `a ${type} step`);
  }
  if (type === "PipeLLM" || type === "PipeImgGen" || type === "PipeStructure") {
    const prose =
      fieldsWithPart(facts.output, "body").length > 0 ||
      fieldsWithIntent(facts.output, "prose").length > 0;
    if (facts.isMainOutput) return guessed("drafting", "it writes the main output");
    if (prose && facts.feedsDelivery) {
      return guessed("drafting", "it writes prose on the way to a deliverable");
    }
    return guessed("analysis", "an AI step with no verdict or deliverable in its output");
  }
  return guessed("analysis", `a ${type} step`);
}

function guessTask(facts: StepFacts): Sourced<PipeTask | null> {
  const type = facts.node.pipe_type;
  if (type !== "PipeLLM" && type !== "PipeStructure") {
    return guessed(null, "the pipe type says what it does");
  }
  const output = facts.output;
  if (facts.verdictField) return guessed("decision", "its output holds a verdict");
  if (isNative(output, "Choice", "YesNo"))
    return guessed("classification", "a Choice or YesNo out");
  if (facts.readsImage) return guessed("inspection", "it reads an image");
  if (fieldsWithPart(output, "body").length > 0 || fieldsWithIntent(output, "prose").length > 0) {
    return guessed("writing", "its output holds a body or prose field");
  }
  if (isNative(output, "Rating") || fieldsWithIntent(output, "rating").length > 0) {
    return guessed("scoring", "its output holds a rating");
  }
  if (fieldsWithPart(output, "summary").length > 0) {
    return guessed("summarization", "its output holds a summary field");
  }
  if (isNative(output, "Text", "Markdown")) return guessed("writing", "it writes a text");
  if (facts.readsDocument && isStructure(output)) {
    return guessed("extraction", "it turns a document into a structure");
  }
  return guessed(null, "nothing in the semantics says which");
}

function guessFocus(stage: PipeStage | null): Sourced<PipeFocus> {
  if (stage === "support") return guessed("minor", "a support step");
  if (stage === "judgment") return guessed("key", "a judgment step");
  return guessed("standard", "the default");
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
 * The step a batch is drawn as, one card standing for the whole batch: the
 * branch's meaning, with each step key the batch's own hint states put in its
 * place, so the batch's stated words lead and the branch's fill in where it
 * states none (`speakingStep`). When the batch states the
 * stage and neither the batch nor the branch states a focus, the focus is
 * guessed again from that stage, as it is for any step, so a batch stated
 * `support` over a step guessed `key` is minor.
 */
export function withBatchHints(branch: StepMeaning, batch: StepMeaning): StepMeaning {
  const stated = <T>(own: Sourced<T>, fallback: Sourced<T>): Sourced<T> =>
    own.source.from === "hint" ? own : fallback;
  const stage = stated(batch.stage, branch.stage);
  const focusStated = batch.focus.source.from === "hint" || branch.focus.source.from === "hint";
  const focus =
    !focusStated && batch.stage.source.from === "hint"
      ? guessFocus(stage.value)
      : stated(batch.focus, branch.focus);
  return {
    ...branch,
    stage,
    task: stated(batch.task, branch.task),
    focus,
    stakes: stated(batch.stakes, branch.stakes),
  };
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
 * The step a batch's branch is read as, with the batch's hints laid over it:
 * the branch's step, or for a batch of a batch the innermost step, each
 * enclosing batch overriding, from the inside out, only the keys its own hints
 * state. Null when the branch is a group other than a batch, which is read as
 * its own steps.
 */
function batchBranchStep(
  meaning: MethodMeaning,
  index: ContainsIndex,
  id: string,
): StepMeaning | null {
  const batch = meaning.steps[id];
  const branch = index.firstChildOf.get(id);
  const inner = branch ? meaning.steps[branch] : undefined;
  if (!batch || !branch || !inner) return null;
  const leaf =
    inner.pipeType === PIPE_BATCH_TYPE
      ? batchBranchStep(meaning, index, branch)
      : inner.isGroup
        ? null
        : inner;
  return leaf ? withBatchHints(leaf, batch) : null;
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
    meaning.steps[id]?.pipeType === PIPE_BATCH_TYPE && batchBranchStep(meaning, index, id) !== null
  );
}

/**
 * The meaning a node speaks with, where a batch is concerned. A batch read as
 * one step, as the flowchart draws it folded and the run timeline draws it as
 * one line, is worded by the batch's own `action` or `activity` when the author
 * wrote one, which words the whole batch, and otherwise by the inner step's
 * words; its stage, task, focus and stakes are the batch's where the batch's
 * hints state them and the inner step's elsewhere (`withBatchHints`), and its
 * other answers the inner step's. The one step of a batch's branch speaks the
 * same way, since it stands for the batch. Any other node speaks as itself.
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
    // with the batch's own words and hints. A batch with no words of its own
    // already carries its branch's title (`buildMethodMeaning`).
    const inner = batchBranchStep(meaning, index, id);
    if (inner) speaking = { ...inner, nodeId: id, title: step.title };
  }
  // The one step of a batch's branch, a folded inner batch included, stands
  // for that batch: the batch's words and hints lead.
  const parent = index.parentOf.get(id);
  const batch = parent ? meaning.steps[parent] : undefined;
  if (batch?.pipeType !== PIPE_BATCH_TYPE) return speaking;
  const hinted = withBatchHints(speaking, batch);
  return batch.title.source === "action" || batch.title.source === "activity"
    ? { ...hinted, title: batch.title }
    : hinted;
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
 * A pipe's own hint for one of the step keys, when it is a word of the key's
 * vocabulary; otherwise the guess. An unknown word reads as no hint, so the
 * guess stands (MTHDS, "Intent Hints": a consumer ignores a word it does not know).
 */
function hintOr<T extends string, U extends T | null>(
  words: readonly T[],
  word: string | undefined,
  guess: Sourced<U>,
): Sourced<U> {
  return inVocabulary(words, word) ? hinted(word as U) : guess;
}

/** The role a slot's hint gives, when it is a word of the vocabulary. */
function hintedRole(slot: StuffSpecInfo | undefined): InputRole | null {
  const role = slot?.hints?.role;
  return inVocabulary(ROLE_WORDS, role) ? role : null;
}

/** A template's `{{ … }}` and `{% … %}` blocks, the only text in it that reads a value. */
const TEMPLATE_BLOCK = /\{\{([\s\S]*?)\}\}|\{%([\s\S]*?)%\}/g;
/** A quoted string, which reads nothing. */
const STRING_LITERAL = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;
/** A name at the root of a path: `tier`, `assessment` in `assessment.decision`, never `decision`. */
const ROOT_NAME = /(?<![.\w])[A-Za-z_][A-Za-z0-9_]*/g;

/**
 * The names a condition's expression reads at their root: `tier` in `tier`,
 * `{{ tier }}` or `tier == "gold"`, `assessment` in `assessment.decision`. A
 * template, and a run's expression wrapped in `{{ … }}`, reads only inside its
 * blocks; a quoted string reads nothing. Keywords and filters come out too,
 * which is harmless: a caller keeps only the condition's own inputs.
 */
function namesRoutedOn(
  pipe: Pick<PipeConditionBlueprint, "expression" | "expression_field">,
): Set<string> {
  const text = pipe.expression;
  const isTemplate = pipe.expression_field === "expression_template" || /\{\{|\{%/.test(text);
  const read = isTemplate
    ? [...text.matchAll(TEMPLATE_BLOCK)].map((block) => block[1] ?? block[2] ?? "").join(" ")
    : text;
  return new Set(read.replace(STRING_LITERAL, " ").match(ROOT_NAME) ?? []);
}

/**
 * The digest each value is read under, keyed by the digest a step reads: a
 * batch's item is read as the list it is taken from, through the `batch_item`
 * edge that links them, so a step run item by item over a list reads the list.
 * A batch over a batch's item resolves to the outer list.
 */
function readAsOf(spec: GraphSpec): (digest: string) => string {
  const listOfItem = new Map<string, string>();
  for (const edge of spec.edges) {
    if (edge.kind === "batch_item" && edge.source_stuff_digest && edge.target_stuff_digest) {
      listOfItem.set(edge.target_stuff_digest, edge.source_stuff_digest);
    }
  }
  return (digest) => {
    const seen = new Set([digest]);
    let current = digest;
    for (;;) {
      const list = listOfItem.get(current);
      if (list === undefined || seen.has(list)) return current;
      seen.add(list);
      current = list;
    }
  };
}

/**
 * The steps that read each digest, as one signature per digest: every step
 * that names it among its inputs, or names an item taken from it by a batch,
 * and every condition whose expression routes on it. A group that only passes
 * a value on reads nothing; a condition reads only what it routes on.
 */
function readerSignatures(ctx: Ctx): Map<string, string> {
  const readAs = readAsOf(ctx.spec);
  const readers = new Map<string, Set<string>>();
  const addReader = (digest: string | undefined, nodeId: string): void => {
    if (digest === undefined) return;
    const read = readAs(digest);
    readers.set(read, (readers.get(read) ?? new Set()).add(nodeId));
  };
  for (const node of ctx.spec.nodes) {
    if (node.pipe_type === "PipeCondition") {
      const pipe = blueprintOf(ctx.spec, node);
      if (pipe?.type !== "PipeCondition") continue;
      const routedOn = namesRoutedOn(pipe);
      for (const item of node.io.inputs) {
        if (routedOn.has(item.name)) addReader(item.digest, node.id);
      }
      continue;
    }
    if (node.pipe_type && CONTROLLER_TYPES.has(node.pipe_type)) continue;
    for (const item of node.io.inputs) addReader(item.digest, node.id);
  }
  return new Map([...readers].map(([digest, ids]) => [digest, [...ids].sort().join("\u0000")]));
}

/**
 * Inputs of one concept, one multiplicity and the same readers, none stating
 * a role, are twins: nothing the method says tells them apart, so each takes
 * the role and the weight of the first twin the method lists. Two `Image[]`
 * inputs read by the same steps are drawn alike rather than one as the
 * subject and the other as a dashed reference, as the guess by position
 * would. The readers are those of `readerSignatures`: a step run item by item
 * over one of them, or a condition routing on one, tells them apart. An input
 * that states a role is no twin.
 */
function weighTwinsAlike(
  ctx: Ctx,
  inputs: InputMeaning[],
  rootInputs: readonly GraphSpecNodeIoItem[],
  rootPipe: PipeBlueprintUnion | null,
): void {
  const signatures = readerSignatures(ctx);
  const readersOf = (digest: string | undefined): string =>
    digest === undefined ? "" : (signatures.get(digest) ?? "");
  const twins = new Map<string, InputMeaning[]>();
  for (const [index, item] of rootInputs.entries()) {
    const input = inputs[index];
    const slot: StuffSpecInfo | undefined = ownEntry(rootPipe?.inputs, item.name);
    const readers = readersOf(item.digest);
    if (!slot || readers === "" || input.role.source.from === "hint") continue;
    const key = [
      `${slot.concept.domain_code}.${slot.concept.code}`,
      String(slot.multiplicity ?? ""),
      readers,
    ].join("\u0001");
    twins.set(key, [...(twins.get(key) ?? []), input]);
  }
  for (const group of twins.values()) {
    if (group.length < 2) continue;
    const [leader, ...others] = group;
    for (const input of others) {
      input.role = guessed(leader.role.value, `read alike with ${leader.name}`);
      input.weight = leader.weight;
    }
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

  // ── The method's inputs and their roles ──
  const inputs: InputMeaning[] = [];
  const rootInputs = root?.io.inputs ?? [];
  const fileInputNames = rootInputs
    .filter(
      (item) =>
        isFileValuedOutput(ownEntry(rootPipe?.inputs, item.name) ?? null, ctx.lookup) === true,
    )
    .map((item) => item.name);
  for (const [index, item] of rootInputs.entries()) {
    const slot: StuffSpecInfo | undefined = ownEntry(rootPipe?.inputs, item.name);
    const concept = fullConcept(ctx, slot?.concept);
    const slotRole = hintedRole(slot);
    const role: Sourced<InputRole> = slotRole
      ? hinted(slotRole)
      : fileInputNames.length > 0
        ? item.name === fileInputNames[0]
          ? guessed("subject", "the method's first file input")
          : guessed(
              fileInputNames.includes(item.name) ? "reference" : "context",
              "not the first file input",
            )
        : index === 0
          ? guessed("subject", "the method's first input")
          : guessed("context", "not the first input");
    inputs.push({
      name: item.name,
      digest: item.digest ?? `input:${item.name}`,
      concept,
      role,
      weight: WEIGHT_OF_ROLE[role.value],
      intent: slot?.hints?.intent ?? conceptIntent(ctx, concept),
      // The slot's effective list, else its concept's as the registry resolves it.
      fileFormats: drawnFormats(slot?.file_formats ?? concept?.file_formats),
    });
  }
  // One subject leads: when several inputs are subjects, the first the method
  // lists is drawn as the subject and the others at a context's weight, so
  // the eye has one place to start. They stay on the thread.
  const leadSubject = inputs.find((input) => input.role.value === "subject");
  for (const input of inputs) {
    if (input.role.value === "subject" && input !== leadSubject) input.weight = "secondary";
  }
  weighTwinsAlike(ctx, inputs, rootInputs, rootPipe);
  const roleOfDigest = new Map(inputs.map((input) => [input.digest, input.role.value]));

  // ── The subject's thread: every value derived from a subject input ──
  const thread = new Set(
    inputs.filter((input) => input.role.value === "subject").map((input) => input.digest),
  );
  for (let changed = true; changed; ) {
    changed = false;
    for (const node of spec.nodes) {
      // Only a step that does the work derives its outputs from its inputs: a
      // controller's inputs and outputs summarise its steps', so reading the
      // subject says nothing of what each of its results was made from. Its
      // results reach the thread through the step that produced them, or the
      // combine and batch edges below.
      if (node.pipe_type && CONTROLLER_TYPES.has(node.pipe_type)) continue;
      if (!node.io.inputs.some((item) => item.digest && thread.has(item.digest))) continue;
      for (const item of node.io.outputs) {
        if (item.digest && !thread.has(item.digest)) {
          thread.add(item.digest);
          changed = true;
        }
      }
    }
    for (const edge of spec.edges) {
      const from = edge.source_stuff_digest;
      const to = edge.target_stuff_digest;
      if (from && to && thread.has(from) && !thread.has(to)) {
        thread.add(to);
        changed = true;
      }
    }
  }

  // ── The values ──
  const mainOutputDigests = new Set(
    (root?.io.outputs ?? []).flatMap((item) => (item.digest ? [item.digest] : [])),
  );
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
  for (const input of inputs) {
    values[input.digest] = {
      digest: input.digest,
      concept: input.concept,
      intent: input.intent,
      fileFormats: input.fileFormats,
      isFile: fileInputNames.includes(input.name),
      standing: guessed("working", "a method input"),
      onThread: thread.has(input.digest),
    };
  }
  for (const [digest, outputSpec] of outputSpecOf) {
    if (values[digest]) continue;
    const concept = fullConcept(ctx, outputSpec?.concept);
    const isFile = isFileValuedOutput(outputSpec, ctx.lookup) === true;
    const printed = printedFormat.get(digest);
    const standing: Sourced<ValueStanding> = mainOutputDigests.has(digest)
      ? guessed("deliverable", "the method's main output")
      : isNative(concept, ...WORKING_NATIVES)
        ? guessed("working", "a working-material native")
        : fieldsWithPart(concept, "verdict", "metric", "evidence", "summary").length > 0
          ? guessed("finding", "it holds a verdict, metric, evidence or summary field")
          : isFile
            ? guessed("deliverable", "a file the method produces")
            : guessed("working", "the default");
    values[digest] = {
      digest,
      concept,
      intent: conceptIntent(ctx, concept),
      // The format a layout step prints is the one the file is in; otherwise
      // the formats the output's site, else its concept, allows.
      fileFormats: printed
        ? [printed]
        : drawnFormats(outputSpec?.file_formats ?? concept?.file_formats),
      isFile,
      standing,
      onThread: thread.has(digest),
    };
  }

  // ── The values that reach a deliverable, walked back from the delivery steps ──
  const toDelivery = new Set(mainOutputDigests);
  for (const node of spec.nodes) {
    if (node.pipe_type !== "PipeDocGen") continue;
    for (const item of node.io.inputs) if (item.digest) toDelivery.add(item.digest);
  }
  // Back along the remapping edges (a batch's items, a parallel's combined
  // result) and back through every step that does the work: what it read went
  // into what it made.
  for (let changed = true; changed; ) {
    changed = false;
    const reach = (digest: string | undefined) => {
      if (digest && !toDelivery.has(digest)) {
        toDelivery.add(digest);
        changed = true;
      }
    };
    for (const edge of spec.edges) {
      const from = edge.source_stuff_digest;
      const to = edge.target_stuff_digest;
      if (from && to && toDelivery.has(to)) reach(from);
    }
    for (const node of spec.nodes) {
      if (node.pipe_type && CONTROLLER_TYPES.has(node.pipe_type)) continue;
      if (!node.io.outputs.some((item) => item.digest && toDelivery.has(item.digest))) continue;
      for (const item of node.io.inputs) reach(item.digest);
    }
  }

  // ── The steps ──
  const steps: Record<string, StepMeaning> = {};
  const routedInputs: { node: GraphSpecNode; inputName: string }[] = [];
  for (const node of spec.nodes) {
    const pipe = blueprintOf(spec, node);
    const output = fullConcept(ctx, pipe?.output?.concept);
    const verdictField = fieldsWithPart(output, "verdict")[0] ?? null;
    const readsReference = node.io.inputs.some((item) => {
      const role = item.digest ? roleOfDigest.get(item.digest) : undefined;
      return role === "reference" || role === "setting";
    });
    const readsImage = Object.values(pipe?.inputs ?? {}).some((slot) =>
      refinementChain(ctx, fullConcept(ctx, slot.concept)).some((link) => isNative(link, "Image")),
    );
    const readsDocument = Object.values(pipe?.inputs ?? {}).some((slot) =>
      refinementChain(ctx, fullConcept(ctx, slot.concept)).some((link) =>
        isNative(link, ...DOCUMENT_NATIVES),
      ),
    );
    const routed = pipe?.type === "PipeCondition" ? routedVerdict(ctx, pipe) : null;
    const routesOnVerdict = routed?.field ?? null;
    const facts: StepFacts = {
      node,
      pipe,
      output,
      readsReference,
      readsImage,
      readsDocument,
      verdictField,
      isMainOutput: node.io.outputs.some(
        (item) => item.digest !== undefined && mainOutputDigests.has(item.digest),
      ),
      feedsDelivery: node.io.outputs.some(
        (item) => item.digest !== undefined && toDelivery.has(item.digest),
      ),
      routesOnVerdict,
    };
    // A step's stage, task, focus and stakes are guessed, and the pipe's own
    // hints correct the guesses (MTHDS 11.2.0); the focus is guessed from the
    // stage the step ends up with.
    const hints = pipe?.hints;
    const stage = hintOr(PIPE_STAGES, hints?.stage, guessStage(facts));
    const task = hintOr(PIPE_TASKS, hints?.task, guessTask(facts));
    const focus = hintOr(PIPE_FOCUSES, hints?.focus, guessFocus(stage.value));
    const stakes = hintOr(
      PIPE_STAKES,
      hints?.stakes,
      guessed<PipeStakes | null>(null, "nothing reliable: the author has to say it"),
    );
    steps[node.id] = {
      nodeId: node.id,
      pipeType: node.pipe_type,
      pipe,
      isGroup: CONTROLLER_TYPES.has(node.pipe_type),
      stage,
      task,
      focus,
      stakes,
      title: stepTitle(node, pipe),
      callsModel: MODEL_TYPES.has(node.pipe_type),
      onThread: node.io.inputs.some((item) => item.digest !== undefined && thread.has(item.digest)),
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

  return { rootId: root?.id ?? null, steps, inputs, values, groups, thread };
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

const IDENTIFIER = "[A-Za-z_][A-Za-z0-9_]*";
/** A bare path, as an `expression` is written: `assessment.decision`. */
const BARE_PATH = new RegExp(`^\\s*(${IDENTIFIER})\\.(${IDENTIFIER})\\s*$`);
/**
 * The same path as a template, `{{ assessment.decision }}`, with the text
 * around it captured: the whitespace before (1), the whitespace-control
 * markers (2, 5) and the whitespace after (6).
 */
const TEMPLATED_PATH = new RegExp(
  `^(\\s*)\\{\\{(-?)\\s*(${IDENTIFIER})\\.(${IDENTIFIER})\\s*(-?)\\}\\}(\\s*)$`,
);

/**
 * The input and field a condition's expression reads, when it reads nothing
 * else (`assessment.decision`), or null. The path is read bare, as the static
 * builder holds an `expression`, or wrapped in `{{ … }}`, as a run holds it and
 * as an `expression_template` may write it; a bare path in an
 * `expression_template` is literal text, which reads no field.
 *
 * An `expression_template` is rendered as written, and its outcome looked up
 * verbatim, so whitespace around its `{{ … }}` is part of the verdict
 * (`" approve"`) and the template routes on no option: it is read only where
 * Jinja drops that whitespace, a `{{-` before and a `-}}` after, or the single
 * trailing newline Jinja drops by default. An `expression` is wrapped in
 * `{{ … }}` by the runner, which reads its path alone, so it is trimmed.
 *
 * A condition with no `expression_field` is either the static builder's, which
 * holds a bare path, or a run's stored by an older pipelex, which holds the
 * template it rendered: a text wrapped in `{{ … }}` with no field is read by
 * the template's whitespace rules, and a bare path with no field as a path.
 */
export function routedPath(
  pipe: Pick<PipeConditionBlueprint, "expression" | "expression_field">,
): { inputName: string; field: string } | null {
  const isTemplate = pipe.expression_field === "expression_template";
  const templated = TEMPLATED_PATH.exec(pipe.expression);
  if (templated) {
    const [, before, stripBefore, inputName, field, stripAfter, after] = templated;
    if (pipe.expression_field !== "expression") {
      if (before !== "" && stripBefore !== "-") return null;
      if (stripAfter !== "-" && !/^(?:\r?\n|\r)?$/.test(after)) return null;
    }
    return { inputName, field };
  }
  if (isTemplate) return null;
  const bare = BARE_PATH.exec(pipe.expression);
  return bare ? { inputName: bare[1], field: bare[2] } : null;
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
