import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildProblem } from "mthds/errors";
import type { Problem } from "mthds/errors";

import type {
  ConceptInfo,
  GraphSpec,
  GraphSpecNode,
  PipeBlueprintUnion,
  PipeStatus,
} from "@graph/types";
import { PipeDetailPanel } from "../PipeDetailPanel";

function makeNode(): GraphSpecNode {
  return {
    id: "op1",
    kind: "operator",
    pipe_code: "score_candidate",
    pipe_type: "PipeFunc",
    description: "Score the candidate",
    domain_code: "demo",
    status: "scheduled",
    timing: {
      started_at: "2026-07-08T10:00:00.000Z",
      ended_at: "2026-07-08T10:00:01.230Z",
      duration: 1.23,
    },
    io: {
      inputs: [{ name: "candidate", concept: "CandidateProfile", digest: "candidate" }],
      outputs: [{ name: "score", concept: "Score", digest: "score" }],
    },
    execution_data: { runtime_value: "shown only for runtime specs" },
    metrics: { tokens: 123 },
    tags: { outcome: "accepted" },
  };
}

function renderPanel(mode?: "dry" | "live" | "static", overlaidStatus?: PipeStatus): string {
  const node = makeNode();
  const spec: GraphSpec = {
    meta: mode === undefined ? { format: "mthds" } : { format: "mthds", mode },
    nodes: [node],
    edges: [],
  };
  return renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec, overlaidStatus }));
}

describe("PipeDetailPanel on a spec no validator read", () => {
  it("shows its node although another one carries no io", () => {
    const node = makeNode();
    const bare = { ...makeNode(), id: "op2", io: undefined } as unknown as GraphSpecNode;
    const spec: GraphSpec = { meta: { format: "mthds" }, nodes: [node, bare], edges: [] };
    const html = renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));
    expect(html).toContain("CandidateProfile");
  });
});

const DOCUMENT_CONCEPT: ConceptInfo = {
  code: "Document",
  domain_code: "demo",
  description: "A document",
  structure_class_name: "Document",
  refines: null,
};

const TEXT_CONCEPT: ConceptInfo = {
  code: "Text",
  domain_code: "demo",
  description: "Extracted text",
  structure_class_name: "Text",
  refines: null,
};

const EXTRACT_BLUEPRINT: Extract<PipeBlueprintUnion, { type: "PipeExtract" }> = {
  type: "PipeExtract",
  pipe_category: "PipeOperator",
  code: "extract_document",
  domain_code: "demo",
  description: "Extract a document",
  inputs: {
    document: { concept: DOCUMENT_CONCEPT, multiplicity: null },
  },
  output: { concept: TEXT_CONCEPT, multiplicity: null },
  extract_choice: "authored-extract-choice",
  should_caption_images: false,
  max_page_images: null,
  should_include_page_views: false,
  page_views_dpi: null,
  render_js: null,
  include_raw_html: null,
  image_stuff_name: null,
  document_stuff_name: "document",
};

function renderExtractPanel(mode: "dry" | "live"): string {
  const node: GraphSpecNode = {
    id: "extract",
    kind: "operator",
    pipe_code: "extract_document",
    pipe_type: "PipeExtract",
    description: "Extract a document",
    domain_code: "demo",
    status: "succeeded",
    io: {
      inputs: [{ name: "document", concept: "Document", digest: "document" }],
      outputs: [{ name: "text", concept: "Text", digest: "text" }],
    },
    // A real deck resolution, not mock content. Named accordingly: `resolved_model`
    // is NOT polyfactory output — across all 32 checked-in dry specs it only ever
    // holds real model names (claude-4.6-sonnet, linkup-standard) or real deck
    // aliases (@default-general). Only stuff CONTENT is fabricated in a dry run.
    execution_data: { resolved_model: "deck-resolved-model", runtime_value: "generated" },
  };
  const spec: GraphSpec = {
    meta: { format: "mthds", mode },
    nodes: [node],
    edges: [],
    pipe_registry: {
      "demo.extract_document": EXTRACT_BLUEPRINT,
    },
  };
  return renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));
}

