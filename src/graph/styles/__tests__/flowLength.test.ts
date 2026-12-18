import { describe, expect, it } from "vitest";
import type { GraphSpec, GraphSpecNode, PipeStatus } from "@graph/types";
import { NODE_TYPE_SIMPLE_DECISION } from "@graph/types";
import { validateGraphSpec } from "@graph/validateGraphSpec";
import { withDefaultReadings } from "@graph/defaultReadings";
import { makeMinimalSpec } from "@graph/__tests__/testUtils";
import { DRY_RUN_CATALOG } from "@graph/react/viewer/__stories__/mockGraphSpec";
import { LIVE_RUN_CATALOG } from "@graph/react/viewer/__stories__/liveGraphSpec";
import { STATIC_RUN_CATALOG } from "@graph/react/viewer/__stories__/staticGraphSpec";
import {
  MERGED_STEPS_PREFIX,
  shortenSimpleFlow,
  simpleFlowLength,
  withMergedStatuses,
  type MergedStep,
  type PlannedFlow,
} from "../flowLength";
import { everyGroup, projectStyle } from "./styleTestUtils";

/** A step in a merged card, as the plan names it for a host's statuses. */
function step(code: string, holds: readonly MergedStep[] = [], alternatives = false): MergedStep {
  return { code, holds, alternatives };
}

/** The projection of a plan: its folds and no others, as the viewer draws it. */
function projectPlan({ graphspec, folds }: PlannedFlow) {
  const open = everyGroup(graphspec).filter((id) => !folds.has(id));
  return projectStyle(graphspec, "simple", [...folds], open);
}

function lengthOf({ nodes, edges }: ReturnType<typeof projectStyle>): number {
  return simpleFlowLength(nodes, edges);
}

function planned(spec: GraphSpec, maxLength: number): PlannedFlow {
  const plan = shortenSimpleFlow(spec, maxLength);
  if (!plan) throw new Error("the flow was left as it was");
  return plan;
}

const titles = (projected: ReturnType<typeof projectStyle>) =>
  projected.nodes.flatMap((node) =>
    node.data.simple?.kind === "step" ? [node.data.simple.title] : [],
  );

interface ChainStep {
  code: string;
  hints?: Record<string, string>;
}

/** The same method as `chain` draws, as its `.mthds` text, for its default readings. */
function chainText(steps: readonly ChainStep[]): string {
  const hintsOf = (hints: Record<string, string> | undefined) =>
    hints
      ? `hints = { ${Object.entries(hints)
          .map(([key, word]) => `${key} = "${word}"`)
          .join(", ")} }\n`
      : "";
  return [
    `domain = "test"\nmain_pipe = "root"\n`,
    `[pipe.root]\ntype = "PipeSequence"\ndescription = "The whole method"\n` +
      `inputs = { value_0 = "Text" }\noutput = "Text"\nsteps = [${steps
        .map(({ code }, index) => `{ pipe = "${code}", result = "value_${index + 1}" }`)
        .join(", ")}]\n`,
    ...steps.map(
      ({ code, hints }, index) =>
        `[pipe.${code}]\ntype = "PipeLLM"\ndescription = "${code}"\n${hintsOf(hints)}` +
        `inputs = { value_${index} = "Text" }\noutput = "Text"\nprompt = "@value_${index}"\n`,
    ),
  ].join("\n");
}

/**
 * A method of one flat sequence, each step reading what the one before wrote:
 * an input, `steps` in order, and the result, with its default readings.
 */
function chain(steps: readonly ChainStep[]): GraphSpec {
  return withDefaultReadings(chainSpec(steps), [chainText(steps)]);
}

function chainSpec(steps: readonly ChainStep[]): GraphSpec {
  const value = (index: number) => ({ name: `value_${index}`, digest: `value_${index}` });
  const nodeAt = (index: number): GraphSpecNode => ({
    id: steps[index].code,
    kind: "operator",
    pipe_code: steps[index].code,
    pipe_type: "PipeLLM",
    domain_code: "test",
    action: `Do ${steps[index].code}`,
    status: "succeeded",
    io: { inputs: [value(index)], outputs: [value(index + 1)] },
  });
  const text = {
    code: "Text",
    domain_code: "native",
    description: "Text",
    structure_class_name: "TextContent",
  };
  return {
    nodes: [
      {
        id: "root",
        kind: "controller",
        pipe_code: "root",
        pipe_type: "PipeSequence",
        domain_code: "test",
        description: "The whole method",
        status: "succeeded",
        io: { inputs: [value(0)], outputs: [value(steps.length)] },
      },
      ...steps.map((_, index) => nodeAt(index)),
    ],
    edges: steps.map(({ code }) => ({
      id: `holds_${code}`,
      source: "root",
      target: code,
      kind: "contains",
    })),
    pipe_registry: Object.fromEntries(
      steps.map(({ code, hints }, index) => [
        `test.${code}`,
        {
          type: "PipeLLM",
          pipe_category: "PipeOperator",
          code,
          domain_code: "test",
          description: code,
          inputs: { [`value_${index}`]: { concept: text } },
          output: { concept: text },
          ...(hints ? { hints } : {}),
        },
      ]),
    ) as unknown as GraphSpec["pipe_registry"],
  };
}

