/**
 * Tests for the single boundary validator. Each block mirrors a phase of the
 * "Tighten mthds-ui GraphSpec interpretation" plan.
 */
import { describe, it, expect } from "vitest";
import {
  validateGraphSpec,
  asCardNode,
  asPipeCallNode,
  GraphSpecValidationError,
} from "@graph/validateGraphSpec";
import type { GraphSpec, GraphSpecNode } from "@graph/types";
import { buildProblem, isProblem } from "mthds/errors";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";

/** A minimal, fully valid raw spec — every guaranteed field present. */
function makeValidSpec(): Record<string, unknown> {
  return {
    graph_id: "g1",
    created_at: "2026-01-01T00:00:00Z",
    pipeline_ref: { domain: "demo", main_pipe: "run" },
    meta: { format: "mthds" },
    pipe_registry: {},
    concept_registry: {},
    nodes: [
      {
        id: "g1:node_0",
        kind: "operator",
        pipe_code: "summarize",
        pipe_type: "PipeLLM",
        description: "Summarize the text",
        domain_code: "demo",
        status: "succeeded",
        io: {
          inputs: [{ name: "text", concept: "Text", digest: "abc" }],
          outputs: [{ name: "summary", concept: "Summary", digest: "def" }],
        },
      },
    ],
    edges: [{ id: "e0", source: "g1:node_0", target: "stuff_def", kind: "data" }],
  };
}

