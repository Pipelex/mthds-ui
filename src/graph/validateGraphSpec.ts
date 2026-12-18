/**
 * Single boundary validator for GraphSpec JSON.
 *
 * `validateGraphSpec()` runs once when a spec is loaded from an untyped source
 * (embedded JSON, library consumer input). After it returns, internal code
 * trusts the data and uses the strict types in `types.ts` — no inline
 * defensive checks scattered across modules.
 *
 * The pipelex runtime guarantees specific fields are always present and
 * non-null. This validator enforces those guarantees and fails loudly when
 * they are violated, instead of hiding upstream bugs behind fabricated values.
 *
 * Note: `validateGraphSpec` normalizes the input **in place** — see its doc
 * comment.
 */
import type {
  CardNode,
  GraphSpec,
  GraphSpecEdgeKind,
  GraphSpecMode,
  GraphSpecNode,
  NodeKind,
  PipeCallNode,
  PipeStatus,
} from "./types";
import { BINDING_STEP_TYPE, KNOWN_PIPE_TYPES } from "./types";

/**
 * Thrown by `validateGraphSpec` when a spec violates a pipelex runtime
 * guarantee. `path` points at the offending location (e.g.
 * `nodes[3].io.inputs[0].name`) and `name` is the stable, greppable
 * `"GraphSpecValidationError"`.
 */
export class GraphSpecValidationError extends Error {
  readonly path: string;

  constructor(path: string, detail: string) {
    const location = path === "" ? "<root>" : path;
    super(`GraphSpec validation failed at ${location}: ${detail}`);
    this.name = "GraphSpecValidationError";
    this.path = path;
  }
}

const PIPE_STATUSES: ReadonlySet<string> = new Set<PipeStatus>([
  "succeeded",
  "failed",
  "running",
  "scheduled",
  "skipped",
  "canceled",
]);

const GRAPH_SPEC_MODES: ReadonlySet<string> = new Set<GraphSpecMode>(["dry", "live", "static"]);

/** The node kinds a spec may carry: the pipe-call kinds, and the binding kind. */
const DRAWN_NODE_KINDS: ReadonlySet<string> = new Set<NodeKind>([
  "controller",
  "operator",
  "binding",
]);

const EDGE_KINDS: ReadonlySet<string> = new Set<GraphSpecEdgeKind>([
  "contains",
  "data",
  "control",
  "selected_outcome",
  "batch_item",
  "batch_aggregate",
  "parallel_combine",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function describe(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (Array.isArray(value)) return "an array";
  return `a ${typeof value}`;
}

function fail(path: string, detail: string): never {
  throw new GraphSpecValidationError(path, detail);
}

function requireNonEmptyString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.length === 0) {
    fail(path, `expected a non-empty string, got ${describe(value)}`);
  }
  return value;
}

function validateIoItem(item: unknown, path: string): void {
  if (!isPlainObject(item)) {
    fail(path, `expected an object, got ${describe(item)}`);
  }
  // `name` is guaranteed by pipelex; `concept` and `digest` stay tolerant.
  requireNonEmptyString(item.name, `${path}.name`);
  // `multiplicity` may be absent (a producer predating it, or a single value),
  // but a present one must be the registry's encoding: a malformed marker would
  // otherwise read as single without a word, which is the drop it exists to end.
  const multiplicity = item.multiplicity;
  if (
    multiplicity !== undefined &&
    multiplicity !== null &&
    typeof multiplicity !== "boolean" &&
    !(Number.isInteger(multiplicity) && (multiplicity as number) >= 1)
  ) {
    const got = typeof multiplicity === "number" ? String(multiplicity) : describe(multiplicity);
    fail(`${path}.multiplicity`, `expected a boolean, a positive integer or null, got ${got}`);
  }
}

function requireNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(path, `expected a finite number, got ${describe(value)}`);
  }
  return value;
}

/**
 * A cost, which may arrive absent where its producer wrote `null`, normalized to `null`
 * when — and only when — the rated-call count says `null` is what it was.
 *
 * Some hosts drop `null` values from the JSON they relay (ChatGPT does, on the way to
 * an MCP App view), so every unrated cost reaches the renderer as a missing key. Absence
 * alone is ambiguous: a dropped `null`, or a cost the producer failed to write. Invariant
 * 2 on `GraphSpecNodeUsage` settles it: `cost` is `null` exactly when no call was rated.
 * With no rated call the value can only have been `null`. With one, a missing cost is a
 * real gap, and reading it as unrated would understate what the run spent, so it fails.
 */
