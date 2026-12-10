/**
 * The simple style's colours are named CSS variables a host maps through
 * `paletteColors` (docs/graph-styles.md, "The colours a host maps"). A colour
 * written as a literal, whether an SVG fill, a gradient stop or the fallback of
 * a `var(--x, #hex)`, is one no host can map, so these tests look for literals
 * where the simple style draws a palette role.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AiSparkle } from "@graph/react/styles/simple/simpleColorIcons";
import { DARK_PALETTE_COLORS, LIGHT_PALETTE_COLORS } from "@graph/graphConfig";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import { MEANING_METHOD_DIRS, projectStyle } from "@graph/styles/__tests__/styleTestUtils";

const SIMPLE_CSS = readFileSync(
  new URL("../styles/simple/SimpleStyle.css", import.meta.url),
  "utf8",
);

/** CSS and markup with their comments taken out, so a colour named in prose is not a colour drawn. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "");
}

/**
 * Every literal colour in a piece of CSS or markup: a hex colour, an `rgb()`
 * or `hsl()`, or a named colour given to a fill, a stroke or a gradient stop,
 * whether it stands alone or as the fallback of a `var()`.
 */
function literalColours(text: string): string[] {
  const source = withoutComments(text);
  const found = [
    ...source.matchAll(/#[0-9a-fA-F]{3,8}\b/g),
    ...source.matchAll(/\b(?:rgba?|hsla?)\([^)]*\)/g),
    ...source.matchAll(
      /\b(?:fill|stroke|stop-color|stopColor|color)\s*[=:]\s*"?\s*(?:white|black|red|orange|yellow|gold|green|blue|purple|gray|grey)\b/gi,
    ),
  ];
  return found.map((match) => match[0]);
}

describe("literalColours", () => {
  it.each([
    'fill="#ffcd0f"',
    '<stop stop-color="#fe8401"/>',
    "color: var(--simple-ai-accent, #8be9fd);",
    "filter: drop-shadow(0 0.5px 0.5px rgb(15 23 42 / 0.12));",
    "stroke: hsl(43 96% 56%);",
    'fill="orange"',
  ])("finds the literal in %j", (text) => {
    expect(literalColours(text)).not.toEqual([]);
  });

  it.each([
    'fill="currentColor"',
    "color: var(--simple-ai-accent);",
    "stroke: var(--simple-edge, var(--color-edge));",
    "/* a warm #ffcd0f sparkle, once */ color: var(--simple-ai-accent);",
  ])("finds none in %j", (text) => {
    expect(literalColours(text)).toEqual([]);
  });
});

describe("the AI sparkle", () => {
  const markup = renderToStaticMarkup(
    React.createElement(AiSparkle, { size: 16, label: "Calls an AI model" }),
  );

  it("draws in currentColor, with no fill or gradient of its own", () => {
    expect(literalColours(markup)).toEqual([]);
    expect(markup).not.toContain("url(#");
    expect(markup).toContain('fill="currentColor"');
  });

  it("takes its colour from --simple-ai-accent", () => {
    expect(markup).toContain('class="simple-ai-sparkle"');
    const rule = /\.simple-ai-sparkle\s*\{([^}]*)\}/.exec(SIMPLE_CSS)?.[1] ?? "";
    expect(rule).toMatch(/(^|[\s;])color:\s*var\(--simple-ai-accent\);/);
  });
});

describe("the simple style's arrows", () => {
  const ROOT = join(__dirname, "../../../../data/pipelines");
  const spec = buildStaticGraphSpecFromToml(
    readFileSync(join(ROOT, MEANING_METHOD_DIRS.claim_triage, "bundle.mthds"), "utf8"),
  ).spec;
  const { edges } = projectStyle(spec, "simple");

  it("colour their lines, heads and labels through named variables alone", () => {
    expect(edges.length).toBeGreaterThan(0);
    for (const edge of edges) {
      const colours = [
        edge.style?.stroke,
        typeof edge.markerEnd === "object" ? edge.markerEnd.color : undefined,
        edge.labelStyle?.fill,
        edge.labelBgStyle?.fill,
      ].filter((value): value is string => typeof value === "string");
      for (const colour of colours) {
        expect(colour, `${edge.id}: ${colour}`).toMatch(/^var\(--/);
        expect(literalColours(colour), `${edge.id}: ${colour}`).toEqual([]);
      }
    }
  });
});

describe("the simple style's stylesheet", () => {
  it("writes no literal colour, its shadows included", () => {
    expect(literalColours(SIMPLE_CSS)).toEqual([]);
  });

  it("reads the key step's glow and the icons' shadow from the palette", () => {
    const rule = (selector: string) =>
      new RegExp(`${selector.replace(/[.[\]]/g, "\\$&")}\\s*\\{([^}]*)\\}`).exec(
        withoutComments(SIMPLE_CSS),
      )?.[1] ?? "";
    expect(rule(".simple-step--focus-key")).toMatch(/box-shadow:\s*var\(--simple-focus-shadow\);/);
    expect(withoutComments(SIMPLE_CSS)).toMatch(
      /\.simple-color-icon,\s*\.simple-file-badge\s*\{\s*filter:\s*var\(--simple-icon-shadow\);\s*\}/,
    );
  });

  it("reads every --simple-* variable from both palettes, unless it sets the variable itself", () => {
    const source = withoutComments(SIMPLE_CSS);
    const read = new Set([...source.matchAll(/var\((--simple-[\w-]+)/g)].map((match) => match[1]));
    const setHere = new Set(
      [...source.matchAll(/(--simple-[\w-]+)\s*:/g)].map((match) => match[1]),
    );
    const unmapped = [...read].filter(
      (name) =>
        !setHere.has(name) && !(name in DARK_PALETTE_COLORS && name in LIGHT_PALETTE_COLORS),
    );
    expect(unmapped).toEqual([]);
    for (const name of ["--simple-focus-shadow", "--simple-icon-shadow"]) {
      expect(DARK_PALETTE_COLORS[name], name).toBeDefined();
      expect(LIGHT_PALETTE_COLORS[name], name).toBeDefined();
    }
  });
});
