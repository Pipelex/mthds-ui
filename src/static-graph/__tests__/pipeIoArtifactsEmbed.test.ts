import { describe, it, expect } from "vitest";
import {
  CONTRACTS_CV_SCREENING,
  INPUT_FORM_CV_SCREENING,
  OUTPUT_FORM_CV_SCREENING,
} from "@form/react/__stories__/contracts/_generated/pipeline_09";
import { ARTIFACT_SETS } from "@form/react/__stories__/contracts/_generated.contracts";
import {
  parsePipeIoArtifactsEmbed,
  serializePipeIoArtifactsEmbed,
  type PipeIoArtifacts,
} from "../pipeIoArtifactsEmbed";

const CV_SCREENING: PipeIoArtifacts = {
  pipe_io_contracts: CONTRACTS_CV_SCREENING,
  output_form: OUTPUT_FORM_CV_SCREENING,
  input_form: INPUT_FORM_CV_SCREENING,
};

const CONTRACT = { inputs: {}, output: { json_schema: {} } };

/** Artifacts of one pipe whose result is described by `field`. */
function describing(field: unknown): unknown {
  return { pipe_io_contracts: { "demo.read": CONTRACT }, output_form: { "demo.read": { field } } };
}

describe("parsePipeIoArtifactsEmbed", () => {
  it("accepts the artifacts pipelex generates for every fixture method, unchanged", () => {
    const sets = Object.values(ARTIFACT_SETS);
    expect(sets.length).toBeGreaterThan(0);
    for (const set of sets) {
      const artifacts = {
        pipe_io_contracts: set.contracts,
        output_form: set.outputForm,
        input_form: set.inputForm,
      };
      expect(parsePipeIoArtifactsEmbed(artifacts)).toEqual(artifacts);
    }
  });

  it("takes artifacts with no input_form", () => {
    const { pipe_io_contracts, output_form } = CV_SCREENING;
    const pair = { pipe_io_contracts, output_form };
    expect(parsePipeIoArtifactsEmbed(pair).input_form).toBeNull();
    expect(parsePipeIoArtifactsEmbed({ ...pair, input_form: null }).input_form).toBeNull();
  });

  it("lets a kind this version does not know through", () => {
    expect(() =>
      parsePipeIoArtifactsEmbed(describing({ name: "output", kind: "hologram" })),
    ).not.toThrow();
  });

  it.each([
    ["an array", [], /the embedded value is not a JSON object/],
    ["no contracts", { output_form: {} }, /pipe_io_contracts is not a JSON object/],
    ["no output form", { pipe_io_contracts: {} }, /output_form is not a JSON object/],
    [
      "a contract with no output",
      { pipe_io_contracts: { "demo.read": { inputs: {} } }, output_form: {} },
      /pipe_io_contracts\["demo\.read"\]\.output is not a JSON object/,
    ],
    [
      "an input slot with no schema",
      {
        pipe_io_contracts: { "demo.read": { ...CONTRACT, inputs: { page: {} } } },
        output_form: {},
      },
      /inputs\["page"\]\.json_schema is not a JSON object/,
    ],
    ["a result with no descriptor", describing(undefined), /\.field is not a JSON object/],
    ["a node with no kind", describing({ name: "output" }), /\.field\.kind is not a string/],
    ["a node with no name", describing({ kind: "text" }), /\.field\.name is not a string/],
    [
      "a nested object with no fields",
      describing({ name: "output", kind: "list", item: { kind: "object" } }),
      /\.field\.item\.fields is not a JSON array/,
    ],
    [
      "a choice with no choices",
      describing({ name: "output", kind: "object", fields: [{ name: "verdict", kind: "enum" }] }),
      /\.field\.fields\[0\]\.choices is not a JSON array/,
    ],
    [
      "a title that is not text",
      describing({ name: "output", kind: "text", title: 5 }),
      /\.field\.title is not a string/,
    ],
    [
      "a concept that is not text",
      describing({ name: "output", kind: "text", concept_ref: null }),
      /\.field\.concept_ref is not a string/,
    ],
    [
      "a refined concept that is not text",
      describing({ name: "output", kind: "text", concept_ref: "demo.Note", refines: [5] }),
      /\.field\.refines\[0\] is not a string/,
    ],
    [
      "a choice whose label is not text",
      describing({
        name: "output",
        kind: "enum",
        choices: ["yes", "no"],
        options: [{ value: "yes", label: "Yes" }, { label: {} }],
      }),
      /\.field\.options\[1\]\.label is not a string/,
    ],
    [
      "a malformed input form",
      { ...CV_SCREENING, input_form: { "demo.read": {} } },
      /input_form\["demo\.read"\]\.fields is not a JSON array/,
    ],
  ])("throws on %s, naming the place", (_label, raw, message) => {
    expect(() => parsePipeIoArtifactsEmbed(raw)).toThrow(message);
  });
});

describe("serializePipeIoArtifactsEmbed", () => {
  it("takes the contract of a list whose items may be absent, and one that states no presence", () => {
    const output = {
      concept_ref: "native.Text",
      json_schema: {},
      multiplicity: "variable",
      item_count: null,
      optional: false,
    } as const;
    // Typed, not cast: `make check` fails here if either contract stops compiling.
    const artifacts: PipeIoArtifacts = {
      pipe_io_contracts: {
        "demo.read_all": {
          inputs: {
            pages: {
              concept_ref: "native.Text",
              json_schema: {},
              presence: "plain",
              multiplicity: "variable",
              item_count: null,
              optional_items: true,
            },
          },
          output: { ...output, presence: "plain", optional_items: true },
        },
        "demo.read_before_presence": { inputs: {}, output },
      },
      output_form: {
        "demo.read_all": {
          field: {
            name: "output",
            kind: "list",
            required: true,
            optional_items: true,
            item: { kind: "text", required: true },
          },
        },
      },
    };
    expect(JSON.parse(serializePipeIoArtifactsEmbed(artifacts))).toEqual({
      ...artifacts,
      input_form: null,
    });
  });

  it("writes the artifacts alone, out of results that carry more", () => {
    const results = { ...CV_SCREENING, graph_spec: {}, main_stuff: "secret" };
    expect(JSON.parse(serializePipeIoArtifactsEmbed(results))).toEqual(CV_SCREENING);
  });

  it("leaves no `<` for the HTML parser to act on, and reads back as given", () => {
    const hostile = "Ends at </script> and opens <!-- <script>";
    const artifacts: PipeIoArtifacts = {
      pipe_io_contracts: {},
      output_form: {
        "demo.read": {
          field: { name: "output", kind: "text", required: true, description: hostile },
        },
      },
    };
    const text = serializePipeIoArtifactsEmbed(artifacts);
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ ...artifacts, input_form: null });
  });
});