describe("PipeDetailPanel mode chrome", () => {
  it("hides runtime status, timing, execution data, and metrics for static specs", () => {
    const html = renderPanel("static");

    expect(html).not.toContain("detail-status");
    expect(html).not.toContain("scheduled");
    expect(html).not.toContain("1.23s");
    expect(html).not.toContain("Execution");
    expect(html).not.toContain("runtime_value");
    expect(html).not.toContain("Metrics");
    expect(html).not.toContain("tokens");
    expect(html).toContain("Tags");
    expect(html).toContain("outcome");
    expect(html).toContain("accepted");
  });

  it("hides a dry run's status and timing, which are mocks, and its generated payload data", () => {
    const html = renderPanel("dry");

    expect(html).not.toContain("detail-status");
    expect(html).not.toContain("scheduled");
    expect(html).not.toContain("1.23s");
    expect(html).not.toContain("Execution");
    expect(html).not.toContain("runtime_value");
    expect(html).not.toContain("Metrics");
    expect(html).not.toContain("tokens");
  });

  it("shows the status a host's statusMap gave a dry run's node, without the mock's timing", () => {
    const html = renderPanel("dry", "running");

    expect(html).toContain("detail-status");
    expect(html).toContain("running");
    expect(html).not.toContain("scheduled");
    expect(html).not.toContain("1.23s");
  });

  it("shows a host's status on a live node without the trace's duration, which is another state's", () => {
    const html = renderPanel("live", "running");

    expect(html).toContain("running");
    expect(html).not.toContain("scheduled");
    expect(html).not.toContain("1.23s");
  });

  it("shows the resolved model in a dry spec, but still hides generated payload data", () => {
    // Model resolution is a deterministic deck lookup, so it holds in a dry run and is
    // shown: the Model row would otherwise read `@default-general` with nothing under
    // it, which is the alias question left unanswered. Everything else in
    // execution_data is a product of the run and stays hidden.
    const html = renderExtractPanel("dry");

    expect(html).toContain("authored-extract-choice");
    expect(html).toContain("deck-resolved-model");
    expect(html).not.toContain("generated");
  });

  it("keeps runtime data for live specs", () => {
    const html = renderPanel("live");

    expect(html).toContain("detail-status");
    expect(html).toContain("scheduled");
    expect(html).toContain("1.23s");
    expect(html).toContain("Execution");
    expect(html).toContain("runtime_value");
    expect(html).toContain("Metrics");
    expect(html).toContain("tokens");
  });

  it("keeps runtime data for legacy specs without an explicit mode", () => {
    const html = renderPanel();

    expect(html).toContain("Execution");
    expect(html).toContain("runtime_value");
  });
});

describe("PipeDetailPanel io pills", () => {
  it("marks a plural input's concept and leaves a single one bare", () => {
    const node: GraphSpecNode = {
      ...makeNode(),
      io: {
        inputs: [
          { name: "cvs", concept: "Document", digest: "cvs", multiplicity: true },
          { name: "job_offer", concept: "Document", digest: "offer" },
        ],
        outputs: [{ name: "scores", concept: "Score", digest: "scores", multiplicity: 4 }],
      },
    };
    const spec: GraphSpec = { meta: { format: "mthds", mode: "static" }, nodes: [node], edges: [] };
    const html = renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));

    expect(html).toContain('<span class="detail-io-concept">Document[]</span>');
    expect(html).toContain('<span class="detail-io-concept">Document</span>');
    expect(html).toContain('<span class="detail-io-concept">Score[4]</span>');
  });
});

describe("PipeDetailPanel on a binding node with empty IO", () => {
  // pipelex closes a binding whose root was absent with no input and no output:
  // failed when the absence was not recorded, skipped when it was. Its panel
  // still says what it binds, and what became of it.
  function renderBinding(status: "failed" | "skipped"): string {
    const node: GraphSpecNode = {
      id: "bind",
      kind: "binding",
      status,
      pipe_code: "catalog.editor_note",
      pipe_type: "BindingStep",
      description: "Binds 'catalog.editor_note' to 'editor_note'",
      domain_code: "demo",
      io: { inputs: [], outputs: [] },
      execution_data: { from: "catalog.editor_note", result: "editor_note" },
      ...(status === "failed"
        ? {
            error: buildProblem(
              "pipe.binding_failed",
              { pipe: "review_catalog", binding: "editor_note", segment: "catalog" },
              { location: { pipe: "review_catalog" } },
            ),
          }
        : {}),
    };
    const spec: GraphSpec = { meta: { format: "mthds", mode: "live" }, nodes: [node], edges: [] };
    return renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));
  }

  it("shows a failed binding's status, its problem, and what it binds", () => {
    const html = renderBinding("failed");

    expect(html).toContain('<span class="detail-status-label"');
    expect(html).toContain(">failed</span>");
    expect(html).toContain("pipe.binding_failed");
    expect(html).toContain("could not follow &#x27;catalog&#x27;");
    // A binding step is no pipe: its problem names the sequence holding it.
    expect(html).toContain(kvRow("Failed in", "review_catalog"));
    expect(html).toContain("catalog.editor_note");
    expect(html).toContain("editor_note");
  });

  it("shows a skipped binding's status and what it binds", () => {
    const html = renderBinding("skipped");

    expect(html).toContain(">skipped</span>");
    expect(html).not.toContain("detail-problem");
    expect(html).toContain("catalog.editor_note");
  });
});

function kvRow(label: string, value: string): string {
  return `<span class="detail-kv-key">${label}</span><span class="detail-kv-value">${value}</span>`;
}