function normalizeCost(value: unknown, ratedCalls: number, path: string): number | null {
  if (value === null) return null;
  if (value === undefined) {
    if (ratedCalls === 0) return null;
    fail(path, `expected a finite number for ${ratedCalls} rated call(s), got undefined`);
  }
  return requireNumber(value, path);
}

/**
 * A nullable number that may also be absent, normalized to `null`.
 *
 * For fields added after specs were already being produced. The validator's job is
 * to reject malformed data, not to insist the producer is the latest version: an
 * absent key is unambiguous (the producer predates the field), while a wrong-typed
 * one is not and still fails.
 */
function normalizeNullableNumber(value: unknown, path: string): number | null {
  if (value === undefined || value === null) return null;
  return requireNumber(value, path);
}

function requireNumberRecord(value: unknown, path: string): void {
  if (!isPlainObject(value)) {
    fail(path, `expected an object, got ${describe(value)}`);
  }
  for (const [key, entry] of Object.entries(value)) {
    requireNumber(entry, `${path}.${key}`);
  }
}

/**
 * Validate a usage object (node-level or graph-level).
 *
 * This is the whole point of the boundary: types alone are a compile-time
 * fiction, so a malformed `usage` from a stale or hostile spec would otherwise
 * flow through as trusted data and be rendered as a dollar figure. In
 * particular `cost` MUST come out as `number | null` and nothing else — a string
 * cost, or an absent one on calls that were rated, silently becoming "unrated"
 * would understate what a run spent. The counts stay required: an absent count
 * is not a relayed `null`, since the producer never writes one.
 */
function validateUsage(usage: unknown, path: string): void {
  if (!isPlainObject(usage)) {
    fail(path, `expected an object, got ${describe(usage)}`);
  }
  requireNumber(usage.inference_calls, `${path}.inference_calls`);
  const ratedCalls = requireNumber(usage.rated_inference_calls, `${path}.rated_inference_calls`);
  requireNumberRecord(usage.nb_tokens_by_category, `${path}.nb_tokens_by_category`);
  requireNumber(usage.total_tokens, `${path}.total_tokens`);
  usage.cost = normalizeCost(usage.cost, ratedCalls, `${path}.cost`);
  usage.cost_input = normalizeNullableNumber(usage.cost_input, `${path}.cost_input`);
  usage.cost_output = normalizeNullableNumber(usage.cost_output, `${path}.cost_output`);
  requireNumber(usage.subtree_inference_calls, `${path}.subtree_inference_calls`);
  const subtreeRatedCalls = requireNumber(
    usage.subtree_rated_inference_calls,
    `${path}.subtree_rated_inference_calls`,
  );
  requireNumberRecord(usage.subtree_nb_tokens_by_category, `${path}.subtree_nb_tokens_by_category`);
  requireNumber(usage.subtree_total_tokens, `${path}.subtree_total_tokens`);
  usage.subtree_cost = normalizeCost(usage.subtree_cost, subtreeRatedCalls, `${path}.subtree_cost`);
  usage.subtree_cost_input = normalizeNullableNumber(
    usage.subtree_cost_input,
    `${path}.subtree_cost_input`,
  );
  usage.subtree_cost_output = normalizeNullableNumber(
    usage.subtree_cost_output,
    `${path}.subtree_cost_output`,
  );
  // Absent is tolerated and normalized to `[]` (mirroring the `io` treatment
  // below): a spec produced before per-model attribution existed is legitimately
  // missing it, and an absent list is unambiguous — no per-model data — unlike a
  // malformed one, which is still rejected.
  usage.by_model = normalizeModelUsageList(usage.by_model, `${path}.by_model`);
  usage.subtree_by_model = normalizeModelUsageList(
    usage.subtree_by_model,
    `${path}.subtree_by_model`,
  );
}

/**
 * Validate a per-model usage list, normalizing an absent one to `[]`.
 *
 * The model names here are displayed as fact ("this is what ran"), so a malformed
 * entry must fail loudly rather than render as an empty or partial attribution.
 * Absence is not malformation, though: specs generated before per-model
 * attribution existed simply have no such key.
 */
