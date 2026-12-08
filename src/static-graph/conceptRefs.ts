// ─── Concept reference parsing and resolution ────────────────────────────────
// A concept ref in MTHDS TOML is `Code` or `domain.Code`, optionally suffixed
// with a multiplicity marker — `Code[]` (many) or `Code[N]` (exactly N) — and
// then a presence marker — `Code?` (optional) or `Code!` (force). The suffix
// order is fixed, multiplicity before presence, mirroring the runtime's
// `MULTIPLICITY_PATTERN` in `pipelex/core/pipes/variable_multiplicity.py`.
// Resolution follows the spec's namespace rules: bare refs resolve in the
// current bundle first, then the native domain; qualified refs name their
// domain explicitly. Anything unresolved becomes a best-effort stub — this
// module never throws on content.

import type { ConceptInfo, PresenceMarker, StuffSpecInfo, ValueHints } from "@graph/types";

import { readFileFormats, spikeKeysFor, type SpikeWordProblem } from "./spikeKeys";
import type { StructureField } from "./types";
import { isPlainObject } from "./types";

export const NATIVE_DOMAIN = "native";

// ─── The native concept catalog ──────────────────────────────────────────────

const field = (type: string): StructureField => ({
  type,
  conceptRef: null,
  itemType: null,
  itemConceptRef: null,
});
const conceptField = (conceptRef: string): StructureField => ({
  type: "concept",
  conceptRef,
  itemType: null,
  itemConceptRef: null,
});
const conceptListField = (itemConceptRef: string): StructureField => ({
  type: "list",
  conceptRef: null,
  itemType: "concept",
  itemConceptRef,
});

/** What the catalog holds of one native. */
interface NativeConceptDefinition {
  description: string;
  /** The native it refines, as the runtime records it: `Markdown` refines `Text`. */
  refines?: string;
  /**
   * Its pinned fields, as the binding walk reads them (each field's type and the
   * concept it names), or null for a native structureless by definition.
   */
  fields: Readonly<Record<string, StructureField>> | null;
}

/**
 * The native concept catalog, the one source of what this module knows of a
 * native: its code, description and refinement, which resolve a ref, and its
 * pinned fields, which the binding walk reads. Copied from the MTHDS standard's
 * pinned set — `docs/spec/native-concepts.md` in the sibling `mthds/` repo —
 * which pipelex mirrors in `pipelex/core/concepts/native/concept_native.py`
 * (`NativeConceptCode`) and `native/pinned_blueprints.py`, together with
 * `Markdown`, which pipelex defines ahead of the standard. Structure class
 * names follow the runtime's `<Code>Content` rule. Keep this table in
 * `NativeConceptCode`'s order; a code missing here silently degrades to a stub.
 * See `docs/static-graph.md`.
 */
