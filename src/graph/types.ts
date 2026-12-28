// The MTHDS Protocol's problem document, as the standard's own client generates
// it from the core error registry, and a method's default readings, as the
// same package reads them. Type imports only: nothing of `mthds` runs in this
// module.
import type { Problem } from "mthds/errors";
import type { MethodReadings as DefaultReadings } from "mthds/readings";

// ─── Pipe type taxonomy ─────────────────────────────────────────────────────
// Operators perform work; controllers orchestrate other pipes.

export type PipeOperatorType =
  | "PipeLLM"
  | "PipeExtract"
  | "PipeCompose"
  | "PipeImgGen"
  | "PipeSearch"
  | "PipeFunc"
  | "PipeStructure" // turns Text into a structured concept via an LLM
  | "PipeJudge" // asks a judging model one closed question, answered as a verdict native
  | "PipeDocGen" // lays its inputs out as a stored document file, calling no AI model
  | "PipeTranscribe" // turns one recording into its text, a Transcript or a plain Text
  | "PipeSpeechGen" // speaks a text, rendered from its inputs, as an Audio recording
  | "PipeSignature"; // contract-only stub — emitted under `--allow-signatures`

export type PipeControllerType = "PipeSequence" | "PipeParallel" | "PipeCondition" | "PipeBatch";

export type PipeType = PipeOperatorType | PipeControllerType;

// Presence map over the full `PipeType` union — typed as `Record<PipeType, true>`
// so adding a pipe class to the union without listing it here is a compile
// error. `KNOWN_PIPE_TYPES` derives its keys from this map, keeping the runtime
// check the validator performs in sync with the type.
const PIPE_TYPE_PRESENCE: Record<PipeType, true> = {
  PipeLLM: true,
  PipeExtract: true,
  PipeCompose: true,
  PipeImgGen: true,
  PipeSearch: true,
  PipeFunc: true,
  PipeStructure: true,
  PipeJudge: true,
  PipeDocGen: true,
  PipeTranscribe: true,
  PipeSpeechGen: true,
  PipeSignature: true,
  PipeSequence: true,
  PipeParallel: true,
  PipeCondition: true,
  PipeBatch: true,
};

/** Every pipe class name pipelex emits as `pipe_type`. Used by validateGraphSpec. */
export const KNOWN_PIPE_TYPES: ReadonlySet<string> = new Set(Object.keys(PIPE_TYPE_PRESENCE));

/**
 * The `pipe_type` of a binding node. A PipeSequence's binding step
 * (`{ from = "invoice.total", result = "total_amount" }`) runs no pipe, so the
 * class it carries is not a pipe class: pipelex writes `BindingStep` beside the
 * `binding` node kind, and the node's `pipe_code` is the step's `from` path.
 */
export const BINDING_STEP_TYPE = "BindingStep" as const;

export type BindingStepType = typeof BINDING_STEP_TYPE;

/** The batch controller's pipe type, for comparing a node's or a step's type against it. */
export const PIPE_BATCH_TYPE = "PipeBatch" as const satisfies PipeControllerType;
/** The condition controller's pipe type, for comparing a node's or a step's type against it. */
export const PIPE_CONDITION_TYPE = "PipeCondition" as const satisfies PipeControllerType;

/** What a GraphSpec node's `pipe_type` names: a pipe class, or the binding step that runs none. */
export type NodePipeType = PipeType | BindingStepType;

export type PipeStatus = "succeeded" | "failed" | "running" | "scheduled" | "skipped" | "canceled";

// ─── GraphSpec mode contract ────────────────────────────────────────────────

export const GRAPH_SPEC_MODE = {
  DRY: "dry",
  LIVE: "live",
  STATIC: "static",
} as const;

export type GraphSpecMode = (typeof GRAPH_SPEC_MODE)[keyof typeof GRAPH_SPEC_MODE];

export interface GraphSpecMeta {
  format: "mthds";
  /**
   * Missing mode is a legacy runtime graph. Static UI behavior must key only on
   * `mode === "static"` and never infer it from absent runtime fields.
   */
  mode?: GraphSpecMode;
  [key: string]: unknown;
}

// ─── Node type constants ────────────────────────────────────────────────────
// Used by graphBuilders and consumed by ReactFlow custom node registration.

export const NODE_TYPE_PIPE_CARD = "pipeCard" as const;
export const NODE_TYPE_STUFF = "default" as const;
export const NODE_TYPE_CONTROLLER = "controllerGroup" as const;

// The simple style's node types: a step, a method input or final output, a
// decision, and a "for each" frame (see `SimpleNodePayload`), plus the
// junction where the arrows of one value meet and the stage band drawn under
// the steps of one stage, which carry no payload of their own.
export const NODE_TYPE_SIMPLE_STEP = "simpleStep" as const;
export const NODE_TYPE_SIMPLE_TERMINAL = "simpleTerminal" as const;
export const NODE_TYPE_SIMPLE_DECISION = "simpleDecision" as const;
export const NODE_TYPE_SIMPLE_FRAME = "simpleFrame" as const;
/** Where the arrows of a value combined from several branches, or read by several steps, meet. */
export const NODE_TYPE_SIMPLE_JUNCTION = "simpleJunction" as const;
/** A stage band, drawn under the steps of one stage. */
export const NODE_TYPE_SIMPLE_BAND = "simpleBand" as const;

/**
 * The edge type that draws an edge along the route the layout computed for it
 * (`GraphEdge.route`), around the nodes in its way, rather than as a free curve
 * between its two ends. Used by the styles that lay out with `routeEdges`.
 */
export const EDGE_TYPE_ROUTED = "routed" as const;
/**
 * The simple style's arrow: drawn along its layout route as `EDGE_TYPE_ROUTED`
 * is, with each sideways jog of the route turned into an S-curve, and a pulse
 * along it when `GraphEdge.flowPulse` is set.
 */
export const EDGE_TYPE_SIMPLE_FLOW = "simpleFlow" as const;

// ─── Stuff node ID helpers ──────────────────────────────────────────────────
// Stuff (data) nodes use a "stuff_<digest>" convention throughout the graph.

export const STUFF_ID_PREFIX = "stuff_";

export function stuffNodeId(digest: string): string {
  return STUFF_ID_PREFIX + digest;
}

export function isStuffNodeId(id: string): boolean {
  return id.startsWith(STUFF_ID_PREFIX);
}

export function stuffDigestFromId(id: string): string {
  return id.slice(STUFF_ID_PREFIX.length);
}

// ─── Stuff multiplicity ─────────────────────────────────────────────────────
// How many values a stuff holds, in the encoding the pipe registry already uses
// for `StuffSpecInfo.multiplicity`: `true` for a variable-length list (`Code[]`),
// an integer for a fixed count (`Code[N]`), `null`/`false`/absent for a single
// value. A count of exactly one is single throughout the MTHDS standard —
// `Code[1]` is a way of writing `Code`, never a one-item list — so it reads as
// single here too.

export type StuffMultiplicity = number | boolean | null;

/** Whether a multiplicity declares a list: variable-length, or a fixed count of at least two. */
export function isPluralMultiplicity(multiplicity: StuffMultiplicity | undefined): boolean {
  return multiplicity === true || (Number.isInteger(multiplicity) && (multiplicity as number) > 1);
}

/** The authored marker for a multiplicity — `"[]"`, `"[N]"`, or `""` for a single value. */
export function multiplicitySuffix(multiplicity: StuffMultiplicity | undefined): string {
  if (!isPluralMultiplicity(multiplicity)) return "";
  return multiplicity === true ? "[]" : `[${multiplicity as number}]`;
}

// ─── GraphSpec types (from pipelex-agent --view output) ─────────────────────

export interface GraphSpecNodeIoItem {
  name: string;
  digest?: string;
  /** The bare concept code or ref, never carrying a multiplicity marker — that is `multiplicity`. */
  concept?: string;
  /**
   * How many values the stuff holds (see `StuffMultiplicity`). Emitted only on a
   * plural stuff; absent means single. The static builder writes it, and a
   * runtime graph carries it once its producer emits it, so a renderer must read
   * absence as single rather than as unknown.
   */
  multiplicity?: StuffMultiplicity;
  content_type?: string;
  preview?: string;
  size?: number;
  /**
   * The stuff's value, on a graph recorded before values moved to `GraphSpec.stuff_data`.
   * A graph that records each value once in that table carries none here; read a value
   * with `stuffValueOf`, which looks in the table first and falls back to this field.
   */
  data?: unknown;
  data_text?: string;
  data_html?: string;
  extra?: Record<string, unknown>;
}

export interface GraphSpecNodeIo {
  inputs: GraphSpecNodeIoItem[];
  outputs: GraphSpecNodeIoItem[];
}

export type NodeKind =
  | "pipe_call"
  | "controller"
  | "operator"
  | "input"
  | "output"
  | "artifact"
  | "error"
  // A PipeSequence binding step: it runs no pipe, and produces the stuff it binds from a path in working memory.
  | "binding";

export interface GraphSpecNodeTiming {
  started_at: string;
  ended_at: string;
  duration: number;
}