describe("PipeDetailPanel on a failed node's problem document", () => {
  // The problem the standard's own builder writes for the code, located at the
  // operator the run failed in, beneath the sequence that called it.
  const RATE_LIMITED: Problem = buildProblem(
    "provider.rate_limited",
    { provider: "openai", model: "gpt-4o" },
    {
      status: 429,
      location: { pipe: "score_match", path: ["screen_candidate", "score_match"] },
      pipeline_run_id: "run_123",
    },
  );

  function renderFailed(
    problem: Problem,
    {
      pipeCode = "score_match",
      pipeType = "PipeFunc",
    }: { pipeCode?: string; pipeType?: GraphSpecNode["pipe_type"] } = {},
  ): string {
    const node: GraphSpecNode = {
      id: pipeCode,
      kind:
        pipeType === "PipeSequence"
          ? "controller"
          : pipeType === "BindingStep"
            ? "binding"
            : "operator",
      pipe_code: pipeCode,
      pipe_type: pipeType,
      description: "Score the match",
      domain_code: "demo",
      status: "failed",
      io: { inputs: [], outputs: [] },
      metrics: { tokens: 12 },
      error: problem,
    };
    const spec: GraphSpec = { meta: { format: "mthds", mode: "live" }, nodes: [node], edges: [] };
    return renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));
  }

  it("says that a controller is at fault only when no step it holds failed of the same code", () => {
    // Each node's problem located at the node itself, as pipelex records them.
    const failedNode = (id: string, kind: "controller" | "operator"): GraphSpecNode => ({
      ...makeNode(),
      id,
      kind,
      pipe_code: id,
      pipe_type: kind === "controller" ? "PipeSequence" : "PipeFunc",
      status: "failed",
      error: { ...RATE_LIMITED, location: { pipe: id } },
    });
    const sequence = failedNode("screen_candidate", "controller");
    const step = failedNode("score_match", "operator");
    const spec: GraphSpec = {
      meta: { format: "mthds", mode: "live" },
      nodes: [sequence, step],
      edges: [{ id: "e", source: sequence.id, target: step.id, kind: "contains" }],
    };
    const render = (node: GraphSpecNode) =>
      renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));
    expect(render(step)).toContain(kvRow("Failed in", "score_match (this pipe)"));
    expect(render(sequence)).toContain(kvRow("Failed in", "screen_candidate"));
  });

  it("shows its title, code, detail, the pipe it failed in and its next step", () => {
    const html = renderFailed(RATE_LIMITED);

    expect(html).toContain(
      '<span class="detail-problem-title">The provider is rate limiting this deployment</span>',
    );
    expect(html).toContain('<code class="detail-problem-code" title="Problem code">');
    expect(html).toContain("provider.rate_limited");
    expect(html).toContain("is rate limiting this deployment");
    expect(html).toContain("gpt-4o");
    expect(html).toContain(kvRow("Failed in", "score_match (this pipe)"));
    expect(html).toContain("screen_candidate › score_match");
    expect(html).toContain(">Next step</div>");
    expect(html).toContain("Wait, then run the method again.");
  });

  it("names the pipe beneath on a controller that failed because of it", () => {
    const html = renderFailed(RATE_LIMITED, {
      pipeCode: "screen_candidate",
      pipeType: "PipeSequence",
    });

    expect(html).toContain(kvRow("Failed in", "score_match"));
    expect(html).not.toContain("(this pipe)");
  });

  it("never calls a failed binding the pipe at fault, even when its path spells that pipe", () => {
    // A binding step is no pipe, so its problem locates the sequence holding
    // it; a `from` path that is that sequence's code makes the names collide.
    const bindingFailed = buildProblem(
      "pipe.binding_failed",
      { pipe: "review_catalog", binding: "editor_note", segment: "catalog" },
      { location: { pipe: "review_catalog" } },
    );
    const html = renderFailed(bindingFailed, {
      pipeCode: "review_catalog",
      pipeType: "BindingStep",
    });

    expect(html).toContain(kvRow("Failed in", "review_catalog"));
    expect(html).not.toContain("(this pipe)");
  });

  it("shows the problem before the rest of the run's data", () => {
    const html = renderFailed(RATE_LIMITED);

    expect(html.indexOf("detail-problem")).toBeGreaterThan(-1);
    expect(html.indexOf("detail-problem")).toBeLessThan(html.indexOf(">Metrics<"));
  });

  it("renders any conforming runtime's problem by its core members, never its own", () => {
    // A code and a step kind this reader does not know, and members a runtime
    // added of its own: the core members render as received, the rest never.
    const foreign: Problem = {
      type: "https://errors.example.com/acme.widget.jammed",
      title: "The widget jammed",
      detail: "The widget jammed on its third turn.",
      code: "acme.widget.jammed",
      domain: "machinery",
      retry: "perhaps",
      next_step: { kind: "wiggle", detail: "Wiggle the widget, then run the method again." },
      location: { pipe: "score_match" },
      stack: "Traceback: widget.py, line 3",
      error_type: "WidgetJammedError",
    };
    const html = renderFailed(foreign);

    expect(html).toContain("The widget jammed");
    expect(html).toContain("acme.widget.jammed");
    expect(html).toContain("The widget jammed on its third turn.");
    expect(html).toContain("Wiggle the widget, then run the method again.");
    expect(html).toContain(kvRow("Failed in", "score_match (this pipe)"));
    expect(html).not.toContain("Traceback");
    expect(html).not.toContain("WidgetJammedError");
    expect(html).not.toContain("machinery");
  });

  it("places no failure when the problem locates no pipe", () => {
    const html = renderFailed(
      buildProblem("provider.rate_limited", { provider: "openai", model: "gpt-4o" }),
    );

    expect(html).toContain("provider.rate_limited");
    expect(html).not.toContain("Failed in");
    expect(html).not.toContain("detail-problem-path");
  });

  it("draws no path for a failure at the run's main pipe", () => {
    const html = renderFailed({
      ...RATE_LIMITED,
      location: { pipe: "score_match", path: ["score_match"] },
    });

    expect(html).toContain(kvRow("Failed in", "score_match (this pipe)"));
    expect(html).not.toContain("detail-problem-path");
  });
});