function normalizeModelUsageList(value: unknown, path: string): unknown[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    fail(path, `expected an array when present, got ${describe(value)}`);
  }
  value.forEach((entry, index) => {
    const entryPath = `${path}[${index}]`;
    if (!isPlainObject(entry)) {
      fail(entryPath, `expected an object, got ${describe(entry)}`);
    }
    requireNonEmptyString(entry.inference_model_name, `${entryPath}.inference_model_name`);
    requireNonEmptyString(entry.inference_model_id, `${entryPath}.inference_model_id`);
    // Absent on specs predating the field. Normalized to a value that is not "llm",
    // so token counts stay hidden rather than being shown on unverified grounds.
    if (entry.model_type === undefined) {
      entry.model_type = "unknown";
    } else {
      requireNonEmptyString(entry.model_type, `${entryPath}.model_type`);
    }
    requireNumber(entry.inference_calls, `${entryPath}.inference_calls`);
    const ratedCalls = requireNumber(
      entry.rated_inference_calls,
      `${entryPath}.rated_inference_calls`,
    );
    entry.cost = normalizeCost(entry.cost, ratedCalls, `${entryPath}.cost`);
  });
  return value;
}

function requireString(value: unknown, path: string): string {
  if (typeof value !== "string") {
    fail(path, `expected a string, got ${describe(value)}`);
  }
  return value;
}

/** The members every problem document carries, as the MTHDS Protocol's `Problem` schema requires them. */
const PROBLEM_REQUIRED_STRINGS = ["type", "title", "detail", "domain", "retry"] as const;

/**
 * Validate a failed node's problem document: the members the MTHDS Protocol's
 * `Problem` schema requires, typed as the standard's own client types them, so
 * the enumerated ones (`domain`, `retry`, `next_step.kind`) take any string and
 * a runtime's newer value still reads. Of the optional members, the ones the
 * viewer reads are checked as well, `location.pipe` and `location.path`; every
 * other member, a runtime's own included, is kept as received and never read.
 *
 * The check is written here rather than taken from the client's `isProblem`
 * because `mthds` is a type-only dependency of this module: its reader would
 * bring the whole core error registry into every entry that validates a spec,
 * the standalone viewer included.
 */
function validateProblem(problem: unknown, path: string): void {
  if (!isPlainObject(problem)) {
    fail(path, `expected a problem document, got ${describe(problem)}`);
  }
  for (const member of PROBLEM_REQUIRED_STRINGS) {
    requireString(problem[member], `${path}.${member}`);
  }
  requireNonEmptyString(problem.code, `${path}.code`);
  const nextStep = problem.next_step;
  if (!isPlainObject(nextStep)) {
    fail(`${path}.next_step`, `expected an object, got ${describe(nextStep)}`);
  }
  requireString(nextStep.kind, `${path}.next_step.kind`);
  requireString(nextStep.detail, `${path}.next_step.detail`);

  // A member with no value is absent, never null, so a null location is refused
  // as the standard's client refuses it.
  if (!("location" in problem)) return;
  const location = problem.location;
  if (!isPlainObject(location)) {
    fail(`${path}.location`, `expected an object when present, got ${describe(location)}`);
  }
  if ("pipe" in location) requireString(location.pipe, `${path}.location.pipe`);
  if ("path" in location) {
    const pipePath = location.path;
    if (!Array.isArray(pipePath)) {
      fail(`${path}.location.path`, `expected an array of pipe codes, got ${describe(pipePath)}`);
    }
    pipePath.forEach((code, i) => requireString(code, `${path}.location.path[${i}]`));
  }
}

