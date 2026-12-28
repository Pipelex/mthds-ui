// ─── The `mthds-pipe-io-artifacts` embed ────────────────────────────────────
// A page that embeds a graph carries the artifacts describing its pipes' data
// as JSON in `<script type="application/json" id="mthds-pipe-io-artifacts">`,
// and the standalone viewer bundle lays the graph's recorded values out from
// them. Both halves of that contract live here, the check the bundle runs on
// what it reads and the serializer a host writes the element with, so the
// writer and the reader cannot drift apart. The contract itself is in
// `docs/static-graph.md`.

import type { PipeIOContracts } from "@pipelex/mthds-form";
import type { InputForm, OutputForm } from "mthds/protocol";
import { embedJsonText, embedSelector } from "./embedElement";

/** The id of the `<script type="application/json">` element carrying the artifacts. */
export const PIPE_IO_ARTIFACTS_EMBED_ID = "mthds-pipe-io-artifacts";

/**
 * The artifacts that describe the pipes of one graph, under the names a run's
 * results and a validate report give them on the wire. One object rather than
 * an embed each, because they describe one graph together: a value is laid out
 * from its pipe's `output_form` entry and the output half of its contract, and
 * one of the two alone lays out nothing.
 */
export interface PipeIoArtifacts {
  /**
   * The contract of each pipe's inputs and output, by `pipe_ref`. The type is
   * the form kernel's, as the detail panel's is, because the standard's requires
   * an output to state `presence`, which a runtime older than MTHDS 13.0.0 does
   * not write.
   */
  pipe_io_contracts: PipeIOContracts;
  /** The descriptor of each pipe's result, by `pipe_ref`. */
  output_form: OutputForm;
  /** The descriptors of each pipe's inputs, by `pipe_ref`: what lays out the method's own inputs. */
  input_form?: InputForm | null;
}

const ARTIFACTS = embedSelector(PIPE_IO_ARTIFACTS_EMBED_ID);

type JsonObject = Record<string, unknown>;

function refuse(where: string, expected: string): never {
  throw new Error(`${ARTIFACTS}: ${where} is not ${expected}.`);
}

function readObject(value: unknown, where: string): JsonObject {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return refuse(where, "a JSON object");
  }
  return value as JsonObject;
}

function readArray(value: unknown, where: string): unknown[] {
  return Array.isArray(value) ? value : refuse(where, "a JSON array");
}

/** A slot that states text when it is there. A descriptor omits an absent slot, never writes `null`. */
function checkOptionalText(value: unknown, where: string): void {
  if (value !== undefined && typeof value !== "string") refuse(where, "a string");
}

/** Each entry of an artifact keyed by `pipe_ref`, or of a table inside one, with its place. */
function eachEntry(
  value: unknown,
  where: string,
  check: (entry: unknown, where: string) => void,
): void {
  for (const [key, entry] of Object.entries(readObject(value, where))) {
    check(entry, `${where}["${key}"]`);
  }
}

/**
 * One node of a descriptor, and the nodes under it. A `kind` this version does
 * not know is let through, since the form kernel shows such a value as it is.
 */
function checkFieldNode(value: unknown, where: string): void {
  const node = readObject(value, where);
  if (typeof node.kind !== "string") refuse(`${where}.kind`, "a string");
  checkOptionalText(node.title, `${where}.title`);
  checkOptionalText(node.concept_ref, `${where}.concept_ref`);
  for (const key of ["refines", "file_formats"]) {
    if (node[key] === undefined) continue;
    readArray(node[key], `${where}.${key}`).forEach((entry, index) =>
      checkOptionalText(entry, `${where}.${key}[${index}]`),
    );
  }
  if (node.kind === "enum") {
    readArray(node.choices, `${where}.choices`);
    if (node.options !== undefined) {
      readArray(node.options, `${where}.options`).forEach((entry, index) => {
        const option = `${where}.options[${index}]`;
        checkOptionalText(readObject(entry, option).label, `${option}.label`);
      });
    }
  }
  if (node.kind === "list") checkFieldNode(node.item, `${where}.item`);
  if (node.kind === "object") checkNamedNodes(node.fields, `${where}.fields`);
}

function checkNamedNode(value: unknown, where: string): void {
  checkFieldNode(value, where);
  if (typeof (value as JsonObject).name !== "string") refuse(`${where}.name`, "a string");
}

function checkNamedNodes(value: unknown, where: string): void {
  readArray(value, where).forEach((node, index) => checkNamedNode(node, `${where}[${index}]`));
}

function checkSchemaHolder(value: unknown, where: string): void {
  readObject(readObject(value, where).json_schema, `${where}.json_schema`);
}

function checkContract(value: unknown, where: string): void {
  const contract = readObject(value, where);
  eachEntry(contract.inputs, `${where}.inputs`, checkSchemaHolder);
  checkSchemaHolder(contract.output, `${where}.output`);
}

/**
 * Check a parsed `mthds-pipe-io-artifacts` value against the embed contract: an
 * object holding `pipe_io_contracts`, `output_form` and, optionally,
 * `input_form`, each keyed by `pipe_ref`. Returns those keys alone. Throws with
 * the place at fault named.
 *
 * It checks the shape the detail panel walks, down to every nested field, and
 * the type of the names and concepts it words a value with, so that an entry
 * that passes does not make the panel fail when a reader opens a value, which
 * would take the drawn graph off the page. A slot the panel reads safely
 * whatever it holds, such as a constraint or an example, is not checked.
 */
export function parsePipeIoArtifactsEmbed(raw: unknown): PipeIoArtifacts {
  const artifacts = readObject(raw, "the embedded value");
  eachEntry(artifacts.pipe_io_contracts, "pipe_io_contracts", checkContract);
  eachEntry(artifacts.output_form, "output_form", (entry, where) =>
    checkNamedNode(readObject(entry, where).field, `${where}.field`),
  );
  const inputForm = artifacts.input_form ?? null;
  if (inputForm !== null) {
    eachEntry(inputForm, "input_form", (entry, where) =>
      checkNamedNodes(readObject(entry, where).fields, `${where}.fields`),
    );
  }
  return {
    pipe_io_contracts: artifacts.pipe_io_contracts as PipeIOContracts,
    output_form: artifacts.output_form as OutputForm,
    input_form: inputForm as InputForm | null,
  };
}

/**
 * The text a host places inside `<script type="application/json"
 * id="mthds-pipe-io-artifacts">`: the artifacts of the graph the page embeds,
 * checked against the embed contract, with every `<` written as `\u003c`
 * (`embedJsonText`).
 *
 * Takes a run's results, or a validate report, as they are: only the three
 * artifacts are written, whatever else the object carries. Throws on artifacts
 * the bundle would refuse, naming the place at fault.
 */
export function serializePipeIoArtifactsEmbed(artifacts: PipeIoArtifacts): string {
  return embedJsonText(parsePipeIoArtifactsEmbed(artifacts));
}
