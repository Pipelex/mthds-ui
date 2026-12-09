// ─── The experimental style's meaning model ─────────────────────────────────
// Experimental flowchart branch only. One pure, React-free pass over a
// GraphSpec that says what each piece of the method is, so the drawing code
// only maps facts to visuals. Every answer carries its source: the method's
// own hint, or the guess and the rule that made it (D7 of the campaign design:
// guessing comes first, the hint corrects it).
//
// For each step: its stage, task, focus and stakes; its title; whether it calls
// an AI model; whether it lies on the subject's thread; what it produces (a
// verdict, metrics, evidence, a file). For each input of the method: its role
// and weight. For each value: its intent, its file formats, and whether it is
// the deliverable, a finding or working material. For each group: an interest
// score from what it contains, and whether it opens on a fresh graph.

import type {
  ChoiceOptionWords,
  ConceptInfo,
  GraphSpec,
  GraphSpecNode,
  NodePipeType,
  OutcomeWords,
  PipeBlueprintUnion,
  StuffSpecInfo,
  ValueHints,
} from "@graph/types";
import { BINDING_STEP_TYPE } from "@graph/types";
import type { PipeControllerType, PipeOperatorType } from "@graph/types";
import { resolveNodeBlueprint } from "@graph/graphAnalysis";
import { humanizeIdentifier, sentenceCase } from "@graph/styles/humanize";
import { isFileValuedOutput, registryConceptLookup } from "@graph/styles/methodWords";
import type { ConceptLookup } from "@graph/styles/methodWords";

import {
  FILE_FORMATS,
  PIPE_FOCUSES,
  PIPE_STAGES,
  PIPE_STAKES,
  PIPE_TASKS,
  type FileFormat,
  type PipeFocus,
  type PipeStage,
  type PipeStakes,
  type PipeTask,
} from "./vocabulary";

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

// ─── The vocabularies the model answers in ───────────────────────────────────

export const INPUT_ROLES = ["subject", "context", "guidance", "reference", "setting"] as const;
export type InputRole = (typeof INPUT_ROLES)[number];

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

function inVocabulary<T extends string>(words: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (words as readonly string[]).includes(value);
}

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

/** A concept's intent and file formats, inherited along its refinements. */
function conceptFacts(
  ctx: Ctx,
  concept: ConceptInfo | null,
): { intent: string | null; fileFormats: FileFormat[] | null } {
  let intent: string | null = null;
  let fileFormats: FileFormat[] | null = null;
  for (const link of refinementChain(ctx, concept)) {
    intent ??= link.hints?.intent ?? null;
    fileFormats ??= narrowFormats(link.file_formats);
  }
  return { intent, fileFormats };
}

function nativeStub(code: string): ConceptInfo {
  return { code, domain_code: "native", description: "", structure_class_name: `${code}Content` };
}