function validateNode(node: unknown, path: string): void {
  if (!isPlainObject(node)) {
    fail(path, `expected an object, got ${describe(node)}`);
  }

  requireNonEmptyString(node.id, `${path}.id`);

  // A real pipelex run serializes two families of node: pipe-call nodes
  // (`kind` "controller" or "operator") and the binding nodes of a sequence's
  // binding steps (`kind` "binding"). The other `NodeKind` values exist in the
  // enum only for the mermaid renderer and never reach a graphspec.json — a
  // spec carrying one is malformed or wrong-version, so reject it.
  if (!DRAWN_NODE_KINDS.has(node.kind as string)) {
    fail(
      `${path}.kind`,
      `expected "controller", "operator" or "binding" — a real pipelex run emits only ` +
        `pipe-call and binding nodes, got ${JSON.stringify(node.kind)}`,
    );
  }

  if (typeof node.status !== "string" || !PIPE_STATUSES.has(node.status)) {
    fail(
      `${path}.status`,
      `expected one of ${[...PIPE_STATUSES].join(", ")}, got ${JSON.stringify(node.status)}`,
    );
  }

  // A binding node's `pipe_code` is its step's `from` path, never empty.
  requireNonEmptyString(node.pipe_code, `${path}.pipe_code`);
  const pipeType = requireNonEmptyString(node.pipe_type, `${path}.pipe_type`);
  if (node.kind === "binding") {
    // A binding step runs no pipe, so its class is the step's own and nothing else.
    if (pipeType !== BINDING_STEP_TYPE) {
      fail(
        `${path}.pipe_type`,
        `expected "${BINDING_STEP_TYPE}" on a binding node, got ${JSON.stringify(pipeType)}`,
      );
    }
  } else if (!KNOWN_PIPE_TYPES.has(pipeType)) {
    fail(
      `${path}.pipe_type`,
      `unrecognized pipe class "${pipeType}" — add it to PipeOperatorType ` +
        `or PipeControllerType in types.ts`,
    );
  }
  requireNonEmptyString(node.description, `${path}.description`);
  // `activity` is presentation only, the words a run view shows for the step:
  // one that is null, as pydantic writes `None`, empty or not a string is
  // dropped, and the step is titled by its description, rather than the whole
  // spec refused over a phrase.
  if (typeof node.activity !== "string" || node.activity.trim() === "") {
    delete node.activity;
  }
  // `action`, the step's title for a person reading the method, likewise.
  if (typeof node.action !== "string" || node.action.trim() === "") {
    delete node.action;
  }
  requireNonEmptyString(node.domain_code, `${path}.domain_code`);

  // `io` is always emitted by pipelex; tolerate an absent key (the pipelex
  // model defaults it) by normalizing to an empty shape.
  let io = node.io;
  if (io === undefined) {
    io = { inputs: [], outputs: [] };
    node.io = io;
  }
  if (!isPlainObject(io)) {
    fail(`${path}.io`, `expected an object, got ${describe(io)}`);
  }
  if (io.inputs === undefined) {
    io.inputs = [];
  } else if (!Array.isArray(io.inputs)) {
    fail(`${path}.io.inputs`, `expected an array, got ${describe(io.inputs)}`);
  }
  if (io.outputs === undefined) {
    io.outputs = [];
  } else if (!Array.isArray(io.outputs)) {
    fail(`${path}.io.outputs`, `expected an array, got ${describe(io.outputs)}`);
  }
  (io.inputs as unknown[]).forEach((item, j) => validateIoItem(item, `${path}.io.inputs[${j}]`));
  (io.outputs as unknown[]).forEach((item, j) => validateIoItem(item, `${path}.io.outputs[${j}]`));

  // `usage` is legitimately ABSENT OR NULL: pydantic serializes `usage=None` as an
  // explicit `"usage": null` rather than omitting the key, and that is the normal
  // shape for a run that collected no usage. Both mean the same thing, so null is
  // normalized away here and downstream code only ever sees an object or undefined.
  if (node.usage === null) {
    delete node.usage;
  } else if (node.usage !== undefined) {
    validateUsage(node.usage, `${path}.usage`);
  }

  // `error` is absent or null on a node that did not fail, for the same reason
  // as `usage`; a present one is the node's problem document.
  if (node.error === null) {
    delete node.error;
  } else if (node.error !== undefined) {
    validateProblem(node.error, `${path}.error`);
  }
}

function validateEdge(edge: unknown, path: string): void {
  if (!isPlainObject(edge)) {
    fail(path, `expected an object, got ${describe(edge)}`);
  }
  requireNonEmptyString(edge.id, `${path}.id`);
  requireNonEmptyString(edge.source, `${path}.source`);
  requireNonEmptyString(edge.target, `${path}.target`);
  if (typeof edge.kind !== "string" || !EDGE_KINDS.has(edge.kind)) {
    fail(
      `${path}.kind`,
      `expected one of ${[...EDGE_KINDS].join(", ")}, got ${JSON.stringify(edge.kind)}`,
    );
  }
}