const NATIVE_CONCEPTS = {
  Dynamic: { description: "A dynamic concept", fields: null },
  Text: { description: "A text", fields: { text: field("text") } },
  Markdown: {
    description: "A text written in Markdown",
    refines: "native.Text",
    fields: { text: field("text") },
  },
  Image: {
    description: "An image",
    fields: {
      url: field("text"),
      public_url: field("text"),
      source_prompt: field("text"),
      source_negative_prompt: field("text"),
      caption: field("text"),
      mime_type: field("text"),
      width: field("integer"),
      height: field("integer"),
      filename: field("text"),
    },
  },
  Document: {
    description: "A document",
    fields: {
      url: field("text"),
      public_url: field("text"),
      mime_type: field("text"),
      filename: field("text"),
      title: field("text"),
      snippet: field("text"),
    },
  },
  Audio: {
    description: "An audio recording",
    fields: {
      url: field("text"),
      public_url: field("text"),
      mime_type: field("text"),
      filename: field("text"),
      title: field("text"),
      duration_seconds: field("number"),
      source_text: field("text"),
    },
  },
  Transcript: {
    description: "The text of a recording, in segments",
    fields: {
      text: field("text"),
      segments: conceptListField("native.TranscriptSegment"),
      language: field("text"),
      duration_seconds: field("number"),
    },
  },
  TranscriptSegment: {
    description: "A stretch of a transcript",
    fields: {
      text: field("text"),
      speaker: field("text"),
      start_seconds: field("number"),
      end_seconds: field("number"),
    },
  },
  Html: {
    description: "HTML content",
    fields: { inner_html: field("text"), css_class: field("text") },
  },
  TextAndImages: {
    description: "A text and an image",
    fields: {
      text: conceptField("native.Text"),
      images: conceptListField("native.Image"),
      raw_html: field("text"),
    },
  },
  Number: { description: "A number", fields: { number: field("number") } },
  YesNo: {
    description: "The answer to a yes/no question",
    fields: { yes_no: field("boolean"), probability: field("number") },
  },
  Choice: {
    description: "One option picked out of a declared set",
    fields: { choice: field("text"), confidence: field("number"), probabilities: field("dict") },
  },
  Rating: {
    description: "A position on an ordered scale of described levels",
    fields: {
      level: field("integer"),
      confidence: field("number"),
      probabilities: field("dict"),
      position: field("number"),
    },
  },
  Date: {
    description:
      "A calendar date, optionally with a time of day — as precise as its source states.",
    fields: { date: field("date"), time: field("time") },
  },
  Time: {
    description: "A time of day, optionally with a UTC offset — as precise as its source states.",
    fields: { time: field("time") },
  },
  Page: {
    description:
      "The content of a page of a document, comprising text and linked images and an optional page view image",
    fields: {
      text_and_images: conceptField("native.TextAndImages"),
      page_view: conceptField("native.Image"),
    },
  },
  JSON: { description: "A JSON object", fields: { json_obj: field("dict") } },
  SearchResult: {
    description: "A search result with answer and sources",
    fields: { answer: field("text"), sources: conceptListField("native.Document") },
  },
  Anything: { description: "Anything", fields: null },
  Composite: { description: "A named composition of contents", fields: null },
} satisfies Record<string, NativeConceptDefinition>;

/** A code the catalog knows. Derived from the catalog so the two cannot disagree. */
export type NativeConceptCode = keyof typeof NATIVE_CONCEPTS;

export const NATIVE_CONCEPT_CODES: ReadonlySet<string> = new Set(Object.keys(NATIVE_CONCEPTS));

/** Narrow an arbitrary code to the catalog, so callers cannot mint a native the catalog lacks. */
export function isNativeConceptCode(code: string): code is NativeConceptCode {
  return Object.hasOwn(NATIVE_CONCEPTS, code);
}

/** A native's pinned fields, or null for a native structureless by definition. */
export function nativeConceptFields(
  code: NativeConceptCode,
): Readonly<Record<string, StructureField>> | null {
  const definition: NativeConceptDefinition = NATIVE_CONCEPTS[code];
  return definition.fields;
}

// ─── Ref parsing ─────────────────────────────────────────────────────────────

export interface ConceptRefParts {
  /** Explicit domain qualifier (`recruitment` in `recruitment.Profile`), or null for bare refs. */
  domain: string | null;
  code: string;
  /** `[]` → true (many), `[N]` → N, no suffix → null (single). */
  multiplicity: number | boolean | null;
  /** `?` → "optional", `!` → "force", no suffix → "plain". */
  presence: PresenceMarker;
}

const CONCEPT_REF_RE = /^(?:([A-Za-z0-9_][A-Za-z0-9_.]*)\.)?([A-Za-z0-9_]+)(?:\[(\d*)\])?([?!])?$/;

function presenceFromSymbol(symbol: string | undefined): PresenceMarker {
  if (symbol === "?") return "optional";
  if (symbol === "!") return "force";
  return "plain";
}

