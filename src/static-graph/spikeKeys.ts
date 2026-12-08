// ─── Spike keys: the language additions the experimental style tries out ─────
// This file exists on the experimental flowchart branch only, which never
// merges. It declares, once, every key the spike invents ahead of the MTHDS
// standard: the key, the sites it goes on, and its words where it has a closed
// vocabulary. The static reader accepts these keys without a warning, keeps
// warning on every other unknown key, and warns on a word outside a
// vocabulary, as pipelex warns on an unknown intent word. The list is also the
// checklist of the real build, which puts each key that earned its place in
// the standard, pipelex, the schema and the form kernel, in that order.

/** Where a spike key may be written in a bundle. */
export type SpikeKeySite = "pipe" | "pipe_hints" | "concept" | "structure_field" | "input_slot";

export interface SpikeKey {
  key: string;
  sites: readonly SpikeKeySite[];
  /** The closed vocabulary, or null for a free value (a phrase, a list of format tokens). */
  words: readonly string[] | null;
  /** What the key says, in one sentence. */
  meaning: string;
}

/** The step stages, in the order a method's arc runs through them. */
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
] as const;
export type PipeTask = (typeof PIPE_TASKS)[number];

export const PIPE_FOCUSES = ["key", "standard", "minor"] as const;
export type PipeFocus = (typeof PIPE_FOCUSES)[number];

export const PIPE_STAKES = ["high"] as const;
export type PipeStakes = (typeof PIPE_STAKES)[number];

/** The file format tokens, each standing for its MIME types. */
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

export const SPIKE_KEYS: readonly SpikeKey[] = [
  {
    key: "action",
    sites: ["pipe"],
    words: null,
    meaning: "The step's title in the infinitive, for a person reading the method",
  },
  {
    key: "hints",
    sites: ["pipe"],
    words: null,
    meaning: "The pipe's hints table, holding the four keys below",
  },
  {
    key: "stage",
    sites: ["pipe_hints"],
    words: PIPE_STAGES,
    meaning: "Where the step sits in the method's arc",
  },
  {
    key: "task",
    sites: ["pipe_hints"],
    words: PIPE_TASKS,
    meaning: "The kind of work the step does",
  },
  {
    key: "focus",
    sites: ["pipe_hints"],
    words: PIPE_FOCUSES,
    meaning: "How much the step, or a group as a whole, matters to the reader",
  },
  {
    key: "stakes",
    sites: ["pipe_hints"],
    words: PIPE_STAKES,
    meaning: "What a mistake at this step costs",
  },
  {
    key: "file_formats",
    sites: ["concept", "structure_field", "input_slot"],
    words: FILE_FORMATS,
    meaning: "The file formats a file-valued site accepts",
  },
];

/** The spike keys that go on a site. */
export function spikeKeysFor(site: SpikeKeySite): ReadonlySet<string> {
  return new Set(
    SPIKE_KEYS.filter((entry) => entry.sites.includes(site)).map((entry) => entry.key),
  );
}

/** The pipe hints as the spike carries them into `pipe_registry[ref].hints`. */
export interface PipeHints {
  stage?: PipeStage;
  task?: PipeTask;
  focus?: PipeFocus;
  stakes?: PipeStakes;
}

/** A word problem found while reading a spike key: the caller turns it into a diagnostic. */
export interface SpikeWordProblem {
  key: string;
  word: string;
  words: readonly string[];
}

function inVocabulary<T extends string>(words: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (words as readonly string[]).includes(value);
}

/**
 * Read a pipe's `hints` table. A word outside its vocabulary is reported and
 * left out; an unknown key in the table is reported the same way, with the
 * vocabulary of known keys.
 */
export function readPipeHints(raw: unknown): {
  hints: PipeHints | null;
  problems: SpikeWordProblem[];
} {
  const problems: SpikeWordProblem[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return { hints: null, problems };
  const table = raw as Record<string, unknown>;
  const hints: PipeHints = {};
  const known = spikeKeysFor("pipe_hints");
  for (const [key, value] of Object.entries(table)) {
    if (!known.has(key)) {
      problems.push({ key: "hints", word: key, words: [...known] });
      continue;
    }
    const vocabulary = SPIKE_KEYS.find((entry) => entry.key === key)?.words ?? [];
    if (!inVocabulary(vocabulary, value)) {
      problems.push({ key, word: String(value), words: vocabulary });
      continue;
    }
    (hints as Record<string, string>)[key] = value;
  }
  return { hints: Object.keys(hints).length > 0 ? hints : null, problems };
}

/** Read a `file_formats` list, reporting each token outside the vocabulary. */
export function readFileFormats(raw: unknown): {
  formats: FileFormat[] | null;
  problems: SpikeWordProblem[];
} {
  if (raw === undefined) return { formats: null, problems: [] };
  const list = Array.isArray(raw) ? raw : [raw];
  const formats: FileFormat[] = [];
  const problems: SpikeWordProblem[] = [];
  for (const token of list) {
    if (inVocabulary(FILE_FORMATS, token)) formats.push(token);
    else problems.push({ key: "file_formats", word: String(token), words: FILE_FORMATS });
  }
  return { formats: formats.length > 0 ? formats : null, problems };
}

/** The sentence a diagnostic says about a word problem. */
export function spikeWordMessage(where: string, problem: SpikeWordProblem): string {
  return problem.key === "hints"
    ? `${where}: pipe hint "${problem.word}" is not a spike hint key (${problem.words.join(", ")}) — ignored`
    : `${where}: ${problem.key} "${problem.word}" is not one of ${problem.words.join(", ")} — ignored`;
}