describe("PipeDetailPanel blueprint lookup", () => {
  it("shows a node in a second domain its own domain's blueprint, not the main domain's", () => {
    // The panel's former lookup tried the pipeline's domain first, so a node whose
    // code also exists in the main domain was shown the main domain's pipe.
    const node: GraphSpecNode = {
      id: "extract",
      kind: "operator",
      pipe_code: "extract_document",
      pipe_type: "PipeExtract",
      domain_code: "other",
      status: "succeeded",
      io: { inputs: [], outputs: [] },
    };
    const spec: GraphSpec = {
      meta: { format: "mthds", mode: "static" },
      pipeline_ref: { domain: "demo", main_pipe: "run" },
      nodes: [node],
      edges: [],
      pipe_registry: {
        "demo.extract_document": { ...EXTRACT_BLUEPRINT, extract_choice: "main-domain-choice" },
        "other.extract_document": {
          ...EXTRACT_BLUEPRINT,
          domain_code: "other",
          extract_choice: "other-domain-choice",
        },
      },
    };
    const html = renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));

    expect(html).toContain("other-domain-choice");
    expect(html).not.toContain("main-domain-choice");
  });
});

describe("PipeDetailPanel on a PipeDocGen step", () => {
  const INLINE_PDF = "data:application/pdf;base64,JVBERi0xLjQKJcfsj6IK";

  const DOC_GEN_BLUEPRINT: Extract<PipeBlueprintUnion, { type: "PipeDocGen" }> = {
    type: "PipeDocGen",
    pipe_category: "PipeOperator",
    code: "print_notice",
    domain_code: "demo",
    description: "Print the notice",
    inputs: { notice: { concept: TEXT_CONCEPT, multiplicity: null } },
    output: { concept: DOCUMENT_CONCEPT, multiplicity: null },
    doc_gen_format: "pdf",
    doc_gen_choice: null,
    template: null,
    template_file: null,
    filename: "notice-{{ notice.shop }}",
  };

  function renderDocGen(
    mode: "static" | "dry" | "live",
    blueprint: Extract<PipeBlueprintUnion, { type: "PipeDocGen" }> | null = DOC_GEN_BLUEPRINT,
    executionOverrides: Record<string, unknown> = {},
  ): string {
    const node: GraphSpecNode = {
      id: "print",
      kind: "operator",
      pipe_code: "print_notice",
      pipe_type: "PipeDocGen",
      description: "Print the notice",
      domain_code: "demo",
      status: mode === "static" ? "scheduled" : "succeeded",
      io: {
        inputs: [{ name: "notice", concept: "Text", digest: "notice" }],
        outputs: [{ name: "notice_pdf", concept: "Document", digest: "notice_pdf" }],
      },
      ...(mode === "static"
        ? {}
        : {
            execution_data: {
              format: "pdf",
              source: "layout",
              resolved_model: "reportlab-pdf",
              filename: "notice-corner-shop.pdf",
              url: INLINE_PDF,
              ...executionOverrides,
            },
          }),
    };
    const spec: GraphSpec = {
      meta: { format: "mthds", mode },
      nodes: [node],
      edges: [],
      ...(blueprint ? { pipe_registry: { "demo.print_notice": blueprint } } : {}),
    };
    return renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));
  }

  it("shows a static step's format, the deck's default engine, its auto-layout and its file name", () => {
    const html = renderDocGen("static");

    expect(html).toContain(kvRow("Format", "PDF"));
    expect(html).toContain(kvRow("Engine", "deck default"));
    expect(html).toContain(kvRow("Source", "auto-layout"));
    expect(html).toContain(kvRow("File Name", "notice-{{ notice.shop }}"));
    expect(html).not.toContain("Stored As");
    expect(html).not.toContain("Blueprint not available");
  });

  it("shows the engine a step names, labelled from an inline setting as other choices are", () => {
    const html = renderDocGen("static", {
      ...DOC_GEN_BLUEPRINT,
      doc_gen_choice: { model: "weasyprint-pdf", description: null },
    });

    expect(html).toContain("weasyprint-pdf");
    expect(html).not.toContain("deck default");
  });

  it("names an office template file as one, a pdf's template as HTML, and shows an inline template", () => {
    const withFile = renderDocGen("static", {
      ...DOC_GEN_BLUEPRINT,
      doc_gen_format: "docx",
      template_file: "templates/notice.docx",
    });
    expect(withFile).toContain(kvRow("Source", "template file"));
    expect(withFile).toContain(kvRow("Template File", "templates/notice.docx"));

    // A pdf's template file is HTML, as the runtime names it once it reads the file.
    const withHtmlFile = renderDocGen("static", {
      ...DOC_GEN_BLUEPRINT,
      template_file: "templates/notice.html",
    });
    expect(withHtmlFile).toContain(kvRow("Source", "HTML template"));
    expect(withHtmlFile).toContain(kvRow("Template File", "templates/notice.html"));

    const inline = renderDocGen("static", {
      ...DOC_GEN_BLUEPRINT,
      template: "<h1>{{ notice.title }}</h1>",
    });
    expect(inline).toContain(kvRow("Source", "HTML template"));
    expect(inline).toContain("&lt;h1&gt;{{ notice.title }}&lt;/h1&gt;");
  });

  it("names a workbook the run supplies as a template file, with its input and how its Tables fill", () => {
    const html = renderDocGen("static", {
      ...DOC_GEN_BLUEPRINT,
      doc_gen_format: "xlsx",
      template_input: "expenses_workbook",
      table_fill: "update",
    });

    expect(html).toContain(kvRow("Source", "template file"));
    expect(html).toContain(kvRow("Template Input", "expenses_workbook"));
    expect(html).toContain(kvRow("Table Fill", "update"));
    expect(html).not.toContain("Template File");
  });

  it("shows a dry step's resolved engine and source, but not the name a mock run rendered", () => {
    const html = renderDocGen("dry");

    expect(html).toContain("reportlab-pdf");
    expect(html).toContain(kvRow("Source", "auto-layout"));
    expect(html).not.toContain("notice-corner-shop.pdf");
    expect(html).not.toContain("Execution");
  });

  it("shows a run's resolved engine and the name the document was stored under", () => {
    const html = renderDocGen("live");

    expect(html).toContain("reportlab-pdf");
    expect(html).toContain(kvRow("File Name", "notice-{{ notice.shop }}"));
    expect(html).toContain(kvRow("Stored As", "notice-corner-shop.pdf"));
    // Merged into the section, so no raw dump repeats it.
    expect(html).not.toContain("Execution");
  });

  const LETTERHEAD_BLUEPRINT: Extract<PipeBlueprintUnion, { type: "PipeDocGen" }> = {
    ...DOC_GEN_BLUEPRINT,
    doc_gen_format: "docx",
    template_role: "letterhead",
  };
  const LETTERHEAD_SHA = "a".repeat(64);

  it("shows the role a static step names, and its own source as the fallback", () => {
    const withFile = renderDocGen("static", {
      ...LETTERHEAD_BLUEPRINT,
      template_file: "templates/notice.docx",
    });
    expect(withFile).toContain(kvRow("Template Role", "letterhead"));
    expect(withFile).toContain(
      kvRow("Source", "the template bound to its role, else template file"),
    );
    expect(withFile).toContain(kvRow("Template File", "templates/notice.docx"));
    expect(withFile).not.toContain("Printed On");

    const withLayout = renderDocGen("static", LETTERHEAD_BLUEPRINT);
    expect(withLayout).toContain(
      kvRow("Source", "the template bound to its role, else auto-layout"),
    );
  });

  it("keeps a dry step's role and fallback, since a mock run says nothing of what it printed on", () => {
    const html = renderDocGen("dry", LETTERHEAD_BLUEPRINT, {
      template_role: {
        role: "letterhead",
        role_key: "letterhead",
        fallback: "auto_layout",
        reason: "no_binding",
      },
    });
    expect(html).toContain(kvRow("Template Role", "letterhead"));
    expect(html).toContain(kvRow("Source", "the template bound to its role, else auto-layout"));
    expect(html).not.toContain("Printed On");

    // A dry run checks the run's bindings and may print on a fitting one, which
    // its source records; the fallback stays the step's own.
    const bound = renderDocGen("dry", LETTERHEAD_BLUEPRINT, {
      source: "template_file",
      template_role: {
        role: "letterhead",
        role_key: "letterhead",
        bound_sha256: LETTERHEAD_SHA,
        offered_sha256: LETTERHEAD_SHA,
      },
    });
    expect(bound).toContain(kvRow("Source", "the template bound to its role, else auto-layout"));
    expect(bound).not.toContain("Printed On");
  });

  it("says a run printed on the template bound to the role", () => {
    const html = renderDocGen("live", LETTERHEAD_BLUEPRINT, {
      format: "docx",
      source: "template_file",
      template_role: {
        role: "letterhead",
        role_key: "letterhead",
        bound_sha256: LETTERHEAD_SHA,
        offered_sha256: LETTERHEAD_SHA,
        fallback: null,
        reason: null,
        finding: null,
      },
    });
    expect(html).toContain(kvRow("Source", "template file"));
    expect(html).toContain(kvRow("Template Role", "letterhead"));
    expect(html).toContain(kvRow("Printed On", "the template bound to letterhead"));
    expect(html).not.toContain("Template Finding");
    // The file's hash is the run's bookkeeping, not something a reader acts on.
    expect(html).not.toContain(LETTERHEAD_SHA);
  });

  it("says why a run fell back, with what setup found in the bound template", () => {
    const unbound = renderDocGen(
      "live",
      { ...LETTERHEAD_BLUEPRINT, template_file: "templates/notice.docx" },
      {
        source: "template_file",
        template_role: {
          role: "letterhead",
          role_key: "letterhead",
          fallback: "template_file",
          reason: "no_binding",
        },
      },
    );
    expect(unbound).toContain(
      kvRow("Printed On", "its template file, as the run bound no template to letterhead"),
    );

    const unfit = renderDocGen("live", LETTERHEAD_BLUEPRINT, {
      source: "layout",
      template_role: {
        role: "letterhead",
        role_key: "letterhead",
        offered_sha256: LETTERHEAD_SHA,
        fallback: "auto_layout",
        reason: "unfit",
        finding: "The template has no field named notice.",
      },
    });
    expect(unfit).toContain(kvRow("Source", "auto-layout"));
    expect(unfit).toContain(
      kvRow(
        "Printed On",
        "the auto-layout, as the template bound to letterhead does not fit the step",
      ),
    );
    expect(unfit).toContain(kvRow("Template Finding", "The template has no field named notice."));

    const unread = renderDocGen("live", LETTERHEAD_BLUEPRINT, {
      template_role: { role: "letterhead", fallback: "auto_layout", reason: "unavailable" },
    });
    expect(unread).toContain(
      kvRow("Printed On", "the auto-layout, as the template bound to letterhead could not be read"),
    );

    const unchecked = renderDocGen("live", LETTERHEAD_BLUEPRINT, {
      template_role: { role: "letterhead", fallback: "auto_layout", reason: "unchecked" },
    });
    expect(unchecked).toContain(
      kvRow("Printed On", "the auto-layout, as the template bound to letterhead was not checked"),
    );
  });

  it("prints a fallback or reason token it does not know as itself, and reads a malformed entry as nothing", () => {
    const unknown = renderDocGen("live", LETTERHEAD_BLUEPRINT, {
      template_role: { role: "letterhead", fallback: "sketch", reason: "expired" },
    });
    expect(unknown).toContain(
      kvRow("Printed On", "sketch, as the template bound to letterhead was set aside (expired)"),
    );

    for (const malformed of ["letterhead", ["letterhead"], { role: "  " }, null]) {
      const html = renderDocGen("live", LETTERHEAD_BLUEPRINT, { template_role: malformed });
      expect(html).not.toContain("Printed On");
      expect(html).toContain(kvRow("Template Role", "letterhead"));
    }
  });

  it("never shows the stored document's url, with or without a blueprint", () => {
    expect(renderDocGen("live")).not.toContain("data:");

    // Without a blueprint the raw dump keeps the run's other data, but not the url.
    const unresolved = renderDocGen("live", null);
    expect(unresolved).toContain("Blueprint not available");
    expect(unresolved).toContain("Execution");
    expect(unresolved).toContain("reportlab-pdf");
    expect(unresolved).not.toContain("data:");
    expect(unresolved).not.toContain(">url<");
  });
});

