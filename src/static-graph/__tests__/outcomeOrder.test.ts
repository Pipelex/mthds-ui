import { describe, expect, it } from "vitest";

import type { PipeConditionBlueprint } from "@graph/types";

import { buildStaticGraphSpecFromToml } from "../buildStaticGraphSpec";
import { parseMthdsBundle } from "../parseMthdsBundle";

/** A condition over two pipes, its outcomes written as `outcomes` spells them. */
const routing = (outcomes: string) => `domain = "desk"
main_pipe = "route"

[pipe.a]
type = "PipeLLM"
description = "A"
inputs = { request = "Text" }
output = "Text"
prompt = "@request"

[pipe.b]
type = "PipeLLM"
description = "B"
inputs = { request = "Text" }
output = "Text"
prompt = "@request"

[pipe.route]
type = "PipeCondition"
description = "Routes a request"
inputs = { request = "Text" }
output = "Text"
expression = "request.text"
default_outcome = "fail"
${outcomes}
`;

/** The outcome keys of the condition as its static blueprint lists them. */
function orderIn(content: string): string[] {
  const route = parseMthdsBundle(content).bundle.pipes.route as PipeConditionBlueprint;
  return route.outcome_order ?? Object.keys(route.outcome_map);
}

// The standard names an outcome group's site by the first of its keys in the
// order the method declares them, which a JavaScript object does not keep for a
// key that reads as an integer.
describe("the order a condition declares its outcomes in", () => {
  const SPELLINGS: [string, string][] = [
    ["an inline table", `outcomes = { 10 = "a", low = "b", "2" = "a", '1' = "b" }`],
    ["a section", `[pipe.route.outcomes]\n10 = "a"\nlow = "b" # 1 = first\n"2" = "a"\n'1' = "b"`],
    [
      "a section per outcome",
      `[pipe.route.outcomes.10]\npipe = "a"\n[pipe.route.outcomes.low]\npipe = "b"\n[pipe.route.outcomes."2"] # 1\npipe = "a"\n[ pipe . route . outcomes . '1' ]\npipe = "b"`,
    ],
    [
      "dotted keys",
      `[pipe.route.outcomes]\n10.pipe = "a"\nlow.pipe = "b"\n"2" . pipe = "a"\n1.pipe = "b"`,
    ],
    [
      "dotted keys of the pipe",
      `outcomes.10 = "a"\noutcomes.low = "b"\noutcomes."2" = "a"\noutcomes.1 = "b"`,
    ],
    [
      "escaped keys",
      String.raw`"outcomes" = { "\u0031\u0030" = "a", low = "b", "\u0032" = "a", "1" = "b" }`,
    ],
  ];

  it.each(SPELLINGS)("is read back from %s", (_form, outcomes) => {
    expect(orderIn(routing(outcomes))).toEqual(["10", "low", "2", "1"]);
  });

  it.each(SPELLINGS)("names the sites the default readings name, from %s", (_form, outcomes) => {
    const { spec } = buildStaticGraphSpecFromToml(routing(outcomes));
    const sites = ["desk.route", "desk.route/outcome_10", "desk.route/outcome_low"];
    expect(spec.nodes.map((node) => node.id).sort()).toEqual(sites);
    expect(Object.keys(spec.readings?.sites ?? {}).sort()).toEqual(sites);
  });

  it("is not misled by what a string, a comment or a value holds", () => {
    const outcomes = [
      `note = "say 1 = one, \\"2\\" = two, index_"`,
      `text = """`,
      `[pipe.route.outcomes]`,
      `1 = "one" \\""" 2 = "two"`,
      `"""`,
      `# it's 1 = "quoted`,
      `weight = 9.5`,
      `ranks = [`,
      `  [1, 2],`,
      `]`,
      `outcomes = { x = "a", 2 = "b", 1 = "a" }`,
    ].join("\n");
    expect(orderIn(routing(outcomes))).toEqual(["x", "2", "1"]);
  });

  it("leaves out an outcome that names no pipe, keeping the others' order", () => {
    expect(orderIn(routing(`outcomes = { low = "b", 3 = 7, 2 = "a", 1 = "b" }`))).toEqual([
      "low",
      "2",
      "1",
    ]);
  });
});
