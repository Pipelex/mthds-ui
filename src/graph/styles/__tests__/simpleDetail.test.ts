import { describe, it, expect } from "vitest";
import type { GraphSpec, GraphSpecMode } from "@graph/types";
import {
  NODE_TYPE_SIMPLE_DECISION,
  NODE_TYPE_SIMPLE_FRAME,
  NODE_TYPE_SIMPLE_STEP,
  STEP_CATEGORY,
  stuffNodeId,
} from "@graph/types";
import { findStuffByDigest } from "@graph/stuffLookup";
import { applyStatusOverrides } from "@graph/react";
import { toAppNodes } from "@graph/react/rfTypes";
import { makeEmptyBindingSpec, makeMinimalSpec, makeNestedSpec } from "@graph/__tests__/testUtils";
import {
  LIVE_CV_ANALYZER,
  LIVE_CV_BATCH_SCREENING,
  LIVE_EMAIL_TRIAGE,
} from "@graph/react/viewer/__stories__/liveGraphSpec";
import { withStoredTextMembers } from "@graph/react/viewer/__stories__/storedTextSpec";
import { reviewSpec } from "@graph/react/viewer/__stories__/styleReviewFixtures";
import type { ReviewFixtureId } from "@graph/react/viewer/__stories__/styleReviewFixtures";
import { buildSimpleNodeDetail } from "../simpleDetail";
import { simpleValueTitle } from "../simpleStyle";
import type {
  SimpleArrowDetail,
  SimpleDecisionDetail,
  SimpleDetail,
  SimpleDetailInput,
  SimpleFrameDetail,
  SimpleStepDetail,
  SimpleValueDetail,
} from "../simpleDetail";
import type { StyleProjection } from "../stylePipelines";
import { everyGroup, projectStyle } from "./styleTestUtils";

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

function sameOutcomeKeys(a: readonly (string | null)[], b: readonly (string | null)[]): boolean {
  return a.length === b.length && a.every((key) => b.includes(key));
}

/**
 * A spec drawn in the simple style with every group unfolded, and what the
 * panel reads from it: these tests are about what an unfolded group shows.
 */
function drawn(
  spec: GraphSpec,
  opened: readonly string[] = everyGroup(spec),
): { projection: StyleProjection; input: SimpleDetailInput } {
  const projection = projectStyle(spec, "simple", [], opened);
  return {
    projection,
    input: {
      graphspec: spec,
      nodes: projection.nodes,
      edges: projection.edges,
      valueFlows: projection.valueFlows ?? new Map(),
      runs: projection.runs ?? new Map(),
      absorbedRuns: projection.absorbedRuns ?? new Map(),
      frameContents: projection.analysis?.containmentTree ?? {},
    },
  };
}

function fixture(id: ReviewFixtureId, mode: GraphSpecMode) {
  return drawn(reviewSpec(id, mode));
}

function nodeIdByTitle(projection: StyleProjection, title: string): string {
  const node = projection.nodes.find((n) => n.data.simple?.title === title);
  if (!node) throw new Error(`no node titled "${title}"`);
  return node.id;
}

function detailOf<K extends SimpleDetail["kind"]>(
  input: SimpleDetailInput,
  id: string,
  kind: K,
): Extract<SimpleDetail, { kind: K }> {
  const edge = input.edges.find((e) => e.id === id);
  const detail = buildSimpleNodeDetail(
    input,
    kind === "arrow"
      ? { kind: "arrow", source: edge?.source ?? "", target: edge?.target ?? "" }
      : { kind: "node", id },
  );
  if (detail?.kind !== kind)
    throw new Error(`expected a ${kind}, got ${detail?.kind ?? "nothing"}`);
  return detail as Extract<SimpleDetail, { kind: K }>;
}

const titles = (links: readonly { title: string }[]) => links.map((l) => l.title);