/** Assert that validation throws a GraphSpecValidationError at the given path. */
function expectInvalid(spec: unknown, path: string): void {
  let caught: unknown;
  try {
    validateGraphSpec(spec);
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(GraphSpecValidationError);
  const err = caught as GraphSpecValidationError;
  expect(err.name).toBe("GraphSpecValidationError");
  expect(err.path).toBe(path);
  // The offending path is surfaced in the human-readable message.
  expect(err.message).toContain(path === "" ? "<root>" : path);
}

// ─── Phase 0 — scaffold ──────────────────────────────────────────────────

describe("validateGraphSpec — happy path", () => {
  it("accepts a minimal valid spec and returns it typed", () => {
    const spec = makeValidSpec();
    expect(() => validateGraphSpec(spec)).not.toThrow();
    expect(validateGraphSpec(spec).nodes).toHaveLength(1);
  });

  it("error type has a stable, greppable name", () => {
    const err = new GraphSpecValidationError("nodes[3].io.inputs[0].name", "boom");
    expect(err.name).toBe("GraphSpecValidationError");
    expect(err instanceof Error).toBe(true);
    expect(err.path).toBe("nodes[3].io.inputs[0].name");
    expect(err.message).toContain("nodes[3].io.inputs[0].name");
  });
});

// ─── GraphSpec type — PipeSignature registry blueprint ───────────────────
// A PipeSignature is outside the executable taxonomy, so pipelex serializes its
// `pipe_registry` entry with `pipe_category: null` (present, not omitted) — the
// runtime PipeSignature has `pipe_category: None = None` with no `exclude`, and
// the registry dump uses `model_dump(mode="json")` (no `exclude_none`). The
// exported `GraphSpec` type must accept that shape. The `: GraphSpec` annotation
// below is the real guard: tsc checks the entry against `PipeBlueprintUnion`, so
// this fails to compile if `PipeSignatureBlueprint` reverts to requiring a
// non-null `pipe_category`.

describe("GraphSpec — PipeSignature registry blueprint", () => {
  it("represents a signature blueprint serialized with pipe_category: null", () => {
    const spec: GraphSpec = {
      meta: { format: "mthds" },
      nodes: [],
      edges: [],
      pipe_registry: {
        "demo.build_scorecard": {
          type: "PipeSignature",
          pipe_category: null,
          code: "build_scorecard",
          domain_code: "demo",
          description: "Build a scorecard (signature — not yet implemented).",
          inputs: {},
          output: {
            concept: {
              code: "Scorecard",
              domain_code: "demo",
              description: "A scorecard",
              structure_class_name: "Scorecard",
              refines: null,
            },
            multiplicity: null,
          },
          signature_for: null,
        },
      },
    };
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });
});

// ─── GraphSpec type — PipeParallel registry blueprint ────────────────────
// pipelex 0.41 deleted `combined_output` from PipeParallel (a parallel always
// combines now), so a 0.41 `pipe_registry` entry carries exactly the keys
// below and no `combined_output`. The `: GraphSpec` annotation is the real
// guard — tsc checks the entry against `PipeBlueprintUnion`, so this fails to
// compile if `PipeParallelBlueprint` reverts to requiring `combined_output`.
// Deliberately un-cast: a `satisfies`/`as` would defeat the whole point.

describe("GraphSpec — PipeParallel registry blueprint", () => {
  it("represents a 0.41 parallel blueprint serialized without combined_output", () => {
    const spec: GraphSpec = {
      meta: { format: "mthds" },
      nodes: [],
      edges: [],
      pipe_registry: {
        "demo.fan_out": {
          type: "PipeParallel",
          pipe_category: "PipeController",
          code: "fan_out",
          domain_code: "demo",
          description: "Run two analyses in parallel.",
          inputs: {},
          output: {
            concept: {
              code: "Composite",
              domain_code: "native",
              description: "A named composition of contents",
              structure_class_name: "CompositeContent",
              refines: null,
            },
            multiplicity: null,
          },
          parallel_sub_pipes: [
            {
              pipe_code: "analyze_a",
              output_name: "a",
              output_multiplicity: null,
              batch_params: null,
            },
          ],
          add_each_output: true,
        },
      },
    };
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });
});

// ─── GraphSpec type — PipeStructure registry blueprint ───────────────────
// PipeStructure is a real operator, so pipelex serializes its `pipe_registry`
// entry from the runtime pipe: the base fields plus `llm_choice`,
// `text_input_name`, and `output_multiplicity`. The `: GraphSpec` annotation is
// the real guard — tsc checks the entry against `PipeBlueprintUnion`, so this
// fails to compile if `PipeStructureBlueprint` drifts from the runtime shape.

describe("GraphSpec — PipeStructure registry blueprint", () => {
  it("represents a structure blueprint serialized from the runtime pipe", () => {
    const spec: GraphSpec = {
      meta: { format: "mthds" },
      nodes: [],
      edges: [],
      pipe_registry: {
        "demo.structure_candidate": {
          type: "PipeStructure",
          pipe_category: "PipeOperator",
          code: "structure_candidate",
          domain_code: "demo",
          description: "Turn the CV text into a structured candidate profile.",
          inputs: {
            cv_text: {
              concept: {
                code: "Text",
                domain_code: "native",
                description: "A text",
                structure_class_name: "TextContent",
                refines: null,
              },
              multiplicity: null,
            },
          },
          output: {
            concept: {
              code: "CandidateProfile",
              domain_code: "demo",
              description: "A structured candidate profile",
              structure_class_name: "demo__CandidateProfile",
              refines: null,
            },
            multiplicity: null,
          },
          llm_choice: null,
          text_input_name: "cv_text",
          output_multiplicity: null,
        },
      },
    };
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });
});

// ─── Phase 1 — top-level shape ───────────────────────────────────────────

describe("validateGraphSpec — top-level shape", () => {
  it("throws when raw is not an object", () => {
    expectInvalid(null, "");
    expectInvalid(42, "");
    expectInvalid([], "");
    expectInvalid("nope", "");
  });

  it("throws when nodes is missing or not an array", () => {
    const spec = makeValidSpec();
    delete spec.nodes;
    expectInvalid(spec, "nodes");
    expectInvalid({ ...makeValidSpec(), nodes: {} }, "nodes");
  });

  it("throws when edges is missing or not an array", () => {
    const spec = makeValidSpec();
    delete spec.edges;
    expectInvalid(spec, "edges");
    expectInvalid({ ...makeValidSpec(), edges: "x" }, "edges");
  });

  it("throws when meta is missing", () => {
    const spec = makeValidSpec();
    delete spec.meta;
    expectInvalid(spec, "meta");
  });

  it("throws when meta.format is not 'mthds'", () => {
    expectInvalid({ ...makeValidSpec(), meta: {} }, "meta.format");
    expectInvalid({ ...makeValidSpec(), meta: { format: "other" } }, "meta.format");
  });

  it("accepts explicit static, dry, and live modes", () => {
    for (const mode of ["static", "dry", "live"] as const) {
      expect(() =>
        validateGraphSpec({ ...makeValidSpec(), meta: { format: "mthds", mode } }),
      ).not.toThrow();
    }
  });

  it("keeps legacy specs without meta.mode valid", () => {
    expect(() => validateGraphSpec(makeValidSpec())).not.toThrow();
  });

  it("throws when meta.mode is not a known mode", () => {
    expectInvalid({ ...makeValidSpec(), meta: { format: "mthds", mode: "preview" } }, "meta.mode");
  });

  it("accepts missing pipe_registry / concept_registry", () => {
    const spec = makeValidSpec();
    delete spec.pipe_registry;
    delete spec.concept_registry;
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });

  it("throws when pipe_registry is present but not an object", () => {
    expectInvalid({ ...makeValidSpec(), pipe_registry: [] }, "pipe_registry");
    expectInvalid({ ...makeValidSpec(), concept_registry: null }, "concept_registry");
  });
});

// ─── Phase 2 — node-level required fields ────────────────────────────────

describe("validateGraphSpec — node fields", () => {
  it("throws when node id is not a non-empty string", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].id = "";
    expectInvalid(spec, "nodes[0].id");
  });

  it("keeps a node's activity, and drops one that is null, empty or not a string", () => {
    const spec = makeValidSpec();
    const node = (spec.nodes as Record<string, unknown>[])[0];
    node.activity = "Reading the NDA";
    expect(validateGraphSpec(spec).nodes[0].activity).toBe("Reading the NDA");
    // A presentation-only phrase never refuses the whole spec.
    for (const unusable of [null, "", "   ", 42, { text: "Reading" }]) {
      node.activity = unusable;
      expect("activity" in validateGraphSpec(spec).nodes[0]).toBe(false);
    }
  });

  it("keeps a node's action, and drops one that is null, empty or not a string", () => {
    const spec = makeValidSpec();
    const node = (spec.nodes as Record<string, unknown>[])[0];
    node.action = "Read the NDA";
    expect(validateGraphSpec(spec).nodes[0].action).toBe("Read the NDA");
    for (const unusable of [null, "", "   ", 42, { text: "Read" }]) {
      node.action = unusable;
      expect("action" in validateGraphSpec(spec).nodes[0]).toBe(false);
    }
  });

  it("throws when node kind is unknown", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].kind = "wat";
    expectInvalid(spec, "nodes[0].kind");
  });

  it("accepts a controller-kind node and runs the pipe-call field checks on it", () => {
    const spec = makeValidSpec();
    const node = (spec.nodes as Record<string, unknown>[])[0];
    node.kind = "controller";
    node.pipe_type = "PipeSequence";
    expect(() => validateGraphSpec(spec)).not.toThrow();
    // The pipe-call branch still runs for controllers — a missing pipe_code throws.
    delete node.pipe_code;
    expectInvalid(spec, "nodes[0].pipe_code");
  });

  it("accepts a binding node, whose class is the binding step's own", () => {
    // The shape a run gives a sequence's binding step: its `from` path as the
    // pipe code, `BindingStep` as the class, the root read and the value bound.
    const spec = makeValidSpec();
    const node = (spec.nodes as Record<string, unknown>[])[0];
    node.kind = "binding";
    node.pipe_code = "invoice.total";
    node.pipe_type = "BindingStep";
    node.description = "Binds 'invoice.total' to 'total_amount'";
    node.io = {
      inputs: [{ name: "invoice", concept: "Invoice", digest: "abc" }],
      outputs: [{ name: "total_amount", concept: "Number", digest: "def" }],
    };
    node.execution_data = { from: "invoice.total", result: "total_amount" };
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });

  it("rejects a binding node carrying a pipe class", () => {
    const spec = makeValidSpec();
    const node = (spec.nodes as Record<string, unknown>[])[0];
    node.kind = "binding";
    node.pipe_type = "PipeLLM";
    expectInvalid(spec, "nodes[0].pipe_type");
  });

  it("rejects the binding step's class on a pipe-call node", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].pipe_type = "BindingStep";
    expectInvalid(spec, "nodes[0].pipe_type");
  });

  it("rejects a binding node with no from path", () => {
    const spec = makeValidSpec();
    const node = (spec.nodes as Record<string, unknown>[])[0];
    node.kind = "binding";
    node.pipe_type = "BindingStep";
    node.pipe_code = "";
    expectInvalid(spec, "nodes[0].pipe_code");
  });

  it("rejects non-pipe-call NodeKind values (never serialized by a real run)", () => {
    for (const kind of ["pipe_call", "input", "output", "artifact", "error"]) {
      const spec = makeValidSpec();
      (spec.nodes as Record<string, unknown>[])[0].kind = kind;
      expectInvalid(spec, "nodes[0].kind");
    }
  });

  it("throws when a nodes[] element is not an object", () => {
    expectInvalid({ ...makeValidSpec(), nodes: ["not an object"] }, "nodes[0]");
  });

  it("throws when an io item is not an object", () => {
    const spec = makeValidSpec();
    const io = (spec.nodes as Record<string, unknown>[])[0].io as Record<string, unknown>;
    io.inputs = ["just a string"];
    expectInvalid(spec, "nodes[0].io.inputs[0]");
  });

  it("throws when node status is missing or unknown", () => {
    const missing = makeValidSpec();
    delete (missing.nodes as Record<string, unknown>[])[0].status;
    expectInvalid(missing, "nodes[0].status");
    const bad = makeValidSpec();
    (bad.nodes as Record<string, unknown>[])[0].status = "done";
    expectInvalid(bad, "nodes[0].status");
  });

  it("accepts the 'canceled' status (emitted for nodes still running at teardown)", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].status = "canceled";
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });

  it("throws when a pipe-call node has no pipe_code", () => {
    const spec = makeValidSpec();
    delete (spec.nodes as Record<string, unknown>[])[0].pipe_code;
    expectInvalid(spec, "nodes[0].pipe_code");
  });

  it("throws when a pipe-call node has no pipe_type", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].pipe_type = "";
    expectInvalid(spec, "nodes[0].pipe_type");
  });

  it("throws when io is present but not an object", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].io = [];
    expectInvalid(spec, "nodes[0].io");
  });

  it("throws when io.inputs is present but not an array", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].io = { inputs: {}, outputs: [] };
    expectInvalid(spec, "nodes[0].io.inputs");
  });

  it("default-constructs io when the key is absent", () => {
    const spec = makeValidSpec();
    delete (spec.nodes as Record<string, unknown>[])[0].io;
    const validated = validateGraphSpec(spec);
    expect(validated.nodes[0].io).toEqual({ inputs: [], outputs: [] });
  });
});

