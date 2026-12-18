import { describe, expect, it } from "vitest";
import type {
  ConceptInfo,
  PipeBatchBlueprint,
  PipeBlueprintUnion,
  PipeSequenceBlueprint,
} from "@graph/types";
import { DRY_SIMPLE_BATCH } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/dry/pipeline_08";
import {
  REVIEW_FILINGS_REGISTRY,
  VET_COMPANY_REGISTRY,
} from "@timeline/react/__stories__/methodRegistries";
import { WORKED_EXAMPLE_SNAPSHOT } from "@timeline/react/__stories__/recordedRuns";
import { buildInvocationTree, type InvocationTreeNode } from "@timeline/invocationTree";
import {
  contractStepNumbers,
  isPlumbingBatch,
  isPlumbingBranch,
  isPlumbingRef,
  joinBatch,
  joinedSequence,
  pipeOf,
  qualifyPipeCode,
  sequenceOf,
  stepAt,
  stepNumberOf,
  stepsAfter,
  titleOf,
  type TimelinePipeRegistry,
} from "../registryJoin";

const RUN_GRAPH_REGISTRY: TimelinePipeRegistry = DRY_SIMPLE_BATCH.pipe_registry ?? {};

/** A registry without one of its pipes. */
function without(registry: TimelinePipeRegistry, pipeRef: string): TimelinePipeRegistry {
  return Object.fromEntries(Object.entries(registry).filter(([ref]) => ref !== pipeRef));
}

function vetCompany(): PipeSequenceBlueprint {
  const sequence = sequenceOf(VET_COMPANY_REGISTRY, "diligence.vet_company");
  if (!sequence) throw new Error("the vetting method has no vet_company sequence");
  return sequence;
}

/** The worked example's tree, and a node of it by path. */
function workedNode(path: string): InvocationTreeNode {
  const find = (nodes: InvocationTreeNode[]): InvocationTreeNode | undefined => {
    for (const node of nodes) {
      if (node.invocation.path === path) return node;
      const found = find(node.children);
      if (found) return found;
    }
    return undefined;
  };
  const node = find(buildInvocationTree(WORKED_EXAMPLE_SNAPSHOT));
  if (!node) throw new Error(`no node at ${path}`);
  return node;
}

describe("qualifyPipeCode", () => {
  it("qualifies a bare code with the domain and keeps a full ref", () => {
    expect(qualifyPipeCode("extract_filings", "filings")).toBe("filings.extract_filings");
    expect(qualifyPipeCode("other.extract", "filings")).toBe("other.extract");
    expect(qualifyPipeCode("extract", "")).toBe("extract");
  });
});

describe("pipeOf and sequenceOf", () => {
  it("find a pipe by its ref, and nothing without a registry or the pipe", () => {
    expect(pipeOf(REVIEW_FILINGS_REGISTRY, "filings.read_filing")?.description).toBe(
      "Read the filing",
    );
    expect(pipeOf(undefined, "filings.read_filing")).toBeNull();
    expect(pipeOf(REVIEW_FILINGS_REGISTRY, "filings.missing")).toBeNull();
    expect(pipeOf(REVIEW_FILINGS_REGISTRY, "constructor")).toBeNull();
  });

  it("find only a sequence as a sequence", () => {
    expect(sequenceOf(REVIEW_FILINGS_REGISTRY, "filings.review_filings")?.code).toBe(
      "review_filings",
    );
    expect(sequenceOf(REVIEW_FILINGS_REGISTRY, "filings.read_filing")).toBeNull();
  });
});