/** Parse a concept ref string into its parts. Returns null when the ref is not interpretable. */
export function parseConceptRef(raw: unknown): ConceptRefParts | null {
  if (typeof raw !== "string") return null;
  const match = CONCEPT_REF_RE.exec(raw.trim());
  if (!match) return null;
  const [, domain, code, multiplicity, presence] = match;
  return {
    domain: domain ?? null,
    code,
    multiplicity:
      multiplicity === undefined
        ? null
        : multiplicity === ""
          ? true
          : Number.parseInt(multiplicity, 10),
    presence: presenceFromSymbol(presence),
  };
}

// ─── Input slot declarations ─────────────────────────────────────────────────
// A value in a pipe's `inputs` table has two forms, and the standard states
// them equivalent (`docs/spec/mthds-format.md`, "Input slot declarations"):
// the string form `x = "S"`, and the expanded form `x = { concept = "S",
// hints = { … } }`, whose `concept` carries exactly the same grammar. The
// expanded form is inputs-only — an `output` is always a string — so this
// layer sits beside `parseConceptRef` rather than inside it.

/**
 * The keys the expanded slot table defines in this version of the standard:
 * `concept`, `hints`, and from MTHDS 9.2.0 the slot's own `description`, its
 * `choices` and the contract facts a value-valued slot may state. Only
 * `concept` changes the graph; the others say how the slot is filled in and
 * are read past, as `hints` is. The form is deliberately closed: the spec says
 * an unknown key MUST be rejected, which pipelex implements as
 * `extra="forbid"` on its `InputSlotBlueprint`. This module renders rather
 * than adjudicates, so it reports the key and reads past it — see
 * `parseInputSlot`.
 */
const INPUT_SLOT_KEYS: ReadonlySet<string> = new Set([
  "concept",
  "hints",
  "description",
  "choices",
  "minimum",
  "maximum",
  "exclusive_minimum",
  "exclusive_maximum",
  "min_length",
  "max_length",
  "pattern",
  "format",
  "unit",
  "examples",
  // The spike keys an input slot may carry (`spikeKeys.ts`, experimental branch only).
  ...spikeKeysFor("input_slot"),
]);

/** Read a hints table's string entries, the shape `ValueHints` carries. Spike reader. */
export function readValueHints(raw: unknown): ValueHints | null {
  if (!isPlainObject(raw)) return null;
  const hints: ValueHints = {};
  for (const key of ["role", "intent", "part"] as const) {
    if (typeof raw[key] === "string") hints[key] = raw[key];
  }
  return Object.keys(hints).length > 0 ? hints : null;
}

export interface InputSlotParts {
  /** The slot's concept ref parts, or null when the slot is not interpretable. */
  ref: ConceptRefParts | null;
  /**
   * True when an expanded slot table declares no `concept` at all. The key is
   * required, so there is no ref for a diagnostic to be about — the caller says
   * the key is missing rather than blaming a ref the author never wrote.
   */
  missingConcept: boolean;
  /** Keys of an expanded slot table this version of the standard does not define. */
  unknownKeys: string[];
  /** Spike: the slot's hints table, carried into the spec. */
  hints: ValueHints | null;
  /** Spike: the slot's `file_formats`. */
  fileFormats: string[] | null;
  /** Spike: words outside a spike vocabulary. */
  spikeProblems: SpikeWordProblem[];
}

/** A concept code as the standard pins it: `[A-Z][a-zA-Z0-9]*`. */
const CONCEPT_CODE_RE = /^[A-Z][A-Za-z0-9]*$/;

/** Whether a value is a concept ref whose code has the shape the standard pins. */
function isConceptCodeRef(raw: unknown): boolean {
  const parts = parseConceptRef(raw);
  return parts !== null && CONCEPT_CODE_RE.test(parts.code);
}