describe("simpleFlowLength", () => {
  it("counts the input, every step and the result of a chain", () => {
    const spec = chain([{ code: "a" }, { code: "b" }, { code: "c" }]);
    expect(lengthOf(projectStyle(spec, "simple"))).toBe(5);
  });

  it("is zero for an empty drawing", () => {
    expect(simpleFlowLength([], [])).toBe(0);
  });
});

describe("shortenSimpleFlow", () => {
  it("leaves a flow that already fits alone", () => {
    const spec = chain([{ code: "a" }, { code: "b" }, { code: "c" }]);
    expect(shortenSimpleFlow(spec, 5)).toBeNull();
  });

  it("leaves a spec with no controller, and a limit that is none, alone", () => {
    expect(shortenSimpleFlow({ nodes: [], edges: [] }, 5)).toBeNull();
    const spec = chain([{ code: "a" }, { code: "b" }]);
    for (const limit of [0, -1, Number.NaN]) expect(shortenSimpleFlow(spec, limit)).toBeNull();
  });

  it("draws neighbouring steps as one card, titled by them, only as far as needed", () => {
    const spec = chain(["a", "b", "c", "d"].map((code) => ({ code })));
    const plan = planned(spec, 5);
    const projected = projectPlan(plan);
    expect(lengthOf(projected)).toBe(5);
    // One pair is enough: six items become five.
    expect(plan.merged).toEqual(new Map([[`${MERGED_STEPS_PREFIX}a`, [step("a"), step("b")]]]));
    expect(titles(projected)).toEqual(["Do a, do b", "Do c", "Do d"]);
    const card = projected.nodes.find((node) => node.id.startsWith(MERGED_STEPS_PREFIX));
    expect(card?.data.simple).toMatchObject({ kind: "step", innerStepCount: 2 });
  });

  it("names as many of the steps as fit, and counts them all", () => {
    const spec = chain(["a", "b", "c", "d", "e", "f", "g", "h"].map((code) => ({ code })));
    const projected = projectPlan(planned(spec, 4));
    expect(lengthOf(projected)).toBe(4);
    const counts = projected.nodes.flatMap((node) =>
      node.data.simple?.kind === "step" ? [node.data.simple.innerStepCount ?? 1] : [],
    );
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(8);
    for (const title of titles(projected)) {
      expect(title.split(" ").length).toBeLessThanOrEqual(12);
    }
  });

  it("merges around a step stated key or high-stakes, and through it only when it must", () => {
    const steps: ChainStep[] = [
      { code: "a" },
      { code: "b" },
      { code: "c", hints: { focus: "key" } },
      { code: "d", hints: { stakes: "high" } },
      { code: "e" },
      { code: "f" },
    ];
    const kept = titles(projectPlan(planned(chain(steps), 6)));
    expect(kept).toEqual(["Do a, do b", "Do c", "Do d", "Do e, do f"]);
    expect(lengthOf(projectPlan(planned(chain(steps), 4)))).toBe(4);
  });

  it("folds the whole method when nothing less gets there", () => {
    const projected = projectPlan(planned(chain([{ code: "a" }, { code: "b" }]), 3));
    expect(titles(projected)).toEqual(["The whole method"]);
  });

  it("keeps a decision while the steps around it can be merged", () => {
    // Availability routing's only way there is three steps drawn as one: the
    // middle one reads nothing of the first, so no two of them help.
    for (const { spec } of [
      STATIC_RUN_CATALOG.STATIC_BUG_REPORT_TRIAGE,
      STATIC_RUN_CATALOG.STATIC_CLAIM_TRIAGE,
      STATIC_RUN_CATALOG.STATIC_AVAILABILITY_ROUTING,
    ]) {
      const projected = projectPlan(planned(spec, 5));
      const decisions = projected.nodes.filter((node) => node.type === NODE_TYPE_SIMPLE_DECISION);
      expect(decisions).toHaveLength(1);
    }
  });

  it("holds the limit when a merged card takes the writer of a layout step", () => {
    // Laying out the shortlist is drawn as part of ranking it, and comes back
    // as a card of its own once the ranking is inside a merged one.
    const { spec } = STATIC_RUN_CATALOG.STATIC_CANDIDATE_SHORTLIST;
    for (const limit of [3, 4, 5]) {
      expect(lengthOf(projectPlan(planned(spec, limit)))).toBeLessThanOrEqual(limit);
    }
  });

  it("tries no longer run than it needs on a long method", () => {
    const spec = chain(Array.from({ length: 120 }, (_, index) => ({ code: `s${index}` })));
    const started = performance.now();
    expect(lengthOf(projectPlan(planned(spec, 5)))).toBe(5);
    // Trying every run of steps on every merge took seconds.
    expect(performance.now() - started).toBeLessThan(1500);
  });

  it("does not change the spec it is given", () => {
    const spec = makeMinimalSpec(8);
    const copy = structuredClone(spec);
    shortenSimpleFlow(spec, 3);
    expect(spec).toEqual(copy);
  });

  const catalogs = { ...STATIC_RUN_CATALOG, ...DRY_RUN_CATALOG, ...LIVE_RUN_CATALOG };
  it.each(Object.entries(catalogs))("brings %s to five items, as a valid spec", (_, { spec }) => {
    const before = projectStyle(spec, "simple");
    const plan = shortenSimpleFlow(spec, 5);
    if (!plan) {
      expect(lengthOf(before)).toBeLessThanOrEqual(5);
      return;
    }
    expect(lengthOf(before)).toBeGreaterThan(5);
    expect(() => validateGraphSpec(structuredClone(plan.graphspec))).not.toThrow();
    const after = projectPlan(plan);
    expect(lengthOf(after)).toBeLessThanOrEqual(5);
    // Every input and the result are still drawn.
    const values = (projected: typeof after) =>
      projected.nodes.filter((node) => node.data.isStuff).map((node) => node.id);
    expect(values(after)).toEqual(values(before));
  });
});

