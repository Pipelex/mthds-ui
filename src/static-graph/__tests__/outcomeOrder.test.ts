import { describe, expect, it } from "vitest";

import { declaredOutcomeOrder } from "../outcomeOrder";

const text = (outcomes: string) => `[pipe.route]\n${outcomes}\n`;

describe("declaredOutcomeOrder", () => {
  it("keeps the listed order when no key reads as an index, or there is one key", () => {
    expect(declaredOutcomeOrder("", "route", ["b", "a"])).toEqual(["b", "a"]);
    expect(declaredOutcomeOrder("", "route", ["9"])).toEqual(["9"]);
    expect(declaredOutcomeOrder("", "route", [])).toEqual([]);
  });

  it("reads the written order back, bare and quoted keys alike", () => {
    const keys = ["1", "2", "10", "low"];
    for (const outcomes of [
      `outcomes = { 10 = "a", low = "b", "2" = "c", '1' = "d" }`,
      `[pipe.route.outcomes]\n10 = "a"\nlow = "b" # 1 = first\n"2" = "c"\n'1' = "d"`,
    ]) {
      expect(declaredOutcomeOrder(text(outcomes), "route", keys)).toEqual(["10", "low", "2", "1"]);
    }
  });

  it("is not misled by an entry-like piece of a string, or by its own prefix in the text", () => {
    const outcomes = `prompt = "say 1 = one, \\"2\\" = two, index_"\noutcomes = { 2 = "a", 1 = "index_b" }`;
    expect(declaredOutcomeOrder(text(outcomes), "route", ["1", "2"])).toEqual(["2", "1"]);
  });

  it("keeps the listed order when the table cannot be read back", () => {
    expect(declaredOutcomeOrder("not toml }{", "route", ["1", "2"])).toEqual(["1", "2"]);
    expect(declaredOutcomeOrder(text("other = 1"), "route", ["1", "2"])).toEqual(["1", "2"]);
    expect(declaredOutcomeOrder(text(`outcomes = { 3 = "a" }`), "route", ["1", "2"])).toEqual([
      "1",
      "2",
    ]);
  });
});
