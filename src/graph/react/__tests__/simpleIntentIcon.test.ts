/**
 * A value's intent icon is looked up by the author's word, so a word the
 * standard does not have draws nothing, a word an object's prototype holds
 * (`constructor`, `toString`) included, rather than crashing the render.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { IntentIcon } from "@graph/react/styles/simple/simpleMarkIcons";
import { INTENT_WORDS, hasIntentIcon } from "@graph/styles/simple/vocabularies";

const render = (intent: string | null) =>
  renderToStaticMarkup(React.createElement(IntentIcon, { intent }));

describe("IntentIcon", () => {
  it.each(["constructor", "toString", "__proto__", "sketch"])("draws nothing for %s", (word) => {
    expect(hasIntentIcon(word)).toBe(false);
    expect(render(word)).toBe("");
  });

  it("draws an icon for every word of the standard", () => {
    for (const word of INTENT_WORDS) {
      expect(hasIntentIcon(word)).toBe(true);
      expect(render(word)).toContain("<svg");
    }
  });

  it("draws nothing when the value states no intent", () => {
    expect(hasIntentIcon(null)).toBe(false);
    expect(render(null)).toBe("");
  });
});