describe("withMergedStatuses", () => {
  const CARD = `${MERGED_STEPS_PREFIX}a`;
  const statusOf = (steps: readonly MergedStep[], statusMap: Record<string, PipeStatus>) =>
    withMergedStatuses(statusMap, new Map([[CARD, steps]]))?.[CARD];
  const flat = [step("a"), step("b")];

  it("gives a merged card the worst of its steps' statuses", () => {
    expect(statusOf(flat, { a: "succeeded", b: "succeeded" })).toBe("succeeded");
    expect(statusOf(flat, { a: "succeeded", b: "failed" })).toBe("failed");
  });

  it("does not call a card done while one of its steps has no status", () => {
    expect(statusOf(flat, { a: "succeeded" })).toBe("scheduled");
  });

  it("reads a controller with no status of its own off the steps it holds", () => {
    const nested = [step("group", [step("a"), step("b")]), step("c")];
    expect(statusOf(nested, { a: "succeeded", b: "succeeded", c: "succeeded" })).toBe("succeeded");
    expect(statusOf(nested, { a: "succeeded", b: "failed", c: "succeeded" })).toBe("failed");
    expect(statusOf(nested, { a: "succeeded", c: "succeeded" })).toBe("scheduled");
    expect(statusOf(nested, { group: "succeeded", c: "succeeded" })).toBe("succeeded");
  });

  it("does not wait for a decision's branches that were not taken", () => {
    const routed = [step("a"), step("route", [step("yes"), step("no")], true)];
    expect(statusOf(routed, { a: "succeeded", yes: "succeeded" })).toBe("succeeded");
    expect(statusOf(routed, { a: "succeeded" })).toBe("scheduled");
  });

  it("leaves a map that says nothing of the card, and no map, as they are", () => {
    expect(statusOf(flat, { other: "running" })).toBeUndefined();
    expect(withMergedStatuses(undefined, new Map([[CARD, flat]]))).toBeUndefined();
    const statuses: Record<string, PipeStatus> = { a: "running" };
    expect(withMergedStatuses(statuses, undefined)).toBe(statuses);
  });
});