/**
 * Inference usage attributed to one graph node — the mirror of pipelex's
 * `NodeUsageSpec`. Read the invariants before rendering any of these numbers;
 * getting them wrong means showing a wrong dollar figure, which is worse than
 * showing none.
 *
 *   1. `node.usage === undefined` is ALL-OR-NOTHING across a spec: it means the
 *      run reported no usage at all (collection off, or zero inference calls).
 *      As soon as one call was reported, EVERY node carries a usage object —
 *      zeroed for controllers, PipeFunc, PipeCompose, skipped and lifted pipes.
 *      So it never means "this particular node was not measured".
 *   2. `cost === null` ⟺ `rated_inference_calls === 0`. "Made no call" and "made
 *      only unrated calls" both land here; `inference_calls` tells them apart.
 *      Never render `null` as `$0.00` — a dry run is entirely unrated.
 *   3. `inference_calls > rated_inference_calls > 0` means `cost` is a LOWER
 *      BOUND, not a total. It must be marked (a leading "≥").
 *   4. `total_tokens` is input_joined + output. Do NOT sum
 *      `nb_tokens_by_category`: `input_cached` is a subset of `input`, not
 *      additive, so summing double-counts.
 *
 * The `subtree_*` half covers the node plus every descendant, rolled up by
 * pipelex so no consumer re-derives it. Controllers have only a subtree.
 */
/**
 * What one inference model actually did for a node — the graph's only record of
 * the model that RAN.
 *
 * Everything else in a GraphSpec that names a model records what was *asked for*:
 * `execution_data.resolved_model` is the handle the pipe resolved to (often still
 * an alias like `@default-premium`, since aliases resolve at inference time), and
 * the blueprint holds the authored choice (`$writing-factual`). Only this survives
 * alias resolution, deck defaults, and any fallback or retry.
 *
 * `cost` follows the same rule as the node's: `null` iff no call to this model was
 * priced.
 */
export interface GraphSpecModelUsage {
  inference_model_name: string;
  inference_model_id: string;
  /**
   * Kind of inference: `"llm"`, `"judgment"`, `"img_gen"`, `"extract"`, `"search"`.
   * Open set. pipelex counts a model per model type and name, so one name can appear
   * twice in a `by_model` list, once per type it ran as.
   *
   * The discriminator to check before displaying token counts: `"llm"` and
   * `"judgment"` report the tokens they were billed for, while the rest are billed
   * PER REQUEST, and pipelex encodes that price by putting `1_000_000` in each token
   * category (rates are per-million), so those "tokens" are a scaled request counter
   * rather than a measurement. `hasRealTokenCounts` in `usageFormat.ts` holds the list.
   */
  model_type: string;
  inference_calls: number;
  rated_inference_calls: number;
  cost: number | null;
}

export interface GraphSpecNodeUsage {
  inference_calls: number;
  rated_inference_calls: number;
  nb_tokens_by_category: Record<string, number>;
  total_tokens: number;
  cost: number | null;
  /** Components of `cost`; `input` is the joined input cost (non-cached + cached). */
  cost_input: number | null;
  cost_output: number | null;
  /**
   * The models that actually ran, most-used first. A list because one node
   * routinely uses more than one — a PipeLLM's text pass and its object pass
   * resolve separately — so `by_model[0]` is the dominant model, not "the" model.
   */
  by_model: GraphSpecModelUsage[];
  subtree_inference_calls: number;
  subtree_rated_inference_calls: number;
  subtree_nb_tokens_by_category: Record<string, number>;
  subtree_total_tokens: number;
  subtree_cost: number | null;
  subtree_cost_input: number | null;
  subtree_cost_output: number | null;
  /** Every model this node's whole branch used. */
  subtree_by_model: GraphSpecModelUsage[];
}

/**
 * Run-level usage for a whole spec — the mirror of pipelex's `GraphUsageSpec`.
 *
 * `total` covers every call the run reported, attributed or not. `unattributed`
 * is the part that named no live node; on a healthy run it is zeroed, and a
 * non-zero one is worth surfacing rather than hiding. Neither has a subtree
 * distinct from itself, so their `subtree_*` fields repeat their own.
 */
export interface GraphSpecUsage {
  total: GraphSpecNodeUsage;
  unattributed: GraphSpecNodeUsage;
}

export interface GraphSpecNode {
  id: string;
  kind: NodeKind;
  /**
   * The invocation path naming the pipe run this node is, in a run's graph
   * (`claim_triage.triage_claim/step_3/item_2`), the same in every run of the
   * method; `null` or absent for a node that runs no pipe, such as a binding
   * step, and on a graph recorded before runs named it. The default readings
   * are joined to the node through it (`readingsJoin`). A static graph's node
   * ids are the standard's site paths and it carries none.
   */
  path?: string | null;
  pipe_code?: string;
  pipe_type: NodePipeType;
  description?: string;
  /**
   * The pipe's `activity`: the present-tense words a person watching the run
   * reads for this step ("Reading the NDA"), shown in place of its description
   * (MTHDS, "What a Run Shows"). Absent when the pipe states none;
   * `validateGraphSpec` drops a `null` one.
   */
  activity?: string;
  /**
   * The pipe's `action`: its task in the imperative, for a person reading the
   * method ("Read the NDA"), which a drawing of the method titles the step with
   * (MTHDS, "What a Step Does"). Absent when the pipe states none;
   * `validateGraphSpec` drops a `null` one.
   */
  action?: string;
  domain_code?: string;
  status: PipeStatus;
  timing?: GraphSpecNodeTiming;
  io: GraphSpecNodeIo;
  /**
   * Why a failed node failed: the MTHDS Protocol's problem document, the one
   * error shape every conforming runtime emits. The viewer reads its core
   * members only — `title`, `detail`, `code`, `next_step` and `location` — so
   * a problem from any runtime renders, and the members a runtime adds of its
   * own are kept as received and never read. `validateGraphSpec` refuses a
   * present one that lacks a required core member, and drops a `null` one.
   */
  error?: Problem;
  tags?: Record<string, string>;
  metrics?: Record<string, number>;
  usage?: GraphSpecNodeUsage;
  execution_data?: Record<string, unknown>;
}

/**
 * A pipe-call node: a controller or an operator. Narrowed from `GraphSpecNode`
 * for code paths that only ever render pipe-call nodes, where `pipe_code` is
 * guaranteed (validateGraphSpec enforces this).
 */
export type PipeCallNode = GraphSpecNode & {
  kind: "controller" | "operator";
  pipe_code: string;
  pipe_type: PipeType;
};

/**
 * A binding node: a PipeSequence's binding step, which runs no pipe. Its
 * `pipe_code` is the step's `from` path (`invoice.total`), its one input the
 * root the path starts from, and its one output the stuff it binds, under the
 * step's `result`. A binding that bound nothing, because the path held nothing,
 * has no output; one whose root was absent has no input; a failed one may have
 * neither. The graph draws it all the same. It is never a controller: nothing
 * is contained in it.
 */
export type BindingNode = GraphSpecNode & {
  kind: "binding";
  pipe_code: string;
  pipe_type: BindingStepType;
};

/** A node the graph draws as a card: a pipe-call node or a binding node. */
export type CardNode = PipeCallNode | BindingNode;

/** Whether a node is a binding step's node. */
export function isBindingNode(node: Pick<GraphSpecNode, "kind">): boolean {
  return node.kind === "binding";
}

/**
 * The pipe a problem says failed: the code its `location` names, when it names
 * one. A problem that locates no pipe leaves the failure unplaced, and nothing
 * guesses where it happened.
 */
export function problemFailingPipe(problem: Problem): string | undefined {
  const pipe = problem.location?.pipe;
  return typeof pipe === "string" && pipe.length > 0 ? pipe : undefined;
}

/**
 * Whether a node is a pipe at fault: it failed, its own problem's `location`
 * names its own pipe, and no step it holds in `spec` failed of the same code.
 * The run itself may have failed for it, or gone on without it, when a pipe
 * above tolerates its failure.
 *
 * A controller fails when a pipe beneath it does. A runtime may locate the
 * problem it gives the controller at the pipe beneath, or at the controller
 * itself, as pipelex does, and both carry the code of the one failure, so the
 * steps the controller holds are what tells it from the pipe at fault. A step
 * that failed of another code is a failure the controller went on without, and
 * says nothing of its own. Nothing else of the two problems is compared, since
 * pipelex writes each node's own pipe into the parameters and the sentence: a
 * controller that goes on without a step and then fails itself of that step's
 * very code is therefore left unmarked. The test is per node, so of a batch's
 * runs of one pipe, only the run that failed is marked. Without a `spec`, the
 * node is read as holding no step.
 *
 * A binding node is never the failing pipe, because a binding step is no pipe:
 * its problem locates the sequence holding it. Its `pipe_code` is its `from`
 * path, which can spell that sequence's code, so the test refuses it by its
 * kind rather than trusting the names to differ.
 */
