import React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import {
  ENRICHED_SPEC,
  NODE_ANALYZE_CANDIDATE,
  NODE_SCORE_MATCH,
  NODE_FAILED,
} from "../../enrichedMockData";
import { PipeStory, detailPanelDecorator, detailPanelParameters } from "../../_shared";

const meta: Meta = {
  title: "Misc/Detail Panel/Pipes/PipeLLM",
  parameters: detailPanelParameters,
  decorators: [detailPanelDecorator],
};

export default meta;
type Story = StoryObj;

export const Analyze: Story = {
  name: "Analyze (happy path)",
  render: () => <PipeStory node={NODE_ANALYZE_CANDIDATE} spec={ENRICHED_SPEC} />,
};

/**
 * A step that states its `action` and its `activity`: the panel shows both,
 * what the step does and what a run shows while it works, since neither is
 * derived from the other.
 */
export const OwnWordsAction: Story = {
  name: "The method's own words: action and activity",
  render: () => (
    <PipeStory
      node={{
        ...NODE_ANALYZE_CANDIDATE,
        action: "Analyze the candidate",
        activity: "Analyzing the candidate",
      }}
      spec={ENRICHED_SPEC}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(await canvas.findByText("What it does")).toBeVisible();
    expect(canvas.getByText("Analyze the candidate")).toBeVisible();
    expect(canvas.getByText("During a run")).toBeVisible();
    expect(canvas.getByText("Analyzing the candidate")).toBeVisible();
  },
};

/** A step that states only its `activity`: the panel shows it, as the words read during a run. */
export const OwnWordsActivity: Story = {
  name: "The method's own words: activity",
  render: () => (
    <PipeStory
      node={{ ...NODE_ANALYZE_CANDIDATE, activity: "Analyzing the candidate" }}
      spec={ENRICHED_SPEC}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(await canvas.findByText("During a run")).toBeVisible();
    expect(canvas.getByText("Analyzing the candidate")).toBeVisible();
    expect(canvas.queryByText("What it does")).toBeNull();
  },
};

export const Score: Story = {
  render: () => <PipeStory node={NODE_SCORE_MATCH} spec={ENRICHED_SPEC} />,
};

/**
 * A pipe the run failed in: its problem document, read by its core members
 * alone, first in the panel, and nothing of the runtime's own members.
 */
export const Failed: Story = {
  render: () => <PipeStory node={NODE_FAILED} spec={ENRICHED_SPEC} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(await canvas.findByText("The provider is rate limiting this deployment")).toBeVisible();
    expect(canvas.getByText("provider.rate_limited")).toBeVisible();
    expect(canvas.getByText(/is rate limiting this deployment's calls/)).toBeVisible();
    expect(canvas.getByText("Failed in")).toBeVisible();
    expect(canvas.getByText("broken_pipe (this pipe)")).toBeVisible();
    expect(canvas.getByText("cv_screening › broken_pipe")).toBeVisible();
    expect(canvas.getByText("Next step")).toBeVisible();
    expect(canvas.getByText("Wait, then run the method again.")).toBeVisible();
    expect(canvas.queryByText(/Traceback/)).toBeNull();
  },
};
