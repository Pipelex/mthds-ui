// ─── parseMthdsBundle: `.mthds` TOML text → ParsedBundle ─────────────────────
// The single entry point for turning one raw `.mthds` string into a
// blueprint-shaped bundle. Lenient in the `validateGraphSpec` house style but
// inverted: instead of failing loudly on contract violations, it tolerates
// missing or partial sections, skips what it cannot interpret, and records
// non-fatal diagnostics — the whole point is rendering methods while they are
// being written. It never throws on content; even unparseable TOML becomes an
// `error` diagnostic with an empty bundle.

import { parse as parseToml } from "smol-toml";

import type { ChoiceOptionWords, ConceptInfo, PipeBlueprintUnion, ValueHints } from "@graph/types";

import {
  isNativeConceptCode,
  NATIVE_DOMAIN,
  parseConceptRef,
  qualifiedStructureClassName,
  readValueHints,
} from "./conceptRefs";
import { normalizePipe } from "./normalizePipe";
import { readFileFormats, spikeWordMessage } from "./spikeKeys";
import type {
  ConceptStructure,
  Diagnostic,
  ParseMthdsBundleResult,
  ParsedBundle,
  StructureField,
} from "./types";
import { authoredRecord, isPlainObject, strOrNull, UNKNOWN_DOMAIN } from "./types";

// ─── Concept structure → JSON schema (display-only, best-effort) ─────────────

const FIELD_TYPE_TO_JSON: Record<string, Record<string, unknown>> = {
  text: { type: "string" },
  integer: { type: "integer" },
  number: { type: "number" },
  boolean: { type: "boolean" },
  date: { type: "string", format: "date" },
  datetime: { type: "string", format: "date-time" },
  time: { type: "string", format: "time" },
  list: { type: "array" },
  dict: { type: "object" },
  concept: { type: "object" },
};

function fieldSchema(spec: Record<string, unknown>): Record<string, unknown> {
  const typeName = strOrNull(spec.type) ?? "text";
  const schema: Record<string, unknown> = {
    ...(FIELD_TYPE_TO_JSON[typeName] ?? { type: "string" }),
  };
  const description = strOrNull(spec.description);
  if (description !== null) schema.description = description;
  if (typeName === "list") {
    const itemType = strOrNull(spec.item_type);
    schema.items = itemType !== null ? { ...(FIELD_TYPE_TO_JSON[itemType] ?? {}) } : {};
  }
  if (Array.isArray(spec.choices)) {
    // An option is a string or a `{ value, label, description, tone }` table,
    // whose `value` is what the field holds.
    schema.enum = spec.choices.flatMap((choice: unknown) => {
      if (typeof choice === "string") return [choice];
      if (
        typeof choice === "object" &&
        choice !== null &&
        typeof (choice as { value?: unknown }).value === "string"
      ) {
        return [(choice as { value: string }).value];
      }
      return [];
    });
  }
  if (spec.default_value !== undefined && spec.default_value !== null) {
    schema.default = spec.default_value;
  }
  // A number's bounds, as JSON Schema states them: what a rating's scale is read from.
  if (typeof spec.minimum === "number") schema.minimum = spec.minimum;
  if (typeof spec.maximum === "number") schema.maximum = spec.maximum;
  return schema;
}

/**
 * Derive a lightweight JSON schema from a `[concept.X.structure]` table so
 * concept detail panels have fields to show. Deliberately simpler than the
 * pydantic-generated schema the runtime emits (no anyOf-null wrapping, no
 * per-field titles) — this is presentation data, not a contract.
 */
function deriveJsonSchema(
  structure: unknown,
  title: string,
  description: string,
): Record<string, unknown> | undefined {
  if (!isPlainObject(structure)) return undefined;
  const properties = authoredRecord<unknown>();
  const required: string[] = [];
  for (const [name, spec] of Object.entries(structure)) {
    if (typeof spec === "string") {
      // The shorthand is a required text field, as the runtime reads it.
      properties[name] = { type: "string", description: spec };
      required.push(name);
      continue;
    }
    if (!isPlainObject(spec)) continue;
    properties[name] = fieldSchema(spec);
    if (spec.required === true) required.push(name);
  }
  return {
    title,
    type: "object",
    description,
    properties,
    ...(required.length > 0 ? { required } : {}),
  };
}

// ─── Concept table parsing ───────────────────────────────────────────────────