export function isFailingPipeNode(
  node: Pick<GraphSpecNode, "id" | "kind" | "status" | "pipe_code" | "error">,
  spec: Pick<GraphSpec, "nodes" | "edges"> | undefined,
): boolean {
  if (isBindingNode(node) || node.status !== "failed" || !node.error) return false;
  const pipe = problemFailingPipe(node.error);
  if (pipe === undefined || pipe !== node.pipe_code) return false;
  return !spec || !holdsFailureOf(spec, node.id, node.error.code);
}

/** Whether a pipe held by this controller failed of this code. A binding that did is the controller's own failure. */
function holdsFailureOf(
  spec: Pick<GraphSpec, "nodes" | "edges">,
  controllerId: string,
  code: string,
): boolean {
  const heldIds = new Set<string>();
  for (const edge of spec.edges) {
    if (edge.kind === "contains" && edge.source === controllerId) heldIds.add(edge.target);
  }
  return spec.nodes.some(
    (held) =>
      heldIds.has(held.id) &&
      !isBindingNode(held) &&
      held.status === "failed" &&
      held.error?.code === code,
  );
}

export type GraphSpecEdgeKind =
  | "contains"
  | "data"
  | "control"
  | "selected_outcome"
  | "batch_item"
  | "batch_aggregate"
  | "parallel_combine";

export interface GraphSpecEdge {
  id: string;
  source: string;
  target: string;
  kind: GraphSpecEdgeKind;
  label?: string;
  source_stuff_digest?: string;
  target_stuff_digest?: string;
  meta?: Record<string, unknown>;
}

// ─── Concept and Pipe registry types ───────────────────────────────────────
// Serialized from Python Concept and PipeAbstract instances via model_dump().
//
// Every field pipelex writes as `T | null` is declared `field?: T | null` here,
// optional as well as nullable. Unlike `usage`, the registries cross the boundary
// unvalidated, and a host that drops `null` values from the JSON it relays (ChatGPT
// does, on the way to an MCP App view) delivers such a field with the key absent.
// The optional marker is what makes the compiler refuse a strict `!== null` test
// followed by a dereference.

/**
 * A concept as the registry serializes it. A field that can be `null` is also
 * declared optional, because a host that drops `null` values delivers it absent:
 * test it with `!= null`, optional chaining or truthiness.
 */
export interface ConceptInfo {
  code: string;
  domain_code: string;
  description: string;
  structure_class_name: string;
  refines?: string | null;
  json_schema?: Record<string, unknown>;
  // ── Meaning facts (contract fields). Each is absent when the method states
  // nothing for it, never null or empty, so a method that states none keeps
  // the GraphSpec it had before they existed. Both producers emit them: the
  // runtime and the static builder (`docs/static-graph.md`, "Meaning facts").
  /** The concept's own hints table, exactly as the method writes it (`{ intent = "scan" }`), unknown keys and words kept. */
  hints?: ValueHints;
  /** The concept's unit as the engine resolves it: declared, or inherited through `refines`. */
  unit?: string;
  /**
   * The formats a file of this concept may be (`["pdf", "docx"]`), as the
   * engine resolves them: declared, or inherited whole through `refines`, the
   * nearer list winning. Only a file-valued concept states them.
   */
  file_formats?: string[];
  /**
   * The facts its structure fields state, keyed by field name in declaration
   * order, holding an entry only for a field that states at least one. A
   * field's bounds stay in `json_schema`.
   */
  fields?: Record<string, ConceptFieldFacts>;
}

/**
 * A hints table as the method writes it: a flat map of words, carried verbatim.
 * The defined keys are `role` (on an input slot), `intent` and `part` (on a
 * structure field); a word outside the vocabulary of its key, or a key the
 * standard does not define, rides through untouched, and a reader that does
 * not know it ignores it.
 */
export type ValueHints = Record<string, string>;

/**
 * A pipe's hints table as the method writes it: a flat map of words, carried
 * verbatim. The defined keys are `stage`, `task`, `focus` and `stakes` (MTHDS
 * 11.2.0); a word outside its key's vocabulary, or a key the standard does not
 * define, rides through untouched.
 */
export type PipeHints = Record<string, string>;

/** What one structure field of a concept states (`ConceptInfo.fields`); each member absent when the field states nothing for it. */
export interface ConceptFieldFacts {
  /** The field's hints table as written (`{ part = "evidence" }`). */
  hints?: ValueHints;
  /** The field's unit as resolved for that field: its own, which replaces its concept's. */
  unit?: string;
  /** A file field's formats as resolved for that field: its own, else those of the concept it holds. */
  file_formats?: string[];
  /** Every option of a field that declares choices, in declaration order, with the words the method gives each. */
  choices?: ChoiceOptionWords[];
}

/** One option of a choice field, with the words the method gives people; each word absent when the method gives none. */
export interface ChoiceOptionWords {
  value: string;
  label?: string;
  description?: string;
  /** How the option reads (`OUTCOME_TONE`), as written: a word outside the vocabulary rides through and reads as no tone. */
  tone?: string;
}

/**
 * Presence of a value in a declared slot, mirroring the runtime's
 * `AuthoredPresence`: `plain` (always present), `optional` (the `?` suffix — the
 * slot may legitimately hold no value), `tolerant` (the `??` suffix, on an
 * output — it may hold none, and holds none when the pipe fails with a failure
 * the method accepts), `force` (the `!` suffix, on an input — a use-site
 * assertion that the value must be present). The runtime defaults the field to
 * `plain`, so an absent `presence` reads as plain.
 */
export type PresenceMarker = "plain" | "optional" | "tolerant" | "force";

export interface StuffSpecInfo {
  concept: ConceptInfo;
  multiplicity?: StuffMultiplicity;
  presence?: PresenceMarker;
  /**
   * `true` on a slot written `Code?[]`: a list whose items may be missing, each
   * keeping its place. The runtime writes it only when it is true.
   */
  optional_items?: boolean;
  /**
   * Contract field: an input slot's hints table as the method writes it
   * (`{ role = "subject", intent = "scan" }`); absent when the slot has none.
   */
  hints?: ValueHints;
  /**
   * Contract field: a file-valued site's effective formats, the accept-list a
   * file there is checked against: an input slot's own `file_formats`, else its
   * concept's; an output's, its concept's. Absent when the site has none.
   */
  file_formats?: string[];
}

// ─── Template blueprint (shared by LLM prompts, Search, Compose, ImgGen) ───

export interface TemplateBlueprint {
  template: string;
  templating_style?: string | null;
  category: string;
  extra_context?: Record<string, unknown> | null;
}

// ─── Sub-pipe (used by Sequence, Parallel, Batch) ──────────────────────

export interface SubPipeSpec {
  pipe_code: string;
  /**
   * The entry's 0-based position in the list the method's author wrote, set by
   * the static builder only where it differs from the entry's position here,
   * because an invalid entry before it was skipped. A site path, and so a
   * static graph's node id, numbers steps and branches by the authored
   * position (`contractStepNumbers`).
   */
  authored_index?: number;
  output_name?: string | null;
  output_multiplicity?: string | number | boolean | null;
  batch_params?: { input_list_stuff_name: string; input_item_stuff_name: string } | null;
}

/**
 * A PipeSequence binding step, as the runtime holds it and the registry
 * serializes it: the value at `from_path` stored under `output_name`. A step
 * whose `batch_over` is a dotted path is held as such a binding, under a
 * private `_bound_…` name and with `is_dotted_batch_over` set, followed by the
 * same pipe step batching over that name.
 */
export interface BindingStepSpec {
  from_path: string;
  /** The entry's authored position, as on `SubPipeSpec.authored_index`. */
  authored_index?: number;
  output_name: string;
  is_dotted_batch_over?: boolean;
}

/** One step of a PipeSequence: a pipe step, or a binding step. */
export type SequenceStepSpec = SubPipeSpec | BindingStepSpec;

/** Whether a sequence step is a binding step, which carries a `from_path` and runs no pipe. */
export function isBindingStepSpec(step: SequenceStepSpec): step is BindingStepSpec {
  return "from_path" in step;
}

// ─── The words a method gives people for a code ───────────────────────────

/**
 * How an outcome or a choice option reads to a person (MTHDS, "Choice
 * Options"): never a colour. Each renderer maps a tone to its own style role,
 * here the `--positive`, `--caution`, `--negative` and `--neutral` tokens.
 */
export const OUTCOME_TONE = {
  POSITIVE: "positive",
  CAUTION: "caution",
  NEGATIVE: "negative",
  NEUTRAL: "neutral",
} as const;

export type OutcomeTone = (typeof OUTCOME_TONE)[keyof typeof OUTCOME_TONE];

const OUTCOME_TONES: ReadonlySet<string> = new Set<string>(Object.values(OUTCOME_TONE));

/** Whether a value is one of the four tones; anything else, a newer runtime's word included, reads as no tone. */
export function isOutcomeTone(value: unknown): value is OutcomeTone {
  return typeof value === "string" && OUTCOME_TONES.has(value);
}