// ─── Phase 11 — description / domain_code required for pipe-call nodes ────

describe("validateGraphSpec — description / domain_code", () => {
  it("throws when a pipe-call node has no description", () => {
    const spec = makeValidSpec();
    delete (spec.nodes as Record<string, unknown>[])[0].description;
    expectInvalid(spec, "nodes[0].description");
  });

  it("throws when a pipe-call node has no domain_code", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].domain_code = "";
    expectInvalid(spec, "nodes[0].domain_code");
  });
});

// ─── Phase 3 — IO items ──────────────────────────────────────────────────

describe("validateGraphSpec — IO items", () => {
  it("throws when an input name is not a non-empty string", () => {
    const spec = makeValidSpec();
    const io = (spec.nodes as Record<string, unknown>[])[0].io as Record<string, unknown>;
    (io.inputs as Record<string, unknown>[])[0].name = "";
    expectInvalid(spec, "nodes[0].io.inputs[0].name");
  });

  it("throws when an output name is missing", () => {
    const spec = makeValidSpec();
    const io = (spec.nodes as Record<string, unknown>[])[0].io as Record<string, unknown>;
    delete (io.outputs as Record<string, unknown>[])[0].name;
    expectInvalid(spec, "nodes[0].io.outputs[0].name");
  });

  it("keeps concept and digest optional", () => {
    const spec = makeValidSpec();
    const io = (spec.nodes as Record<string, unknown>[])[0].io as Record<string, unknown>;
    io.inputs = [{ name: "text" }];
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });

  it.each([true, false, null, 1, 3])("accepts multiplicity %s", (multiplicity) => {
    const spec = makeValidSpec();
    const io = (spec.nodes as Record<string, unknown>[])[0].io as Record<string, unknown>;
    (io.inputs as Record<string, unknown>[])[0].multiplicity = multiplicity;
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });

  it.each(["[]", 0, -2, 1.5, {}])("throws on a malformed multiplicity %j", (multiplicity) => {
    // A marker the renderer cannot read would otherwise display as a single value.
    const spec = makeValidSpec();
    const io = (spec.nodes as Record<string, unknown>[])[0].io as Record<string, unknown>;
    (io.outputs as Record<string, unknown>[])[0].multiplicity = multiplicity;
    expectInvalid(spec, "nodes[0].io.outputs[0].multiplicity");
  });
});

// ─── Phase 4 — edges ─────────────────────────────────────────────────────

