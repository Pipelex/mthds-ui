import { describe, expect, it } from "vitest";
import { SIMPLE_LINE_KIND, type SimpleProgressLine } from "@timeline/styles/simpleProgress";
import { drawnLineSites, siteOfLine } from "@timeline/styles/lineSites";

const line = (key: string, over: Partial<SimpleProgressLine> = {}): SimpleProgressLine =>
  ({
    key,
    kind: SIMPLE_LINE_KIND.STEP,
    invocation: null,
    expanded: false,
    children: [],
    ...over,
  }) as SimpleProgressLine;

describe("siteOfLine", () => {
  it("is the line's path with a batch's items at one site", () => {
    expect(siteOfLine(line("a.b/step_2"))).toBe("a.b/step_2");
    expect(siteOfLine(line("a.b/step_2/*/step_1"))).toBe("a.b/step_2/item/step_1");
    expect(siteOfLine(line("a.b/step_2/item_3"))).toBe("a.b/step_2/item");
  });

  it("is the named step's on a `now` line, and none on a line folding finished branches", () => {
    const invocation = { path: "a.b/step_2/item_3/step_1" } as SimpleProgressLine["invocation"];
    expect(siteOfLine(line("a.b/step_2#now", { kind: SIMPLE_LINE_KIND.NOW, invocation }))).toBe(
      "a.b/step_2/item/step_1",
    );
    expect(siteOfLine(line("a.b/step_2#now", { kind: SIMPLE_LINE_KIND.NOW }))).toBeNull();
    expect(siteOfLine(line("a.b/step_2#finished", { kind: SIMPLE_LINE_KIND.FINISHED }))).toBeNull();
  });
});

describe("drawnLineSites", () => {
  it("lists what an open line holds and nothing of a closed one", () => {
    const children = [line("a.b/step_1/step_1")];
    expect([...drawnLineSites([line("a.b/step_1", { children })])]).toEqual(["a.b/step_1"]);
    expect([...drawnLineSites([line("a.b/step_1", { children, expanded: true })])]).toEqual([
      "a.b/step_1",
      "a.b/step_1/step_1",
    ]);
  });
});
