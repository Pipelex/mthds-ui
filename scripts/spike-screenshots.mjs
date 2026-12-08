#!/usr/bin/env node
// Screenshots of the experimental flowchart spike's methods, for the record
// kept of each drawing version. Spike branch only.
//
// Reads a running Storybook (default http://localhost:6006) and writes one PNG
// per story, direction and theme into the directory given:
//
//   node scripts/spike-screenshots.mjs --out <dir> [--url <storybook>]
//     [--directions TB,LR] [--themes light,dark] [--stories <id>,<id>]
//     [--style <name>]
//
// `--style` picks a graph style by its name in the style menu ("Simple",
// "Experimental"), as a reader picks it; without it, the story's own style.
//
// The direction and the theme are set with the graph toolbar's own buttons,
// as a reader sets them.
//
// File names are `<story>-<direction>-<theme>.png`, the story being its
// Storybook id without the title prefix.

import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const TITLE_PREFIX = "graph-experimental-meaningful-methods--";
const DEFAULT_STORIES = [
  "claim-triage",
  "candidate-shortlist",
  "nda-redline",
  "quarterly-review-deck",
  "bug-report-triage",
  "claim-triage-guessed",
  "candidate-shortlist-guessed",
  "nda-redline-guessed",
  "quarterly-review-deck-guessed",
  "bug-report-triage-guessed",
  "fixture-cv-screening",
  "fixture-deep-nesting",
  "fixture-wide-parallel",
];

function parseArgs(argv) {
  const args = { url: "http://localhost:6006", directions: ["TB", "LR"], themes: ["light"] };
  for (let i = 0; i < argv.length; i += 2) {
    const [key, value] = [argv[i], argv[i + 1]];
    if (value === undefined) throw new Error(`missing a value after ${key}`);
    if (key === "--out") args.out = resolve(value);
    else if (key === "--url") args.url = value;
    else if (key === "--directions") args.directions = value.split(",");
    else if (key === "--themes") args.themes = value.split(",");
    else if (key === "--stories") args.stories = value.split(",");
    else if (key === "--style") args.style = value;
    else throw new Error(`unknown option ${key}`);
  }
  if (!args.out) throw new Error("--out <dir> is required");
  args.stories ??= DEFAULT_STORIES;
  return args;
}

const args = parseArgs(process.argv.slice(2));
mkdirSync(args.out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1600, height: 1100 },
  deviceScaleFactor: 2,
  // A still shows the drawing, not a frame of its motion: the flowing arrows'
  // pulse stops under reduced motion.
  reducedMotion: "reduce",
});
const written = [];
try {
  for (const story of args.stories) {
    const id = story.includes("--") ? story : `${TITLE_PREFIX}${story}`;
    const name = id.slice(id.indexOf("--") + 2);
    for (const direction of args.directions) {
      for (const theme of args.themes) {
        await page.goto(`${args.url}/iframe.html?id=${id}&viewMode=story`);
        await page.waitForSelector(".react-flow__node", { timeout: 20000 });
        // The first layout is asynchronous: a toggle pressed before it lands is lost.
        await page.waitForTimeout(1500);
        if (args.style) {
          await page.locator(".graph-toolbar-style > button").click();
          await page.getByRole("menuitemradio", { name: new RegExp(`^${args.style}`) }).click();
          await page.waitForTimeout(1500);
        }
        // The direction is set the way a reader sets it, with the toolbar's
        // toggle, whose label names the direction it switches to.
        const toHorizontal = page.getByRole("button", { name: "Switch to horizontal layout" });
        const isVertical = (await toHorizontal.count()) > 0;
        if ((direction === "LR") === isVertical) {
          await page
            .getByRole("button", {
              name: isVertical ? "Switch to horizontal layout" : "Switch to vertical layout",
            })
            .click();
        }
        // The theme is set with the toolbar's theme button, which cycles
        // through its modes and names the current one in its label.
        for (let i = 0; i < 3; i += 1) {
          const themeButton = page.getByRole("button", { name: /^Theme: / });
          const label = (await themeButton.getAttribute("aria-label")) ?? "";
          if (label.startsWith(`Theme: ${theme} `)) break;
          await themeButton.click();
        }
        // Let the layout settle and the viewport fit before the shot.
        await page.waitForTimeout(2000);
        const file = join(args.out, `${name}-${direction}-${theme}.png`);
        await page.screenshot({ path: file });
        written.push(file);
      }
    }
  }
} finally {
  await browser.close();
}
process.stdout.write(written.map((file) => `wrote ${file}`).join("\n") + "\n");