describe("validateGraphSpec — edges", () => {
  it("throws when an edge id is not a non-empty string", () => {
    const spec = makeValidSpec();
    (spec.edges as Record<string, unknown>[])[0].id = "";
    expectInvalid(spec, "edges[0].id");
  });

  it("throws when an edge source or target is missing", () => {
    const noSource = makeValidSpec();
    delete (noSource.edges as Record<string, unknown>[])[0].source;
    expectInvalid(noSource, "edges[0].source");
    const noTarget = makeValidSpec();
    delete (noTarget.edges as Record<string, unknown>[])[0].target;
    expectInvalid(noTarget, "edges[0].target");
  });

  it("throws when an edge kind is unknown", () => {
    const spec = makeValidSpec();
    (spec.edges as Record<string, unknown>[])[0].kind = "teleport";
    expectInvalid(spec, "edges[0].kind");
  });
});

// ─── Phase 8 — unknown PipeType ──────────────────────────────────────────

describe("validateGraphSpec — unknown PipeType", () => {
  it("throws and names the unrecognized pipe class", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].pipe_type = "PipeQuantum";
    let caught: unknown;
    try {
      validateGraphSpec(spec);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe("nodes[0].pipe_type");
    expect((caught as Error).message).toContain("PipeQuantum");
  });

  it("accepts every known pipe type", () => {
    for (const pt of [
      "PipeLLM",
      "PipeExtract",
      "PipeCompose",
      "PipeImgGen",
      "PipeSearch",
      "PipeFunc",
      "PipeStructure",
      "PipeJudge",
      "PipeDocGen",
      "PipeTranscribe",
      "PipeSpeechGen",
      "PipeSignature",
      "PipeSequence",
      "PipeParallel",
      "PipeCondition",
      "PipeBatch",
    ]) {
      const spec = makeValidSpec();
      (spec.nodes as Record<string, unknown>[])[0].pipe_type = pt;
      expect(() => validateGraphSpec(spec)).not.toThrow();
    }
  });

  it("accepts a PipeSignature node (unimplemented stub emitted under --allow-signatures)", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].pipe_type = "PipeSignature";
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });

  it("accepts a PipeStructure node (real operator — structuring Text into a concept)", () => {
    const spec = makeValidSpec();
    (spec.nodes as Record<string, unknown>[])[0].pipe_type = "PipeStructure";
    expect(() => validateGraphSpec(spec)).not.toThrow();
  });
});

// ─── asPipeCallNode — checked narrowing at internal trust boundaries ──────