/**
 * Validate a raw, untyped value as a `GraphSpec`. Throws
 * `GraphSpecValidationError` on the first violation.
 *
 * **Mutates the input in place:** on success it returns the *same* object
 * (typed as `GraphSpec`), with its normalizations written directly onto the
 * passed-in object: where a node has no `io` key it writes
 * `io = { inputs: [], outputs: [] }` (and fills absent `io.inputs` /
 * `io.outputs` arrays), and an absent unrated cost is written as `null`, so
 * code downstream never meets `undefined` where the types promise `null`. Pass a fresh
 * parse result (e.g. straight from `JSON.parse`) — do not pass a frozen or
 * externally shared object.
 */
export function validateGraphSpec(raw: unknown): GraphSpec {
  if (!isPlainObject(raw)) {
    fail("", `expected a GraphSpec object, got ${describe(raw)}`);
  }

  if (!Array.isArray(raw.nodes)) {
    fail("nodes", `expected an array, got ${describe(raw.nodes)}`);
  }
  if (!Array.isArray(raw.edges)) {
    fail("edges", `expected an array, got ${describe(raw.edges)}`);
  }

  if (!isPlainObject(raw.meta)) {
    fail("meta", `expected an object, got ${describe(raw.meta)}`);
  }
  if (raw.meta.format !== "mthds") {
    fail(
      "meta.format",
      `expected "mthds" (this does not look like pipelex GraphSpec JSON), ` +
        `got ${JSON.stringify(raw.meta.format)}`,
    );
  }
  if (
    raw.meta.mode !== undefined &&
    (typeof raw.meta.mode !== "string" || !GRAPH_SPEC_MODES.has(raw.meta.mode))
  ) {
    fail(
      "meta.mode",
      `expected one of ${[...GRAPH_SPEC_MODES].join(", ")} when present, ` +
        `got ${JSON.stringify(raw.meta.mode)}`,
    );
  }

  // `pipe_registry` / `concept_registry` are gated by the pipelex
  // `data_inclusion` flag — legitimately absent, and minimally `{}`.
  if (raw.pipe_registry !== undefined && !isPlainObject(raw.pipe_registry)) {
    fail("pipe_registry", `expected an object when present, got ${describe(raw.pipe_registry)}`);
  }
  if (raw.concept_registry !== undefined && !isPlainObject(raw.concept_registry)) {
    fail(
      "concept_registry",
      `expected an object when present, got ${describe(raw.concept_registry)}`,
    );
  }

  // Same all-or-nothing rule as the node field, and the same null-vs-absent point:
  // pydantic emits `"usage": null` for a run that collected none.
  if (raw.usage === null) {
    delete raw.usage;
  } else if (raw.usage !== undefined) {
    if (!isPlainObject(raw.usage)) {
      fail("usage", `expected an object when present, got ${describe(raw.usage)}`);
    }
    validateUsage(raw.usage.total, "usage.total");
    validateUsage(raw.usage.unattributed, "usage.unattributed");
  }

  // The method's default readings, as the `mthds` package returns them. The
  // join and the meaning model dereference every field below without guarding
  // it, so a malformed value is refused here, at the boundary, and lands in
  // the viewer's error state rather than throwing while the graph is drawn.
  if (raw.readings === null) {
    delete raw.readings;
  } else if (raw.readings !== undefined) {
    validateReadings(raw.readings);
  }

  validateMeaningFacts(raw);

  raw.nodes.forEach((node, i) => validateNode(node, `nodes[${i}]`));
  raw.edges.forEach((edge, i) => validateEdge(edge, `edges[${i}]`));

  return raw as unknown as GraphSpec;
}

// ─── Meaning facts ──────────────────────────────────────────────────────────
// The registries' meaning facts (`ConceptInfo.hints`, `.unit`,
// `.file_formats`, `.fields`, an input slot's `hints`, a site's
// `file_formats`, and a pipe's `action` and `hints`) are contract fields the
// simple style reads to draw
// what the method means. They are absent when the method states nothing; a
// `null` one is dropped, as for a node's `activity`, and any other value of
// the wrong shape refuses the spec, so a host's malformed spec reaches the
// viewer's error state rather than throwing inside a style.

