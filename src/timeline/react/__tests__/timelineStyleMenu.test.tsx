import React from "react";
import { describe, expect, it } from "vitest";
import { TIMELINE_STYLE_IDS } from "@timeline/styles/timelineStyles";
import { TIMELINE_STYLE_ICONS } from "../TimelineStyleMenu";

describe("TIMELINE_STYLE_ICONS", () => {
  it("gives every style an icon of its own", () => {
    const icons = TIMELINE_STYLE_IDS.map((style) => TIMELINE_STYLE_ICONS[style]);
    for (const icon of icons) expect(React.isValidElement(icon)).toBe(true);
    expect(new Set(icons).size).toBe(TIMELINE_STYLE_IDS.length);
  });
});