describe("asPipeCallNode", () => {
  const operatorNode: GraphSpecNode = {
    id: "op1",
    kind: "operator",
    pipe_code: "summarize",
    pipe_type: "PipeLLM",
    status: "succeeded",
    io: { inputs: [], outputs: [] },
  };

  it("returns a controller/operator node narrowed to PipeCallNode", () => {
    expect(asPipeCallNode(operatorNode)).toBe(operatorNode);
    expect(asPipeCallNode({ ...operatorNode, kind: "controller" }).pipe_code).toBe("summarize");
  });

  it("throws GraphSpecValidationError on a non-pipe-call kind", () => {
    const node = { ...operatorNode, kind: "artifact" } as unknown as GraphSpecNode;
    let caught: unknown;
    try {
      asPipeCallNode(node, "nodes[op1]");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe("nodes[op1].kind");
  });

  it("throws GraphSpecValidationError when pipe_code is missing", () => {
    const node = { ...operatorNode, pipe_code: undefined } as unknown as GraphSpecNode;
    let caught: unknown;
    try {
      asPipeCallNode(node, "nodes[op1]");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe("nodes[op1].pipe_code");
  });
});

// ─── asCardNode — the nodes the dataflow graph draws as a card ───────────

describe("asCardNode", () => {
  const bindingNode: GraphSpecNode = {
    id: "b1",
    kind: "binding",
    pipe_code: "invoice.total",
    pipe_type: "BindingStep",
    status: "succeeded",
    io: { inputs: [], outputs: [] },
  };
  const operatorNode: GraphSpecNode = {
    id: "op1",
    kind: "operator",
    pipe_code: "summarize",
    pipe_type: "PipeLLM",
    status: "succeeded",
    io: { inputs: [], outputs: [] },
  };

  function pathOfError(run: () => unknown): string | undefined {
    try {
      run();
    } catch (err) {
      expect(err).toBeInstanceOf(GraphSpecValidationError);
      return (err as GraphSpecValidationError).path;
    }
    return undefined;
  }

  it("returns a binding node and a pipe-call node as they are", () => {
    expect(asCardNode(bindingNode)).toBe(bindingNode);
    expect(asCardNode(operatorNode)).toBe(operatorNode);
  });

  it("refuses a binding node without a from path or with a pipe class", () => {
    expect(pathOfError(() => asCardNode({ ...bindingNode, pipe_code: "" }, "nodes[b1]"))).toBe(
      "nodes[b1].pipe_code",
    );
    expect(
      pathOfError(() => asCardNode({ ...bindingNode, pipe_type: "PipeLLM" }, "nodes[b1]")),
    ).toBe("nodes[b1].pipe_type");
  });

  it("refuses a kind that is neither, as asPipeCallNode does", () => {
    const node = { ...operatorNode, kind: "artifact" } as unknown as GraphSpecNode;
    expect(pathOfError(() => asCardNode(node, "nodes[op1]"))).toBe("nodes[op1].kind");
  });

  it("keeps asPipeCallNode refusing a binding node, which runs no pipe", () => {
    expect(pathOfError(() => asPipeCallNode(bindingNode, "nodes[b1]"))).toBe("nodes[b1].kind");
  });
});

describe("usage validation — the boundary gate for money", () => {
  const wellFormedUsage = {
    inference_calls: 2,
    rated_inference_calls: 1,
    nb_tokens_by_category: { input: 100, output: 50 },
    total_tokens: 150,
    cost: 0.0043,
    subtree_inference_calls: 2,
    subtree_rated_inference_calls: 1,
    subtree_nb_tokens_by_category: { input: 100, output: 50 },
    subtree_total_tokens: 150,
    subtree_cost: 0.0043,
  };

  it("accepts a spec with no usage at all", () => {
    const spec = validateGraphSpec(makeValidSpec());
    expect(spec.usage).toBeUndefined();
    expect(spec.nodes[0].usage).toBeUndefined();
  });

  it("accepts a well-formed node and graph usage", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = wellFormedUsage;
    raw.usage = { total: wellFormedUsage, unattributed: { ...wellFormedUsage, cost: null } };

    const spec = validateGraphSpec(raw);
    expect(spec.nodes[0].usage?.cost).toBe(0.0043);
    expect(spec.usage?.unattributed.cost).toBeNull();
  });

  it("accepts a null cost — unrated is a legitimate state", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = {
      ...wellFormedUsage,
      rated_inference_calls: 0,
      cost: null,
      subtree_cost: null,
    };
    expect(validateGraphSpec(raw).nodes[0].usage?.cost).toBeNull();
  });

  it("rejects a cost of the wrong type", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = { ...wellFormedUsage, cost: "0.0043" };
    let caught: unknown;
    try {
      validateGraphSpec(raw);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe("nodes[0].usage.cost");
  });

  it("rejects an absent count rather than treating it as zero", () => {
    const raw = makeValidSpec();
    const usage: Record<string, unknown> = { ...wellFormedUsage };
    delete usage.total_tokens;
    (raw.nodes as Record<string, unknown>[])[0].usage = usage;
    let caught: unknown;
    try {
      validateGraphSpec(raw);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe("nodes[0].usage.total_tokens");
  });

  it("rejects a graph usage missing one of its two halves", () => {
    const raw = makeValidSpec();
    raw.usage = { total: wellFormedUsage };
    let caught: unknown;
    try {
      validateGraphSpec(raw);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe("usage.unattributed");
  });
});

describe("by_model — the record of what actually ran", () => {
  const usageWithoutModels = {
    inference_calls: 1,
    rated_inference_calls: 1,
    nb_tokens_by_category: {},
    total_tokens: 0,
    cost: 0.0043,
    subtree_inference_calls: 1,
    subtree_rated_inference_calls: 1,
    subtree_nb_tokens_by_category: {},
    subtree_total_tokens: 0,
    subtree_cost: 0.0043,
  };

  it("normalizes an absent by_model to [] so pre-attribution specs still load", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = { ...usageWithoutModels };

    const spec = validateGraphSpec(raw);

    expect(spec.nodes[0].usage?.by_model).toEqual([]);
    expect(spec.nodes[0].usage?.subtree_by_model).toEqual([]);
  });

  it("accepts a well-formed model breakdown", () => {
    const raw = makeValidSpec();
    const byModel = [
      {
        inference_model_name: "claude-4.6-sonnet",
        inference_model_id: "claude-sonnet-4-6",
        model_type: "llm",
        inference_calls: 2,
        rated_inference_calls: 2,
        cost: 0.0043,
      },
    ];
    (raw.nodes as Record<string, unknown>[])[0].usage = {
      ...usageWithoutModels,
      by_model: byModel,
      subtree_by_model: byModel,
    };

    const spec = validateGraphSpec(raw);

    expect(spec.nodes[0].usage?.by_model[0].inference_model_name).toBe("claude-4.6-sonnet");
    expect(spec.nodes[0].usage?.by_model[0].inference_calls).toBe(2);
  });

  it("rejects an entry with no model name rather than rendering a blank attribution", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = {
      ...usageWithoutModels,
      by_model: [
        {
          inference_model_name: "",
          inference_model_id: "x",
          inference_calls: 1,
          rated_inference_calls: 1,
          cost: 0,
        },
      ],
    };
    let caught: unknown;
    try {
      validateGraphSpec(raw);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe(
      "nodes[0].usage.by_model[0].inference_model_name",
    );
  });

  it("rejects a by_model that is not an array", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = {
      ...usageWithoutModels,
      by_model: { "claude-4.6-sonnet": 2 },
    };
    let caught: unknown;
    try {
      validateGraphSpec(raw);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe("nodes[0].usage.by_model");
  });
});

describe("fields added after specs were already produced", () => {
  const legacyUsage = {
    inference_calls: 1,
    rated_inference_calls: 1,
    nb_tokens_by_category: {},
    total_tokens: 0,
    cost: 0.0043,
    subtree_inference_calls: 1,
    subtree_rated_inference_calls: 1,
    subtree_nb_tokens_by_category: {},
    subtree_total_tokens: 0,
    subtree_cost: 0.0043,
    by_model: [
      {
        inference_model_name: "claude-4.6-sonnet",
        inference_model_id: "claude-sonnet-4-6",
        inference_calls: 1,
        rated_inference_calls: 1,
        cost: 0.0043,
      },
    ],
  };

  it("normalizes absent cost components to null instead of rejecting the spec", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = { ...legacyUsage };

    const usage = validateGraphSpec(raw).nodes[0].usage;

    expect(usage?.cost).toBe(0.0043);
    expect(usage?.cost_input).toBeNull();
    expect(usage?.cost_output).toBeNull();
    expect(usage?.subtree_cost_input).toBeNull();
  });

  it('normalizes an absent model_type to a value that is not "llm"', () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = { ...legacyUsage };

    const usage = validateGraphSpec(raw).nodes[0].usage;

    // Not "llm", so token counts stay hidden rather than shown on unverified grounds.
    expect(usage?.by_model[0].model_type).not.toBe("llm");
  });

  it("still rejects a wrong-typed cost component", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = { ...legacyUsage, cost_input: "0.001" };
    let caught: unknown;
    try {
      validateGraphSpec(raw);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(GraphSpecValidationError);
    expect((caught as GraphSpecValidationError).path).toBe("nodes[0].usage.cost_input");
  });
});

