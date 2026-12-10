// ─── The simple style's vocabularies ─────────────────────────────────────────
// The words the meaning model answers in, in two kinds.
//
// The standard's words: the hint words a method writes on a value (`role`,
// `intent`, `part`) and on a step (`stage`, `task`, `focus`, `stakes`, from
// MTHDS 11.2.0), the tones of an outcome or a choice option, the formats a
// `PipeDocGen` step prints, and the file format tokens a `file_formats` list
// takes. They are restated here as values, since this module stays free of
// runtime dependencies, and `vocabularies.test.ts` holds each one to its
// source in both directions: the enums of the MTHDS JSON schema the
// repository copies (`data/schema/mthds_schema.json`, refreshed by `make
// schema-refresh`), and, for the words the schema leaves free-form, the MTHDS
// protocol package's own tuples. A word the standard adds and this list
// forgets fails that test.
//
// The model guesses a step's stage, task, focus and stakes from the semantics
// when the method states none, in these same words (docs/graph-styles.md, the
// guess tables).

/** The `role` words: what part an input plays in the job, from what changes every run to what rarely does. */
export const ROLE_WORDS = ["subject", "context", "guidance", "reference", "setting"] as const;
export type RoleWord = (typeof ROLE_WORDS)[number];

/** The `intent` words: what a value is. */
export const INTENT_WORDS = [
  "prose",
  "label",
  "rating",
  "quantity",
  "code",
  "identifier",
  "question",
  "photo",
  "screenshot",
  "scan",
  "webpage",
] as const;
export type IntentWord = (typeof INTENT_WORDS)[number];

/**
 * Whether a value's intent is one the style draws an icon for: every standard
 * word has one, and any other word an author writes has none, so it is kept in
 * the model but takes no icon row. The layout and the terminal's component both
 * ask this, so a box never reserves a row its icon does not fill.
 */
export function hasIntentIcon(intent: string | null | undefined): intent is IntentWord {
  return inVocabulary(INTENT_WORDS, intent);
}

/** The `part` words: what part of its record a structure field is. */
export const PART_WORDS = [
  "title",
  "summary",
  "verdict",
  "metric",
  "body",
  "evidence",
  "detail",
] as const;
export type PartWord = (typeof PART_WORDS)[number];

/** The tones of an outcome or a choice option (the schema's `Tone`). */
export const TONE_WORDS = ["positive", "caution", "negative", "neutral"] as const;

/** The formats a `PipeDocGen` step prints (the schema's `DocGenFormat`). */
export const DOC_GEN_FORMATS = ["pdf", "xlsx", "docx", "pptx"] as const;

/** The `stage` words, in the order a method's arc runs through them. */
export const PIPE_STAGES = [
  "intake",
  "research",
  "analysis",
  "judgment",
  "drafting",
  "delivery",
  "review",
  "support",
] as const;
export type PipeStage = (typeof PIPE_STAGES)[number];

/** The `task` words: the kinds of work a step does, which the model guesses for an AI step whose pipe type does not say. */
export const PIPE_TASKS = [
  "extraction",
  "classification",
  "scoring",
  "comparison",
  "decision",
  "summarization",
  "writing",
  "translation",
  "transformation",
  "planning",
  "verification",
  "ranking",
  "calculation",
  "inspection",
  // Merges several partial results into one, resolving where they overlap or
  // conflict: ruled into the standard's task words after MTHDS 11.2.0 was
  // drafted, so the protocol package the repository pins lacks it until its
  // release (`vocabularies.test.ts`, AWAITING_THE_STANDARD).
  "consolidation",
] as const;
export type PipeTask = (typeof PIPE_TASKS)[number];

/** The `focus` words: how much a step matters to the reader. */
export const PIPE_FOCUSES = ["key", "standard", "minor"] as const;
export type PipeFocus = (typeof PIPE_FOCUSES)[number];

/** The `stakes` words: a step whose mistake costs most. */
export const PIPE_STAKES = ["high"] as const;
export type PipeStakes = (typeof PIPE_STAKES)[number];

/**
 * The format tokens a `file_formats` list takes, each a file kind the style
 * draws a badge for. Every format a `PipeDocGen` step prints is one
 * (`vocabularies.test.ts` checks it).
 */
export const FILE_FORMATS = [
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "csv",
  "txt",
  "md",
  "html",
  "png",
  "jpeg",
  "webp",
  "gif",
  "svg",
  "mp3",
  "wav",
  "m4a",
  "ogg",
] as const;
export type FileFormat = (typeof FILE_FORMATS)[number];

/** Whether a value is one of a vocabulary's words. */
export function inVocabulary<T extends string>(words: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (words as readonly string[]).includes(value);
}