describe("step numbering", () => {
  it("counts a binding step and skips the binding of a dotted batch_over", () => {
    const sequence = vetCompany();
    expect(stepAt(sequence, 1)).toBeNull();
    expect(stepAt(sequence, 2)?.pipeRef).toBe("diligence.gather_sources");
    expect(stepAt(sequence, 3)?.pipeRef).toBe("diligence.compile_dossier");
    const batching = stepAt(sequence, 4);
    expect(batching?.pipeRef).toBe("diligence.verify_claim");
    expect(batching?.spec.batch_params?.input_item_stuff_name).toBe("claim");
    expect(stepAt(sequence, 6)?.pipeRef).toBe("diligence.write_memo");
    expect(stepAt(sequence, 7)).toBeNull();
  });

  it("lists the pipe steps after a step, binding steps left out", () => {
    const sequence = vetCompany();
    expect(stepsAfter(sequence, 0).map((step) => step.number)).toEqual([2, 3, 4, 5, 6]);
    expect(stepsAfter(sequence, 4).map((step) => step.pipeRef)).toEqual([
      "diligence.weigh_risks",
      "diligence.write_memo",
    ]);
    expect(stepsAfter(sequence, 6)).toEqual([]);
  });

  it("maps each entry of the steps to its number, the dotted batch_over's binding to none", () => {
    const sequence = vetCompany();
    const numbers = contractStepNumbers(sequence);
    expect(numbers).toHaveLength(sequence.sequential_sub_pipes.length);
    const dotted = sequence.sequential_sub_pipes.findIndex(
      (spec) => "is_dotted_batch_over" in spec && spec.is_dotted_batch_over === true,
    );
    expect(dotted).toBeGreaterThanOrEqual(0);
    expect(numbers[dotted]).toBeNull();
    expect(numbers.filter((number) => number !== null)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(numbers.indexOf(4)).toBe(dotted + 1);
  });

  it("reads a run graph's full refs as they are", () => {
    const sequence = sequenceOf(RUN_GRAPH_REGISTRY, "document_batch.batch_ocr_pipeline");
    if (!sequence) throw new Error("no sequence in the run graph's registry");
    expect(stepAt(sequence, 2)?.pipeRef).toBe("document_batch.summarize_page");
  });

  it("reads a node's step number off its path", () => {
    expect(stepNumberOf(workedNode("filings.review_filings/step_3"))).toBe(3);
    expect(stepNumberOf(workedNode("filings.review_filings/step_3/item_2"))).toBeNull();
    expect(stepNumberOf(workedNode("filings.review_filings"))).toBeNull();
  });
});

describe("joinedSequence", () => {
  it("joins a sequence that agrees with what ran under it, a batching step included", () => {
    const root = workedNode("filings.review_filings");
    expect(joinedSequence(REVIEW_FILINGS_REGISTRY, root)?.code).toBe("review_filings");
  });

  it("refuses a sequence of another version, and a registry that lacks it", () => {
    const root = workedNode("filings.review_filings");
    const reordered = {
      ...REVIEW_FILINGS_REGISTRY,
      "filings.review_filings": {
        ...(REVIEW_FILINGS_REGISTRY["filings.review_filings"] as PipeSequenceBlueprint),
        sequential_sub_pipes: [{ pipe_code: "choose_depth" }, { pipe_code: "extract_filings" }],
      },
    } as TimelinePipeRegistry;
    expect(joinedSequence(reordered, root)).toBeNull();
    const shorter = {
      ...REVIEW_FILINGS_REGISTRY,
      "filings.review_filings": {
        ...(REVIEW_FILINGS_REGISTRY["filings.review_filings"] as PipeSequenceBlueprint),
        sequential_sub_pipes: [{ pipe_code: "extract_filings" }],
      },
    } as TimelinePipeRegistry;
    expect(joinedSequence(shorter, root)).toBeNull();
    expect(joinedSequence(undefined, root)).toBeNull();
    expect(joinedSequence({}, root)).toBeNull();
  });
});

describe("titleOf", () => {
  it("titles by the description, else by the humanized code", () => {
    expect(titleOf(REVIEW_FILINGS_REGISTRY, "filings.extract_filings", "extract_filings")).toEqual({
      title: "Extract the filings from the document",
      source: "description",
    });
    expect(titleOf(undefined, "filings.extract_filings", "extract_filings")).toEqual({
      title: "Extract filings",
      source: "code",
    });
  });
});

describe("joinBatch", () => {
  const batchNode = () => workedNode("filings.review_filings/step_3");
  const reviewFilings = () =>
    sequenceOf(REVIEW_FILINGS_REGISTRY, "filings.review_filings") as PipeSequenceBlueprint;

  it("names a batch after its branch and item, from the batch the registry holds", () => {
    expect(joinBatch(REVIEW_FILINGS_REGISTRY, batchNode(), null)).toEqual({
      branchRef: "filings.summarize_filing",
      title: { title: "Summarize a filing", source: "description" },
      itemName: "filing",
    });
  });

  it("falls back to the parent sequence's step when the registry lacks the batch", () => {
    const withoutBatch = without(REVIEW_FILINGS_REGISTRY, "filings.summarize_filing_batch");
    expect(joinBatch(withoutBatch, batchNode(), reviewFilings())).toEqual({
      branchRef: "filings.summarize_filing",
      title: { title: "Summarize a filing", source: "description" },
      itemName: "filing",
    });
  });

  it("falls back to the pipe its items run, then to the batch's own code, never its description", () => {
    expect(joinBatch(undefined, batchNode(), null)).toEqual({
      branchRef: "filings.summarize_filing",
      title: { title: "Summarize filing", source: "code" },
      itemName: null,
    });
    const unfanned: InvocationTreeNode = { ...batchNode(), children: [] };
    expect(joinBatch(undefined, unfanned, null)).toEqual({
      branchRef: null,
      title: { title: "Summarize filing batch", source: "code" },
      itemName: null,
    });
  });

  it("titles the branch by its humanized code when the registry lacks the branch", () => {
    const withoutBranch = without(REVIEW_FILINGS_REGISTRY, "filings.summarize_filing");
    expect(joinBatch(withoutBranch, batchNode(), null).title).toEqual({
      title: "Summarize filing",
      source: "code",
    });
  });

  it("qualifies a run graph's batch branch and reads its item", () => {
    const batch = RUN_GRAPH_REGISTRY["document_batch.summarize_page_batch"] as PipeBatchBlueprint;
    expect(batch.description).toMatch(/^Batch processing for/);
    const node: InvocationTreeNode = {
      invocation: {
        path: "document_batch.batch_ocr_pipeline/step_2",
        pipe_code: "summarize_page_batch",
        pipe_ref: "document_batch.summarize_page_batch",
        pipe_type: "PipeBatch",
        status: "running",
        started_at: "2026-10-12T09:30:00Z",
        ended_at: null,
      },
      order: 1,
      segment: { kind: "step", ordinal: 2, raw: "step_2" },
      parentPath: "document_batch.batch_ocr_pipeline",
      children: [],
    };
    expect(joinBatch(RUN_GRAPH_REGISTRY, node, null)).toEqual({
      branchRef: "document_batch.summarize_page",
      title: { title: "Summarize a single page", source: "description" },
      itemName: "page",
    });
  });
});

describe("isPlumbingRef", () => {
  const concept = (code: string, refines: string | null): ConceptInfo => ({
    code,
    domain_code: "legal",
    description: code,
    structure_class_name: code,
    refines,
  });
  const func = (code: string, output: ConceptInfo, input?: ConceptInfo): PipeBlueprintUnion => ({
    type: "PipeFunc",
    pipe_category: "PipeOperator",
    code,
    domain_code: "legal",
    description: code,
    inputs: input ? { source: { concept: input } } : {},
    output: { concept: output },
  });

  it("follows a bare refinement through the concepts the registry's pipes declare", () => {
    const scan = concept("Scan", "native.Image");
    const notes = concept("Notes", "native.Text");
    const registry: TimelinePipeRegistry = {
      "legal.sign": func("sign", concept("Signed", "Scan"), scan),
      "legal.tidy": func("tidy", concept("Tidy", "Notes"), notes),
      "legal.guess": func("guess", concept("Guess", "Unknown")),
    };
    // Refines Scan, which refines native.Image: it writes a file, so it is a step.
    expect(isPlumbingRef(registry, "legal.sign", "PipeFunc")).toBe(false);
    // Refines Notes, which refines native.Text: plumbing.
    expect(isPlumbingRef(registry, "legal.tidy", "PipeFunc")).toBe(true);
    // A refinement the registry cannot follow is shown, never hidden on a guess.
    expect(isPlumbingRef(registry, "legal.guess", "PipeFunc")).toBe(false);
    expect(isPlumbingRef(registry, "legal.missing", "PipeFunc")).toBe(false);
    expect(isPlumbingRef(registry, "legal.any", "PipeCompose")).toBe(true);
  });
});

describe("a batch over plumbing", () => {
  const LINE: ConceptInfo = {
    code: "Line",
    domain_code: "books",
    description: "A line",
    structure_class_name: "Line",
    refines: "native.Text",
  };
  const compose = (code: string, activity?: string): PipeBlueprintUnion => ({
    type: "PipeCompose",
    pipe_category: "PipeOperator",
    category: "text",
    code,
    domain_code: "books",
    description: `Compose ${code}`,
    ...(activity ? { activity } : {}),
    inputs: {},
    output: { concept: LINE },
  });
  const batch = (code: string, branch: string, activity?: string): PipeBlueprintUnion => ({
    type: "PipeBatch",
    pipe_category: "PipeController",
    code,
    domain_code: "books",
    description: `Batch processing for ${branch}`,
    ...(activity ? { activity } : {}),
    inputs: {},
    output: { concept: LINE },
    branch_pipe_code: branch,
    batch_params: { input_list_stuff_name: "lines", input_item_stuff_name: "line" },
  });
  const registry: TimelinePipeRegistry = {
    "books.check_line": compose("check_line"),
    "books.word_line": compose("word_line", "Wording each line"),
    "books.check_batch": batch("check_batch", "check_line"),
    "books.named_batch": batch("named_batch", "check_line", "Checking every line"),
    "books.word_batch": batch("word_batch", "word_line"),
    "books.outer_batch": batch("outer_batch", "check_batch"),
    "books.self_batch": batch("self_batch", "self_batch"),
  };

  function batchNode(pipeRef: string, itemType = "PipeCompose"): InvocationTreeNode {
    const at = (path: string, ref: string, type: string) => ({
      path,
      pipe_code: ref.split(".").pop() ?? ref,
      pipe_ref: ref,
      pipe_type: type,
      status: "succeeded" as const,
      started_at: "2026-10-12T09:30:00Z",
      ended_at: "2026-10-12T09:30:05Z",
    });
    return {
      invocation: at("books.post/step_2", pipeRef, "PipeBatch"),
      order: 0,
      segment: { kind: "step", ordinal: 2, raw: "step_2" },
      parentPath: "books.post",
      children: [
        {
          invocation: at("books.post/step_2/item_1", "books.check_line", itemType),
          order: 1,
          segment: { kind: "item", ordinal: 1, raw: "item_1" },
          parentPath: "books.post/step_2",
          children: [],
        },
      ],
    };
  }

  it("is plumbing when its branch is and neither states an activity", () => {
    expect(isPlumbingBatch(registry, batchNode("books.check_batch"), null)).toBe(true);
    expect(isPlumbingRef(registry, "books.check_batch", "PipeBatch")).toBe(true);
  });

  it("is a step when the batch states an activity, and not for its branch's", () => {
    expect(isPlumbingBatch(registry, batchNode("books.named_batch"), null)).toBe(false);
    expect(isPlumbingRef(registry, "books.word_batch", "PipeBatch")).toBe(true);
  });

  it("is a step when the batch states only an action", () => {
    const named = { ...batch("acted_batch", "check_line"), action: "Check every line" };
    const withAction: TimelinePipeRegistry = { ...registry, "books.acted_batch": named };
    expect(isPlumbingRef(withAction, "books.acted_batch", "PipeBatch")).toBe(false);
  });

  it("keeps a step whose hints ask for emphasis, as the graph keeps its card", () => {
    const stamped = { ...compose("stamp_line"), hints: { stakes: "high" } };
    const keyed = { ...compose("key_line"), hints: { focus: "key" } };
    const minor = { ...compose("minor_line"), hints: { focus: "minor" } };
    const flagged = { ...batch("flagged_batch", "check_line"), hints: { stakes: "high" } };
    const emphasis: TimelinePipeRegistry = {
      ...registry,
      "books.stamp_line": stamped,
      "books.key_line": keyed,
      "books.minor_line": minor,
      "books.flagged_batch": flagged,
      "books.over_stamped": batch("over_stamped", "stamp_line"),
    };
    expect(isPlumbingRef(emphasis, "books.stamp_line", "PipeCompose")).toBe(false);
    expect(isPlumbingRef(emphasis, "books.key_line", "PipeCompose")).toBe(false);
    expect(isPlumbingRef(emphasis, "books.minor_line", "PipeCompose")).toBe(true);
    // A batch flagged itself, or batching a flagged step, is kept too.
    expect(isPlumbingBatch(emphasis, batchNode("books.flagged_batch"), null)).toBe(false);
    expect(isPlumbingRef(emphasis, "books.flagged_batch", "PipeBatch")).toBe(false);
    expect(isPlumbingRef(emphasis, "books.over_stamped", "PipeBatch")).toBe(false);
  });

  it("follows a batch whose branch is a batch, and ends on one that names itself", () => {
    expect(isPlumbingRef(registry, "books.outer_batch", "PipeBatch")).toBe(true);
    expect(isPlumbingRef(registry, "books.self_batch", "PipeBatch")).toBe(false);
  });

  it("reads the branch's type off its items, over the registry's", () => {
    expect(isPlumbingBatch(registry, batchNode("books.check_batch", "PipeLLM"), null)).toBe(false);
    expect(isPlumbingBatch(undefined, batchNode("books.check_batch"), null)).toBe(true);
    expect(isPlumbingBatch(undefined, batchNode("books.check_batch", "PipeLLM"), null)).toBe(false);
    const unfanned = { ...batchNode("books.check_batch"), children: [] };
    expect(isPlumbingBatch(undefined, unfanned, null)).toBe(false);
  });

  it("judges a batching step by the pipe it batches, and shows one the registry lacks", () => {
    expect(isPlumbingBranch(registry, "books.check_line")).toBe(true);
    expect(isPlumbingBranch(registry, "books.word_line")).toBe(true);
    expect(isPlumbingBranch(registry, "books.missing")).toBe(false);
    expect(isPlumbingBranch(undefined, "books.check_line")).toBe(false);
  });
});