describe("usage: null — what pydantic actually emits", () => {
  // `usage=None` in pipelex serializes as an explicit `"usage": null`, NOT as an
  // omitted key. Every fixture in this repo has usage populated, so a validator
  // that only tolerated `undefined` passed the whole suite and still rejected
  // every real run that collected no usage.
  it("accepts a graph-level usage of null and normalizes it away", () => {
    const raw = makeValidSpec();
    raw.usage = null;

    const spec = validateGraphSpec(raw);

    expect(spec.usage).toBeUndefined();
  });

  it("accepts a node-level usage of null and normalizes it away", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = null;

    const spec = validateGraphSpec(raw);

    expect(spec.nodes[0].usage).toBeUndefined();
  });

  it("accepts a whole spec where both are null, as a no-usage run emits it", () => {
    const raw = makeValidSpec();
    raw.usage = null;
    (raw.nodes as Record<string, unknown>[])[0].usage = null;

    expect(() => validateGraphSpec(raw)).not.toThrow();
  });
});

describe("an absent cost — how a host that drops nulls delivers one", () => {
  // ChatGPT removes null-valued keys from what it relays to an MCP App view, so an
  // unrated cost arrives with no key at all. Invariant 2 (`cost` is null exactly when
  // no call was rated) is what tells a dropped null from a cost that went missing.
  // Factories, not constants: the validator normalizes in place, so a shared object
  // would carry one test's written `cost: null` into the next.
  const unratedUsage = () => ({
    inference_calls: 1,
    rated_inference_calls: 0,
    nb_tokens_by_category: {},
    total_tokens: 0,
    subtree_inference_calls: 1,
    subtree_rated_inference_calls: 0,
    subtree_nb_tokens_by_category: {},
    subtree_total_tokens: 0,
  });
  const unratedModel = () => ({
    inference_model_name: "local-model",
    inference_model_id: "local-model",
    model_type: "llm",
    inference_calls: 1,
    rated_inference_calls: 0,
  });

  it("reads an absent cost on unrated calls as null, at every level", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = {
      ...unratedUsage(),
      by_model: [unratedModel()],
      subtree_by_model: [unratedModel()],
    };
    raw.usage = { total: unratedUsage(), unattributed: unratedUsage() };

    const spec = validateGraphSpec(raw);
    const usage = spec.nodes[0].usage;

    // `toBeNull`, not `toBeUndefined`: the value is WRITTEN, so a consumer testing
    // `cost === null` reads it as unrated rather than as a number.
    expect(usage?.cost).toBeNull();
    expect(usage?.subtree_cost).toBeNull();
    expect(usage?.by_model[0].cost).toBeNull();
    expect(usage?.subtree_by_model[0].cost).toBeNull();
    expect(spec.usage?.total.cost).toBeNull();
    expect(spec.usage?.unattributed.cost).toBeNull();
    expect(spec.usage?.unattributed.subtree_cost).toBeNull();
  });

  it("rejects an absent cost on rated calls rather than reading it as unrated", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = {
      ...unratedUsage(),
      rated_inference_calls: 1,
      subtree_rated_inference_calls: 1,
      subtree_cost: 0.0043,
    };
    expectInvalid(raw, "nodes[0].usage.cost");
  });

  it("rejects an absent subtree cost on rated subtree calls", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = {
      ...unratedUsage(),
      subtree_rated_inference_calls: 1,
    };
    expectInvalid(raw, "nodes[0].usage.subtree_cost");
  });

  it("rejects an absent model cost on rated calls to that model", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].usage = {
      ...unratedUsage(),
      by_model: [{ ...unratedModel(), rated_inference_calls: 1 }],
    };
    expectInvalid(raw, "nodes[0].usage.by_model[0].cost");
  });
});

describe("a failed node's problem document", () => {
  /** A spec whose one node failed with `error`, written as a runtime would. */
  function failedSpec(error: unknown): Record<string, unknown> {
    const raw = makeValidSpec();
    const node = (raw.nodes as Record<string, unknown>[])[0];
    node.status = "failed";
    node.error = error;
    return raw;
  }

  /** The problem the standard's own builder writes, as a plain JSON object. */
  function builtProblem(): Record<string, unknown> {
    return JSON.parse(
      JSON.stringify(
        buildProblem(
          "pipe.output_invalid",
          { pipe: "summarize", output_concept: "Summary", fields: ["title"] },
          { location: { pipe: "summarize", path: ["run", "summarize"] }, pipeline_run_id: "r1" },
        ),
      ),
    ) as Record<string, unknown>;
  }

  it("accepts the problem the standard's builder writes, members and all", () => {
    const problem = builtProblem();
    expect(isProblem(problem)).toBe(true);
    const spec = validateGraphSpec(failedSpec(problem));
    expect(spec.nodes[0].error).toEqual(problem);
  });

  it("keeps a runtime's own members and its unknown values as received", () => {
    const problem = {
      ...builtProblem(),
      domain: "a_domain_this_reader_does_not_know",
      next_step: { kind: "a_step_this_reader_does_not_know", detail: "Do the new thing." },
      stack: "Traceback",
    };
    const spec = validateGraphSpec(failedSpec(problem));
    expect(spec.nodes[0].error).toEqual(problem);
  });

  it("drops a null error, the way pydantic writes a node that did not fail", () => {
    const raw = makeValidSpec();
    (raw.nodes as Record<string, unknown>[])[0].error = null;
    const spec = validateGraphSpec(raw);
    expect("error" in spec.nodes[0]).toBe(false);
  });

  it("refuses the retired error shape, which is no problem document", () => {
    expectInvalid(
      failedSpec({ error_type: "PipeRunError", message: "It broke.", stack: null }),
      "nodes[0].error.type",
    );
  });

  it.each(["type", "title", "detail", "domain", "retry"])(
    "refuses a problem without its %s",
    (member) => {
      const problem = builtProblem();
      delete problem[member];
      expect(isProblem(problem)).toBe(false);
      expectInvalid(failedSpec(problem), `nodes[0].error.${member}`);
    },
  );

  it("refuses a problem without a code, or with an empty one", () => {
    const missing = builtProblem();
    delete missing.code;
    expectInvalid(failedSpec(missing), "nodes[0].error.code");
    expectInvalid(failedSpec({ ...builtProblem(), code: "" }), "nodes[0].error.code");
  });

  it("refuses a problem whose next step is absent or incomplete", () => {
    const missing = builtProblem();
    delete missing.next_step;
    expectInvalid(failedSpec(missing), "nodes[0].error.next_step");
    expectInvalid(
      failedSpec({ ...builtProblem(), next_step: { kind: "retry" } }),
      "nodes[0].error.next_step.detail",
    );
    expectInvalid(
      failedSpec({ ...builtProblem(), next_step: { detail: "Run it again." } }),
      "nodes[0].error.next_step.kind",
    );
  });

  it("refuses a malformed location, as the standard's client does", () => {
    for (const [location, path] of [
      [null, "nodes[0].error.location"],
      ["summarize", "nodes[0].error.location"],
      [{ pipe: 3 }, "nodes[0].error.location.pipe"],
      [{ pipe: "summarize", path: "run > summarize" }, "nodes[0].error.location.path"],
      [{ pipe: "summarize", path: ["run", 7] }, "nodes[0].error.location.path[1]"],
    ] as const) {
      const problem = { ...builtProblem(), location };
      expect(isProblem(problem)).toBe(false);
      expectInvalid(failedSpec(problem), path);
    }
  });

  it("accepts a problem that locates nothing", () => {
    const problem = builtProblem();
    delete problem.location;
    expect(validateGraphSpec(failedSpec(problem)).nodes[0].error).toEqual(problem);
  });
});