/**
 * The words an outcome table carries beside its pipe, as the runtime
 * serializes them: its name for people, what taking it means, and how it
 * reads. Each is presentation only and may be absent or null. `tone` is kept a
 * string because the registry crosses the boundary unvalidated: narrow it with
 * `isOutcomeTone`.
 */
export interface OutcomeWords {
  label?: string | null;
  description?: string | null;
  tone?: string | null;
}

// ─── PipeAbstract base (common to all pipe types) ──────────────────────

export interface PipeBlueprintBase {
  type: PipeType;
  pipe_category: "PipeOperator" | "PipeController";
  code: string;
  domain_code: string;
  description: string;
  /** The pipe's `activity`, the words a run view shows for it in place of its description; absent or null when it has none. */
  activity?: string | null;
  /** The pipe's `action`, its task in the imperative, which a drawing of the method titles it with; absent or null when it has none. */
  action?: string | null;
  /**
   * The pipe's own hints table as the method writes it (`{ task = "decision",
   * stakes = "high" }`): its `stage`, `task`, `focus` and `stakes`, unknown keys
   * and words kept. Absent when the pipe states none.
   */
  hints?: PipeHints;
  inputs: Record<string, StuffSpecInfo>;
  output: StuffSpecInfo;
}

// ─── Operator blueprints ───────────────────────────────────────────────

export interface PipeLLMBlueprint extends PipeBlueprintBase {
  type: "PipeLLM";
  llm_prompt_spec: {
    system_prompt_blueprint?: TemplateBlueprint | null;
    prompt_blueprint?: TemplateBlueprint | null;
    user_image_references?: unknown[] | null;
    user_document_references?: unknown[] | null;
    system_image_references?: unknown[] | null;
    system_document_references?: unknown[] | null;
  };
  llm_choices?: { for_text?: string | null; for_object?: string | null } | null;
  structuring_method?: string | null;
  output_multiplicity?: string | number | null;
}

export interface PipeImgGenBlueprint extends PipeBlueprintBase {
  type: "PipeImgGen";
  img_gen_prompt_blueprint: {
    prompt_blueprint?: TemplateBlueprint | null;
    negative_prompt_blueprint?: TemplateBlueprint | null;
    image_references?: unknown[] | null;
  };
  img_gen_choice?: string | null;
  aspect_ratio?: string | null;
  is_raw?: boolean | null;
  seed?: number | string | null;
  background?: string | null;
  output_format?: string | null;
  output_multiplicity: number;
}

/**
 * A single field in a PipeCompose construct blueprint. Mirrors the
 * `ConstructFieldBlueprint` Pydantic model in pipelex. Exactly one of
 * `fixed_value` / `from_path` / `template` / `nested` is populated, matching
 * the `method` discriminator.
 *
 * - `fixed`    → `fixed_value` holds a literal (string, number, bool, list)
 * - `from_var` → `from_path` holds a dotted path into working memory,
 *                optionally with a `list_to_dict_keyed_by` modifier
 * - `template` → `template` holds a Jinja2 template string (per-field)
 * - `nested`   → `nested` holds a recursive construct blueprint for building
 *                nested structured content
 */
export interface PipeComposeConstructField {
  method: "from_var" | "fixed" | "template" | "nested";
  fixed_value?: unknown;
  from_path?: string | null;
  template?: string | null;
  nested?: PipeComposeConstructBlueprint | null;
  list_to_dict_keyed_by?: string | null;
}

/**
 * A PipeCompose construct blueprint, parsed from `[pipe.X.construct]` in MTHDS.
 * Mirrors the `ConstructBlueprint` Pydantic model in pipelex.
 */
export interface PipeComposeConstructBlueprint {
  fields: Record<string, PipeComposeConstructField>;
}

/**
 * Per-field record of how each field was built at runtime, emitted by
 * `PipeCompose._run_construct_mode` in pipelex via `execution_data.fields`.
 *
 * - `method`   → which composition method was used (mirrors `ConstructFieldMethod`)
 * - `rendered` → present only for `template` fields, holds the Jinja2 output
 *
 * Nested fields record only their method; their sub-fields are not surfaced.
 */
export interface FieldResolution {
  method: "from_var" | "fixed" | "template" | "nested";
  rendered?: string;
}

export interface PipeComposeBlueprint extends PipeBlueprintBase {
  type: "PipeCompose";
  /** Legacy monolithic template. Null when construct_blueprint is used instead. */
  template?: string | null;
  templating_style?: string | null;
  category: string;
  extra_context?: Record<string, unknown> | null;
  /** Field-level construct form (e.g. `[pipe.X.construct]` in MTHDS). */
  construct_blueprint?: PipeComposeConstructBlueprint | null;
}

export interface PipeExtractBlueprint extends PipeBlueprintBase {
  type: "PipeExtract";
  extract_choice?: string | null;
  should_caption_images: boolean;
  max_page_images?: number | null;
  should_include_page_views: boolean;
  page_views_dpi?: number | null;
  render_js?: boolean | null;
  include_raw_html?: boolean | null;
  image_stuff_name?: string | null;
  document_stuff_name?: string | null;
}

export interface PipeSearchBlueprint extends PipeBlueprintBase {
  type: "PipeSearch";
  search_choice?: string | null;
  prompt_blueprint: TemplateBlueprint;
  include_images_override?: boolean | null;
  max_results_override?: number | null;
  from_date?: string | null;
  to_date?: string | null;
  include_domains?: string[] | null;
  exclude_domains?: string[] | null;
  is_structured_output: boolean;
}

export interface PipeFuncBlueprint extends PipeBlueprintBase {
  type: "PipeFunc";
}

/**
 * A PipeStructure: an LLM-backed operator that turns a single Text-compatible
 * input into a structured concept. Serialized from the runtime `PipeStructure`,
 * so the registry entry carries the runtime fields below alongside the base.
 */
export interface PipeStructureBlueprint extends PipeBlueprintBase {
  type: "PipeStructure";
  /**
   * LLM used to structure the text. A string model handle, an inline LLM
   * setting object, or null (→ resolved from the model deck's `for_object`
   * default at run time).
   */
  llm_choice?: string | Record<string, unknown> | null;
  /** The single Text-compatible input variable the structuring reads. */
  text_input_name: string;
  /** `true` → let the LLM decide the count, a number → fixed count, null → single object. */
  output_multiplicity?: boolean | number | null;
}

/**
 * The question a PipeJudge asks, as the runtime serializes it. Its `kind`
 * decides the verdict native the judge answers with: `yes_no` → `YesNo`,
 * `choice` → `Choice`, `rating` → `Rating`. `instructions` is the authored
 * question, still a template.
 */
export interface JudgmentQuestionSpec {
  kind: "yes_no" | "choice" | "rating";
  instructions: string;
  yes_criterion?: string | null;
  no_criterion?: string | null;
  options?: Record<string, string | null> | null;
  levels?: string[] | null;
}

/**
 * A PipeJudge: asks a judging model one closed question about its inputs and
 * stores the verdict native it answers with. Serialized from the runtime
 * `PipeJudge`.
 */
export interface PipeJudgeBlueprint extends PipeBlueprintBase {
  type: "PipeJudge";
  /** The judging model, a handle or an inline setting, or null for the deck's default. */
  judgment_choice?: string | Record<string, unknown> | null;
  judgment_question: JudgmentQuestionSpec;
  /** The probability a yes/no verdict must reach to read as yes, when the pipe declares one. */
  threshold?: number | null;
}

/**
 * A PipeDocGen: lays its inputs out as a stored document file, in the declared
 * format, and calls no AI model. Serialized from the runtime `PipeDocGen`.
 */
export interface PipeDocGenBlueprint extends PipeBlueprintBase {
  type: "PipeDocGen";
  /**
   * `pdf`, `xlsx`, `docx` or `pptx`. Kept a string: the viewer displays the token
   * and never branches on it, so one from a newer runtime shows as it is.
   */
  doc_gen_format: string;
  /** The engine the step names, or null for the deck's default. */
  doc_gen_choice?: string | Record<string, unknown> | null;
  /** The HTML template of a pdf step, inline or read from its template file. */
  template?: string | null;
  /** The template file as the method names it. */
  template_file?: string | null;
  /** The input whose file the step fills as its template, a workbook the run is given. */
  template_input?: string | null;
  /**
   * A template role, such as `letterhead`: the step prints on the office template
   * the host running the method binds to that role, when it fits, and on its
   * `template_file` or its auto-layout otherwise.
   */
  template_role?: string | null;
  /** How the step fills its workbook's Tables: `replace`, `append` or `update`. */
  table_fill?: string | null;
  /** The file name the document is stored under, a template. */
  filename?: string | null;
}

/**
 * A PipeTranscribe: turns its one `Audio` input into its text with a
 * transcription model, as a `Transcript` (segments, speakers when asked) or a
 * plain `Text`. Serialized from the runtime `PipeTranscribe`.
 */
