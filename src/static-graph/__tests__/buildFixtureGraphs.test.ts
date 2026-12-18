// Integration sweep: the static builder must turn every checked-in fixture
// bundle into a GraphSpec that passes the GraphViewer boundary validator,
// reporting nothing at all along the way.
//
// No diagnostic is tolerated here, warnings included. Every fixture in both
// piles is a canonical, runnable method, and a diagnostic on one has only three
// readings: `error` means a whole unit was dropped, `warning` means a lenient
// fallback stood in for authored content, and `unknown-input-slot-key` means
// the builder read the slot fine but the runtime would refuse the bundle. On
// material this clean the first two are the same news — either the builder has
// a gap or a fixture regressed — and both deserve a red test. The third is the
// one to watch when this gate next goes red for a reason that is neither: when
// the standard adds a slot-table key and pipelex ships a `valid` entry using
// it, this sweep reddens on a bundle nothing is wrong with, and the cure is to
// teach `INPUT_SLOT_KEYS` the new key rather than to loosen the gate. Tolerating warnings once let optional inputs (`Text?`) vanish from two
// corpus entries with the sweep still green, which is exactly the silent pass
// the piles below are meant to make impossible.
//
// A fixture's files go in together, because a multi-file method package is only
// a method once merged: its root file holds the entry signature and the file
// beside it holds the pipe that fills it in. Building from the entry point alone
// would render a one-node stub and call it a pass.
//
// The sweep covers this repo's own fixtures and the vendored MTHDS Test Corpus
// alike — see `fixtureBundles.ts` for why those are two piles.

import { readFileSync } from "node:fs";

import type { PipeSequenceBlueprint } from "@graph/types";
import { isBindingNode, isBindingStepSpec } from "@graph/types";
import { readingsJoin } from "@graph/defaultReadings";
import { validateGraphSpec } from "@graph/validateGraphSpec";
import { describe, expect, it } from "vitest";

import { corpusCasesCovering, corpusCasesExpecting, fixtureBundleCases } from "./fixtureBundles";

import { buildStaticGraphSpecFromToml } from "../buildStaticGraphSpec";
import type { DiagnosticCode } from "../types";

const bundleCases = fixtureBundleCases();

describe("buildStaticGraphSpecFromToml on fixture bundles", () => {
  it.each(bundleCases)("builds a valid static GraphSpec from %s", (_name, bundlePaths) => {
    const tomls = bundlePaths.map((bundlePath) => readFileSync(bundlePath, "utf8"));
    const { spec, diagnostics } = buildStaticGraphSpecFromToml(tomls);

    expect(diagnostics, JSON.stringify(diagnostics, null, 2)).toEqual([]);

    expect(() => validateGraphSpec(spec)).not.toThrow();
    expect(spec.nodes.length).toBeGreaterThan(0);

    // Deterministic identity: building twice yields the identical spec.
    const again = buildStaticGraphSpecFromToml(tomls).spec;
    expect(again).toEqual(spec);
  });

  it.each(bundleCases)("names every node of %s by its site path", (_name, bundlePaths) => {
    const tomls = bundlePaths.map((bundlePath) => readFileSync(bundlePath, "utf8"));
    const { spec } = buildStaticGraphSpecFromToml(tomls);
    const readings = spec.readings;
    if (!readings) throw new Error("the static spec carries no readings");
    // The binding a dotted `batch_over` makes is no step of the author's.
    const isDotted = (id: string) => id.endsWith("_batch_over");
    const ids = spec.nodes.map((node) => node.id);
    expect(ids.filter((id) => !isDotted(id)).sort()).toEqual(Object.keys(readings.sites).sort());
    const join = readingsJoin(spec);
    for (const id of ids) expect(join?.sitesOf(id), id).toEqual(isDotted(id) ? [] : [id]);
  });
});

// Zero diagnostics says the builder understood every binding step; it does not
// say the steps were drawn. So the entries covering binding steps are asked
// that too: every sequence the walk reaches draws one binding node per binding
// step it holds — a dotted `batch_over` among them — and each binds a value
// whose concept the walk derived.
describe("binding steps in the corpus", () => {
  it.each(corpusCasesCovering("feature.binding_step"))(
    "draws every binding step of %s",
    (_name, bundlePaths) => {
      const tomls = bundlePaths.map((bundlePath) => readFileSync(bundlePath, "utf8"));
      const { spec } = buildStaticGraphSpecFromToml(tomls);

      const bindings = spec.nodes.filter(isBindingNode);
      expect(bindings.length).toBeGreaterThan(0);
      for (const sequence of spec.nodes.filter((node) => node.pipe_type === "PipeSequence")) {
        const blueprint = spec.pipe_registry?.[
          `${sequence.domain_code}.${sequence.pipe_code}`
        ] as PipeSequenceBlueprint;
        const children = new Set(
          spec.edges
            .filter((edge) => edge.kind === "contains" && edge.source === sequence.id)
            .map((edge) => edge.target),
        );
        expect(bindings.filter((node) => children.has(node.id))).toHaveLength(
          blueprint.sequential_sub_pipes.filter(isBindingStepSpec).length,
        );
      }
      for (const binding of bindings) {
        expect(binding.io.inputs).toHaveLength(1);
        expect(binding.io.outputs).toHaveLength(1);
        expect(binding.execution_data).toEqual({
          from: binding.pipe_code,
          result: binding.io.outputs[0].name,
        });
      }
    },
  );
});

// The invalid entries pipelex refuses for an error this builder can see too
// must report it, and only it: a malformed binding step is skipped with
// `invalid-binding-step`, a path the walk cannot follow binds `native.Anything`
// with `binding-path-unresolved`, an input name that is not a plain name, a
// dotted one among them, is skipped with `invalid-input-name`, and a name a
// step stores a value under that is not one is reported with it too.
const REFUSAL_DIAGNOSTICS: Readonly<Record<string, DiagnosticCode>> = {
  binding_step_invalid: "invalid-binding-step",
  binding_path_unresolved: "binding-path-unresolved",
  invalid_input_name: "invalid-input-name",
};

describe("invalid entries in the corpus that the builder refuses as well", () => {
  it("covers every error the map names", () => {
    const expected = new Set(
      corpusCasesExpecting(Object.keys(REFUSAL_DIAGNOSTICS)).map(([, , error]) => error),
    );
    expect(expected).toEqual(new Set(Object.keys(REFUSAL_DIAGNOSTICS)));
  });

  it.each(corpusCasesExpecting(Object.keys(REFUSAL_DIAGNOSTICS)))(
    "reports %s",
    (_name, bundlePaths, expectedError) => {
      const tomls = bundlePaths.map((bundlePath) => readFileSync(bundlePath, "utf8"));
      const { spec, diagnostics } = buildStaticGraphSpecFromToml(tomls);
      expect(diagnostics.length).toBeGreaterThan(0);
      expect(new Set(diagnostics.map((diagnostic) => diagnostic.code))).toEqual(
        new Set([REFUSAL_DIAGNOSTICS[expectedError]]),
      );
      expect(() => validateGraphSpec(spec)).not.toThrow();
    },
  );
});