// ─── Meaning facts ───────────────────────────────────────────────────────────

describe("validateGraphSpec — meaning facts", () => {
  const concept = (facts: Record<string, unknown>) => ({
    code: "Assessment",
    domain_code: "demo",
    description: "An assessment",
    structure_class_name: "demo__Assessment",
    refines: null,
    ...facts,
  });
  const withConcept = (facts: Record<string, unknown>) => ({
    ...makeValidSpec(),
    concept_registry: { "demo.Assessment": concept(facts) },
  });
  const withSlot = (slot: Record<string, unknown>) => ({
    ...makeValidSpec(),
    pipe_registry: {
      "demo.summarize": {
        type: "PipeLLM",
        code: "summarize",
        domain_code: "demo",
        description: "Summarize",
        inputs: { text: { concept: concept({}), multiplicity: null, ...slot } },
        output: { concept: concept({}), multiplicity: null },
      },
    },
  });

  it("accepts every fact in the contract's shape", () => {
    const spec = withConcept({
      hints: { intent: "label", zzz: "custom" },
      unit: "EUR",
      fields: {
        decision: {
          hints: { part: "verdict" },
          choices: [{ value: "approve", label: "Approve", tone: "positive" }, { value: "deny" }],
        },
        amount: { unit: "EUR" },
      },
    });
    expect(() => validateGraphSpec(spec)).not.toThrow();
    expect(() => validateGraphSpec(withSlot({ hints: { role: "subject" } }))).not.toThrow();
  });

  it("drops a null fact rather than refusing the spec", () => {
    const spec = withConcept({ hints: null, unit: null, fields: null });
    const validated = validateGraphSpec(spec);
    expect(validated.concept_registry?.["demo.Assessment"]).not.toHaveProperty("hints");
    expect(validated.concept_registry?.["demo.Assessment"]).not.toHaveProperty("fields");
  });

  it("refuses hints that are not a map of words", () => {
    expectInvalid(withConcept({ hints: ["subject"] }), "concept_registry.demo.Assessment.hints");
    expectInvalid(
      withConcept({ hints: { intent: 3 } }),
      "concept_registry.demo.Assessment.hints.intent",
    );
    expectInvalid(withSlot({ hints: "subject" }), "pipe_registry.demo.summarize.inputs.text.hints");
  });

  it("refuses a unit that is not a string", () => {
    expectInvalid(withConcept({ unit: 3 }), "concept_registry.demo.Assessment.unit");
    expectInvalid(
      withConcept({ fields: { amount: { unit: true } } }),
      "concept_registry.demo.Assessment.fields.amount.unit",
    );
  });

  it("refuses fields and choices of the wrong shape", () => {
    expectInvalid(withConcept({ fields: [] }), "concept_registry.demo.Assessment.fields");
    expectInvalid(
      withConcept({ fields: { decision: "verdict" } }),
      "concept_registry.demo.Assessment.fields.decision",
    );
    expectInvalid(
      withConcept({ fields: { decision: { choices: { value: "a" } } } }),
      "concept_registry.demo.Assessment.fields.decision.choices",
    );
    expectInvalid(
      withConcept({ fields: { decision: { choices: [{ label: "A" }] } } }),
      "concept_registry.demo.Assessment.fields.decision.choices[0].value",
    );
    expectInvalid(
      withConcept({ fields: { decision: { choices: [{ value: "a", tone: 1 }] } } }),
      "concept_registry.demo.Assessment.fields.decision.choices[0].tone",
    );
  });

  it("accepts file formats, and a pipe's action and hints, in the contract's shape", () => {
    expect(() =>
      validateGraphSpec(
        withConcept({ file_formats: ["pdf", "docx"], fields: { scan: { file_formats: ["png"] } } }),
      ),
    ).not.toThrow();
    const spec = withSlot({ file_formats: ["pdf", "unknown-token"] });
    const pipe = (spec.pipe_registry as Record<string, Record<string, unknown>>)["demo.summarize"];
    pipe.action = "Summarize the text";
    pipe.hints = { task: "summarization", zzz: "kept" };
    (pipe.output as Record<string, unknown>).file_formats = ["docx"];
    const validated = validateGraphSpec(spec);
    expect(validated.pipe_registry?.["demo.summarize"]).toMatchObject({
      action: "Summarize the text",
      hints: { task: "summarization", zzz: "kept" },
    });
  });

  it("refuses file formats that are not a list of tokens", () => {
    expectInvalid(
      withConcept({ file_formats: "pdf" }),
      "concept_registry.demo.Assessment.file_formats",
    );
    expectInvalid(
      withConcept({ fields: { scan: { file_formats: [3] } } }),
      "concept_registry.demo.Assessment.fields.scan.file_formats[0]",
    );
    expectInvalid(
      withSlot({ file_formats: { pdf: true } }),
      "pipe_registry.demo.summarize.inputs.text.file_formats",
    );
  });

  it("refuses a pipe's hints that are not a map of words, and drops an unusable action", () => {
    const spec = withSlot({});
    const pipe = (spec.pipe_registry as Record<string, Record<string, unknown>>)["demo.summarize"];
    pipe.hints = { stakes: 1 };
    expectInvalid(spec, "pipe_registry.demo.summarize.hints.stakes");
    pipe.hints = null;
    for (const unusable of [null, "", "  ", 3]) {
      pipe.action = unusable;
      expect(
        validateGraphSpec(structuredClone(spec)).pipe_registry?.["demo.summarize"],
      ).not.toHaveProperty("action");
    }
  });

  it("drops a value that is not a word under a hint key the standard does not define", () => {
    const spec = withSlot({ hints: { role: "subject", weight: 2 } });
    const pipe = (spec.pipe_registry as Record<string, Record<string, unknown>>)["demo.summarize"];
    pipe.hints = { stakes: "high", owner: { team: "legal" } };
    const conceptSpec = withConcept({ hints: { intent: "label", score: [1, 2] } });
    const validated = validateGraphSpec(spec).pipe_registry?.["demo.summarize"];
    expect(validated?.hints).toEqual({ stakes: "high" });
    expect(validated?.inputs.text.hints).toEqual({ role: "subject" });
    expect(validateGraphSpec(conceptSpec).concept_registry?.["demo.Assessment"]?.hints).toEqual({
      intent: "label",
    });
  });

  it("drops a hints table left with no word, so it is absent as when the method states none", () => {
    const spec = withSlot({ hints: { weight: 2 } });
    const pipe = (spec.pipe_registry as Record<string, Record<string, unknown>>)["demo.summarize"];
    pipe.hints = { owner: { team: "legal" } };
    const validated = validateGraphSpec(spec).pipe_registry?.["demo.summarize"];
    expect(validated).not.toHaveProperty("hints");
    expect(validated?.inputs.text).not.toHaveProperty("hints");
    const conceptSpec = withConcept({ hints: { score: [1, 2] } });
    expect(validateGraphSpec(conceptSpec).concept_registry?.["demo.Assessment"]).not.toHaveProperty(
      "hints",
    );
  });

  it("checks the facts of a concept a pipe embeds too", () => {
    const spec = withSlot({});
    const pipe = (spec.pipe_registry as Record<string, { output: { concept: object } }>)[
      "demo.summarize"
    ];
    pipe.output.concept = concept({ unit: 7 });
    expectInvalid(spec, "pipe_registry.demo.summarize.output.concept.unit");
  });
});