describe("PipeDetailPanel in the method's words", () => {
  const condition: PipeBlueprintUnion = {
    type: "PipeCondition",
    pipe_category: "PipeController",
    code: "route_by_risk",
    domain_code: "legal",
    description: "Pick how closely to check",
    activity: "Deciding how closely to check",
    inputs: {},
    output: {
      concept: {
        code: "Text",
        domain_code: "native",
        description: "A text",
        structure_class_name: "TextContent",
      },
    },
    expression: "risk.text",
    outcome_map: { high: "detailed_check" },
    default_outcome: "standard_check",
    outcome_words: {
      high: { label: "Detailed check", description: "A lawyer-grade review", tone: "caution" },
    },
    default_outcome_words: { label: "Standard check", description: null, tone: null },
  };

  function renderCondition(
    blueprint: PipeBlueprintUnion = condition,
    executionData: Record<string, unknown> = {
      evaluated_expression: "high",
      selected_outcome: "detailed_check",
      selected_outcome_label: "Detailed check",
      selected_outcome_description: "A lawyer-grade review",
      selected_outcome_tone: "caution",
    },
    activity = "Deciding how closely to check",
  ): string {
    const node: GraphSpecNode = {
      id: "cond1",
      kind: "controller",
      pipe_code: "route_by_risk",
      pipe_type: "PipeCondition",
      description: "Pick how closely to check",
      activity,
      domain_code: "legal",
      status: "succeeded",
      io: { inputs: [], outputs: [] },
      execution_data: executionData,
    };
    const spec: GraphSpec = {
      meta: { format: "mthds", mode: "live" },
      nodes: [node],
      edges: [],
      pipe_registry: { "legal.route_by_risk": blueprint },
    };
    return renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));
  }

  it("shows the step's activity beside its description", () => {
    const html = renderCondition();
    expect(html).toContain("Pick how closely to check");
    expect(html).toContain("Deciding how closely to check");
  });

  it("shows the outcome taken by its label in its tone, and each outcome's label", () => {
    const html = renderCondition();
    expect(html).toContain("Outcome Taken");
    expect(html).toContain('detail-outcome-label detail-outcome-label--caution">Detailed check');
    expect(html).toContain("A lawyer-grade review");
    // A label with no tone reads as neutral.
    expect(html).toContain('detail-outcome-label detail-outcome-label--neutral">Standard check');
  });

  it("shows the activity as a title, as every other view does", () => {
    const html = renderCondition(condition, {}, "  deciding how closely\n to check. ");
    expect(html).toContain("Deciding how closely to check</div>");
  });

  it("never names an outcome by its tone: a key, in its tone, stands where there is no label", () => {
    const toneOnly: PipeBlueprintUnion = {
      ...condition,
      outcome_words: { high: { tone: "caution", description: "A lawyer-grade review" } },
      default_outcome_words: { description: "The usual pass" },
    };
    const html = renderCondition(toneOnly, {
      selected_outcome: "detailed_check",
      selected_outcome_tone: "caution",
      selected_outcome_description: "A lawyer-grade review",
    });
    for (const tone of ["caution", "neutral"]) expect(html).not.toContain(`>${tone}<`);
    expect(html).toContain('detail-outcome-label detail-outcome-label--caution">high<');
    // The outcome taken, with no label, is named by the pipe it ran, in its tone.
    expect(html).toContain('detail-outcome-label detail-outcome-label--caution">detailed_check<');
    expect(html).toContain("A lawyer-grade review");
    // A description alone gives no tone: the default's key stays plain.
    expect(html).toContain('detail-kv-key detail-kv-key--outcome">default<');
    expect(html).toContain('title="The usual pass"');
  });

  it("highlights the row of the outcome taken, the default outcome's included", () => {
    /** The rows drawn as taken, by their text: the ones on the taken background. */
    const takenRows = (html: string): string[] =>
      [
        ...html.matchAll(/<div class="detail-kv-row" style="background:[^"]*"[^>]*>(.*?)<\/div>/g),
      ].map((match) =>
        match[1]
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, " ")
          .trim(),
      );
    // The runtime records the pipe the outcome map names, and the value the expression rendered.
    expect(takenRows(renderCondition())).toEqual(["high Detailed checkdetailed_check"]);
    expect(
      takenRows(
        renderCondition(condition, {
          evaluated_expression: "low",
          selected_outcome: "standard_check",
        }),
      ),
    ).toEqual(["default Standard checkstandard_check"]);
    // A dry run took none.
    expect(
      takenRows(
        renderCondition(condition, {
          evaluated_expression: "dry_run",
          selected_outcome: "all_outcomes",
        }),
      ),
    ).toEqual([]);
  });
});