export interface PipeTranscribeBlueprint extends PipeBlueprintBase {
  type: "PipeTranscribe";
  /** The transcription model, a handle or an inline setting, or null for the deck's default. */
  transcription_choice?: string | Record<string, unknown> | null;
  /** The language spoken, as a BCP 47 tag, or null to let the model detect it. */
  language?: string | null;
  /** Words the recording is expected to hold, written in the method, or null. */
  vocabulary?: string[] | null;
  /** Whether the step requires the model to tell speakers apart. */
  speakers: boolean;
}

/**
 * A PipeSpeechGen: speaks a text, a template over its inputs, as an `Audio`
 * recording with a speech generation model. Serialized from the runtime
 * `PipeSpeechGen`.
 */
export interface PipeSpeechGenBlueprint extends PipeBlueprintBase {
  type: "PipeSpeechGen";
  /** The text spoken, a template over the step's inputs. */
  text: string;
  /** The speech generation model, a handle or an inline setting, or null for the deck's default. */
  speech_gen_choice?: string | Record<string, unknown> | null;
  /** The voice, overriding the model reference's, or null. */
  voice?: string | null;
  /** The speaking speed, overriding the model reference's, or null. */
  speed?: number | null;
  /**
   * The audio file format asked for (`mp3`, `wav`, `ogg_opus`), or null. Kept a
   * string: the viewer displays the token and never branches on it.
   */
  output_format?: string | null;
}

/**
 * A contract-only pipe: declares inputs + output but has no implementation.
 * Emitted under `--allow-signatures` so an in-progress bundle still validates
 * (dry-run mocks the declared output) before every referenced pipe is built.
 */
export interface PipeSignatureBlueprint extends Omit<PipeBlueprintBase, "pipe_category"> {
  type: "PipeSignature";
  /**
   * Signatures sit outside the executable taxonomy, so pipelex serializes
   * `pipe_category: null` (present, not omitted) — unlike operator/controller
   * blueprints which carry "PipeOperator" / "PipeController". Optional all the
   * same, since a host that drops `null` values delivers it absent.
   */
  pipe_category?: null;
  /** Intended downstream pipe type once implemented — an optional hint. */
  signature_for?: PipeType | null;
}

// ─── Controller blueprints ─────────────────────────────────────────────

export interface PipeSequenceBlueprint extends PipeBlueprintBase {
  type: "PipeSequence";
  /** Pipe steps and binding steps, in order — a dotted `batch_over` held as a binding then a batch. */
  sequential_sub_pipes: SequenceStepSpec[];
}

export interface PipeParallelBlueprint extends PipeBlueprintBase {
  type: "PipeParallel";
  parallel_sub_pipes: SubPipeSpec[];
  add_each_output: boolean;
  /**
   * Removed from the language in pipelex 0.41 (a parallel always combines now),
   * so 0.41 registry dumps omit the key entirely. Optional rather than deleted
   * because the static builder still honors it as a legacy authoring key when
   * naming the combined stuff, which L-260929-1e09e0 removes.
   */
  combined_output?: string | null;
}

/** The field a condition's expression is written in, in the method (`expression` or `expression_template`). */
export type ConditionExpressionField = "expression" | "expression_template";

export interface PipeConditionBlueprint extends PipeBlueprintBase {
  type: "PipeCondition";
  /**
   * The expression the condition routes on. A run's registry holds it as the
   * Jinja2 template the run renders, an `expression` wrapped in `{{ … }}`
   * (`{{ assessment.decision }}`); the static builder holds it as written.
   */
  expression: string;
  /**
   * The field the method writes the expression in: `expression`, a bare path
   * or test, or `expression_template`, a template whose text outside `{{ … }}`
   * is literal. Absent from a host's older spec.
   */
  expression_field?: ConditionExpressionField | null;
  /** Expression result → pipe reference (or `fail` / `continue`), whichever form each outcome was written in. */
  outcome_map: Record<string, string>;
  /**
   * The keys of `outcome_map` in the order the method writes them, set by the
   * static builder only where a JavaScript object lists them otherwise, a key
   * that reads as an array index (`"9"`) always coming first. The standard
   * names an outcome group's site by its first key in this order.
   */
  outcome_order?: string[];
  default_outcome: string;
  /**
   * The words an outcome table gives people, keyed like `outcome_map` (MTHDS,
   * "Outcome Labels"): only an outcome written as a table has an entry. Read
   * them with `outcomeWordsOf`.
   */
  outcome_words?: Record<string, OutcomeWords> | null;
  /** The words of `default_outcome`, when it is written as a table. */
  default_outcome_words?: OutcomeWords | null;
  add_alias_from_expression_to?: string | null;
}

/** The keys of a condition's outcomes in the order the method declares them, its default outcome left out. */
export function declaredOutcomeKeys(condition: PipeConditionBlueprint): string[] {
  return condition.outcome_order ?? Object.keys(condition.outcome_map);
}

export interface PipeBatchBlueprint extends PipeBlueprintBase {
  type: "PipeBatch";
  branch_pipe_code: string;
  batch_params: { input_list_stuff_name: string; input_item_stuff_name: string };
}

/**
 * A pipe as the registry serializes it, discriminated on `type`. A field that can
 * be `null` is also declared optional, because a host that drops `null` values
 * delivers it absent: test it with `!= null`, optional chaining or truthiness.
 */
export type PipeBlueprintUnion =
  | PipeLLMBlueprint
  | PipeImgGenBlueprint
  | PipeComposeBlueprint
  | PipeExtractBlueprint
  | PipeSearchBlueprint
  | PipeFuncBlueprint
  | PipeStructureBlueprint
  | PipeJudgeBlueprint
  | PipeDocGenBlueprint
  | PipeTranscribeBlueprint
  | PipeSpeechGenBlueprint
  | PipeSignatureBlueprint
  | PipeSequenceBlueprint
  | PipeParallelBlueprint
  | PipeConditionBlueprint
  | PipeBatchBlueprint;

// ─── GraphSpec top-level ───────────────────────────────────────────────────

export interface GraphSpec {
  graph_id?: string;
  created_at?: string;
  pipeline_ref?: { domain?: string; main_pipe?: string; entrypoint?: string };
  nodes: GraphSpecNode[];
  edges: GraphSpecEdge[];
  usage?: GraphSpecUsage;
  meta?: GraphSpecMeta;
  pipe_registry?: Record<string, PipeBlueprintUnion>;
  concept_registry?: Record<string, ConceptInfo>;
  /**
   * Each distinct value the run recorded, once, keyed by the digest of the stuff holding it.
   * A node's io item refers to its value through its `digest` and carries no `data` of its own.
   * Absent on a static graph and on a graph recorded before the table existed, whose items
   * carry their values themselves; `stuffValueOf` reads both.
   */
  stuff_data?: Record<string, unknown>;
  /**
   * The method's default readings (MTHDS, "Default Readings"): each step's
   * stage, task, focus and stakes, each input's role, each value's standing and
   * the subject's thread, as the `mthds` package reads them off the method's
   * `.mthds` texts. A static graph built from the texts carries them; any other
   * spec carries them once a host reads them onto it with `withDefaultReadings`.
   * Absent, the simple style and the run timeline present no reading.
   */
  readings?: DefaultReadings;
}

export function graphSpecMode(
  spec: Pick<GraphSpec, "meta"> | null | undefined,
): GraphSpecMode | undefined {
  return spec?.meta?.mode;
}

export function isStaticGraphSpec(spec: Pick<GraphSpec, "meta"> | null | undefined): boolean {
  return graphSpecMode(spec) === GRAPH_SPEC_MODE.STATIC;
}

export function isDryGraphSpec(spec: Pick<GraphSpec, "meta"> | null | undefined): boolean {
  return graphSpecMode(spec) === GRAPH_SPEC_MODE.DRY;
}

/**
 * Whether the statuses a spec's own nodes carry are a run's: true for a live
 * run and for a legacy spec with no mode, false for a static graph, which ran
 * nothing, and for a dry run, which mocked every output, so a "done" there
 * would say a step ran when it did not.
 */
export function specStatusesAreARun(mode: GraphSpecMode | undefined): boolean {
  return mode !== GRAPH_SPEC_MODE.STATIC && mode !== GRAPH_SPEC_MODE.DRY;
}

/**
 * Whether a node shows its run status: when its spec's statuses are a run's,
 * or when a host's `statusMap` gave it one, which is a run's status whatever
 * graph it is drawn on (a host may draw a dry graph and overlay a live run).
 */
export function showsRunStatus(payload: {
  graphMode?: GraphSpecMode;
  statusOverlaid?: true;
}): boolean {
  return payload.statusOverlaid === true || specStatusesAreARun(payload.graphMode);
}

// ─── Dataflow analysis result ───────────────────────────────────────────────

/** One stuff as the dataflow analysis registers it, from the first io item naming its digest. */
export interface StuffRegistryEntry {
  name: string;
  concept?: string;
  multiplicity?: StuffMultiplicity;
  contentType?: string;
}

