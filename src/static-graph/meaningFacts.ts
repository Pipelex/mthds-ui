// ─── The meaning facts a method states, read into the GraphSpec ─────────────
// The GraphSpec's meaning facts (`ConceptInfo.hints`, `.unit`, `.fields`, and
// an input slot's `hints`) are contract fields both producers emit in one
// shape: the runtime from the method it loaded, this builder from the `.mthds`
// text (docs/static-graph.md, "Meaning facts"). The rule they share: a member
// is absent when the method states nothing for it, never null or empty, so a
// method that states none produces the GraphSpec it produced before.
//
// Reading is per bundle (`readConceptFacts`, and `readHints` in `types.ts`); the unit is the one
// fact that needs the whole method, since a concept inherits it through
// `refines` and a field holding a concept takes that concept's, so it is
// resolved once the bundles are merged (`resolveMeaningFacts`). Lenient like the rest
// of the module: a word of the wrong shape is passed over, never thrown on.

import type { ChoiceOptionWords, ConceptFieldFacts, ConceptInfo } from "@graph/types";

import { NATIVE_DOMAIN, parseConceptRef } from "./conceptRefs";
import type { ConceptStructure, DomainNamespace } from "./types";
import { authoredRecord, isPlainObject, readHints } from "./types";

const CHOICE_WORD_KEYS = ["label", "description", "tone"] as const;

/** A choice option: a bare value, or a `{ value, label, description, tone }` table; null otherwise. */
function readChoiceOption(raw: unknown): ChoiceOptionWords | null {
  if (typeof raw === "string") return { value: raw };
  if (!isPlainObject(raw) || typeof raw.value !== "string") return null;
  const option: ChoiceOptionWords = { value: raw.value };
  for (const key of CHOICE_WORD_KEYS) {
    if (typeof raw[key] === "string") option[key] = raw[key];
  }
  return option;
}

/** What one structure field states of itself: its hints, its own unit and its choices. */
function readFieldFacts(raw: unknown): ConceptFieldFacts | null {
  if (!isPlainObject(raw)) return null;
  const facts: ConceptFieldFacts = {};
  const hints = readHints(raw.hints);
  if (hints !== null) facts.hints = hints;
  if (typeof raw.unit === "string") facts.unit = raw.unit;
  if (Array.isArray(raw.choices)) {
    // An empty list, or one holding no well-formed option, states no choices.
    const choices = raw.choices.flatMap((choice: unknown) => readChoiceOption(choice) ?? []);
    if (choices.length > 0) facts.choices = choices;
  }
  return Object.keys(facts).length > 0 ? facts : null;
}

/**
 * A concept table's meaning facts as written: its own hints and unit, and the
 * facts its structure fields state, in declaration order. The unit is the
 * concept's own here; `resolveMeaningFacts` adds what it inherits.
 */
export function readConceptFacts(
  entry: Record<string, unknown>,
): Pick<ConceptInfo, "hints" | "unit" | "fields"> {
  const facts: Pick<ConceptInfo, "hints" | "unit" | "fields"> = {};
  const hints = readHints(entry.hints);
  if (hints !== null) facts.hints = hints;
  if (typeof entry.unit === "string") facts.unit = entry.unit;
  if (isPlainObject(entry.structure)) {
    const fields = authoredRecord<ConceptFieldFacts>();
    for (const [name, spec] of Object.entries(entry.structure)) {
      const fieldFacts = readFieldFacts(spec);
      if (fieldFacts !== null) fields[name] = fieldFacts;
    }
    if (Object.keys(fields).length > 0) facts.fields = { ...fields };
  }
  return facts;
}

/** The declared concept a ref names, read from the method's namespaces. */
function lookupConcept(
  domains: Record<string, DomainNamespace>,
  ref: string,
  currentDomain: string,
): ConceptInfo | undefined {
  const parts = parseConceptRef(ref);
  if (parts === null) return undefined;
  const domain = parts.domain ?? currentDomain;
  if (domain === NATIVE_DOMAIN) return undefined;
  const namespace = domains[domain];
  return namespace && Object.hasOwn(namespace.concepts, parts.code)
    ? namespace.concepts[parts.code]
    : undefined;
}

/**
 * Resolve the facts that need the whole method, in place, as the engine does.
 * The concepts it writes to must be the merge's own copies, never a parsed
 * bundle's: one bundle can be merged with several others, and what it inherits
 * differs in each (`mergeBundles`).
 * A concept's unit is its own, else the nearest one along its `refines`
 * chain. Its fields are those of the structure it declares, else of the one
 * its nearest structured base declares, and a field's unit is its own, else
 * the unit of the concept a `concept` field holds. A field that states
 * nothing is left out, and the rest keep their declaration order.
 * A concept that declares no structure and refines a structured one has its
 * base's structure, so its `json_schema` is its base's, under its own title
 * and description, as the runtime emits it: an inherited rating keeps its
 * scale, and a verdict field its choices.
 */