/** Qualify a `refines` ref the way the runtime registry does (`Text` → `native.Text`). */
function qualifyRefines(
  raw: unknown,
  domain: string,
  declaredCodes: ReadonlySet<string>,
  conceptCode: string,
  diagnostics: Diagnostic[],
): string | null {
  const parts = parseConceptRef(raw);
  if (parts === null) return null;
  // `refines` names a concept; multiplicity and presence are properties of an io
  // slot that holds values, so a `refines` carrying either is malformed. Dropping
  // the suffix silently would turn `refines = "Text?"` into a plain `native.Text`
  // that reads back as if the author had written it that way.
  if (parts.multiplicity !== null || parts.presence !== "plain") {
    diagnostics.push({
      severity: "warning",
      code: "invalid-concept-ref",
      message:
        `concept "${conceptCode}": \`refines\` names a concept, so it takes no multiplicity ` +
        `or presence suffix — ignored`,
      path: `concept.${conceptCode}.refines`,
    });
    return null;
  }
  if (parts.domain !== null) return `${parts.domain}.${parts.code}`;
  if (!declaredCodes.has(parts.code) && isNativeConceptCode(parts.code)) {
    return `${NATIVE_DOMAIN}.${parts.code}`;
  }
  return `${domain}.${parts.code}`;
}

/**
 * Read a `[concept.X.structure]` table into the fields a binding step walks.
 * A field written as a bare description string is a required text field, as
 * the runtime reads that shorthand; a field that is neither is skipped, since
 * it declares nothing a path could reach.
 */
function parseStructureFields(structure: Record<string, unknown>): Record<string, StructureField> {
  const fields = authoredRecord<StructureField>();
  for (const [name, spec] of Object.entries(structure)) {
    if (typeof spec === "string") {
      fields[name] = { type: "text", conceptRef: null, itemType: null, itemConceptRef: null };
      continue;
    }
    if (!isPlainObject(spec)) continue;
    fields[name] = {
      type: strOrNull(spec.type),
      conceptRef: strOrNull(spec.concept_ref),
      itemType: strOrNull(spec.item_type),
      itemConceptRef: strOrNull(spec.item_concept_ref),
    };
  }
  return fields;
}

// ─── Spike: what a concept and its fields say about meaning ──────────────────

/** A choice option's words, from a string or a `{ value, label, description, tone }` table. */
function readChoiceOption(raw: unknown): ChoiceOptionWords | null {
  if (typeof raw === "string") return { value: raw };
  if (!isPlainObject(raw) || typeof raw.value !== "string") return null;
  const option: ChoiceOptionWords = { value: raw.value };
  for (const key of ["label", "description", "tone"] as const) {
    if (typeof raw[key] === "string") option[key] = raw[key];
  }
  return option;
}

/**
 * The meaning signals of a concept table, the spike's `ConceptInfo` members:
 * its hints and `file_formats`, and its structure fields' hints, choices,
 * formats and units. Spike reader (experimental branch only).
 */
function conceptMeaning(
  code: string,
  entry: Record<string, unknown>,
  diagnostics: Diagnostic[],
): Partial<ConceptInfo> {
  const meaning: Partial<ConceptInfo> = {};
  const hints = readValueHints(entry.hints);
  if (hints !== null) meaning.hints = hints;
  const reportFormats = (raw: unknown, where: string, path: string): string[] | null => {
    const { formats, problems } = readFileFormats(raw);
    for (const problem of problems) {
      diagnostics.push({
        severity: "warning",
        code: "unknown-spike-word",
        message: spikeWordMessage(where, problem),
        path,
      });
    }
    return formats;
  };
  const formats = reportFormats(entry.file_formats, `concept "${code}"`, `concept.${code}`);
  if (formats !== null) meaning.file_formats = formats;
  if (!isPlainObject(entry.structure)) return meaning;
  const fieldHints = authoredRecord<ValueHints>();
  const fieldChoices = authoredRecord<ChoiceOptionWords[]>();
  const fieldFormats = authoredRecord<string[]>();
  const fieldUnits = authoredRecord<string>();
  for (const [name, spec] of Object.entries(entry.structure)) {
    if (!isPlainObject(spec)) continue;
    const hintsOfField = readValueHints(spec.hints);
    if (hintsOfField !== null) fieldHints[name] = hintsOfField;
    if (Array.isArray(spec.choices)) {
      const options = spec.choices.flatMap((choice) => readChoiceOption(choice) ?? []);
      if (options.length > 0) fieldChoices[name] = options;
    }
    const formatsOfField = reportFormats(
      spec.file_formats,
      `concept "${code}": field "${name}"`,
      `concept.${code}.structure.${name}`,
    );
    if (formatsOfField !== null) fieldFormats[name] = formatsOfField;
    if (typeof spec.unit === "string") fieldUnits[name] = spec.unit;
  }
  if (Object.keys(fieldHints).length > 0) meaning.field_hints = fieldHints;
  if (Object.keys(fieldChoices).length > 0) meaning.field_choices = fieldChoices;
  if (Object.keys(fieldFormats).length > 0) meaning.field_file_formats = fieldFormats;
  if (Object.keys(fieldUnits).length > 0) meaning.field_units = fieldUnits;
  return meaning;
}

interface ParsedConcepts {
  concepts: Record<string, ConceptInfo>;
  structures: Record<string, ConceptStructure>;
}