export interface DataflowAnalysis {
  readonly stuffRegistry: Readonly<Record<string, StuffRegistryEntry>>;
  /**
   * Every operator that writes each stuff. Usually one; a condition's output has one per
   * outcome, because every outcome writes the condition's one slot and only one of them runs.
   */
  readonly stuffProducers: Readonly<Record<string, readonly string[]>>;
  readonly stuffConsumers: Readonly<Record<string, readonly string[]>>;
  readonly controllerNodeIds: ReadonlySet<string>;
  readonly childNodeIds: ReadonlySet<string>;
  readonly containmentTree: Readonly<Record<string, readonly string[]>>;
}

// ─── Graph configuration ────────────────────────────────────────────────────

export const GRAPH_DIRECTION = {
  TB: "TB",
  BT: "BT",
  LR: "LR",
  RL: "RL",
} as const;

export type GraphDirection = (typeof GRAPH_DIRECTION)[keyof typeof GRAPH_DIRECTION];

/**
 * The Automatic direction: the viewer lays the graph out both top to bottom and
 * left to right when it first draws it, and keeps the one whose fit to the
 * canvas draws the nodes larger (a tie keeps left to right). It is decided once
 * per graph, never again on a resize or a fold. See docs/graph-toolbar.md.
 */
export const GRAPH_DIRECTION_AUTO = "auto";

/** What a host or the toolbar's direction menu asks for: Automatic, or one direction. */
export type GraphDirectionChoice = GraphDirection | typeof GRAPH_DIRECTION_AUTO;

export const EDGE_TYPE = {
  /** Bezier curve — ReactFlow v12 renamed this type from "bezier" to "default". */
  DEFAULT: "default",
  STEP: "step",
  STRAIGHT: "straight",
  SMOOTH_STEP: "smoothstep",
} as const;

export type EdgeType = (typeof EDGE_TYPE)[keyof typeof EDGE_TYPE];

export const FOLD_MODE = {
  /** Every pipe controller folded into a single pipe card. */
  FOLDED: "folded",
  /** Every pipe controller expanded as a group wrapper. */
  EXPANDED: "expanded",
  /** Renderer decides — reserved for future heuristics; currently behaves like EXPANDED. */
  AUTO: "auto",
} as const;

export type FoldMode = (typeof FOLD_MODE)[keyof typeof FOLD_MODE];

/**
 * The *resolved* binary theme — the value that actually drives the palette and
 * the container class. `getPaletteForTheme` takes this. `system` is never a
 * resolved theme; it resolves to one of these via the environment.
 */
export const GRAPH_THEME = {
  DARK: "dark",
  LIGHT: "light",
} as const;

export type GraphTheme = (typeof GRAPH_THEME)[keyof typeof GRAPH_THEME];

/**
 * The user's theme *selection* — what the toolbar cycles, what gets persisted
 * and reported. `system` follows the host environment (browser `prefers-color-scheme`
 * or an injected `systemTheme`) and resolves to a binary `GraphTheme` at render
 * time. The `dark`/`light` overlap with `GraphTheme` is intentional: a resolved
 * theme is also a valid mode.
 */
export const GRAPH_THEME_MODE = {
  DARK: "dark",
  LIGHT: "light",
  SYSTEM: "system",
} as const;

export type GraphThemeMode = (typeof GRAPH_THEME_MODE)[keyof typeof GRAPH_THEME_MODE];

/**
 * Anchor for the built-in floating toolbar. The values match ReactFlow's
 * `PanelPosition` union exactly, so they pass straight to `<Panel position=…>`
 * (the React layer asserts that subset relationship at compile time). Orientation
 * is *derived* from the position, never configured independently — see
 * `toolbarOrientation`: only the two edge-center anchors are vertical, everything
 * else (corners + top/bottom-center) is a horizontal bar.
 *
 * `types.ts` stays React-free, so `PanelPosition` is intentionally NOT imported
 * here — the compatibility assertion lives in `GraphToolbar.tsx`.
 */
export const TOOLBAR_POSITION = {
  TOP_LEFT: "top-left",
  TOP_CENTER: "top-center",
  TOP_RIGHT: "top-right",
  BOTTOM_LEFT: "bottom-left",
  BOTTOM_CENTER: "bottom-center",
  BOTTOM_RIGHT: "bottom-right",
  CENTER_LEFT: "center-left",
  CENTER_RIGHT: "center-right",
} as const;

export type ToolbarPosition = (typeof TOOLBAR_POSITION)[keyof typeof TOOLBAR_POSITION];

/**
 * The buttons of the built-in toolbar, each named by the value a host lists in
 * `GraphViewer`'s `toolbarButtons` to show it. A listed button still shows only
 * where it applies: the stage bands in a style that draws them, the style menu
 * when the host offers one, the validation widget when the host sets its state.
 */
export const TOOLBAR_BUTTON = {
  VALIDATION: "validation",
  STYLE: "style",
  CONTROLLERS: "controllers",
  STAGE_BANDS: "stageBands",
  DIRECTION: "direction",
  FOLD_ALL: "foldAll",
  EXPAND_ALL: "expandAll",
  RESET_FOLDS: "resetFolds",
  DOWNLOAD: "download",
  ZOOM_OUT: "zoomOut",
  ZOOM_IN: "zoomIn",
  FIT: "fit",
  FULL_SCREEN: "fullScreen",
  THEME: "theme",
} as const;

export type ToolbarButton = (typeof TOOLBAR_BUTTON)[keyof typeof TOOLBAR_BUTTON];

/** Every toolbar button, the default of `toolbarButtons`. */
export const TOOLBAR_BUTTONS: readonly ToolbarButton[] = Object.values(TOOLBAR_BUTTON);

export type ToolbarOrientation = "horizontal" | "vertical";

/**
 * Derive the bar orientation from its anchor. "Corners are horizontal, edges
 * decide the rest": only `center-left` / `center-right` produce a vertical bar;
 * every other position (the four corners plus `top-center` / `bottom-center`) is
 * horizontal. Pure + React-free so it is unit-testable without rendering.
 */
export function toolbarOrientation(position: ToolbarPosition): ToolbarOrientation {
  return position === TOOLBAR_POSITION.CENTER_LEFT || position === TOOLBAR_POSITION.CENTER_RIGHT
    ? "vertical"
    : "horizontal";
}

export type ToolbarSide = "left" | "center" | "right";

// ─── Graph style ─────────────────────────────────────────────────────────────

/**
 * How a graph is drawn: which nodes exist, what they say, what shapes they take
 * and how they are spaced. Orthogonal to the theme, the direction and the spec's
 * mode. `detailed` is the author's drawing (every pipe as a card with its slots,
 * every value as a node) and the default; `simple` is a flowchart of the
 * method's steps in the words its author declared, for a reader who designs or
 * reviews the method without reading its code. The registry of what each style
 * is called and supports is `GRAPH_STYLES` in `styles/graphStyles.ts`.
 */
export const GRAPH_STYLE = {
  DETAILED: "detailed",
  SIMPLE: "simple",
} as const;

export type GraphStyleId = (typeof GRAPH_STYLE)[keyof typeof GRAPH_STYLE];

/**
 * Derive which edge the anchor hugs. The built-in `DetailPanel` overlays the
 * right edge, so only right-side anchors (`*-right`) need to dodge it — the
 * toolbar reads this to decide whether to shift left while the panel is open.
 * Pure + React-free so it is unit-testable without rendering, and exhaustively
 * switched so adding a `TOOLBAR_POSITION` value without a side fails to compile
 * — exactly like {@link toolbarOrientation}.
 */
export function toolbarSide(position: ToolbarPosition): ToolbarSide {
  switch (position) {
    case TOOLBAR_POSITION.TOP_LEFT:
    case TOOLBAR_POSITION.CENTER_LEFT:
    case TOOLBAR_POSITION.BOTTOM_LEFT:
      return "left";
    case TOOLBAR_POSITION.TOP_RIGHT:
    case TOOLBAR_POSITION.CENTER_RIGHT:
    case TOOLBAR_POSITION.BOTTOM_RIGHT:
      return "right";
    case TOOLBAR_POSITION.TOP_CENTER:
    case TOOLBAR_POSITION.BOTTOM_CENTER:
      return "center";
    default: {
      const _exhaustive: never = position;
      return _exhaustive;
    }
  }
}

// ─── Validation status (toolbar widget) ──────────────────────────────────────

/**
 * State of the toolbar's validation widget. The widget itself is opt-in: it
 * renders only when the host passes a `validationState` to `GraphViewer` —
 * `undefined` (the default) keeps it hidden entirely. The states describe the
 * host's validation lifecycle, not the static analyzer's: `validating` while a
 * verdict is being produced, `valid`/`invalid` once one exists, and `error`
 * when no verdict could be produced at all (validator unavailable, timeout…).
 * `unvalidated` is for a host with no validator at all, such as a page drawing
 * a method from its source: no verdict exists or is coming, and the issues are
 * what reading the source turned up.
 */
export const VALIDATION_STATE = {
  VALIDATING: "validating",
  VALID: "valid",
  INVALID: "invalid",
  ERROR: "error",
  UNVALIDATED: "unvalidated",
} as const;

export type ValidationState = (typeof VALIDATION_STATE)[keyof typeof VALIDATION_STATE];

