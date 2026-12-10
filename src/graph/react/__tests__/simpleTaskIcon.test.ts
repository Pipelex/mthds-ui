/**
 * Every task word the simple style knows has an icon and the verb its step's
 * header reads, so a step stating any of them, `consolidation` included, is
 * drawn with both.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TASK_WORDS, TaskIcon } from "@graph/react/styles/simple/simpleMarkIcons";
import { PIPE_TASKS, type PipeTask } from "@graph/styles/simple/vocabularies";

const render = (task: PipeTask | null) =>
  renderToStaticMarkup(React.createElement(TaskIcon, { task }));

describe("TaskIcon and the task's words", () => {
  it.each([...PIPE_TASKS])("draws an icon and a verb for %s", (task) => {
    expect(render(task)).toContain("<svg");
    expect(TASK_WORDS[task]).toMatch(/^[A-Z][a-z]+$/);
  });

  it("words a consolidation step as consolidating", () => {
    expect(TASK_WORDS.consolidation).toBe("Consolidate");
    expect(render("consolidation")).toContain('aria-label="consolidates"');
  });

  it("draws nothing when no task is known", () => {
    expect(render(null)).toBe("");
  });
});
