import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { SlotMarkers } from "@graph/slotMarkers";
import type { ConceptInfo } from "@graph/types";
import { ConceptDetailPanel } from "../ConceptDetailPanel";

const CANDIDATE_CONCEPT: ConceptInfo = {
  code: "Candidate",
  domain_code: "demo",
  description: "Candidate profile",
  structure_class_name: "Candidate",
  refines: null,
  json_schema: {
    type: "object",
    required: ["name"],
    // `summary` is optional on purpose: the dry panel must still describe it.
    properties: {
      name: { type: "string", description: "Candidate name" },
      summary: { type: "string", description: "Short pitch" },
    },
  },
};

// Schema field names, payload keys, and payload values are all deliberately
// disjoint, so an assertion on a schema field name can never be satisfied by
// the data, or the reverse. Payload *keys* matter as much as values here:
// StuffViewer renders the payload as escaped `JSON.stringify` output, so a key
// spelled like a schema field would land in the same HTML the schema
// assertions read.
const GENERATED_IO_DATA = {
  digest: "candidate",
  name: "candidate",
  concept: "Candidate",
  content_type: "application/json",
  data: {
    who: "Polyfactory Jane",
    blurb: "Generated dry-run payload that should not display",
  },
};

describe("ConceptDetailPanel heading", () => {
  it("writes the concept as the method does, markers included", () => {
    const heading = (multiplicity: boolean | undefined, markers: SlotMarkers) =>
      renderToStaticMarkup(
        React.createElement(ConceptDetailPanel, {
          concept: CANDIDATE_CONCEPT,
          ioData: { digest: "candidate", name: "candidate", concept: "Candidate", multiplicity },
          markers,
        }),
      );
    expect(heading(true, { optional_items: true })).toContain("Candidate?[]");
    expect(heading(undefined, { presence: "tolerant" })).toContain("Candidate??");
  });
});

describe("ConceptDetailPanel dry mode", () => {
  it("shows structure instead of generated dry-run data", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConceptDetailPanel, {
        concept: CANDIDATE_CONCEPT,
        ioData: GENERATED_IO_DATA,
        isDryRun: true,
      }),
    );

    expect(html).toContain("Structure");
    expect(html).toContain("name");
    expect(html).not.toContain("Polyfactory Jane");
    expect(html).not.toContain("Generated dry-run payload");
  });

  it("describes optional schema fields too", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConceptDetailPanel, {
        concept: CANDIDATE_CONCEPT,
        ioData: GENERATED_IO_DATA,
        isDryRun: true,
      }),
    );

    expect(html).toContain("summary");
    expect(html).toContain("Short pitch");
  });

  it("shows data by default for non-dry concept instances", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConceptDetailPanel, {
        concept: CANDIDATE_CONCEPT,
        ioData: GENERATED_IO_DATA,
        renderData: () => React.createElement("pre", null, JSON.stringify(GENERATED_IO_DATA.data)),
      }),
    );

    expect(html).toContain("Data");
    expect(html).toContain("Polyfactory Jane");
    expect(html).toContain("Generated dry-run payload");
  });

  it("offers no Data tab when nothing can render the data", () => {
    // The panel stopped rendering data itself when StuffViewer was deleted: the
    // view is the host's, supplied through `renderData`. A tab that opened onto
    // an empty pane would read as data that failed to load rather than as a
    // viewer that was never given a way to show it, so with no renderer there
    // are no tabs at all - just the structure.
    const html = renderToStaticMarkup(
      React.createElement(ConceptDetailPanel, {
        concept: CANDIDATE_CONCEPT,
        ioData: GENERATED_IO_DATA,
      }),
    );

    expect(html).not.toContain('role="tab"');
    expect(html).toContain("Structure");
    expect(html).not.toContain("Polyfactory Jane");
  });

  it("offers no Data tab when the renderer declines this item", () => {
    // Returning nothing is the renderer's documented way of saying "not mine" -
    // a method INPUT, which no pipe produced and no output descriptor
    // describes. It must land in the same place as no renderer at all.
    const html = renderToStaticMarkup(
      React.createElement(ConceptDetailPanel, {
        concept: CANDIDATE_CONCEPT,
        ioData: GENERATED_IO_DATA,
        renderData: () => null,
      }),
    );

    expect(html).not.toContain('role="tab"');
    expect(html).toContain("Structure");
  });
});

describe("ConceptDetailPanel multiplicity", () => {
  const DOCUMENT: ConceptInfo = {
    code: "Document",
    domain_code: "native",
    description: "A document",
    structure_class_name: "DocumentContent",
  };

  function render(multiplicity?: boolean | number | null): string {
    return renderToStaticMarkup(
      React.createElement(ConceptDetailPanel, {
        concept: DOCUMENT,
        ioData: { name: "cvs", digest: "input:cvs", concept: "Document", multiplicity },
        isDryRun: true,
      }),
    );
  }

  it("names a variable-length list with its marker and says it is a list", () => {
    const html = render(true);
    expect(html).toContain('<span class="detail-concept-code">Document[]</span>');
    expect(html).toContain("A variable-length list of Document items");
    // The concept's own description still describes one item.
    expect(html).toContain("A document");
  });

  it("names a fixed-count list with its count", () => {
    const html = render(5);
    expect(html).toContain('<span class="detail-concept-code">Document[5]</span>');
    expect(html).toContain("A fixed-length list of exactly 5 Document items");
  });

  it.each([undefined, null, false, 1])(
    "renders a single-valued stuff (%s) exactly as before",
    (multiplicity) => {
      const html = render(multiplicity);
      expect(html).toContain('<span class="detail-concept-code">Document</span>');
      expect(html).not.toContain("detail-multiplicity");
    },
  );

  it("shows a bare concept opened from a pipe's io pill, with no io item", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConceptDetailPanel, { concept: DOCUMENT }),
    );
    expect(html).toContain('<span class="detail-concept-code">Document</span>');
    expect(html).not.toContain("detail-multiplicity");
  });
});
