import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GRAPH_STYLE, GRAPH_THEME, type GraphSpec } from "@graph/types";
import { findStuffByDigest } from "@graph/stuffLookup";
import { LIVE_CV_SCREENING } from "@graph/react/viewer/__stories__/pipelines/specs/_generated/live/pipeline_09";
import { graphFor } from "@graph/react/viewer/__stories__/pipelineArtifacts";
import { STYLE_DETAIL_PANELS } from "../styleDetailPanels";

const MATCH = LIVE_CV_SCREENING.nodes
  .flatMap((node) => node.io?.outputs ?? [])
  .find((item) => item.name === "match");

/** The detailed style's panel, open on the run's `match` value as a click opens it. */
function openMatch(graphSpec: GraphSpec): string {
  const found = findStuffByDigest(graphSpec, MATCH?.digest ?? "");
  if (!found) throw new Error("the fixture has no `match` value");
  return renderToStaticMarkup(
    <>
      {STYLE_DETAIL_PANELS[GRAPH_STYLE.DETAILED]({
        selection: {
          kind: "stuff",
          nodeId: "stuff_match",
          nodeData: { labelText: "match", isPipe: false, isStuff: true },
          stuffData: found.item,
          producerPipeRef: found.producerPipeRef,
          consumer: found.consumer,
        },
        graphspec: graphSpec,
        artifacts: graphFor("CV_SCREENING", graphSpec),
        theme: GRAPH_THEME.LIGHT,
        valueOptions: {},
        nodes: [],
        drawing: null,
        onConceptClick: () => undefined,
        onOpenNode: () => undefined,
      })}
    </>,
  );
}

describe("the detailed style's panel on a data node", () => {
  it("opens a data tab on the value the run recorded", () => {
    expect(openMatch(LIVE_CV_SCREENING)).toContain(">Data</button>");
  });

  it("shows the structure alone when the graph was recorded without its values", () => {
    const withoutValues = JSON.parse(
      JSON.stringify(LIVE_CV_SCREENING, (key, value: unknown) =>
        key === "data" || key === "stuff_data" ? undefined : value,
      ),
    ) as GraphSpec;
    const html = openMatch(withoutValues);
    expect(html).not.toContain(">Data</button>");
    expect(html).toContain("Structure");
  });
});