/**
 * The dotted names an `inputs` entry was written as, when TOML nested an
 * unquoted dotted key into it, or null when the entry is a slot of its own.
 *
 * `inputs = { page.page_view = "Image" }` arrives as an input named `page`
 * holding `{ page_view: "Image" }`, which the expanded slot form would read as
 * a slot table with an unknown key and no `concept`: two true sentences that
 * never say what is wrong, a dotted input name. A table with no `concept`
 * whose every key leads, through more such tables, to a concept ref (a string,
 * or a slot table's `concept`), and none of whose keys the slot form defines,
 * can only be that, because a concept code MUST be PascalCase: `{ widget = "textarea" }` is a slot with an unknown key, and
 * `{ page_view = "Image" }` can only be a field.
 */
export function unquotedDottedInputNames(name: string, raw: unknown): string[] | null {
  if (!isPlainObject(raw) || raw.concept !== undefined) return null;
  const keys = Object.keys(raw);
  if (keys.length === 0) return null;
  const dottedNames: string[] = [];
  // A key the slot form defines makes the table a slot missing its `concept`,
  // whatever its value looks like: `{ unit = "EUR" }` is not `amount.unit`.
  if (keys.some((key) => INPUT_SLOT_KEYS.has(key))) return null;
  for (const key of keys) {
    const value = raw[key];
    const dottedName = `${name}.${key}`;
    if (isConceptCodeRef(value) || (isPlainObject(value) && isConceptCodeRef(value.concept))) {
      dottedNames.push(dottedName);
      continue;
    }
    const nested = unquotedDottedInputNames(dottedName, value);
    if (nested === null) return null;
    dottedNames.push(...nested);
  }
  return dottedNames;
}

/**
 * Read one `inputs` value, whichever form authored it.
 *
 * `hints` is parsed as a known key and then dropped: intent hints are
 * presentational, and the standard routes them to renderers through the
 * input-form descriptor, not the GraphSpec (see `docs/static-graph.md`).
 * Their shape is not checked here for the same reason — a malformed `hints`
 * table is content this module never reads, so it is the validator's to
 * report, not the renderer's. An unknown key is different: it may well be
 * where a future standard puts something that changes the slot, so it is
 * named rather than passed over.
 */
export function parseInputSlot(raw: unknown): InputSlotParts {
  if (!isPlainObject(raw)) {
    return {
      ref: parseConceptRef(raw),
      missingConcept: false,
      unknownKeys: [],
      hints: null,
      fileFormats: null,
      spikeProblems: [],
    };
  }
  const { formats, problems } = readFileFormats(raw.file_formats);
  return {
    ref: parseConceptRef(raw.concept),
    missingConcept: raw.concept === undefined,
    unknownKeys: Object.keys(raw).filter((key) => !INPUT_SLOT_KEYS.has(key)),
    hints: readValueHints(raw.hints),
    fileFormats: formats,
    spikeProblems: problems,
  };
}

// ─── Resolution to ConceptInfo ───────────────────────────────────────────────

/**
 * Synthetic structure class name for a non-native concept, mirroring the
 * runtime's `make_qualified_structure_class_name`: dots in hierarchical
 * domain codes are replaced with interpuncts (·) to keep the name a valid,
 * collision-free identifier (`a.b` → `a·b`, distinct from `a_b`).
 */
export function qualifiedStructureClassName(domain: string, code: string): string {
  return `${domain.replaceAll(".", "·")}__${code}`;
}

export function nativeConceptInfo(code: NativeConceptCode): ConceptInfo {
  const definition: NativeConceptDefinition = NATIVE_CONCEPTS[code];
  return {
    code,
    domain_code: NATIVE_DOMAIN,
    description: definition.description,
    structure_class_name: `${code}Content`,
    refines: definition.refines ?? null,
  };
}

/**
 * Best-effort info for a concept that is referenced but not declared in the
 * material at hand — an implicit concept, a WIP ref, or a cross-bundle ref
 * that `mergeBundles` may still enrich later.
 */
