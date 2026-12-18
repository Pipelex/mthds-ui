import { describe, it, expect } from "vitest";
import { embedSelector } from "../embedElement";

describe("embedSelector", () => {
  it("names an embed element as the selector that finds it, never as markup", () => {
    expect(embedSelector("mthds-sources")).toBe("script#mthds-sources");
    expect(embedSelector("pipelex-config")).not.toContain("<");
  });
});