describe("the simple projection: what each arrow carries", () => {
  it("tags every arrow of a sequence with the value it carries", () => {
    const { projection } = fixture("SIMPLE_SEQUENCE", "live");
    expect(projection.edges.length).toBeGreaterThan(0);
    for (const edge of projection.edges) {
      expect(edge.carries?.length).toBe(1);
    }
  });

  it("carries the value through a decision, on both of its arrows", () => {
    const { projection, input } = fixture("SIMPLE_CONDITION", "live");
    const decision = nodeIdByTitle(projection, "Route based on detected language");
    const into = projection.edges.find((e) => e.target === decision);
    const out = projection.edges.find((e) => e.source === decision);
    expect(into?.carries).toEqual(out?.carries);
    const arrow = detailOf(input, out?.id ?? "", "arrow");
    expect(arrow.outcome).toBe("French");
    expect(titles(arrow.values)).toEqual(["Classified"]);
  });

  it("carries only the run drawn's copy of a value a batch hands each item", () => {
    const { projection } = fixture("BATCH_WITH_INNER_SEQ", "live");
    const format = nodeIdByTitle(projection, "Format enriched record entry");
    for (const edge of projection.edges.filter((e) => e.target === format)) {
      expect(edge.carries).toHaveLength(1);
    }
  });

  it("carries one copy of each value whatever order the spec lists a batch's runs in", () => {
    // A concurrent batch numbers its runs by when each started, so a later
    // item's run can come first in the spec.
    const spec = structuredClone(reviewSpec("BATCH_WITH_INNER_SEQ", "live"));
    spec.nodes.reverse();
    const { projection } = drawn(spec);
    for (const edge of projection.edges) {
      const names = (edge.carries ?? []).map((d) => findStuffByDigest(spec, d)?.item.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });
});

describe("the simple projection: where each value goes", () => {
  it("names the steps of a batch as the readers of the list it repeats over", () => {
    const { projection, input } = fixture("SIMPLE_BATCH", "live");
    const extract = detailOf(
      input,
      nodeIdByTitle(projection, "Extract pages from document"),
      "step",
    );
    expect(titles(extract.produces[0].to)).toEqual(["Summarize a single page"]);
  });

  it("names the final output as the reader of the value it is", () => {
    const { projection } = fixture("SIMPLE_SEQUENCE", "live");
    const output = projection.nodes.find((n) => n.data.stuffRole === "output");
    const digest = output?.data.stuffDigest ?? "";
    expect(projection.valueFlows?.get(digest)?.to).toEqual([stuffNodeId(digest)]);
  });

  it("maps a step drawn once for each item to every run it stands for", () => {
    const { projection } = fixture("BATCH_WITH_INNER_SEQ", "live");
    const search = nodeIdByTitle(projection, "Search for additional details about a record");
    expect(projection.runs?.get(search)).toHaveLength(3);
  });
});

describe("buildSimpleNodeDetail: a step", () => {
  it("says what it uses and produces, where each comes from and goes, and what it is asked", () => {
    const { projection, input } = fixture("SIMPLE_SEQUENCE", "live");
    const step = detailOf(input, nodeIdByTitle(projection, "Analyze extracted content"), "step");
    expect(step.category).toBe(STEP_CATEGORY.AI);
    expect(step.uses.map((v) => v.title)).toEqual(["Pages"]);
    expect(titles(step.uses[0].from)).toEqual(["Extract pages from document"]);
    expect(step.produces.map((v) => v.title)).toEqual(["Analysis"]);
    expect(titles(step.produces[0].to)).toEqual(["Format analysis into final report"]);
    expect(step.instructions?.category).toBe(STEP_CATEGORY.AI);
    expect(step.instructions?.text.length).toBeGreaterThan(0);
  });

  it("leaves the step itself out of its own values' links", () => {
    const { projection, input } = fixture("SIMPLE_SEQUENCE", "live");
    const id = nodeIdByTitle(projection, "Analyze extracted content");
    const step = detailOf(input, id, "step");
    for (const value of [...step.uses, ...step.produces]) {
      expect([...value.from, ...value.to].map((l) => l.nodeId)).not.toContain(id);
    }
  });

  it("names a value by its concept's description and keeps its payload's location", () => {
    const { projection, input } = fixture("SIMPLE_SEQUENCE", "live");
    const step = detailOf(input, nodeIdByTitle(projection, "Analyze extracted content"), "step");
    const analysis = step.produces[0];
    expect(analysis.description).toBe("An analytical assessment of content");
    expect(analysis.location?.producerPipeRef).toBeDefined();
  });

  it("says how long it took in a run, and nothing of a run in a static graph", () => {
    const live = fixture("SIMPLE_SEQUENCE", "live");
    const step = detailOf(
      live.input,
      nodeIdByTitle(live.projection, "Analyze extracted content"),
      "step",
    );
    expect(step.run?.status).toBe("succeeded");
    expect(step.run?.durationSeconds).toBeGreaterThan(0);
    expect(step.run?.tally).toBeUndefined();

    const still = fixture("SIMPLE_SEQUENCE", "static");
    const stillStep = still.projection.nodes.find((n) => n.type === NODE_TYPE_SIMPLE_STEP);
    expect(detailOf(still.input, stillStep?.id ?? "", "step").run).toBeUndefined();
  });

  it("says nothing of a run in a dry run's graph, whose statuses and timings are mocks", () => {
    const { projection, input } = fixture("BATCH_WITH_INNER_SEQ", "dry");
    const step = detailOf(
      input,
      nodeIdByTitle(projection, "Search for additional details about a record"),
      "step",
    );
    expect(step.run).toBeUndefined();
    const frame = projection.nodes.find((n) => n.type === NODE_TYPE_SIMPLE_FRAME);
    if (!frame) throw new Error("the fixture no longer draws a frame");
    const frameDetail = detailOf(input, frame.id, "frame");
    expect(frameDetail.run).toBeUndefined();
    expect(frameDetail.items).toBeUndefined();
  });

  it("says what a host's statusMap gave a dry run's step, and counts no mock runs", () => {
    const { projection, input } = fixture("BATCH_WITH_INNER_SEQ", "dry");
    const stepId = nodeIdByTitle(projection, "Search for additional details about a record");
    const code = projection.nodes.find((n) => n.id === stepId)?.data.pipeCode;
    if (!code) throw new Error("the step has no pipe code");
    const nodes = applyStatusOverrides(toAppNodes(projection.nodes), { [code]: "running" });
    // As the viewer hands the panel its drawn nodes (`styleDetailPanels.tsx`).
    const drawnNodes = nodes.map((n) => ({ id: n.id, type: n.type ?? "", data: n.data }));
    const step = detailOf({ ...input, nodes: drawnNodes }, stepId, "step");
    expect(step.run).toEqual({ status: "running", runs: 3 });
  });

  it("counts the runs of a step a batch ran once per item, rather than timing one", () => {
    const { projection, input } = fixture("BATCH_WITH_INNER_SEQ", "live");
    const step = detailOf(
      input,
      nodeIdByTitle(projection, "Search for additional details about a record"),
      "step",
    );
    expect(step.run?.tally).toEqual({ total: 3, byStatus: { succeeded: 3 } });
    expect(step.run?.durationSeconds).toBeUndefined();
  });

  it("shows the problem of a batch item that failed, though another item is the one drawn", () => {
    const spec = structuredClone(reviewSpec("BATCH_WITH_INNER_SEQ", "live"));
    const title = "Search for additional details about a record";
    const before = drawn(spec).projection;
    const drawnId = nodeIdByTitle(before, title);
    const laterId = before.runs?.get(drawnId)?.find((id) => id !== drawnId);
    const later = spec.nodes.find((n) => n.id === laterId);
    const problem = makeEmptyBindingSpec("failed").nodes.find((n) => n.error)?.error;
    if (!later || !problem) throw new Error("the fixture no longer has a later run to fail");
    later.status = "failed";
    later.error = problem;

    const { projection, input } = drawn(spec);
    expect(nodeIdByTitle(projection, title)).toBe(drawnId);
    const step = detailOf(input, drawnId, "step");
    expect(step.run?.status).toBe("failed");
    expect(step.run?.tally?.byStatus.failed).toBe(1);
    expect(step.problem).toEqual(problem);
  });

  it("drops the count of a batched step's runs once a host's status says otherwise", () => {
    const { projection, input } = fixture("BATCH_WITH_INNER_SEQ", "live");
    const id = nodeIdByTitle(projection, "Search for additional details about a record");
    const nodes = input.nodes.map((n) =>
      n.id === id && n.data.simple?.kind === "step"
        ? { ...n, data: { ...n.data, simple: { ...n.data.simple, status: "running" as const } } }
        : n,
    );
    const step = detailOf({ ...input, nodes }, id, "step");
    expect(step.run).toEqual({ status: "running", runs: 3 });
  });

  it("names the steps a folded sub-method holds", () => {
    // As the style first draws it: the nested sub-methods start folded.
    const { projection, input } = drawn(makeNestedSpec(5), []);
    const folded = projection.nodes.find(
      (n) => n.data.simple?.kind === "step" && n.data.simple.innerStepCount !== undefined,
    );
    const step: SimpleStepDetail = detailOf(input, folded?.id ?? "", "step");
    expect(step.inner?.count).toBeGreaterThanOrEqual(1);
    expect(step.inner?.steps.length).toBe(step.inner?.count);
    expect(step.instructions).toBeUndefined();
  });

  it("puts a failed binding's problem first, as the field it was picking", () => {
    const { projection, input } = drawn(makeEmptyBindingSpec("failed"));
    const pick = projection.nodes.find((n) => n.type === NODE_TYPE_SIMPLE_STEP);
    const step = detailOf(input, pick?.id ?? "", "step");
    expect(step.category).toBe(STEP_CATEGORY.PICK);
    expect(step.title).toBe("Editor note");
    expect(step.problem).toBeDefined();
    expect(step.run?.status).toBe("failed");
  });
});

describe("buildSimpleNodeDetail: a decision", () => {
  it("lists each way it can go, leading to the step drawn for it, untaken in a static graph", () => {
    const { projection, input } = fixture("SIMPLE_CONDITION", "static");
    const decision: SimpleDecisionDetail = detailOf(
      input,
      nodeIdByTitle(projection, "Route based on detected language"),
      "decision",
    );
    expect(decision.outcomes.map((o) => o.label)).toEqual(["English", "French", "Otherwise"]);
    expect(decision.outcomes.map((o) => o.leadsTo?.title)).toEqual([
      "Pass English text through unchanged",
      "Translate French text to English",
      "Translate any language to English",
    ]);
    expect(decision.outcomes.every((o) => o.taken === undefined)).toBe(true);
    expect(titles(decision.uses[0].from)).toEqual(["Detect the language of input text"]);
  });

  it("counts the outcome a run took and the ones it did not", () => {
    const { projection, input } = fixture("SIMPLE_CONDITION", "live");
    const decision = detailOf(
      input,
      nodeIdByTitle(projection, "Route based on detected language"),
      "decision",
    );
    expect(decision.runs).toBe(1);
    expect(Object.fromEntries(decision.outcomes.map((o) => [o.label, o.taken]))).toEqual({
      English: 0,
      French: 1,
      Otherwise: 0,
    });
    // A branch the run did not take is not drawn, so it is named from the registry.
    const english = decision.outcomes.find((o) => o.label === "English");
    expect(english?.leadsTo).toBeUndefined();
    expect(english?.leadsToTitle.length).toBeGreaterThan(0);
  });

  it("joins the outcomes that lead to the same step, as the arrow does", () => {
    const { projection, input } = fixture("EMAIL_TRIAGE", "live");
    const decision = detailOf(
      input,
      nodeIdByTitle(projection, "Route email based on classification"),
      "decision",
    );
    expect(decision.outcomes.map((o) => o.label)).toContain("Needs review or otherwise");
  });

  it("says what an outcome leading to no step does, and counts no run for it", () => {
    const { projection, input } = drawn(LIVE_CV_ANALYZER);
    const id = projection.nodes.find((n) => n.type === NODE_TYPE_SIMPLE_DECISION)?.id ?? "";
    const decision = detailOf(input, id, "decision");
    const otherwise = decision.outcomes.find((o) => o.label === "Otherwise");
    expect(otherwise).toEqual({
      target: "fail",
      outcomes: [null],
      label: "Otherwise",
      leadsToTitle: "",
      ends: "fail",
    });
    // The others lead to steps, and a run says whether it took each.
    expect(decision.outcomes.filter((o) => !o.ends).every((o) => o.taken !== undefined)).toBe(true);
  });

  it("resolves no outcome in a dry run, which runs every branch", () => {
    const { projection, input } = fixture("SIMPLE_CONDITION", "dry");
    const decision = detailOf(
      input,
      nodeIdByTitle(projection, "Route based on detected language"),
      "decision",
    );
    expect(decision.outcomes.every((o) => o.taken === undefined)).toBe(true);
  });
});

describe("buildSimpleNodeDetail: a frame", () => {
  it("names the list it repeats over, the steps it repeats, and how the items stand", () => {
    const { projection, input } = fixture("BATCH_WITH_INNER_SEQ", "live");
    const frame: SimpleFrameDetail = detailOf(
      input,
      nodeIdByTitle(projection, "For each record"),
      "frame",
    );
    expect(frame.over?.title).toBe("Records");
    expect(titles(frame.over?.from ?? [])).toEqual(["Extract structured records from document"]);
    expect(titles(frame.steps)).toEqual([
      "Search for additional details about a record",
      "Format enriched record entry",
    ]);
    expect(frame.items).toEqual({ total: 3, byStatus: { succeeded: 3 } });
  });

  it("counts no items beside a status a host's statusMap gave the frame", () => {
    const { projection, input } = fixture("BATCH_WITH_INNER_SEQ", "live");
    const frameId = nodeIdByTitle(projection, "For each record");
    const code = projection.nodes.find((n) => n.id === frameId)?.data.pipeCode;
    if (!code) throw new Error("the frame has no pipe code");
    const nodes = applyStatusOverrides(toAppNodes(projection.nodes), { [code]: "running" });
    const drawnNodes = nodes.map((n) => ({ id: n.id, type: n.type ?? "", data: n.data }));
    const frame = detailOf({ ...input, nodes: drawnNodes }, frameId, "frame");
    expect(frame.run?.status).toBe("running");
    expect(frame.items).toBeUndefined();
  });
});

describe("buildSimpleNodeDetail: an input or an output", () => {
  it("describes a method input by its concept's fields, and names the steps reading it", () => {
    const { projection, input } = fixture("SIMPLE_SEQUENCE", "live");
    const node = projection.nodes.find((n) => n.data.stuffRole === "input");
    const detail: SimpleValueDetail = detailOf(input, node?.id ?? "", "value");
    expect(detail.role).toBe("input");
    expect(detail.value.from).toEqual([]);
    expect(titles(detail.value.to)).toEqual(["Extract pages from document"]);
    expect(detail.fields.map((f) => f.title)).toContain("URL");
  });

  it("describes a native text input as a text, without its stored-reference members", () => {
    const { projection, input } = drawn(withStoredTextMembers(LIVE_EMAIL_TRIAGE));
    const node = projection.nodes.find((n) => n.data.stuffRole === "input");
    const detail = detailOf(input, node?.id ?? "", "value");
    // The spec does carry them: the panel is what leaves them out.
    const registry = input.graphspec.concept_registry ?? {};
    expect(Object.keys(registry["native.Text"]?.json_schema?.properties ?? {})).toContain("url");
    expect(detail.fields).toEqual([{ title: "Text", description: "The text" }]);
  });

  it("describes a result refining Text as a text too", () => {
    const { projection, input } = drawn(withStoredTextMembers(LIVE_EMAIL_TRIAGE));
    const node = projection.nodes.find((n) => n.data.stuffRole === "output");
    const detail = detailOf(input, node?.id ?? "", "value");
    expect(detail.fields.map((f) => f.title)).toEqual(["Text"]);
  });

  it("lists every field of a method's own structure, one called url included", () => {
    const spec = LIVE_CV_BATCH_SCREENING;
    const registry = spec.concept_registry ?? {};
    const match = registry["cv_batch_screening.CandidateMatch"];
    const withUrl: GraphSpec = {
      ...spec,
      concept_registry: {
        ...registry,
        "cv_batch_screening.CandidateMatch": {
          ...match,
          json_schema: {
            ...match.json_schema,
            properties: {
              ...(match.json_schema?.properties as Record<string, unknown>),
              url: { type: "string", description: "The candidate's portfolio" },
              size: { type: "integer" },
            },
          },
        },
      },
    };
    const { projection, input } = drawn(withUrl);
    const node = projection.nodes.find((n) => n.data.stuffRole === "output");
    const detail = detailOf(input, node?.id ?? "", "value");
    expect(detail.fields.map((f) => f.title)).toEqual(
      expect.arrayContaining(["Match score", "Strengths", "URL", "Size"]),
    );
  });

  it("names the step that made the final output", () => {
    const { projection, input } = fixture("SIMPLE_SEQUENCE", "live");
    const node = projection.nodes.find((n) => n.data.stuffRole === "output");
    const detail = detailOf(input, node?.id ?? "", "value");
    expect(detail.role).toBe("output");
    expect(titles(detail.value.from)).toEqual(["Format analysis into final report"]);
    expect(detail.value.to).toEqual([]);
  });
});

describe("buildSimpleNodeDetail: an arrow", () => {
  it("names its two ends and the values it carries", () => {
    const { projection, input } = fixture("SIMPLE_SEQUENCE", "live");
    const from = nodeIdByTitle(projection, "Extract pages from document");
    const edge = projection.edges.find((e) => e.source === from);
    const arrow: SimpleArrowDetail = detailOf(input, edge?.id ?? "", "arrow");
    expect(titles(arrow.from)).toEqual(["Extract pages from document"]);
    expect(titles(arrow.to)).toEqual(["Analyze extracted content"]);
    expect(arrow.outcome).toBeUndefined();
    expect(titles(arrow.values)).toEqual(["Pages"]);
  });
});

describe("buildSimpleNodeDetail: a decision's arrow", () => {
  it("says the outcome on every arrow of a branch, though the canvas labels only one", () => {
    const { projection, input } = fixture("BUG_REPORT_TRIAGE", "static");
    const decisions = new Set(
      projection.nodes.filter((n) => n.type === NODE_TYPE_SIMPLE_DECISION).map((n) => n.id),
    );
    const branchArrows = projection.edges.filter(
      (e) => decisions.has(e.source) && (e.outcomes?.length ?? 0) > 0,
    );
    const unlabelled = branchArrows.filter((e) => e.label === undefined);
    expect(unlabelled.length).toBeGreaterThan(0);
    for (const edge of unlabelled) {
      const labelled = branchArrows.find(
        (e) =>
          e.source === edge.source &&
          e.label !== undefined &&
          sameOutcomeKeys(e.outcomes ?? [], edge.outcomes ?? []),
      );
      expect(labelled).toBeDefined();
      expect(detailOf(input, edge.id, "arrow").outcome).toBe(labelled?.label);
    }
    for (const edge of branchArrows.filter((e) => e.label !== undefined)) {
      expect(detailOf(input, edge.id, "arrow").outcome).toBe(edge.label);
    }
  });
});

describe("buildSimpleNodeDetail: an arrow into or out of a junction", () => {
  // In the bug report triage, the crash's trace and its weighed impact are
  // combined into one value that meets at a junction on the way to the patch
  // and the reply; a junction draws nothing a reader can open.
  const { projection, input } = fixture("BUG_REPORT_TRIAGE", "dry");
  const junction = projection.nodes.find(
    (n) => n.id.startsWith("junction:") && n.id.split(":").length === 2,
  );
  if (!junction) throw new Error("the fixture no longer combines a value at a junction");

  it("names the readers behind the junction an arrow flows into", () => {
    const edge = projection.edges.find(
      (e) =>
        e.target === junction.id &&
        e.source === nodeIdByTitle(projection, "Follow the stack trace"),
    );
    const arrow = detailOf(input, edge?.id ?? "", "arrow");
    expect(titles(arrow.from)).toEqual(["Follow the stack trace"]);
    expect(titles(arrow.to)).toEqual(["Write the patch", "Reply on the crash"]);
    expect(arrow.to.map((l) => l.kind)).toEqual(["step", "step"]);
  });

  it("names the steps feeding the junction an arrow leaves", () => {
    const edge = projection.edges.find(
      (e) => e.source === junction.id && e.target === nodeIdByTitle(projection, "Write the patch"),
    );
    const arrow = detailOf(input, edge?.id ?? "", "arrow");
    expect(titles(arrow.from)).toEqual(["Follow the stack trace", "Weigh the impact"]);
    expect(titles(arrow.to)).toEqual(["Write the patch"]);
  });

  it("never names a junction itself as an end", () => {
    for (const edge of projection.edges) {
      const arrow = detailOf(input, edge.id, "arrow");
      for (const end of [...arrow.from, ...arrow.to]) {
        expect(end.nodeId.startsWith("junction:")).toBe(false);
        expect(end.title).not.toBe("");
      }
    }
  });
});

describe("buildSimpleNodeDetail: a step drawn with the layout step it absorbs", () => {
  // The candidate shortlist's ranking step writes what its layout step prints
  // as a sheet, and the two are drawn as one box.
  const writerTitle = "Rank the candidates";

  /**
   * The fixture has no live run, and a dry run's statuses are mocks the panel
   * never states, so the run tests read the dry trace as a run's, as the live
   * placeholders do.
   */
  const asRun = (): GraphSpec => {
    const spec = structuredClone(reviewSpec("CANDIDATE_SHORTLIST", "dry"));
    return { ...spec, meta: { ...spec.meta, format: "mthds", mode: "live" } };
  };

  it("counts the writer's own runs alone, never the absorbed step's", () => {
    const { projection, input } = drawn(asRun());
    const id = nodeIdByTitle(projection, writerTitle);
    expect(projection.absorbedRuns?.get(id)).toHaveLength(1);
    expect(projection.runs?.get(id)).toEqual([id]);
    const step = detailOf(input, id, "step");
    expect(step.run?.runs).toBe(1);
    expect(step.run?.tally).toBeUndefined();
  });

  it("tells the host which steps the drawn box stands for besides its own", () => {
    // A host's `onNodeSelect` receives the box's id and data: the print's id
    // must be in that data, or a failed print reads as done in the host's panel.
    const spec = reviewSpec("CANDIDATE_SHORTLIST", "dry");
    const { projection } = drawn(spec);
    const writerId = nodeIdByTitle(projection, writerTitle);
    const box = projection.nodes.find((node) => node.id === writerId);
    const simple = box?.data.simple;
    const printId = spec.nodes.find((n) => n.pipe_code === "print_shortlist")?.id;
    expect(printId).toBeDefined();
    expect(simple?.kind === "step" ? simple.absorbed : undefined).toEqual([printId]);
    expect(projection.nodes.some((node) => node.id === printId)).toBe(false);
    for (const node of projection.nodes) {
      if (node.id === writerId) continue;
      const other = node.data.simple;
      expect(other?.kind === "step" ? other.absorbed : undefined).toBeUndefined();
    }
  });

  it("stands failed, with the print's problem, when the absorbed print failed", () => {
    const spec = asRun();
    const before = drawn(spec).projection;
    const writerId = nodeIdByTitle(before, writerTitle);
    const printId = before.absorbedRuns?.get(writerId)?.[0];
    const print = spec.nodes.find((n) => n.id === printId);
    const problem = makeEmptyBindingSpec("failed").nodes.find((n) => n.error)?.error;
    if (!print || !problem) throw new Error("the fixture no longer absorbs a print step");
    print.status = "failed";
    print.error = problem;

    const { input } = drawn(spec);
    const step = detailOf(input, writerId, "step");
    expect(spec.nodes.find((n) => n.id === writerId)?.status).not.toBe("failed");
    expect(step.run?.status).toBe("failed");
    expect(step.run?.runs).toBe(1);
    expect(step.problem).toEqual(problem);
  });

  it.each(["static", "dry"] as const)(
    "produces, in a %s graph, the file its arrow carries and not the value only the print read",
    (mode) => {
      const spec = reviewSpec("CANDIDATE_SHORTLIST", mode);
      const { projection, input } = drawn(spec);
      const writerId = nodeIdByTitle(projection, writerTitle);
      const digestOf = (pipeCode: string) => {
        const digest = spec.nodes.find((n) => n.pipe_code === pipeCode)?.io.outputs[0]?.digest;
        if (!digest) throw new Error(`no output for ${pipeCode}`);
        return digest;
      };
      const step = detailOf(input, writerId, "step");
      expect(step.produces.map((v) => v.digest)).toEqual([digestOf("print_shortlist")]);
      // Where the file goes: the arrow leaving the box carries it there.
      const leaving = projection.edges.filter((e) => e.source === writerId);
      expect(leaving.length).toBeGreaterThan(0);
      expect(leaving.flatMap((e) => e.carries ?? [])).toContain(digestOf("print_shortlist"));
      expect(step.produces[0].to.map((l) => l.nodeId).sort()).toEqual(
        unique(leaving.map((e) => e.target)).sort(),
      );
      expect(step.produces[0].from).toEqual([]);
    },
  );
});

describe("buildSimpleNodeDetail: what it does not draw", () => {
  it("answers nothing for a node or an arrow the style did not draw", () => {
    const { input } = fixture("SIMPLE_SEQUENCE", "live");
    expect(buildSimpleNodeDetail(input, { kind: "node", id: "nowhere" })).toBeNull();
    expect(
      buildSimpleNodeDetail(input, { kind: "arrow", source: "nowhere", target: "else" }),
    ).toBeNull();
  });
});

describe("simpleValueTitle", () => {
  const spec = makeMinimalSpec(1);

  it("names a value by its variable, with its concept's plain name beneath when it says more", () => {
    expect(
      simpleValueTitle(spec, { name: "review_notes", concept: "native.Text" }, "input"),
    ).toEqual({ title: "Review notes", subtitle: "Text" });
    expect(
      simpleValueTitle(spec, { name: "bid_summary", concept: "bids.BidSummary" }, "input"),
    ).toEqual({ title: "Bid summary" });
  });

  it("names the final output by its concept when the author defined it", () => {
    expect(
      simpleValueTitle(spec, { name: "result", concept: "bids.BidSummary" }, "output"),
    ).toEqual({ title: "Bid summary" });
  });

  it("names a final output of a built-in concept by its variable, like any value", () => {
    expect(
      simpleValueTitle(spec, { name: "review_notes", concept: "native.Text" }, "output"),
    ).toEqual({ title: "Review notes", subtitle: "Text" });
  });
});