/**
 * One issue row in the validation panel. Mostly presentation: the host decides
 * which issues to show for each state (its validator's errors, the static
 * analyzer's diagnostics, or a mix) and handles navigation on row click. The
 * only fields the viewer interprets are the optional targeting fields
 * (`pipeRef` / `nodeId`), which drive node decorations on the graph.
 */
export interface ValidationIssue {
  severity: "error" | "warning";
  message: string;
  /** Short locator chip, e.g. `pipe.analyze_candidate` or a TOML path. */
  context?: string;
  /** Owning-file basename, when the issue lives in a specific file. */
  file?: string;
  /** Human-readable suggested fix, when the validator derived one. */
  suggestedFix?: string;
  /** Which analyzer produced the issue: the host's validator or the static parser. */
  origin?: "validator" | "static";
  /**
   * Fully-qualified pipe ref (`domain_code.pipe_code`, see `makePipeRef`) this
   * issue targets — decorates every rendered node invoking that pipe (a pipe
   * can be invoked from several places in the graph). Always qualified, never a
   * bare code: two domains may declare the same pipe code, and a bare match
   * would ring every same-code node. An emitter that cannot qualify must leave
   * the issue untargeted (panel-only) rather than decorate by guess.
   */
  pipeRef?: string;
  /**
   * Precise invocation this issue targets — a GraphSpec node id (e.g.
   * `demo.main_flow/step_2`). Takes precedence over `pipeRef` when both are
   * set. Issues with neither targeting field stay panel-only.
   */
  nodeId?: string;
}

/**
 * Aggregated validation decoration for one rendered node — derived from the
 * targeted `ValidationIssue`s by `buildValidationDecorations` (worst severity
 * wins, folded controllers roll up their hidden descendants' issues). Rendered
 * as a severity ring + count badge on the node, with `lines` as the tooltip.
 */
export interface NodeValidationSummary {
  /** Worst severity among the node's issues (`error` wins over `warning`). */
  severity: "error" | "warning";
  /** Number of issue hits on the node (a multi-instance pipe counts per invocation). */
  count: number;
  /** Tooltip lines: each issue's message, followed by a `Fix: …` line when present. */
  lines: string[];
}

export interface GraphConfig {
  /**
   * The direction each graph opens in, unless the host passes
   * `initialDirection` (default `auto`, the Automatic direction).
   */
  direction?: GraphDirectionChoice;
  showControllers?: boolean;
  foldMode?: FoldMode;
  /**
   * Theme *mode*: `dark | light | system`. `system` follows the host environment.
   * Defaults to `system` (see `DEFAULT_GRAPH_CONFIG`). Pass `dark`/`light` to pin
   * a fixed appearance.
   */
  theme?: GraphThemeMode;
  /**
   * Anchor for the built-in floating toolbar (default `top-right`). Orientation
   * is derived from the position — see {@link toolbarOrientation}. The
   * `toolbarPosition` *prop* on `GraphViewer` takes precedence over this; both
   * are reactive and persistence is the host's responsibility.
   */
  toolbarPosition?: ToolbarPosition;
  /**
   * The style the graph is drawn in (default `detailed`). The `graphStyle` prop
   * on `GraphViewer` takes precedence over this; both are reactive, and a value
   * that names no registered style falls back to the default rather than
   * throwing, since it may come from an untyped source such as an editor
   * setting. Persistence is the host's responsibility.
   */
  graphStyle?: GraphStyleId;
  /** Space between sibling nodes, for the styles that keep the host's spacing (`detailed`). */
  nodesep?: number;
  /** Space between ranks, for the styles that keep the host's spacing (`detailed`). */
  ranksep?: number;
  edgeType?: EdgeType;
  initialZoom?: number | null;
  panToTop?: boolean;
  paletteColors?: Record<string, string>;
}

// ─── Label descriptors ──────────────────────────────────────────────────────
// Plain objects, no React dependency. GraphViewer maps these to React elements.

export type LabelDescriptor =
  | { kind: "pipe"; label: string; isFailed: boolean }
  | { kind: "stuff"; label: string; concept: string };

// ─── Fold toggle options ────────────────────────────────────────────────────
// Passed by UI click handlers so the orchestrator can decide whether the
// toggle should propagate to "cousin" controllers (other instances of the
// same pipe) or affect only the clicked one.

export interface FoldToggleOptions {
  /**
   * When `true`, the toggle applies only to the clicked controller — its
   * cousins (other controller nodes sharing the same `pipe_code`) are left
   * untouched. Wired to the alt/option modifier key in the click handlers.
   */
  soloMode?: boolean;
}

// ─── Pipe card payload ──────────────────────────────────────────────────────
// Built by graphBuilders, consumed by PipeCardNode in the React layer.

export interface PipeCardPayload {
  /** The pipe code, or the `from` path of a binding step's card. */
  pipeCode: string;
  pipeType: NodePipeType;
  description?: string;
  status: PipeStatus;
  graphMode?: GraphSpecMode;
  /** Set when a host's `statusMap` gave this node its status (`showsRunStatus`). */
  statusOverlaid?: true;
  inputs: { name: string; concept: string }[];
  outputs: { name: string; concept: string }[];
  /** Authored/static annotations and runtime tags carried by the GraphSpec node. */
  tags?: Record<string, string>;
  /**
   * The document format a `PipeDocGen` step declares (`pdf`, `xlsx`, `docx`,
   * `pptx`), read from its blueprint; absent for any other step, and when the
   * graph carries no registry to read it from.
   */
  docGenFormat?: string;
  /**
   * What an audio step's card says of it beyond its node: a speech step's
   * voice, a transcription step's speakers and language, read from its
   * blueprint (`audioStepFacts`); absent for any other step, and when the graph
   * carries no registry to read it from.
   */
  audio?: AudioStepFacts;
  /**
   * Set when the card's node is a pipe at fault (`isFailingPipeNode`), whether
   * the run stopped there or went on: the card wears the failing-pipe
   * ring. Absent on every other card, a failed controller above the failing pipe
   * included.
   */
  failingPipe?: true;
  /** Layout direction, injected by the layout engine: narrow and tall in LR, wide and short in TB. */
  direction?: "LR" | "TB";
  /** When set, the card renders an unfold button that invokes this callback. */
  onExpand?: (options?: FoldToggleOptions) => void;
  /** Validation decoration (severity ring + count badge), stamped by GraphViewer. */
  validation?: NodeValidationSummary;
  /** Badge click handler (opens the validation panel), stamped alongside `validation`. */
  onValidationBadgeClick?: () => void;
}

/**
 * Where a speech step's voice comes from, as `audioStepFacts` reads it:
 *
 * - `run`: the voice a run recorded speaking with.
 * - `method`: the step's own voice, or the one its inline model setting names.
 * - `deck`: none is named, and the step's model is a preset or the deck's
 *   default, whose setting may pair the model with a voice the viewer cannot read.
 * - `model`: none is named, and the step's model (an inline setting, an alias, a
 *   waterfall or a handle) carries none, or a run recorded its settings without
 *   one while the step names none, so the model's own default voice is used.
 */
export type SpeechVoiceSource = "run" | "method" | "deck" | "model";

/**
 * What matters about an audio step, read from its blueprint by
 * `audioStepFacts` and shown by the detailed style's card and the simple
 * style's detail panel alike.
 *
 * - `speech`: the voice it speaks with, `null` when the viewer cannot name it,
 *   and where it comes from (`SpeechVoiceSource`).
 * - `transcription`: whether it asks the model to tell speakers apart, and the
 *   language it states, `null` when the model detects it.
 */
export type AudioStepFacts =
  | { kind: "speech"; voice: string | null; voiceFrom: SpeechVoiceSource }
  | { kind: "transcription"; speakers: boolean; language: string | null };

// ─── Simple style payload ───────────────────────────────────────────────────
// Built by the simple style's projection (`styles/simpleStyle.ts`), consumed by
// its node components in the React layer.

/**
 * What a step of the simple style is, in a reader's terms rather than a pipe
 * class's: each category has a plain word and an icon. `steps`, `parallel`,
 * `decision` and `repeat` name a folded controller, drawn as one step, and
 * `pick` a binding step, drawn only when it failed.
 */
export const STEP_CATEGORY = {
  AI: "ai",
  EXTRACT: "extract",
  IMAGE: "image",
  SEARCH: "search",
  CODE: "code",
  TEMPLATE: "template",
  DOCUMENT: "document",
  JUDGE: "judge",
  TRANSCRIPTION: "transcription",
  SPEECH: "speech",
  PLANNED: "planned",
  STEPS: "steps",
  PARALLEL: "parallel",
  DECISION: "decision",
  REPEAT: "repeat",
  PICK: "pick",
} as const;

export type StepCategory = (typeof STEP_CATEGORY)[keyof typeof STEP_CATEGORY];

/**
 * How a step's title is set: the box width and the type the layout sized the
 * step for, which the drawing must use for the two to agree.
 */
export interface SimpleTitleFit {
  boxWidth: number;
  fontPx: number;
  lineHeightPx: number;
  /** The lines the title may take; a title needing more is cut with an ellipsis. */
  maxLines: number;
}

