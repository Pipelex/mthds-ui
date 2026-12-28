import type { OutputForm } from "mthds/protocol";
import type { PipeIOContracts } from "@pipelex/mthds-form";
import type { GraphSpec } from "@graph/types";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import bundle from "../../../../../data/recorded-runs/stall_labels/bundle.mthds?raw";
import graphSpecJson from "../../../../../data/recorded-runs/stall_labels/graphspec.json";
import contractsJson from "../../../../../data/recorded-runs/stall_labels/pipe_io_contracts.json";
import outputFormJson from "../../../../../data/recorded-runs/stall_labels/output_form.json";

/**
 * A run that completed although two of its steps failed, as pipelex recorded it
 * from `data/recorded-runs/stall_labels/bundle.mthds` with that folder's inputs
 * (`pipelex run bundle <folder> --graph --graph-full-data`; it calls no model): a
 * batch over a pipe declared `Text??`, one item of which was refused, so the
 * list it gives has a gap, and a sequence declared `Text??` whose one step was
 * refused.
 *
 * A copy at each call, because `validateGraphSpec` writes its normalizations
 * onto the object it is given.
 */
export function stallLabelsRun(): GraphSpec {
  return structuredClone(graphSpecJson) as unknown as GraphSpec;
}

/** The descriptors that came with the run, which lay its values out. */
export const STALL_LABELS_CONTRACTS = contractsJson as unknown as PipeIOContracts;
export const STALL_LABELS_OUTPUT_FORM = outputFormJson as unknown as OutputForm;

/** The same method's static graph, built from its file. */
export const STALL_LABELS_STATIC: GraphSpec = buildStaticGraphSpecFromToml([bundle]).spec;
