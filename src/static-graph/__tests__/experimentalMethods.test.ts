import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { validateGraphSpec } from "@graph/validateGraphSpec";

// The methods the experimental graph style is tried on (data/experimental/),
// each validated by pipelex when it was written. Here: the static builder
// draws each one without a diagnostic, into a spec the viewer accepts.
const ROOT = join(__dirname, "../../../data/experimental");
const METHODS = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

describe("experimental methods", () => {
  it("finds the methods", () => {
    expect(METHODS.length).toBeGreaterThan(0);
  });

  it.each(METHODS)("%s builds a valid static spec with no diagnostic", (name) => {
    const toml = readFileSync(join(ROOT, name, "bundle.mthds"), "utf8");
    const { spec, diagnostics } = buildStaticGraphSpecFromToml(toml);
    expect(diagnostics).toEqual([]);
    expect(() => validateGraphSpec(spec)).not.toThrow();
    expect(spec.nodes.length).toBeGreaterThan(0);
  });
});
