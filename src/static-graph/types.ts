// ─── Static method-graph module: domain types ───────────────────────────────
// Pure TypeScript, no React. This module parses raw `.mthds` TOML text into
// blueprint-shaped bundles, reusing the `Pipe*Blueprint` registry types from
// `@graph/types` so the parsed entries can feed a GraphSpec `pipe_registry`
// directly. Parsing is lenient: half-written bundles produce partial results
// plus non-fatal diagnostics, never exceptions.

import type { ConceptInfo, PipeBlueprintUnion, ValueHints } from "@graph/types";

// ─── Diagnostics ─────────────────────────────────────────────────────────────

export type DiagnosticSeverity = "error" | "warning";

export type DiagnosticCode =
  | "toml-parse-error"
  | "missing-domain"
  | "invalid-bundle-shape"
  | "invalid-concept-entry"
  | "invalid-pipe-entry"
  | "unknown-pipe-type"
  | "retired-signature-tag"
  | "invalid-concept-ref"
  | "unknown-input-slot-key"
  | "invalid-input-name"
  | "missing-pipe-output"
  | "invalid-sub-pipe"
  | "invalid-binding-step"
  | "binding-path-unresolved"
  | "incomplete-batch-spec"
  | "duplicate-concept"
  | "duplicate-pipe"
  | "signature-type-mismatch"
  | "unresolved-pipe-ref"
  | "cyclic-pipe-ref"
  | "missing-main-pipe"
  | "no-entry-pipe"
  | "conflicting-input-concept";

/**
 * A non-fatal note collected while parsing or merging. `error` means a whole
 * unit could not be interpreted (unparseable TOML, a skipped pipe); `warning`
 * means something was tolerated with a fallback (missing output, bad ref).
 */
export interface Diagnostic {
  severity: DiagnosticSeverity;
  code: DiagnosticCode;
  message: string;
  /** TOML-style locator for the offending entry, e.g. `pipe.analyze_candidate.output`. */
  path?: string;
  /**
   * Domain of the bundle namespace the diagnostic belongs to — the declaring-file
   * identity a host needs to qualify a `pipe.<code>` locator into a full pipe ref
   * (`domain_code.pipe_code`). Stamped wherever the owning namespace is known:
   * per-file diagnostics get their bundle's domain ({@link UNKNOWN_DOMAIN} when
   * the bundle declares none), merge/walk diagnostics the namespace being
   * processed, and entry selection stamps the diagnostics it can attribute (a
   * missing or unresolvable `main_pipe` names its declaring domain). Absent only
   * when no owning bundle can be resolved: unparseable TOML, or entry selection
   * with no resolvable owner (no bundles, no pipes anywhere, or a host-supplied
   * entry ref that matches nothing).
   */
  domain_code?: string;
}

// ─── Concept structures ──────────────────────────────────────────────────────

/**
 * One field of a concept's declared structure, as the binding walk reads it:
 * the four keys that decide what a path through the field reaches. A field
 * written as a bare description string is a required text field, as pipelex
 * reads that shorthand.
 */
export interface StructureField {
  /** The declared `type`, or null when the field declares none (a field defined by its `choices`). */
  type: string | null;
  /** `concept_ref` of a `concept` field, as authored. */
  conceptRef: string | null;
  /** `item_type` of a `list` field. */
  itemType: string | null;
  /** `item_concept_ref` of a list of concepts, as authored. */
  itemConceptRef: string | null;
}

/**
 * What a concept declares for its structure, beside its `ConceptInfo`: its
 * fields in declaration order, or the name of the Python class a
 * `structure = "ClassName"` string points at, which a bundle does not show. A
 * concept declaring no structure has no entry. This is kept apart from
 * `ConceptInfo` on purpose: `ConceptInfo` is what a GraphSpec's
 * `concept_registry` carries, and a dry or live spec carries no such field.
 */
export type ConceptStructure = Record<string, StructureField> | string;

// ─── Parsed bundle ───────────────────────────────────────────────────────────