/** Drop a `null` member, and say whether a value remains to check. */
function presentMember(owner: Record<string, unknown>, key: string): boolean {
  if (owner[key] === null) {
    delete owner[key];
    return false;
  }
  return owner[key] !== undefined;
}

/** The hint keys the standard defines on a value: a concept, a structure field, an input slot. */
const VALUE_HINT_KEYS: ReadonlySet<string> = new Set(["role", "intent", "part"]);
/** The hint keys the standard defines on a pipe (MTHDS 11.2.0). */
const PIPE_HINT_KEYS: ReadonlySet<string> = new Set(["stage", "task", "focus", "stakes"]);

/**
 * A hints table: a flat map of words. A key the standard defines must hold a
 * string, since the runtime types every hint word as one and cannot write
 * anything else there, so another value is a malformed spec. A key the
 * standard does not define is a host's or a later version's, which no style
 * reads: a value of another shape under it is dropped, as an unusable
 * `action` is, rather than refusing the whole graph.
 */
function validateHints(
  owner: Record<string, unknown>,
  path: string,
  standardKeys: ReadonlySet<string>,
): void {
  if (!presentMember(owner, "hints")) return;
  const hints = owner.hints;
  if (!isPlainObject(hints)) fail(`${path}.hints`, `expected an object, got ${describe(hints)}`);
  for (const [key, word] of Object.entries(hints)) {
    if (typeof word === "string") continue;
    if (!standardKeys.has(key)) {
      delete hints[key];
      continue;
    }
    fail(`${path}.hints.${key}`, `expected a string, got ${describe(word)}`);
  }
  // A table left with no word states none, and a method that states none has
  // no `hints` at all.
  if (Object.keys(hints).length === 0) delete owner.hints;
}

function validateUnit(owner: Record<string, unknown>, path: string): void {
  if (presentMember(owner, "unit") && typeof owner.unit !== "string") {
    fail(`${path}.unit`, `expected a string, got ${describe(owner.unit)}`);
  }
}

/** A file-valued site's formats: a list of format tokens. */
function validateFileFormats(owner: Record<string, unknown>, path: string): void {
  if (!presentMember(owner, "file_formats")) return;
  const formats = owner.file_formats;
  if (!Array.isArray(formats)) {
    fail(`${path}.file_formats`, `expected an array, got ${describe(formats)}`);
  }
  formats.forEach((token: unknown, i) => {
    if (typeof token !== "string") {
      fail(`${path}.file_formats[${i}]`, `expected a string, got ${describe(token)}`);
    }
  });
}

const CHOICE_WORD_KEYS = ["label", "description", "tone"] as const;

function validateChoices(owner: Record<string, unknown>, path: string): void {
  if (!presentMember(owner, "choices")) return;
  const choices = owner.choices;
  if (!Array.isArray(choices)) {
    fail(`${path}.choices`, `expected an array, got ${describe(choices)}`);
  }
  choices.forEach((option: unknown, i) => {
    const at = `${path}.choices[${i}]`;
    if (!isPlainObject(option)) fail(at, `expected an object, got ${describe(option)}`);
    requireString(option.value, `${at}.value`);
    for (const key of CHOICE_WORD_KEYS) {
      if (presentMember(option, key) && typeof option[key] !== "string") {
        fail(`${at}.${key}`, `expected a string, got ${describe(option[key])}`);
      }
    }
  });
}

/** A concept's meaning facts, wherever a concept is carried. */
function validateConceptFacts(concept: unknown, path: string): void {
  if (!isPlainObject(concept)) return;
  validateHints(concept, path, VALUE_HINT_KEYS);
  validateUnit(concept, path);
  validateFileFormats(concept, path);
  if (!presentMember(concept, "fields")) return;
  const fields = concept.fields;
  if (!isPlainObject(fields)) fail(`${path}.fields`, `expected an object, got ${describe(fields)}`);
  for (const [name, facts] of Object.entries(fields)) {
    const at = `${path}.fields.${name}`;
    if (!isPlainObject(facts)) fail(at, `expected an object, got ${describe(facts)}`);
    validateHints(facts, at, VALUE_HINT_KEYS);
    validateUnit(facts, at);
    validateFileFormats(facts, at);
    validateChoices(facts, at);
  }
}

