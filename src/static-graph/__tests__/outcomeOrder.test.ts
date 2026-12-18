import { describe, expect, it } from "vitest";

import { outcomeOrderReader } from "../outcomeOrder";

const text = (outcomes: string) => `[pipe.route]\n${outcomes}\n`;
const orderIn = (content: string, keys: readonly string[]) =>
  outcomeOrderReader(content)("route", keys);

describe("outcomeOrderReader", () => {
  it("keeps the listed order when no key reads as an index, or there is one key", () => {
    expect(orderIn("", ["b", "a"])).toEqual(["b", "a"]);
    expect(orderIn("", ["9"])).toEqual(["9"]);
    expect(orderIn("", [])).toEqual([]);
  });

  it.each([
    ["an inline table", `outcomes = { 10 = "a", low = "b", "2" = "c", '1' = "d" }`],
    ["a section", `[pipe.route.outcomes]\n10 = "a"\nlow = "b" # 1 = first\n"2" = "c"\n'1' = "d"`],
    [
      "a section per outcome",
      `[pipe.route.outcomes.10]\npipe = "a"\n[pipe.route.outcomes.low]\npipe = "b"\n[pipe.route.outcomes."2"] # 1\npipe = "c"\n[ pipe . route . outcomes . '1' ]\npipe = "d"`,
    ],
    [
      "dotted keys",
      `[pipe.route.outcomes]\n10.pipe = "a"\nlow.pipe = "b"\n"2" . pipe = "c"\n1.pipe = "d"`,
    ],
    [
      "dotted keys of the pipe",
      `outcomes.10 = "a"\noutcomes.low = "b"\noutcomes."2" = "c"\noutcomes.1 = "d"`,
    ],
    [
      "escaped keys",
      String.raw`"outcomes" = { "\u0031\u0030" = "a", low = "b", "\u0032" = "c", "1" = "d" }`,
    ],
  ])("reads the written order back from %s", (_form, outcomes) => {
    expect(orderIn(text(outcomes), ["1", "2", "10", "low"])).toEqual(["10", "low", "2", "1"]);
  });

  it("is not misled by what a string, a comment or a value holds, or by its own prefix in the text", () => {
    const outcomes = [
      `prompt = "say 1 = one, \\"2\\" = two, index_"`,
      `system_prompt = """`,
      `[pipe.route.outcomes]`,
      `1 = "one" \\""" 2 = "two"`,
      `"""`,
      `# it's 1 = "quoted`,
      `weight = 9.5`,
      `ranks = [`,
      `  [1, 2],`,
      `]`,
      `outcomes = { "x" = "=1", 2 = "= b", 1 = "index_b" }`,
    ].join("\n");
    expect(orderIn(text(outcomes), ["1", "2", "x"])).toEqual(["x", "2", "1"]);
  });

  it("keeps the listed order when the table cannot be read back", () => {
    expect(orderIn("not toml }{", ["1", "2"])).toEqual(["1", "2"]);
    expect(orderIn(text("other = 1"), ["1", "2"])).toEqual(["1", "2"]);
    expect(orderIn(text(`outcomes = { 3 = "a" }`), ["1", "2"])).toEqual(["1", "2"]);
  });
});