/**
 * One `.mthds` file, parsed and normalized. Pipes are narrowed to the same
 * `PipeBlueprintUnion` shapes the pipelex runtime serializes into GraphSpec
 * `pipe_registry`, and concepts to `ConceptInfo` — no parallel type universe.
 * Field names mirror the TOML bundle header keys.
 */
export interface ParsedBundle {
  domain: string | null;
  description: string | null;
  main_pipe: string | null;
  system_prompt: string | null;
  /** Concepts declared in this bundle, keyed by bare concept code. */
  concepts: Record<string, ConceptInfo>;
  /** The structures those concepts declare, keyed by bare concept code — what a binding step walks. */
  structures: Record<string, ConceptStructure>;
  /** Pipes declared in this bundle, keyed by bare pipe code. */
  pipes: Record<string, PipeBlueprintUnion>;
}

export interface ParseMthdsBundleResult {
  bundle: ParsedBundle;
  diagnostics: Diagnostic[];
}

// ─── Merged method set ───────────────────────────────────────────────────────

/** Namespace of one domain after merging bundles: concepts, their structures and pipes by bare code. */
export interface DomainNamespace {
  domain: string;
  concepts: Record<string, ConceptInfo>;
  structures: Record<string, ConceptStructure>;
  pipes: Record<string, PipeBlueprintUnion>;
}

/**
 * The merged namespace of a method package: every parsed bundle grouped by
 * domain, with duplicate codes resolved keep-first (plus a diagnostic).
 * `mainDomain` / `mainPipe` come as a pair from the first bundle declaring
 * `main_pipe` (falling back to the first domained bundle when none does) —
 * the walk entry point for the static graph builder. `description` comes from
 * the first bundle that declares it.
 */
export interface MergedMethodSet {
  domains: Record<string, DomainNamespace>;
  mainDomain: string | null;
  mainPipe: string | null;
  description: string | null;
  diagnostics: Diagnostic[];
}

/** Namespace used for bundles that declare no `domain` (a legal WIP state). */
export const UNKNOWN_DOMAIN = "unknown";

// ─── Narrowing helpers (shared by the parsing modules) ───────────────────────

/**
 * True for plain tables only — rejects arrays, class instances and dates
 * (smol-toml emits `TomlDate` objects for TOML datetime values).
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * An empty record for keys an author wrote.
 *
 * Every accumulator in this module is keyed by authored `.mthds` text — input
 * names, concept codes, pipe codes, domain names — and a plain `{}` hands those
 * keys `Object.prototype` to collide with. Three distinct failures follow, none
 * of which the author is told about: `record[name] = value` for a name of
 * `__proto__` invokes the prototype setter and creates no own key, so the entry
 * vanishes with no diagnostic; `record[code]` for a code of `toString` returns a
 * built-in function that reads as a declared entry; and `record[domain] ??= …`
 * for a domain of `__proto__` yields `Object.prototype` itself, whose missing
 * members then throw — breaking this module's contract that it never throws on
 * content. A null prototype has nothing to collide with, so all three stop
 * existing at once rather than needing a guard at every read and write.
 */
export function authoredRecord<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

/**
 * A hints table's words as written, unknown keys and words kept, its keys in
 * sorted order as the runtime emits them; null when it holds none. A value
 * that is not a string is passed over: the standard types every hint word as
 * a string.
 */
export function readHints(raw: unknown): ValueHints | null {
  if (!isPlainObject(raw)) return null;
  const hints = authoredRecord<string>();
  for (const key of Object.keys(raw).sort()) {
    const word = raw[key];
    if (typeof word === "string") hints[key] = word;
  }
  return Object.keys(hints).length > 0 ? { ...hints } : null;
}

/**
 * A `file_formats` list's tokens as written, in their order, each once; null when it
 * holds none. A token that is not a string is passed over, and a token
 * outside the standard's table is kept: judging it is the validator's.
 */
export function readFileFormats(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const formats = [...new Set(raw.filter((token): token is string => typeof token === "string"))];
  return formats.length > 0 ? formats : null;
}

export function strOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function intOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

export function boolOrNull(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}