// ─── Default readings ────────────────────────────────────────────────────────

const READING_KEYS = ["stage", "task", "focus", "stakes"] as const;

function requireStringArray(value: unknown, path: string): void {
  if (!Array.isArray(value)) fail(path, `expected an array, got ${describe(value)}`);
  value.forEach((each, index) => {
    if (typeof each !== "string")
      fail(`${path}[${index}]`, `expected a string, got ${describe(each)}`);
  });
}

function requireBoolean(value: unknown, path: string): void {
  if (typeof value !== "boolean") fail(path, `expected a boolean, got ${describe(value)}`);
}

/** One reading: a `value`, and a `source` stated or derived by a named rule. */
function validateReading(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(path, `expected a reading, got ${describe(value)}`);
  if (!("value" in value)) fail(`${path}.value`, "expected a value, got undefined");
  const source = value.source;
  if (!isPlainObject(source)) fail(`${path}.source`, `expected an object, got ${describe(source)}`);
  if (source.from === "derived") {
    if (typeof source.rule !== "string" || source.rule === "") {
      fail(`${path}.source.rule`, `expected a rule id, got ${describe(source.rule)}`);
    }
  } else if (source.from !== "stated") {
    fail(
      `${path}.source.from`,
      `expected "stated" or "derived", got ${JSON.stringify(source.from)}`,
    );
  }
}

function validateStepReadings(value: unknown, path: string): void {
  if (!isPlainObject(value)) fail(path, `expected an object, got ${describe(value)}`);
  for (const key of READING_KEYS) validateReading(value[key], `${path}.${key}`);
}

/** The path of an entry of a readings map, whose keys hold dots and slashes. */
const entryPath = (map: string, key: string) => `readings.${map}[${JSON.stringify(key)}]`;

/**
 * The fields of a method's default readings (`mthds/readings`) that the
 * readings join and the meaning model read: each site's four readings, its
 * `pipe`, `writes` and `onThread`, and its `asOneStep` when present; each
 * pipe's `sites` and its four readings or `null`; each value's `name`,
 * `makers`, `standing` and `onThread`; each input's `name` and `role`.
 */
function validateReadings(readings: unknown): void {
  if (!isPlainObject(readings)) {
    fail("readings", `expected an object when present, got ${describe(readings)}`);
  }
  if (readings.mainPipe !== null && typeof readings.mainPipe !== "string") {
    fail("readings.mainPipe", `expected a string or null, got ${describe(readings.mainPipe)}`);
  }
  for (const key of ["sites", "pipes", "values"] as const) {
    if (!isPlainObject(readings[key])) {
      fail(`readings.${key}`, `expected an object, got ${describe(readings[key])}`);
    }
  }
  const sites = readings.sites as Record<string, unknown>;
  for (const [key, site] of Object.entries(sites)) {
    const path = entryPath("sites", key);
    validateStepReadings(site, path);
    const entry = site as Record<string, unknown>;
    if (entry.pipe !== null && typeof entry.pipe !== "string") {
      fail(`${path}.pipe`, `expected a string or null, got ${describe(entry.pipe)}`);
    }
    requireStringArray(entry.writes, `${path}.writes`);
    requireBoolean(entry.onThread, `${path}.onThread`);
    if (entry.asOneStep !== undefined) validateStepReadings(entry.asOneStep, `${path}.asOneStep`);
  }
  const pipes = readings.pipes as Record<string, unknown>;
  for (const [key, pipe] of Object.entries(pipes)) {
    const path = entryPath("pipes", key);
    if (!isPlainObject(pipe)) fail(path, `expected an object, got ${describe(pipe)}`);
    requireStringArray(pipe.sites, `${path}.sites`);
    for (const reading of READING_KEYS) {
      if (pipe[reading] !== null) validateReading(pipe[reading], `${path}.${reading}`);
    }
  }
  const values = readings.values as Record<string, unknown>;
  for (const [key, value] of Object.entries(values)) {
    const path = entryPath("values", key);
    if (!isPlainObject(value)) fail(path, `expected an object, got ${describe(value)}`);
    requireNonEmptyString(value.name, `${path}.name`);
    requireStringArray(value.makers, `${path}.makers`);
    validateReading(value.standing, `${path}.standing`);
    requireBoolean(value.onThread, `${path}.onThread`);
  }
  if (!Array.isArray(readings.inputs)) {
    fail("readings.inputs", `expected an array, got ${describe(readings.inputs)}`);
  }
  readings.inputs.forEach((input: unknown, index: number) => {
    const path = `readings.inputs[${index}]`;
    if (!isPlainObject(input)) fail(path, `expected an object, got ${describe(input)}`);
    requireNonEmptyString(input.name, `${path}.name`);
    validateReading(input.role, `${path}.role`);
  });
}