export function resolveMeaningFacts(domains: Record<string, DomainNamespace>): void {
  const units = new Map<ConceptInfo, string | null>();
  const unitOf = (concept: ConceptInfo): string | null => {
    const known = units.get(concept);
    if (known !== undefined) return known;
    const seen = new Set<ConceptInfo>();
    let current: ConceptInfo | undefined = concept;
    let unit: string | null = null;
    while (current && !seen.has(current)) {
      seen.add(current);
      if (current.unit !== undefined) {
        unit = current.unit;
        break;
      }
      current = baseOf(current);
    }
    units.set(concept, unit);
    return unit;
  };
  const baseOf = (concept: ConceptInfo): ConceptInfo | undefined =>
    concept.refines ? lookupConcept(domains, concept.refines, concept.domain_code) : undefined;
  const structureOf = (concept: ConceptInfo): ConceptStructure | undefined => {
    const namespace = domains[concept.domain_code];
    return namespace && Object.hasOwn(namespace.structures, concept.code)
      ? namespace.structures[concept.code]
      : undefined;
  };
  /** The structure table a concept declares or inherits, with the concept that declares it. */
  const effectiveStructure = (
    concept: ConceptInfo,
  ): { declaring: ConceptInfo; structure: Exclude<ConceptStructure, string> } | null => {
    const seen = new Set<ConceptInfo>();
    let current: ConceptInfo | undefined = concept;
    while (current && !seen.has(current)) {
      seen.add(current);
      const structure = structureOf(current);
      if (structure !== undefined && typeof structure !== "string") {
        return { declaring: current, structure };
      }
      current = baseOf(current);
    }
    return null;
  };

  const concepts = Object.values(domains).flatMap((namespace) => Object.values(namespace.concepts));
  // Each concept's fields as written, before any concept is given inherited ones.
  const ownFields = new Map(concepts.map((concept) => [concept, concept.fields] as const));
  const resolved = concepts.map((concept) => {
    const unit = unitOf(concept);
    const effective = effectiveStructure(concept);
    const fields = authoredRecord<ConceptFieldFacts>();
    if (effective !== null) {
      const written = ownFields.get(effective.declaring);
      for (const [name, field] of Object.entries(effective.structure)) {
        const own = written && Object.hasOwn(written, name) ? written[name] : undefined;
        const held =
          own?.unit === undefined && field.type === "concept" && field.conceptRef !== null
            ? lookupConcept(domains, field.conceptRef, effective.declaring.domain_code)
            : undefined;
        const heldUnit = held ? unitOf(held) : null;
        if (own !== undefined) fields[name] = heldUnit !== null ? { ...own, unit: heldUnit } : own;
        else if (heldUnit !== null) fields[name] = { unit: heldUnit };
      }
    }
    return { concept, unit, fields };
  });
  const inheritedSchemas = concepts.flatMap((concept) => {
    if (concept.json_schema !== undefined || structureOf(concept) !== undefined) return [];
    const base = effectiveStructure(concept)?.declaring.json_schema;
    if (base === undefined) return [];
    // A copy, so no merge shares a schema object with another concept or a parsed file.
    const schema: Record<string, unknown> = {
      ...structuredClone(base),
      title: concept.structure_class_name,
      description: concept.description,
    };
    return [{ concept, schema }];
  });
  for (const { concept, schema } of inheritedSchemas) concept.json_schema = schema;
  for (const { concept, unit, fields } of resolved) {
    if (unit !== null) concept.unit = unit;
    if (Object.keys(fields).length > 0) concept.fields = { ...fields };
    else delete concept.fields;
  }
}

const MEANING_FACT_KEYS = ["hints", "unit", "fields"] as const;
const bareCopies = new WeakMap<ConceptInfo, ConceptInfo>();

/**
 * The concept without its meaning facts. The GraphSpec states them once, on
 * the concept's `concept_registry` entry; a concept a pipe's input or output
 * embeds carries none, as the runtime emits it. Returns the concept itself
 * when it states none, and one shared copy per concept otherwise.
 */
export function withoutMeaningFacts(concept: ConceptInfo): ConceptInfo {
  if (!MEANING_FACT_KEYS.some((key) => key in concept)) return concept;
  const known = bareCopies.get(concept);
  if (known !== undefined) return known;
  const bare = { ...concept };
  for (const key of MEANING_FACT_KEYS) delete bare[key];
  bareCopies.set(concept, bare);
  return bare;
}
