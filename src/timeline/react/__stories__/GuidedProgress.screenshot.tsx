/**
 * Visual regression for the run timeline's guided style: the key states of
 * `GuidedProgress.stories.tsx`, rendered as Storybook renders them (its
 * project annotations, so its stylesheets), compared with committed reference
 * images. Run by `make test-screenshots`, outside `make test` — see
 * `vitest.screenshots.config.mts` for why.
 */
import { composeStories, setProjectAnnotations } from "@storybook/react-vite";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import previewAnnotations from "../../../../.storybook/preview";
import * as stories from "./GuidedProgress.stories";

setProjectAnnotations([previewAnnotations]);
const {
  ByPipeUnderWay,
  Deciding,
  Failed,
  HighStakesFailed,
  HighStakesUnderWay,
  MarksDone,
  NoReadings,
} = composeStories(stories);

let root: Root | null = null;
let container: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

/** Render a story into a box of the stories' width and wait until its lines are drawn. */
async function renderStory(story: React.ReactElement, lines: number): Promise<HTMLElement> {
  container = document.createElement("div");
  container.style.cssText = "width: 760px; padding: 0; background: #ffffff;";
  document.body.style.margin = "0";
  document.body.appendChild(container);
  const target = container;
  act(() => {
    root = createRoot(target);
    root.render(story);
  });
  await expect
    .poll(() => target.querySelectorAll(".mthds-simple-progress-line").length, { timeout: 15000 })
    .toBeGreaterThanOrEqual(lines);
  return target;
}

describe("the guided style, as the stories draw it", () => {
  for (const theme of ["dark", "light"] as const) {
    it(`draws a run mid-way through the method's arc, ${theme}`, async () => {
      const target = await renderStory(<Deciding theme={theme} />, 6);
      await expect.element(page.elementLocator(target)).toMatchScreenshot(`deciding-${theme}`);
    });

    it(`draws a run that failed in one stage, ${theme}`, async () => {
      const target = await renderStory(<Failed theme={theme} />, 6);
      await expect.element(page.elementLocator(target)).toMatchScreenshot(`failed-${theme}`);
    });

    it(`draws a high-stakes step under way and the decision ahead, ${theme}`, async () => {
      const target = await renderStory(<HighStakesUnderWay theme={theme} />, 6);
      await expect.element(page.elementLocator(target)).toMatchScreenshot(`high-stakes-${theme}`);
    });

    it(`draws a high-stakes step that failed, ${theme}`, async () => {
      const target = await renderStory(<HighStakesFailed theme={theme} />, 6);
      await expect
        .element(page.elementLocator(target))
        .toMatchScreenshot(`high-stakes-failed-${theme}`);
    });

    it(`draws a finished run with its file and its result, ${theme}`, async () => {
      const target = await renderStory(<MarksDone theme={theme} />, 7);
      await expect.element(page.elementLocator(target)).toMatchScreenshot(`marks-done-${theme}`);
    });

    it(`draws the steps alone without readings, ${theme}`, async () => {
      const target = await renderStory(<NoReadings theme={theme} />, 5);
      await expect.element(page.elementLocator(target)).toMatchScreenshot(`no-readings-${theme}`);
    });

    it(`draws what readings by pipe say of the steps shown, ${theme}`, async () => {
      const target = await renderStory(<ByPipeUnderWay theme={theme} />, 4);
      await expect.element(page.elementLocator(target)).toMatchScreenshot(`by-pipe-${theme}`);
    });
  }
});
