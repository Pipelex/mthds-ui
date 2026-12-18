/**
 * The `mthds-pipe-io-artifacts` embed: a page carrying what describes the data
 * of its graph's pipes, from which a data node shows its recorded value. Every
 * test goes through `loadStandaloneEmbeds`, the function the adapter calls.
 */
import { describe, it, expect } from "vitest";
import { VALIDATION_STATE } from "@graph/types";
import { LIVE_CV_SCREENING } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/live/pipeline_09";
import {
  CONTRACTS_CV_SCREENING,
  INPUT_FORM_CV_SCREENING,
  OUTPUT_FORM_CV_SCREENING,
} from "@form/react/__stories__/contracts/_generated/pipeline_09";
import { serializeMthdsSourcesEmbed } from "@static-graph/mthdsSourcesEmbed";
import { serializePipeIoArtifactsEmbed } from "@static-graph/pipeIoArtifactsEmbed";
import { loadStandaloneEmbeds, type EmbedTexts } from "../loadEmbeds";

const ARTIFACTS = {
  pipe_io_contracts: CONTRACTS_CV_SCREENING,
  output_form: OUTPUT_FORM_CV_SCREENING,
  input_form: INPUT_FORM_CV_SCREENING,
};

const PAGE: EmbedTexts = {
  config: null,
  graphspec: JSON.stringify(LIVE_CV_SCREENING),
  mthdsSources: null,
  pipeIoArtifacts: null,
};

const ALONE = loadStandaloneEmbeds(PAGE);

describe("mthds-pipe-io-artifacts embed", () => {
  it("reads the artifacts of the graph the page embeds", () => {
    const props = loadStandaloneEmbeds({
      ...PAGE,
      pipeIoArtifacts: serializePipeIoArtifactsEmbed(ARTIFACTS),
    });
    expect(props).toEqual({ ...ALONE, pipeIoArtifacts: ARTIFACTS });
  });

  it.each([
    ["absent", undefined],
    ["blank", "\n      \n    "],
    ["JSON null, a run without artifacts", "null"],
  ])("draws the same page when the element is %s", (_label, pipeIoArtifacts) => {
    expect(loadStandaloneEmbeds({ ...PAGE, pipeIoArtifacts })).toEqual(ALONE);
  });

  it.each([
    ["is not JSON", "{not json"],
    ["is not the artifacts", '{"pipe_io_contracts": []}'],
  ])("still draws the graph when the element %s, and says why", (_label, pipeIoArtifacts) => {
    const { validationState, validationIssues, ...props } = loadStandaloneEmbeds({
      ...PAGE,
      pipeIoArtifacts,
    });
    expect(props).toEqual(ALONE);
    expect(validationState).toBe(VALIDATION_STATE.UNVALIDATED);
    expect(validationIssues).toHaveLength(1);
    expect(validationIssues?.[0].message).toContain("script#mthds-pipe-io-artifacts");
  });

  it("keeps the notes the sources left beside its own", () => {
    const { validationIssues } = loadStandaloneEmbeds({
      ...PAGE,
      mthdsSources: serializeMthdsSourcesEmbed([{ name: "broken.mthds", content: "[pipe.x" }]),
      pipeIoArtifacts: "[]",
    });
    expect(validationIssues?.[0].file).toBe("broken.mthds");
    expect(validationIssues?.at(-1)?.message).toContain("mthds-pipe-io-artifacts");
  });

  it("leaves a page with no graph empty", () => {
    const props = loadStandaloneEmbeds({ ...PAGE, graphspec: null, pipeIoArtifacts: "{not json" });
    expect(props.graphspec).toBeNull();
    expect(props.validationState).toBeUndefined();
  });
});