describe("PipeDetailPanel on the audio steps", () => {
  const AUDIO_CONCEPT: ConceptInfo = {
    code: "Audio",
    domain_code: "native",
    description: "An audio recording",
    structure_class_name: "AudioContent",
    refines: null,
  };

  const SPEECH_BLUEPRINT: Extract<PipeBlueprintUnion, { type: "PipeSpeechGen" }> = {
    type: "PipeSpeechGen",
    pipe_category: "PipeOperator",
    code: "read_aloud",
    domain_code: "demo",
    description: "Reads the summary aloud",
    inputs: { summary: { concept: TEXT_CONCEPT, multiplicity: null } },
    output: { concept: AUDIO_CONCEPT, multiplicity: null },
    text: "$summary",
    speech_gen_choice: "$speech-narration",
    voice: "Emma",
    speed: 0.9,
    output_format: "mp3",
  };

  const TRANSCRIBE_BLUEPRINT: Extract<PipeBlueprintUnion, { type: "PipeTranscribe" }> = {
    type: "PipeTranscribe",
    pipe_category: "PipeOperator",
    code: "transcribe_call",
    domain_code: "demo",
    description: "Transcribes the call",
    inputs: { call: { concept: AUDIO_CONCEPT, multiplicity: null } },
    output: { concept: TEXT_CONCEPT, multiplicity: null },
    transcription_choice: { model: "transcriber" },
    language: "fr",
    vocabulary: ["Saint-Malo", "capitainerie"],
    speakers: true,
  };

  function renderAudio(
    mode: "static" | "live",
    blueprint: PipeBlueprintUnion,
    executionData?: Record<string, unknown>,
  ): string {
    const node: GraphSpecNode = {
      id: "audio",
      kind: "operator",
      pipe_code: blueprint.code,
      pipe_type: blueprint.type as GraphSpecNode["pipe_type"],
      description: blueprint.description,
      domain_code: "demo",
      status: mode === "static" ? "scheduled" : "succeeded",
      io: { inputs: [], outputs: [] },
      ...(executionData ? { execution_data: executionData } : {}),
    };
    const spec: GraphSpec = {
      meta: { format: "mthds", mode },
      nodes: [node],
      edges: [],
      pipe_registry: { [`demo.${blueprint.code}`]: blueprint },
    };
    return renderToStaticMarkup(React.createElement(PipeDetailPanel, { node, spec }));
  }

  it("shows a static speech step's model, text, voice, speed and format", () => {
    const html = renderAudio("static", SPEECH_BLUEPRINT);
    expect(html).toContain("$speech-narration");
    expect(html).toContain("$summary");
    expect(html).toContain(kvRow("Voice", "Emma"));
    expect(html).toContain(kvRow("Speed", "0.9"));
    expect(html).toContain(kvRow("Output Format", "mp3"));
  });

  it("says a speech step naming no voice speaks with its preset's voice, or the model's default", () => {
    const preset = renderAudio("static", { ...SPEECH_BLUEPRINT, voice: null });
    expect(preset).toContain(kvRow("Voice", "set by the model setting"));
    const handle = renderAudio("static", {
      ...SPEECH_BLUEPRINT,
      speech_gen_choice: "azure-neural-voices",
      voice: null,
    });
    expect(handle).toContain(kvRow("Voice", "model default"));
  });

  it("falls back to the speed an inline model setting names, the step's own winning", () => {
    const inline = { ...SPEECH_BLUEPRINT, speech_gen_choice: { model: "narrator", speed: 0.8 } };
    expect(renderAudio("static", { ...inline, speed: null })).toContain(kvRow("Speed", "0.8"));
    expect(renderAudio("static", inline)).toContain(kvRow("Speed", "0.9"));
  });

  it("shows what a run spoke with, merged into the section rather than dumped", () => {
    const html = renderAudio("live", SPEECH_BLUEPRINT, {
      rendered_text: "Our travel policy in a minute.",
      resolved_model: "azure-neural-voices",
      job_params: { voice: "Ryan", output_format: "wav" },
    });
    expect(html).toContain("Our travel policy in a minute.");
    expect(html).toContain("azure-neural-voices");
    expect(html).toContain(kvRow("Voice", "Ryan"));
    expect(html).toContain(kvRow("Output Format", "wav"));
    expect(html).toContain(kvRow("Speed", "0.9"));
    expect(html).not.toContain("Execution");
  });

  it("shows a static transcription step's model, speakers, language and vocabulary", () => {
    const html = renderAudio("static", TRANSCRIBE_BLUEPRINT);
    expect(html).toContain("transcriber");
    expect(html).toContain(kvRow("Speakers", "told apart"));
    expect(html).toContain(kvRow("Language", "fr"));
    expect(html).toContain(kvRow("Vocabulary", "Saint-Malo, capitainerie"));
  });

  it("says a transcription step stating no language lets the model detect it", () => {
    const html = renderAudio("static", {
      ...TRANSCRIBE_BLUEPRINT,
      language: null,
      vocabulary: null,
      speakers: false,
    });
    expect(html).toContain(kvRow("Speakers", "not asked"));
    expect(html).toContain(kvRow("Language", "detected by the model"));
    expect(html).not.toContain("Vocabulary");
  });

  it("shows the language a run's transcript came back in and its segments", () => {
    const html = renderAudio("live", TRANSCRIBE_BLUEPRINT, {
      resolved_model: "mai-transcribe-2",
      language: "fr",
      vocabulary: ["Saint-Malo", "capitainerie"],
      speakers: true,
      transcript_language: "fr-FR",
      nb_segments: 42,
    });
    expect(html).toContain(kvRow("Transcript Language", "fr-FR"));
    expect(html).toContain(kvRow("Segments", "42"));
    expect(html).not.toContain("Execution");
  });
});
