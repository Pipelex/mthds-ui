import { describe, expect, it } from "vitest";

import {
  GRAPH_DIRECTION,
  GRAPH_DIRECTION_AUTO,
  GRAPH_STYLE,
  GRAPH_THEME_MODE,
  VALIDATION_STATE,
} from "@graph/types";
import { GRAPH_STYLES } from "@graph/styles/graphStyles";
import { directionIcon, directionLabel, themeModeLabel } from "../GraphToolbar";
import { DEFAULT_TOOLBAR_LABELS, resolveToolbarLabels } from "../toolbarLabels";
import { validationLabel } from "../ValidationPanel";
import { GRAPH_IMAGE_MAX_PIXELS, graphImageFileName, graphImageScale } from "../graphImage";

describe("resolveToolbarLabels", () => {
  it("is the English labels when the host passes none", () => {
    expect(resolveToolbarLabels()).toBe(DEFAULT_TOOLBAR_LABELS);
  });

  it("takes the host's labels over the English and keeps the rest", () => {
    const labels = resolveToolbarLabels({
      download: "Télécharger en image",
      fullScreen: "Plein écran",
    });
    expect(labels.download).toBe("Télécharger en image");
    expect(labels.fullScreen).toBe("Plein écran");
    expect(labels.zoomIn).toBe(DEFAULT_TOOLBAR_LABELS.zoomIn);
  });

  it("merges a name table key by key", () => {
    const labels = resolveToolbarLabels({
      styleNames: { [GRAPH_STYLE.DETAILED]: "Détaillée" },
      directionNames: { [GRAPH_DIRECTION_AUTO]: "Automatique" },
    });
    expect(labels.styleNames[GRAPH_STYLE.DETAILED]).toBe("Détaillée");
    expect(labels.styleNames[GRAPH_STYLE.SIMPLE]).toBe(GRAPH_STYLES[GRAPH_STYLE.SIMPLE].name);
    expect(labels.directionNames[GRAPH_DIRECTION_AUTO]).toBe("Automatique");
    expect(labels.directionNames[GRAPH_DIRECTION.TB]).toBe("Top-down");
  });

  it("keeps the English for a label passed as undefined", () => {
    const labels = resolveToolbarLabels({ fit: undefined, themeNames: { dark: undefined } });
    expect(labels.fit).toBe(DEFAULT_TOOLBAR_LABELS.fit);
    expect(labels.themeNames.dark).toBe("dark");
  });
});

describe("the English defaults", () => {
  it("names the stage bands' toggle by what a click does", () => {
    expect(DEFAULT_TOOLBAR_LABELS.showStageBands).toBe("Show the stage bands");
    expect(DEFAULT_TOOLBAR_LABELS.hideStageBands).toBe("Hide the stage bands");
  });

  it("names the validation state as the widget always has", () => {
    expect(DEFAULT_TOOLBAR_LABELS.validation(VALIDATION_STATE.INVALID, 2)).toBe(
      validationLabel(VALIDATION_STATE.INVALID, 2),
    );
  });
});

describe("directionLabel", () => {
  it("names the current direction and the one a click moves to", () => {
    expect(directionLabel(GRAPH_DIRECTION_AUTO)).toBe("Direction: Automatic — switch to Top-down");
    expect(directionLabel(GRAPH_DIRECTION.TB)).toBe("Direction: Top-down — switch to Left-right");
    expect(directionLabel(GRAPH_DIRECTION.LR)).toBe("Direction: Left-right — switch to Automatic");
  });

  it("speaks the host's language", () => {
    const labels = resolveToolbarLabels({
      direction: (current, next) => `Sens : ${current} — passer à ${next}`,
      directionNames: { auto: "Automatique", TB: "De haut en bas", LR: "De gauche à droite" },
    });
    expect(directionLabel(GRAPH_DIRECTION_AUTO, labels)).toBe(
      "Sens : Automatique — passer à De haut en bas",
    );
  });
});

describe("directionIcon", () => {
  it("draws Automatic, Top-down and Left-right apart", () => {
    const auto = directionIcon(GRAPH_DIRECTION_AUTO);
    const topDown = directionIcon(GRAPH_DIRECTION.TB);
    const leftRight = directionIcon(GRAPH_DIRECTION.LR);
    expect(auto).not.toBe(topDown);
    expect(auto).not.toBe(leftRight);
    expect(topDown).not.toBe(leftRight);
  });

  it("draws a bottom-up or right-to-left start as its twin", () => {
    expect(directionIcon(GRAPH_DIRECTION.BT)).toBe(directionIcon(GRAPH_DIRECTION.TB));
    expect(directionIcon(GRAPH_DIRECTION.RL)).toBe(directionIcon(GRAPH_DIRECTION.LR));
  });
});

describe("themeModeLabel with labels", () => {
  it("speaks the host's language", () => {
    const labels = resolveToolbarLabels({
      theme: (current, next) => `Thème : ${current} — passer à ${next}`,
      themeNames: { system: "système", light: "clair", dark: "sombre" },
    });
    expect(themeModeLabel(GRAPH_THEME_MODE.LIGHT, labels)).toBe("Thème : clair — passer à sombre");
  });
});

describe("graphImageFileName", () => {
  it("adds .png to the host's name", () => {
    expect(graphImageFileName("Invoice checker")).toBe("Invoice checker.png");
  });

  it("keeps a name that already ends in .png", () => {
    expect(graphImageFileName("flow.PNG")).toBe("flow.PNG");
  });

  it("falls back to graph.png for no name or a blank one", () => {
    expect(graphImageFileName(undefined)).toBe("graph.png");
    expect(graphImageFileName("   ")).toBe("graph.png");
  });
});

describe("graphImageScale", () => {
  it("draws the picture at twice its size", () => {
    expect(graphImageScale(1000, 600)).toBe(2);
  });

  it("holds the longest side to 8192 pixels", () => {
    expect(graphImageScale(6000, 1000)).toBeCloseTo(8192 / 6000);
    expect(graphImageScale(1000, 6000) * 6000).toBeCloseTo(8192);
  });

  it("holds the whole picture to the pixels iOS Safari draws", () => {
    // Twice 3000 by 2500 would be 30 million pixels, both sides under 8192.
    const scale = graphImageScale(3000, 2500);
    expect(scale).toBeLessThan(2);
    expect(3000 * scale * (2500 * scale)).toBeCloseTo(GRAPH_IMAGE_MAX_PIXELS);
  });
});

describe("the validation panel's labels", () => {
  it("are English by default and a host's when it passes them", () => {
    expect(DEFAULT_TOOLBAR_LABELS.validationPanel).toBe("Validation issues");
    expect(DEFAULT_TOOLBAR_LABELS.validationFix).toBe("Fix:");
    expect(DEFAULT_TOOLBAR_LABELS.validationEmpty(VALIDATION_STATE.VALID)).toBe("No issues found.");
    const labels = resolveToolbarLabels({
      validationPanel: "Problèmes de validation",
      validationEmpty: () => "Aucun problème.",
    });
    expect(labels.validationPanel).toBe("Problèmes de validation");
    expect(labels.validationEmpty(VALIDATION_STATE.VALID)).toBe("Aucun problème.");
    expect(labels.validationFix).toBe("Fix:");
  });
});