/** What one node of the simple style says, discriminated on `kind`. All text is plain, never an identifier. */
export type SimpleNodePayload =
  | {
      kind: "step";
      /** The pipe's authored description, or its humanized code when it has none. */
      title: string;
      /** The size the title is set at: one rung of `SIMPLE_STEP_TITLE_FITS`. */
      titleFit: SimpleTitleFit;
      category: StepCategory;
      status: PipeStatus;
      graphMode?: GraphSpecMode;
      /** Set when a host's `statusMap` gave this node its status (`showsRunStatus`). */
      statusOverlaid?: true;
      /** "For each page" when the step runs once per item of a list. */
      forEach?: string;
      /** For a folded controller: how many steps it holds. */
      innerStepCount?: number;
      /** For a folded controller: unfolds it. */
      onExpand?: (options?: FoldToggleOptions) => void;
      /**
       * The spec node ids of the steps drawn as part of this one, which the
       * drawing does not show on their own: the layout step that prints what
       * this step wrote, every run of it for a step drawn once for several
       * runs. The node's own id stays this step's, so a host that shows a
       * selected step's facts (its status, its cost, the file it printed)
       * reads these nodes too. Absent when the step absorbs none.
       */
      absorbed?: readonly string[];
    }
  | {
      kind: "input" | "output";
      title: string;
      /** The concept's plain name, when it says something the title does not. */
      subtitle?: string;
      /** Whether the value is a list, drawn as a stack. */
      isList: boolean;
    }
  | {
      kind: "decision";
      title: string;
      status: PipeStatus;
      graphMode?: GraphSpecMode;
      /** Set when a host's `statusMap` gave this node its status (`showsRunStatus`). */
      statusOverlaid?: true;
    }
  | {
      kind: "frame";
      /** "For each record". */
      title: string;
      status: PipeStatus;
      graphMode?: GraphSpecMode;
      /** Set when a host's `statusMap` gave this node its status (`showsRunStatus`). */
      statusOverlaid?: true;
      /** Folds the frame into one step. */
      onFold?: (options?: FoldToggleOptions) => void;
    };

// ─── Graph node data ────────────────────────────────────────────────────────
// Extends Record<string, unknown> for ReactFlow's Node<T> generic parameter.

export type StuffRole = "input" | "output" | "combined";

export interface GraphNodeData extends Record<string, unknown> {
  labelDescriptor?: LabelDescriptor;
  label?: unknown;
  nodeData?: GraphSpecNode;
  isPipe: boolean;
  isStuff: boolean;
  isController?: boolean;
  labelText: string;
  pipeCode?: string;
  pipeType?: NodePipeType;
  graphMode?: GraphSpecMode;
  pipeCardData?: PipeCardPayload;
  /**
   * For a controller group: set when the controller is itself the pipe at
   * fault (`isFailingPipeNode`), so the group wears the failing-pipe ring. A
   * card carries the same fact on its `pipeCardData`.
   */
  failingPipe?: true;
  /** For stuff nodes: "input" (no producer), "output" (no consumer), or undefined (intermediate). */
  stuffRole?: StuffRole;
  /** For stuff nodes: the digest used to build the node ID. */
  stuffDigest?: string;
  /** Validation decoration (severity ring + count badge), stamped by GraphViewer. */
  validation?: NodeValidationSummary;
  /** Badge click handler (opens the validation panel), stamped alongside `validation`. */
  onValidationBadgeClick?: () => void;
  /** What a node of the simple style says (see `SimpleNodePayload`); absent in the detailed style. */
  simple?: SimpleNodePayload;
  /**
   * For a node that carries no status payload, an expanded controller group:
   * the status a host's `statusMap` gave it, so its panel shows the same status
   * folded or unfolded.
   */
  overlaidStatus?: PipeStatus;
  /**
   * A size the node's producer fixed for layout, used instead of the estimate
   * `estimateNodeDimensions` makes from the node's content. The simple style
   * fixes the size of each of its nodes, because it knows its own text metrics.
   */
  layoutSize?: { width: number; height: number };
  /** The simple style's meaning marks on a node (`SimpleMarks`, `styles/simple/simpleMarks.ts`). */
  marks?: unknown;
  /** For a step of the simple style sitting in another stage's band: its own stage, said on a tab. */
  stageStray?: string;
}

// ─── Graph node / edge / data ───────────────────────────────────────────────

export interface GraphNode {
  id: string;
  type: string;
  data: GraphNodeData;
  position: { x: number; y: number };
  style?: Record<string, string | number>;
  sourcePosition?: "top" | "bottom" | "left" | "right";
  targetPosition?: "top" | "bottom" | "left" | "right";
  parentId?: string;
  extent?: "parent";
  selected?: boolean;
  /** Drawing order, and whether the reader can pick or drag it: a stage band is drawn under the steps and never picked. */
  zIndex?: number;
  selectable?: boolean;
  draggable?: boolean;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  animated?: boolean;
  label?: string;
  labelStyle?: Record<string, string | number>;
  labelBgStyle?: Record<string, string | number>;
  labelBgPadding?: [number, number];
  labelBgBorderRadius?: number;
  style?: Record<string, string | number>;
  markerEnd?: { type: string; color: string };
  _batchEdge?: boolean;
  _crossGroup?: boolean;
  /**
   * The size the edge's label is drawn at, background included, for a layout
   * that reserves room for labels (`LayoutConfig.routeEdges`). Like a node's
   * `layoutSize`, it is fixed by the style that knows its own text metrics.
   */
  labelSize?: { width: number; height: number };
  /** The route the layout computed for the edge, when it was asked to (`LayoutConfig.routeEdges`). */
  route?: EdgeRoute;
  /**
   * For a style that draws values as arrows rather than nodes, the simple
   * style: the digests of the values this arrow carries, in the order they
   * were routed. An arrow joins two nodes once, so it may carry several; a
   * decision's arrow to a branch that reads nothing from before the decision
   * carries none.
   */
  carries?: string[];
  /**
   * For the simple style, on a decision's arrow: the outcomes it is taken on,
   * each a key of the condition's outcome map or `null` for its default
   * outcome. It identifies the branch, where `label` only says it.
   */
  outcomes?: (string | null)[];
  /**
   * Whether the arrow is drawn with a pulse travelling along it: the simple
   * style sets it on the subject's thread and on a decision's branches.
   */
  flowPulse?: boolean;
}

/** A point in flow coordinates. */
export interface GraphPoint {
  x: number;
  y: number;
}

/**
 * An edge's route as the layout computed it, in absolute flow coordinates:
 * from the source's port to the target's, through every bend, and the box the
 * layout placed its label in.
 */
export interface EdgeRoute {
  points: GraphPoint[];
  /** The label's box: its top-left corner and its size. Absent for an edge without a label. */
  label?: { x: number; y: number; width: number; height: number };
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

// ─── Layout ─────────────────────────────────────────────────────────────────

export interface LayoutConfig {
  nodesep?: number;
  ranksep?: number;
  /**
   * Route every edge around the nodes in its way, reserve room for the labels
   * of the edges that carry a `labelSize`, and return each route on its edge
   * (`GraphEdge.route`). Off by default: the detailed style draws its edges as
   * free curves between their ends.
   */
  routeEdges?: boolean;
  /**
   * The room a group keeps around its children (a controller group, or a
   * style's frame), before the deeper groups' scaling. Defaults to
   * `CONTROLLER_PADDING_X`, `CONTROLLER_PADDING_TOP` and `CONTROLLER_PADDING_BOTTOM`.
   */
  groupPadding?: { x: number; top: number; bottom: number };
  /**
   * Align the nodes and groups of each layer at the edge the flow enters it by (their
   * tops going down, their left edges going right, and the opposite edges in
   * the two reversed directions) rather than centring them on the layer, so
   * sibling boxes and frames of different sizes start level. Off by default: the
   * detailed style centres them.
   */
  alignLayerStart?: boolean;
}

// Controller padding constants (shared between layout and controller modules)
export const CONTROLLER_PADDING_X = 40;
export const CONTROLLER_PADDING_TOP = 48;
export const CONTROLLER_PADDING_BOTTOM = 20;

// Default marker type string (avoids ReactFlow dependency in pure modules)
export const ARROW_CLOSED_MARKER = "arrowclosed";

// ─── Node dimension helpers ─────────────────────────────────────────────────
// Extract dimensions from style. Used by buildControllerNodes.
// NOT used by getLayoutedElements, which estimates dimensions before styles exist.

export function nodeWidth(n: GraphNode): number {
  const raw = n.style?.width;
  if (raw == null) return 200;
  const w = typeof raw === "number" ? raw : parseFloat(raw);
  return isNaN(w) || w <= 0 ? 200 : w;
}

export function nodeHeight(n: GraphNode): number {
  const raw = n.style?.height;
  if (raw != null) {
    const h = typeof raw === "number" ? raw : parseFloat(raw);
    if (!isNaN(h) && h > 0) return h;
  }
  return n.data?.isStuff ? 60 : 70;
}
