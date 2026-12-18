import { describe, expect, it, vi } from "vitest";
import type { GraphSpec } from "@graph/types";
import { createStepHover, matchStepSites, nodeSitesOf } from "@graph/stepHover";
import { siteOfStaticNode } from "@graph/defaultReadings";
import {
  STEP_HOVER_CLASS,
  markStepHover,
  stepHoverNodeIds,
} from "@graph/react/viewer/stepHoverNodes";
import type { AppNode } from "@graph/react/rfTypes";
import { MERGED_STEPS_PREFIX } from "@graph/styles/flowLength";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { DRY_SIMPLE_BATCH } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/dry/pipeline_08";
import { DRY_NDA_REDLINE } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/dry/pipeline_38";

describe("createStepHover", () => {
  it("tells its listeners of each change, and of nothing else", () => {
    const hover = createStepHover();
    const listener = vi.fn();
    const unsubscribe = hover.subscribe(listener);
    expect(hover.getSite()).toBeNull();
    hover.setSite("a.b/step_1");
    hover.setSite("a.b/step_1");
    expect(hover.getSite()).toBe("a.b/step_1");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    hover.setSite(null);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("matchStepSites", () => {
  const match = (site: string, drawn: string[], standIns?: (site: string) => string[]) =>
    matchStepSites(site, new Set(drawn), standIns);

  it("takes the site itself when it is drawn", () => {
    expect(match("a.b/step_1", ["a.b", "a.b/step_1", "a.b/step_1/step_1"])).toEqual(["a.b/step_1"]);
  });

  it("takes the steps beneath a group drawn as its steps, however deep, and no step of a drawn group", () => {
    // A decision one of whose outcomes is itself a group drawn as its steps.
    expect(
      match("a.b/step_2", [
        "a.b/step_2/outcome_quick",
        "a.b/step_2/outcome_deep/branch_1",
        "a.b/step_2/outcome_deep/branch_2",
      ]),
    ).toEqual([
      "a.b/step_2/outcome_quick",
      "a.b/step_2/outcome_deep/branch_1",
      "a.b/step_2/outcome_deep/branch_2",
    ]);
    expect(
      match("a.b/step_2", ["a.b/step_2/step_1", "a.b/step_2/step_2", "a.b/step_2/step_2/item"]),
    ).toEqual(["a.b/step_2/step_1", "a.b/step_2/step_2"]);
    // `step_2` is no beginning of `step_20`.
    expect(match("a.b/step_2", ["a.b/step_20"])).toEqual([]);
  });

  it("takes what the view draws in its place before the step above it", () => {
    const inStep1 = () => ["a.b/step_1", "a.b/step_1", "a.b/step_9"];
    expect(match("a.b/step_2/step_2", ["a.b/step_2", "a.b/step_1"], inStep1)).toEqual([
      "a.b/step_1",
    ]);
    expect(match("a.b/step_2/step_2", ["a.b/step_2"], inStep1)).toEqual(["a.b/step_2"]);
  });

  it("takes the closest step above one folded away", () => {
    expect(match("a.b/step_2/item/step_1", ["a.b", "a.b/step_2"])).toEqual(["a.b/step_2"]);
  });

  it("highlights the root for itself alone, and only when it is drawn", () => {
    expect(match("a.b", ["a.b", "a.b/step_1"])).toEqual(["a.b"]);
    expect(match("a.b", ["a.b/step_1"])).toEqual([]);
    expect(match("a.b/step_9", ["a.b", "a.b/step_1"])).toEqual([]);
  });
});

const DOTTED = `
domain = "shelf"
main_pipe = "main"
[concept.Catalog]
description = "A catalog"
[concept.Catalog.structure]
pages = { type = "list", item_type = "text", description = "Its pages", required = true }
[pipe.main]
type        = "PipeSequence"
description = "Write each page"
inputs      = { catalog = "Catalog" }
output      = "Text[]"
steps = [ { pipe = "write_page", batch_over = "catalog.pages", batch_as = "page", result = "pages" } ]
[pipe.write_page]
type        = "PipeLLM"
description = "Write a page"
inputs      = { page = "Text" }
output      = "Text"
prompt      = "Write $page"
`;

describe("nodeSitesOf", () => {
  it("reads a static graph's ids, the binding of a dotted batch_over at its batching step", () => {
    const { spec } = buildStaticGraphSpecFromToml(DOTTED);
    expect(Object.fromEntries(nodeSitesOf(spec))).toEqual({
      "shelf.main": "shelf.main",
      "shelf.main/step_1_batch_over": "shelf.main/step_1",
      "shelf.main/step_1": "shelf.main/step_1",
      "shelf.main/step_1/item": "shelf.main/step_1/item",
    });
    expect(siteOfStaticNode("a.b/outcome_x_batch_over")).toBe("a.b/outcome_x_batch_over");
  });

  it("stands every item's run at the one site of the branch", () => {
    const sites = nodeSitesOf(DRY_SIMPLE_BATCH);
    const withPath = DRY_SIMPLE_BATCH.nodes.filter((node) => typeof node.path === "string");
    expect(withPath.length).toBeGreaterThan(0);
    for (const node of withPath) {
      expect(sites.get(node.id)).toBe(node.path?.replace(/\/item_\d+/g, "/item"));
    }
  });

  it("reads a node recorded with no path by the readings, when they leave it one site", () => {
    const binding = DRY_NDA_REDLINE.nodes.find((node) => node.pipe_type === "BindingStep");
    expect(nodeSitesOf(DRY_NDA_REDLINE).get(binding?.id ?? "")).toBe(
      "nda_redline.redline_nda/step_7",
    );
    const unread: GraphSpec = { ...DRY_NDA_REDLINE, readings: undefined };
    expect(nodeSitesOf(unread).has(binding?.id ?? "")).toBe(false);
  });
});

describe("the hovered step on the drawn nodes", () => {
  const { spec } = buildStaticGraphSpecFromToml(DOTTED);
  const sites = nodeSitesOf(spec);
  const nodes = (ids: string[]) =>
    ids.map((id) => ({ id, position: { x: 0, y: 0 }, data: {} })) as AppNode[];
  const marked = (site: string | null, ids: string[], drawnFor = (id: string) => id) => [
    ...stepHoverNodeIds(site, nodes(ids), sites, spec, drawnFor),
  ];

  it("marks every node of the step, the binding its dotted batch makes included", () => {
    const all = spec.nodes.map((node) => node.id);
    expect(marked("shelf.main/step_1", all).sort()).toEqual([
      "shelf.main/step_1",
      "shelf.main/step_1_batch_over",
    ]);
    expect(marked(null, all)).toEqual([]);
    // A value's node stands for no step.
    expect(marked("shelf.main/step_1", ["stuff_x"])).toEqual([]);
  });

  it("marks the batched steps with the binding when the batch has no node of its own", () => {
    const drawn = ["shelf.main/step_1_batch_over", "shelf.main/step_1/item"];
    expect(marked("shelf.main/step_1", drawn).sort()).toEqual([...drawn].sort());
    expect(marked("shelf.main/step_1/item", drawn)).toEqual(["shelf.main/step_1/item"]);
  });

  it("marks the card a step or a whole group was merged into", () => {
    const card = `${MERGED_STEPS_PREFIX}x`;
    const run: GraphSpec = {
      ...DRY_SIMPLE_BATCH,
      nodes: DRY_SIMPLE_BATCH.nodes.filter((node) => typeof node.path === "string"),
    };
    const runSites = nodeSitesOf(run);
    for (const site of new Set(runSites.values())) {
      if (!site.includes("/")) continue;
      const ids = stepHoverNodeIds(site, nodes([card]), runSites, run, () => card);
      expect([...ids]).toEqual([card]);
    }
  });

  it("marks what the style draws in a step's place", () => {
    const drawnFor = () => "shelf.main/step_1";
    expect(marked("shelf.main/step_1/item", ["shelf.main/step_1"], drawnFor)).toEqual([
      "shelf.main/step_1",
    ]);
  });

  it("puts the class on the marked nodes alone and leaves the others as they are", () => {
    const [first, second] = nodes(["a", "b"]);
    const flashing: AppNode = { ...first, className: "node-validation-flash" };
    const on = markStepHover([flashing, second], new Set(["a"]));
    expect(on[0].className).toBe(`node-validation-flash ${STEP_HOVER_CLASS}`);
    expect(on[1]).toBe(second);
    expect(markStepHover(on, new Set(["a"]))).toBe(on);
    expect(markStepHover(on, new Set())[0].className).toBe("node-validation-flash");
    expect(markStepHover(markStepHover([second], new Set(["b"])), new Set())[0].className).toBe(
      undefined,
    );
  });
});
