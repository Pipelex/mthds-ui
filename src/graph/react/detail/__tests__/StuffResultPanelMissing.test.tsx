/**
 * What the graph's data panel says of a value the run did not make: an item of
 * a list, or a whole output. The words are the kernel's own, read here from its
 * English pack, so these tests hold what the panel decides: which lists may
 * have a gap, which field describes them, and who reads the reason.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_FIELD_STRINGS, type ReadAbsenceReason } from "@pipelex/mthds-form/react";
import type { GraphSpec } from "@graph/types";
import { findStuffByDigest, type StuffLocation } from "@graph/stuffLookup";
import { StuffResultPanel } from "@graph/react/detail/StuffResultPanel";
import { resultDescriptors, type GraphArtifacts } from "@graph/react/viewer/graphArtifacts";
import { graphFor } from "@graph/react/viewer/__stories__/pipelineArtifacts";
import { LIVE_CANDIDATE_SHORTLIST } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/live/pipeline_37";
import { LIVE_CLAIM_TRIAGE } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/live/pipeline_36";
import { LIVE_CV_SCREENING } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/live/pipeline_09";
import {
  STALL_LABELS_CONTRACTS,
  STALL_LABELS_OUTPUT_FORM,
  stallLabelsRun,
} from "@graph/react/viewer/__stories__/stallLabelsRun";

const words = DEFAULT_FIELD_STRINGS;
const FAILED = words.absenceLabel("failed", 1);

const STALLS: GraphArtifacts = {
  graphSpec: stallLabelsRun(),
  pipeIoContracts: STALL_LABELS_CONTRACTS,
  outputForm: STALL_LABELS_OUTPUT_FORM,
};

/** A value of a graph, located as the viewer locates it, by the name it has there. */
function located(graphSpec: GraphSpec, name: string): StuffLocation {
  for (const node of graphSpec.nodes) {
    for (const item of [...node.io.outputs, ...node.io.inputs]) {
      const found = item.name === name && item.digest && findStuffByDigest(graphSpec, item.digest);
      if (found) return found;
    }
  }
  throw new Error(`the fixture has no value named ${name}`);
}

const LABELS = located(STALLS.graphSpec, "labels");
const itemsOf = (location: StuffLocation) => (location.item.data as { items: unknown[] }).items;
/** The gap pipelex recorded for the stall the method refused, and why. */
const GAP = itemsOf(LABELS)[1] as { reason: string };

/** The same value, holding `data` instead. */
const holding = (location: StuffLocation, data: unknown): StuffLocation => ({
  ...location,
  item: { ...location.item, data },
});

/** The panel's words on a value, its markup taken out and its quotes read back. */
function shown(
  graph: GraphArtifacts,
  { item, ...identity }: StuffLocation,
  readAbsenceReason?: ReadAbsenceReason,
): string {
  const html = renderToStaticMarkup(
    <StuffResultPanel
      {...resultDescriptors(graph)!}
      stuff={item}
      {...identity}
      readAbsenceReason={readAbsenceReason}
    />,
  );
  return html
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replace(/\s+/g, " ");
}

describe("a missing item of a list", () => {
  it("keeps its position in the list a batch gives, with what happened and why", () => {
    expect(shown(STALLS, LABELS)).toContain(
      `${words.resultsCount(2, 1)} 1 Stall: Cheese 2 ${FAILED} ${GAP.reason} 3 Stall: Bread`,
    );
  });

  it.each([
    {
      list: "a batch's list of records",
      graph: graphFor("CANDIDATE_SHORTLIST", LIVE_CANDIDATE_SHORTLIST),
      location: located(LIVE_CANDIDATE_SHORTLIST, "assessments"),
    },
    {
      list: "a list whose pipe declares no gap, which the graph keeps all the same",
      graph: graphFor("CV_SCREENING", LIVE_CV_SCREENING),
      location: located(LIVE_CV_SCREENING, "pages"),
    },
    {
      list: "the list of a batch whose pipe gives lists",
      graph: graphFor("CV_SCREENING", LIVE_CV_SCREENING),
      location: {
        item: located(LIVE_CV_SCREENING, "pages").item,
        itemPipeRef: "recruitment.extract_cv",
      },
    },
    {
      list: "a list given to the method",
      graph: graphFor("CLAIM_TRIAGE", LIVE_CLAIM_TRIAGE),
      location: located(LIVE_CLAIM_TRIAGE, "photos"),
    },
  ])("is told in $list", ({ graph, location }) => {
    const whole = shown(graph, location);
    expect(whole).not.toContain(words.resultUndescribed);
    expect(whole).not.toContain(FAILED);

    const items = itemsOf(location);
    const gapped = shown(graph, holding(location, { items: [...items, GAP] }));
    expect(gapped).toContain(words.resultsCount(items.length, 1));
    expect(gapped).toContain(`${FAILED} ${GAP.reason}`);
  });

  it("is not read in a record of the method's own", () => {
    const location = located(LIVE_CV_SCREENING, "pages");
    const record = { absent: true, variable_name: "renewal_date", reason: "None stated" };
    const text = shown(
      graphFor("CV_SCREENING", LIVE_CV_SCREENING),
      holding(location, { items: [...itemsOf(location), record] }),
    );
    expect(text).not.toContain(words.resultUndescribed);
    expect(text).not.toContain(words.resultsCount(itemsOf(location).length, 1));
    expect(text).not.toContain(record.reason);
  });

  it("stands on one line in a list no artifact describes", () => {
    const text = shown(STALLS, { item: LABELS.item });
    expect(text).toContain(words.resultUndescribed);
    expect(text).toContain(words.absenceInData(FAILED, GAP.reason));
    expect(text).not.toContain("_absent");
  });
});

describe("a missing output", () => {
  it.each([
    { described: "a pipe describes", location: located(STALLS.graphSpec, "board") },
    { described: "nothing describes", location: { item: LABELS.item } },
  ])("that $described says so and why, with nothing to save", ({ location }) => {
    const text = shown(STALLS, holding(location, GAP));
    expect(text).toContain(`${words.outputMissing} ${GAP.reason}`);
    expect(text).not.toContain(words.resultUndescribed);
    expect(text).not.toContain(words.download);
  });

  it("is not read in a record of the method's own that no artifact describes", () => {
    const record = { absent: true, variable_name: "renewal_date", reason: "None stated", page: 4 };
    const text = shown(STALLS, holding({ item: LABELS.item }, record));
    expect(text).toContain(words.resultUndescribed);
    expect(text).toContain("renewal_date");
  });
});

describe("a reason the host keeps from this reader", () => {
  it.each([
    { place: "a list", location: LABELS, told: FAILED },
    { place: "a list no artifact describes", location: { item: LABELS.item }, told: FAILED },
    {
      place: "a list inside a value no artifact describes",
      location: holding({ item: LABELS.item }, { labels: { items: itemsOf(LABELS) } }),
      told: FAILED,
    },
    { place: "a missing output", location: holding(LABELS, GAP), told: words.outputMissing },
  ])("is left out of $place, where the words stay", ({ location, told }) => {
    const text = shown(STALLS, location, () => undefined);
    expect(text).toContain(told);
    expect(text).not.toContain(GAP.reason);
  });
});