/** The meaning facts in both registries: each concept, and each pipe's slots and output. */
function validateMeaningFacts(raw: Record<string, unknown>): void {
  if (isPlainObject(raw.concept_registry)) {
    for (const [ref, concept] of Object.entries(raw.concept_registry)) {
      validateConceptFacts(concept, `concept_registry.${ref}`);
    }
  }
  if (!isPlainObject(raw.pipe_registry)) return;
  for (const [ref, pipe] of Object.entries(raw.pipe_registry)) {
    if (!isPlainObject(pipe)) continue;
    const at = `pipe_registry.${ref}`;
    // A pipe's `action` is presentation only, as a node's is: one that is not a
    // non-empty string is dropped, and the step is titled by its other words.
    if (presentMember(pipe, "action") && !(typeof pipe.action === "string" && pipe.action.trim())) {
      delete pipe.action;
    }
    validateHints(pipe, at, PIPE_HINT_KEYS);
    if (isPlainObject(pipe.inputs)) {
      for (const [name, slot] of Object.entries(pipe.inputs)) {
        if (!isPlainObject(slot)) continue;
        validateHints(slot, `${at}.inputs.${name}`, VALUE_HINT_KEYS);
        validateFileFormats(slot, `${at}.inputs.${name}`);
        validateConceptFacts(slot.concept, `${at}.inputs.${name}.concept`);
      }
    }
    if (isPlainObject(pipe.output)) {
      validateFileFormats(pipe.output, `${at}.output`);
      validateConceptFacts(pipe.output.concept, `${at}.output.concept`);
    }
  }
}

/**
 * Narrow a `GraphSpecNode` to a `PipeCallNode` at an internal trust boundary,
 * throwing `GraphSpecValidationError` when the node is not a well-formed
 * pipe-call node.
 *
 * Graph-topology analysis (`buildGraph` and friends) identifies a node as a
 * pipe by its edges, not by re-checking `kind`/`pipe_code`. When the spec has
 * been through `validateGraphSpec` this always holds — but library consumers
 * may call `buildGraph` directly. This guard turns that gap into a loud,
 * greppable failure instead of a bare `TypeError` on a missing `pipe_code`.
 */
export function asPipeCallNode(node: GraphSpecNode, path = "node"): PipeCallNode {
  if (node.kind !== "controller" && node.kind !== "operator") {
    fail(
      `${path}.kind`,
      `expected a pipe-call node ("controller" or "operator"), ` +
        `got ${JSON.stringify(node.kind)}`,
    );
  }
  requireNonEmptyString(node.pipe_code, `${path}.pipe_code`);
  return node as PipeCallNode;
}

/**
 * Narrow a `GraphSpecNode` to a `CardNode` — a pipe-call node or a binding
 * node, the two families the graph draws as a card — throwing
 * `GraphSpecValidationError` when the node is neither.
 *
 * The dataflow graph draws every node that produces or consumes a stuff, which
 * a binding node does as much as an operator: it reads its root and produces
 * what it binds. Same boundary contract as `asPipeCallNode`.
 */
export function asCardNode(node: GraphSpecNode, path = "node"): CardNode {
  if (node.kind === "binding") {
    requireNonEmptyString(node.pipe_code, `${path}.pipe_code`);
    if (node.pipe_type !== BINDING_STEP_TYPE) {
      fail(
        `${path}.pipe_type`,
        `expected "${BINDING_STEP_TYPE}" on a binding node, got ${JSON.stringify(node.pipe_type)}`,
      );
    }
    return node as CardNode;
  }
  return asPipeCallNode(node, path);
}
