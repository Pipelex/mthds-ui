import React from "react";
import { describe, expect, it } from "vitest";
import { GRAPH_DIRECTION, GRAPH_DIRECTION_AUTO } from "@graph/types";
import { GRAPH_STYLES, GRAPH_STYLE_IDS } from "@graph/styles/graphStyles";
import { directionMenuEntries, styleMenuEntries } from "../GraphToolbar";
import { DEFAULT_TOOLBAR_LABELS, resolveToolbarLabels } from "../toolbarLabels";

describe("styleMenuEntries", () => {
  it("gives every style its registry name and description and an icon of its own", () => {
    const entries = styleMenuEntries(DEFAULT_TOOLBAR_LABELS);
    const icons = GRAPH_STYLE_IDS.map((style) => entries[style].icon);
    for (const style of GRAPH_STYLE_IDS) {
      expect(entries[style].name).toBe(GRAPH_STYLES[style].name);
      expect(entries[style].description).toBe(GRAPH_STYLES[style].description);
    }
    for (const icon of icons) expect(React.isValidElement(icon)).toBe(true);
    expect(new Set(icons).size).toBe(GRAPH_STYLE_IDS.length);
  });
});

describe("directionMenuEntries", () => {
  it("says under Automatic which way it drew the graph, while it is the choice", () => {
    const entries = directionMenuEntries(
      DEFAULT_TOOLBAR_LABELS,
      GRAPH_DIRECTION_AUTO,
      GRAPH_DIRECTION.TB,
    );
    expect(entries.auto.name).toBe("Automatic");
    expect(entries.auto.description).toBe("Top-down fits best here");
    expect(entries.TB.description).toBe("The graph runs from top to bottom");
  });

  it("says what Automatic does while another direction is the choice", () => {
    const entries = directionMenuEntries(
      DEFAULT_TOOLBAR_LABELS,
      GRAPH_DIRECTION.LR,
      GRAPH_DIRECTION.LR,
    );
    expect(entries.auto.description).toBe("Whichever way fits the graph best");
  });

  it("speaks the host's language", () => {
    const labels = resolveToolbarLabels({
      directionNames: { TB: "De haut en bas" },
      directionDescriptions: { LR: "Le flux va de gauche à droite" },
      directionAutomaticDrawn: (direction) => `Le plus grand : ${direction}`,
    });
    const entries = directionMenuEntries(labels, GRAPH_DIRECTION_AUTO, GRAPH_DIRECTION.TB);
    expect(entries.TB.name).toBe("De haut en bas");
    expect(entries.LR.description).toBe("Le flux va de gauche à droite");
    expect(entries.auto.description).toBe("Le plus grand : De haut en bas");
    // What the host left out keeps its English.
    expect(entries.TB.description).toBe("The graph runs from top to bottom");
  });
});