describe("validateGraphSpec — default readings", () => {
  const readings = { mainPipe: "a.b", sites: {}, pipes: {}, inputs: [], values: {} };

  it("keeps the readings a spec carries", () => {
    const spec = validateGraphSpec({ ...makeValidSpec(), readings });
    expect(spec.readings).toEqual(readings);
  });

  it("drops null readings, the way a writer omits them", () => {
    const spec = validateGraphSpec({ ...makeValidSpec(), readings: null });
    expect("readings" in spec).toBe(false);
  });

  it("refuses a malformed entry the readings join would dereference", () => {
    // A real method's readings, each mutated where the join reads it.
    const real = buildStaticGraphSpecFromToml(`
domain = "t"
main_pipe = "main"
[pipe.main]
type = "PipeLLM"
description = "Main"
inputs = { text = "Text" }
output = "Text"
prompt = "@text"
`).spec.readings;
    /** The readings loosely typed, so a test can break them where the join reads. */
    interface Loose {
      inputs: unknown[];
      values: Record<string, Record<string, unknown>>;
      pipes: Record<string, unknown>;
      sites: Record<string, Record<string, Record<string, unknown>>>;
    }
    const mutated = (mutate: (readings: Loose) => void) => {
      const copy = JSON.parse(JSON.stringify(real)) as Loose;
      mutate(copy);
      return { ...makeValidSpec(), readings: copy };
    };
    const first = (map: Record<string, unknown>) => Object.keys(map)[0];
    expectInvalid(
      mutated((r) => (r.inputs = [null])),
      "readings.inputs[0]",
    );
    expectInvalid(
      mutated((r) => (r.inputs = [{ name: "x" }])),
      "readings.inputs[0].role",
    );
    expectInvalid(
      mutated((r) => (r.values[first(r.values)] = {})),
      `readings.values[${JSON.stringify(first(real?.values ?? {}))}].name`,
    );
    expectInvalid(
      mutated((r) => (r.pipes[first(r.pipes)] = {})),
      `readings.pipes[${JSON.stringify(first(real?.pipes ?? {}))}].sites`,
    );
    expectInvalid(
      mutated((r) => (r.sites[first(r.sites)] = {})),
      `readings.sites[${JSON.stringify(first(real?.sites ?? {}))}].stage`,
    );
    expectInvalid(
      mutated((r) => (r.sites[first(r.sites)].stage.source = { from: "derived" })),
      `readings.sites[${JSON.stringify(first(real?.sites ?? {}))}].stage.source.rule`,
    );
    expectInvalid(
      mutated((r) => delete r.values[first(r.values)].makers),
      `readings.values[${JSON.stringify(first(real?.values ?? {}))}].makers`,
    );
  });

  it("refuses readings that are not the package's shape", () => {
    expectInvalid({ ...makeValidSpec(), readings: [] }, "readings");
    expectInvalid({ ...makeValidSpec(), readings: { ...readings, sites: null } }, "readings.sites");
    expectInvalid({ ...makeValidSpec(), readings: { ...readings, inputs: {} } }, "readings.inputs");
  });
});