function stubConceptInfo(code: string, domain: string): ConceptInfo {
  return {
    code,
    domain_code: domain,
    description: "",
    structure_class_name: qualifiedStructureClassName(domain, code),
    refines: null,
  };
}

/**
 * Resolve parsed ref parts against the current bundle. `localConcepts` holds
 * the bundle's declared concepts keyed by bare code.
 */
export function resolveConceptInfo(
  parts: ConceptRefParts,
  currentDomain: string,
  localConcepts: Record<string, ConceptInfo>,
): ConceptInfo {
  if (parts.domain === NATIVE_DOMAIN) {
    return isNativeConceptCode(parts.code)
      ? nativeConceptInfo(parts.code)
      : stubConceptInfo(parts.code, NATIVE_DOMAIN);
  }
  if (parts.domain !== null && parts.domain !== currentDomain) {
    return stubConceptInfo(parts.code, parts.domain);
  }
  // Local before native. The spec inverts this ("Native concepts always take
  // priority"), but it also makes a bundle that declares a native-named concept
  // invalid outright — so this branch is only reachable on a bundle pipelex
  // rejects. The diagnostic that would warn the author is L-260929-79b6e6.
  // `hasOwn`, not a truthiness test: `localConcepts` is a caller-supplied
  // record, and on a plain `{}` a code of `toString` or `constructor` reads a
  // built-in off `Object.prototype` and returns a function as the concept.
  if (Object.hasOwn(localConcepts, parts.code)) return localConcepts[parts.code];
  if (parts.domain === null && isNativeConceptCode(parts.code)) {
    return nativeConceptInfo(parts.code);
  }
  return stubConceptInfo(parts.code, currentDomain);
}

/** Build a `StuffSpecInfo` from already-parsed ref parts. */
function stuffSpecFromParts(
  parts: ConceptRefParts,
  currentDomain: string,
  localConcepts: Record<string, ConceptInfo>,
): StuffSpecInfo {
  return {
    concept: resolveConceptInfo(parts, currentDomain, localConcepts),
    multiplicity: parts.multiplicity,
    presence: parts.presence,
  };
}

/** Resolve a raw concept ref string straight to a `StuffSpecInfo`, or null when unparseable. */
export function resolveStuffSpec(
  raw: unknown,
  currentDomain: string,
  localConcepts: Record<string, ConceptInfo>,
): StuffSpecInfo | null {
  const parts = parseConceptRef(raw);
  return parts === null ? null : stuffSpecFromParts(parts, currentDomain, localConcepts);
}

export interface ResolvedInputSlot {
  /** The resolved slot, or null when its concept ref is not interpretable. */
  spec: StuffSpecInfo | null;
  /** True when an expanded slot table declares no `concept` at all — see {@link InputSlotParts}. */
  missingConcept: boolean;
  /** Keys of an expanded slot table this version of the standard does not define. */
  unknownKeys: string[];
  /** Spike: words outside a spike vocabulary. */
  spikeProblems: SpikeWordProblem[];
}

/**
 * Resolve one `inputs` value to a `StuffSpecInfo`, accepting either slot form.
 * The `StuffSpecInfo` is identical whichever form authored it, which is what
 * the standard means by calling `x = "S"` and `x = { concept = "S" }` the same
 * slot.
 */
export function resolveInputSlot(
  raw: unknown,
  currentDomain: string,
  localConcepts: Record<string, ConceptInfo>,
): ResolvedInputSlot {
  const { ref, missingConcept, unknownKeys, hints, fileFormats, spikeProblems } =
    parseInputSlot(raw);
  const spec = ref === null ? null : stuffSpecFromParts(ref, currentDomain, localConcepts);
  if (spec !== null && hints !== null) spec.hints = hints;
  if (spec !== null && fileFormats !== null) spec.file_formats = fileFormats;
  return { spec, missingConcept, unknownKeys, spikeProblems };
}