function parseConcepts(raw: unknown, domain: string, diagnostics: Diagnostic[]): ParsedConcepts {
  const concepts = authoredRecord<ConceptInfo>();
  const structures = authoredRecord<ConceptStructure>();
  if (raw === undefined) return { concepts, structures };
  if (!isPlainObject(raw)) {
    diagnostics.push({
      severity: "warning",
      code: "invalid-bundle-shape",
      message: "concept section is not a table — ignored",
      path: "concept",
    });
    return { concepts, structures };
  }
  const declaredCodes: ReadonlySet<string> = new Set(Object.keys(raw));
  for (const [code, entry] of Object.entries(raw)) {
    if (typeof entry === "string") {
      // Shorthand form: `Concept = "description"`.
      concepts[code] = {
        code,
        domain_code: domain,
        description: entry,
        structure_class_name: qualifiedStructureClassName(domain, code),
        refines: null,
      };
      continue;
    }
    if (!isPlainObject(entry)) {
      diagnostics.push({
        severity: "warning",
        code: "invalid-concept-entry",
        message: `concept "${code}" is neither a table nor a description string — skipped`,
        path: `concept.${code}`,
      });
      continue;
    }
    const description = strOrNull(entry.description) ?? "";
    // A `structure = "ClassName"` string names an existing structure class;
    // the table form gets the runtime's `<domain>__<Code>` synthetic name.
    const structureClassName =
      strOrNull(entry.structure) ?? qualifiedStructureClassName(domain, code);
    concepts[code] = {
      code,
      domain_code: domain,
      description,
      structure_class_name: structureClassName,
      refines: qualifyRefines(entry.refines, domain, declaredCodes, code, diagnostics),
      json_schema: deriveJsonSchema(entry.structure, structureClassName, description),
      ...conceptMeaning(code, entry, diagnostics),
    };
    if (isPlainObject(entry.structure)) {
      structures[code] = parseStructureFields(entry.structure);
    } else if (typeof entry.structure === "string") {
      structures[code] = entry.structure;
    }
  }
  return { concepts, structures };
}

// ─── Bundle parsing ──────────────────────────────────────────────────────────

function emptyBundle(): ParsedBundle {
  return {
    domain: null,
    description: null,
    main_pipe: null,
    system_prompt: null,
    concepts: authoredRecord<ConceptInfo>(),
    structures: authoredRecord<ConceptStructure>(),
    pipes: authoredRecord<PipeBlueprintUnion>(),
  };
}

/**
 * Parse one `.mthds` TOML string. Returns whatever could be interpreted plus
 * the diagnostics collected along the way — never throws.
 */
export function parseMthdsBundle(tomlText: string): ParseMthdsBundleResult {
  const diagnostics: Diagnostic[] = [];
  let root: Record<string, unknown>;
  try {
    root = parseToml(tomlText);
  } catch (error) {
    diagnostics.push({
      severity: "error",
      code: "toml-parse-error",
      message: error instanceof Error ? error.message : String(error),
    });
    return { bundle: emptyBundle(), diagnostics };
  }

  const bundle = emptyBundle();
  bundle.domain = strOrNull(root.domain);
  bundle.description = strOrNull(root.description);
  bundle.main_pipe = strOrNull(root.main_pipe);
  bundle.system_prompt = strOrNull(root.system_prompt);
  if (bundle.domain === null) {
    diagnostics.push({
      severity: "warning",
      code: "missing-domain",
      message: `bundle declares no domain — using "${UNKNOWN_DOMAIN}"`,
      path: "domain",
    });
  }
  const domain = bundle.domain ?? UNKNOWN_DOMAIN;

  const { concepts, structures } = parseConcepts(root.concept, domain, diagnostics);
  bundle.concepts = concepts;
  bundle.structures = structures;

  const pipeTable = root.pipe;
  if (pipeTable !== undefined) {
    if (!isPlainObject(pipeTable)) {
      diagnostics.push({
        severity: "warning",
        code: "invalid-bundle-shape",
        message: "pipe section is not a table — ignored",
        path: "pipe",
      });
    } else {
      const ctx = { domain, concepts: bundle.concepts, diagnostics };
      for (const [code, entry] of Object.entries(pipeTable)) {
        if (!isPlainObject(entry)) {
          diagnostics.push({
            severity: "error",
            code: "invalid-pipe-entry",
            message: `pipe "${code}" is not a table — skipped`,
            path: `pipe.${code}`,
          });
          continue;
        }
        const pipe: PipeBlueprintUnion | null = normalizePipe(code, entry, ctx);
        if (pipe !== null) bundle.pipes[code] = pipe;
      }
    }
  }

  // Stamp every diagnostic with the file's namespace domain — the declaring-file
  // identity hosts need to qualify `pipe.<code>` locators into full pipe refs.
  // (The toml-parse-error path returns above, before any domain exists.)
  for (const diagnostic of diagnostics) {
    diagnostic.domain_code ??= domain;
  }

  return { bundle, diagnostics };
}