function narrowFormats(raw: readonly string[] | null | undefined): FileFormat[] | null {
  const formats = (raw ?? []).filter((token): token is FileFormat =>
    inVocabulary(FILE_FORMATS, token),
  );
  return formats.length > 0 ? formats : null;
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

/** The ISO 4217 codes the runtime knows, so `GBP` or `JPY` reads as money and `kWh` does not. */
const CURRENCY_CODES: ReadonlySet<string> = (() => {
  try {
    return new Set(Intl.supportedValuesOf("currency"));
  } catch {
    return new Set<string>();
  }
})();

/** The kind of number a field holds, from its intent, its unit and its JSON type. */
export function metricKind(concept: ConceptInfo | null, field: string): MetricKind {
  const hints = concept?.field_hints?.[field];
  if (hints?.intent === "rating") return "rating";
  const unit = concept?.field_units?.[field]?.trim();
  if (unit) {
    const upper = unit.toUpperCase();
    if (PERCENT_UNITS.has(unit.toLowerCase())) return "percent";
    if (USD_UNITS.has(upper)) return "usd";
    if (EUR_UNITS.has(upper)) return "eur";
    if (GBP_UNITS.has(upper)) return "gbp";
    if (CURRENCY_CODES.has(upper)) return "money";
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
      ? (properties as Record<string, unknown>)[field]
      : undefined;
  return schema && typeof schema === "object" ? schema : {};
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

/** The fields of a concept whose `part` hint is one of `parts`. */
function fieldsWithPart(concept: ConceptInfo | null, ...parts: string[]): string[] {
  return Object.entries(concept?.field_hints ?? {})
    .filter(([, hints]) => hints.part !== undefined && parts.includes(hints.part))
    .map(([field]) => field);
}

function fieldsWithIntent(concept: ConceptInfo | null, ...intents: string[]): string[] {
  return Object.entries(concept?.field_hints ?? {})
    .filter(([, hints]) => hints.intent !== undefined && intents.includes(hints.intent))
    .map(([field]) => field);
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

/** Infinitives whose progressive the general rules get wrong. */
const PROGRESSIVE_EXCEPTIONS: Record<string, string> = {
  being: "be",
  doing: "do",
  dying: "die",
  lying: "lie",
  seeing: "see",
  having: "have",
  making: "make",
  taking: "take",
  writing: "write",
  creating: "create",
  recreating: "recreate",
  using: "use",
  choosing: "choose",
  closing: "close",
  giving: "give",
  coming: "come",
  scoring: "score",
  storing: "store",
  sharing: "share",
  comparing: "compare",
  preparing: "prepare",
  profiling: "profile",
  describing: "describe",
  providing: "provide",
  deciding: "decide",
  naming: "name",
  typing: "type",
  combining: "combine",
  defining: "define",
  determining: "determine",
  examining: "examine",
  outlining: "outline",
  refining: "refine",
  parsing: "parse",
  phrasing: "phrase",
  rephrasing: "rephrase",
  proposing: "propose",
  composing: "compose",
  merging: "merge",
  saving: "save",
  moving: "move",
  quoting: "quote",
  noting: "note",
  timing: "time",
  scaling: "scale",
  titling: "title",
  styling: "style",
  handling: "handle",
  settling: "settle",
  bundling: "bundle",
  assembling: "assemble",
  compiling: "compile",
  ranking: "rank",
  triaging: "triage",
  judging: "judge",
  arranging: "arrange",
  changing: "change",
  charging: "charge",
  challenging: "challenge",
  exchanging: "exchange",
  managing: "manage",
  staging: "stage",
  engaging: "engage",
  imaging: "image",
  shaping: "shape",
  reshaping: "reshape",
  scraping: "scrape",
  capturing: "capture",
  structuring: "structure",
  measuring: "measure",
  featuring: "feature",
  picturing: "picture",
  ensuring: "ensure",
  securing: "secure",
  distilling: "distil",
  labelling: "label",
  modelling: "model",
  travelling: "travel",
  cancelling: "cancel",
  fulfilling: "fulfil",
  sizing: "size",
  serving: "serve",
  completing: "complete",
  deleting: "delete",
  competing: "compete",
  inviting: "invite",
  uniting: "unite",
  exciting: "excite",
  rewriting: "rewrite",
  citing: "cite",
  pivoting: "pivot",
  monitoring: "monitor",
};

/** The doubled final consonants a progressive adds, as in running, planning, setting. */
const DOUBLED = /([bdgmnprt])\1$/;
const VOWEL = /[aeiou]/;

/**
 * Whether a progressive's stem takes back its silent e ("creat" → "create",
 * "read" → "read"). English does not settle it by rule, so these rules follow
 * the commonest endings and the exceptions table carries the rest; a word
 * they cannot place keeps no e, which reads as a typo less often than a
 * stray e does.
 */
function takesSilentE(stem: string): boolean {
  // A consonant then l, and the clusters that end on a soft sound: handle, judge, merge, force, parse, serve, solve.
  if (/[bcdfgkpstz]l$/.test(stem)) return true;
  if (/(dg|rg|rc|rs|ns|ls|lv|rv|nc|ps|[ae]ng)$/.test(stem)) return true;
  if (/[^aeiouy][^aeiouy]$/.test(stem)) return false;
  const last = stem[stem.length - 1];
  const twoVowels = /[aeiou][aeiou][^aeiou]$/.test(stem);
  switch (last) {
    case "c":
    case "v":
    case "z":
    case "g":
      return true;
    case "s":
      return !/[^aeiou]us$/.test(stem); // focus, but use, diagnose, increase
    case "b":
      return !twoVowels;
    case "d":
    case "k":
    case "m":
      return !twoVowels; // decide, make, name; read, look, claim
    case "t":
      return /[^aeiou][aou]t$/.test(stem); // rate, vote, compute; edit, treat, visit
    case "n":
      return /[^aeiou]in$/.test(stem); // define, examine; open, listen, join
    case "r":
      return /[^aeiou][aiu]r$/.test(stem) || (/[^aeiou]or$/.test(stem) && stem.length <= 6);
    case "l":
      return /[^aeiou][iu]l$/.test(stem) || (/[^aeiou]al$/.test(stem) && stem.length <= 5);
    case "p":
      return !twoVowels && stem.length <= 4; // type, shape; develop
    default:
      return false;
  }
}

/** The infinitive of an English verb in the progressive ("reading" → "read"), or null. */
export function infinitiveOf(progressive: string): string | null {
  const word = progressive.toLowerCase();
  if (!word.endsWith("ing") || word.length < 5) return null;
  if (Object.hasOwn(PROGRESSIVE_EXCEPTIONS, word)) return PROGRESSIVE_EXCEPTIONS[word];
  const stem = word.slice(0, -3);
  // "Bring", "string": an -ing word whose stem has no vowel is not a progressive.
  if (!VOWEL.test(stem.replace(/y$/, ""))) return null;
  // Running, planning; but add, err and odd keep their double.
  if (DOUBLED.test(stem)) return stem.length <= 3 ? stem : stem.slice(0, -1);
  if (stem.endsWith("y") || /[aeiouw]$/.test(stem)) return stem;
  return takesSilentE(stem) ? `${stem}e` : stem;
}

/**
 * The words that may follow a verb opening a description ("Reads the NDA"):
 * only then is the first word taken as a verb, so "This pipe…", "Analysis
 * of…" and "Status…" keep their first word.
 */
const AFTER_VERB = new Set([
  "a",
  "an",
  "the",
  "each",
  "every",
  "all",
  "its",
  "their",
  "his",
  "her",
  "this",
  "that",
  "these",
  "those",
  "one",
  "two",
  "some",
  "any",
  "both",
  "what",
  "whether",
  "how",
  "which",
  "who",
  "out",
  "up",
  "down",
  "off",
  "into",
  "through",
  "over",
  "back",
  "together",
  "it",
  "them",
  "whatever",
  "every",
  "and",
]);

/** The infinitive of an English verb in the third person ("reads" → "read"), or null. */
export function infinitiveOfThirdPerson(word: string): string | null {
  const lower = word.toLowerCase();
  if (lower.length < 4 || !lower.endsWith("s") || lower.endsWith("ss")) return null;
  const irregular: Record<string, string> = { does: "do", goes: "go", has: "have", is: "be" };
  if (Object.hasOwn(irregular, lower)) return irregular[lower];
  if (/(us|is)$/.test(lower)) return null; // analysis, status, focus, this
  if (/[^aeiou]ies$/.test(lower)) return `${lower.slice(0, -3)}y`;
  if (/(sses|shes|ches|xes|zzes|oes)$/.test(lower)) return lower.slice(0, -2);
  return lower.slice(0, -1);
}

function capitalize(text: string): string {
  return text.length > 0 ? text[0].toUpperCase() + text.slice(1) : text;
}

/** Swap the first word of a phrase for its infinitive, or null when it is not a verb form we know. */
function withInfinitive(phrase: string, convert: (word: string) => string | null): string | null {
  const match = /^([A-Za-z]+)([^]*)$/.exec(phrase.trim());
  if (!match) return null;
  const infinitive = convert(match[1]);
  return infinitive === null ? null : capitalize(infinitive) + match[2];
}

/** A step's title: its `action`, else its `activity` in the infinitive (D8), else its description. */
export function stepTitle(
  node: GraphSpecNode,
  pipe: PipeBlueprintUnion | null,
): { text: string; source: TitleSource } {
  const action = pipe?.action ?? node.action;
  if (action) return { text: capitalize(action.trim()), source: "action" };
  const activity = pipe?.activity ?? node.activity;
  if (activity) {
    return { text: withInfinitive(activity, infinitiveOf) ?? activity, source: "activity" };
  }
  const description = pipe?.description || node.description;
  if (description && description !== node.pipe_code) {
    const firstSentence = description.split(/(?<=[.!?])\s/)[0].replace(/[.]$/, "");
    const second = /^[A-Za-z]+\s+([A-Za-z]+)/.exec(firstSentence)?.[1]?.toLowerCase();
    const opensWithVerb = second !== undefined && AFTER_VERB.has(second);
    return {
      text:
        (opensWithVerb && withInfinitive(firstSentence, infinitiveOfThirdPerson)) || firstSentence,
      source: "description",
    };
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

// ─── The model ───────────────────────────────────────────────────────────────

/** The role a slot's hint gives, narrowed to the vocabulary. */
function hintedRole(hints: ValueHints | null | undefined): InputRole | null {
  return inVocabulary(INPUT_ROLES, hints?.role) ? hints.role : null;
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
    .filter((item) => isFileValuedOutput(rootPipe?.inputs[item.name] ?? null, ctx.lookup) === true)
    .map((item) => item.name);
  for (const [index, item] of rootInputs.entries()) {
    const slot: StuffSpecInfo | undefined = rootPipe?.inputs[item.name];
    const concept = fullConcept(ctx, slot?.concept);
    const facts = conceptFacts(ctx, concept);
    const role: Sourced<InputRole> = hintedRole(slot?.hints)
      ? hinted(hintedRole(slot?.hints) as InputRole)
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
      intent: slot?.hints?.intent ?? facts.intent,
      fileFormats: narrowFormats(slot?.file_formats) ?? facts.fileFormats,
    });
  }
  // One subject leads: when several inputs are subjects, the first the method
  // lists is drawn as the subject and the others at a context's weight, so
  // the eye has one place to start. They stay on the thread.
  const leadSubject = inputs.find((input) => input.role.value === "subject");
  for (const input of inputs) {
    if (input.role.value === "subject" && input !== leadSubject) input.weight = "secondary";
  }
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
  for (const node of spec.nodes) {
    const pipe = blueprintOf(spec, node);
    for (const item of node.io.outputs) {
      if (item.digest && !outputSpecOf.has(item.digest))
        outputSpecOf.set(item.digest, pipe?.output ?? null);
    }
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
    const facts = conceptFacts(ctx, concept);
    const isFile = isFileValuedOutput(outputSpec, ctx.lookup) === true;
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
      intent: facts.intent,
      fileFormats: facts.fileFormats,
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
  for (let changed = true; changed; ) {
    changed = false;
    for (const edge of spec.edges) {
      const from = edge.source_stuff_digest;
      const to = edge.target_stuff_digest;
      if (from && to && toDelivery.has(to) && !toDelivery.has(from)) {
        toDelivery.add(from);
        changed = true;
      }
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
    const hints = pipe?.hints ?? null;
    const stage = inVocabulary(PIPE_STAGES, hints?.stage)
      ? hinted<PipeStage | null>(hints.stage)
      : guessStage(facts);
    const task = inVocabulary(PIPE_TASKS, hints?.task)
      ? hinted<PipeTask | null>(hints.task)
      : guessTask(facts);
    const focus = inVocabulary(PIPE_FOCUSES, hints?.focus)
      ? hinted(hints.focus)
      : guessFocus(stage.value);
    const stakes = inVocabulary(PIPE_STAKES, hints?.stakes)
      ? hinted<PipeStakes | null>(hints.stakes)
      : guessed<PipeStakes | null>(null, "nothing reliable: the author has to say it");
    const docFormat =
      pipe?.type === "PipeDocGen" && inVocabulary(FILE_FORMATS, pipe.doc_gen_format)
        ? pipe.doc_gen_format
        : null;
    const outputFacts = conceptFacts(ctx, output);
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
        ? { field: verdictField, options: output?.field_choices?.[verdictField] ?? [] }
        : null,
      metrics: fieldsWithPart(output, "metric").map((field) => metricFact(output, field)),
      evidence: fieldsWithPart(output, "evidence"),
      fileOut:
        docFormat ??
        (CONTROLLER_TYPES.has(node.pipe_type) ? null : (outputFacts.fileFormats?.[0] ?? null)),
      routesOnVerdict,
      outcomes:
        pipe?.type === "PipeCondition"
          ? Object.fromEntries(
              Object.keys(pipe.outcome_map).map((key) => [key, pipe.outcome_words?.[key] ?? {}]),
            )
          : {},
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
  for (const step of Object.values(steps)) {
    if (step.pipeType !== "PipeBatch") continue;
    if (step.title.source === "action" || step.title.source === "activity") continue;
    const branch = (ctx.children.get(step.nodeId) ?? []).map((id) => steps[id]).find(Boolean);
    if (branch) step.title = { ...branch.title };
  }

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

/** The verdict field a condition's expression routes on (`assessment.decision`), or null. */
function routedVerdict(
  ctx: Ctx,
  pipe: Extract<PipeBlueprintUnion, { type: "PipeCondition" }>,
): RoutedVerdict | null {
  const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(pipe.expression);
  if (!match) return null;
  const [, inputName, field] = match;
  const concept = fullConcept(ctx, pipe.inputs[inputName]?.concept);
  if (concept?.field_hints?.[field]?.part !== "verdict") return null;
  const properties = concept.json_schema?.properties as
    | Record<string, { description?: unknown }>
    | undefined;
  const description = properties?.[field]?.description;
  return {
    inputName,
    field,
    description: typeof description === "string" ? description : null,
    options: concept.field_choices?.[field] ?? [],
  };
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
  if (operators.some((step) => step.stakes.value === "high")) add(1, "holds a high-stakes step");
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
