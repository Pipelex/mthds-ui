import React from "react";
import type { GraphSpecModelUsage, PipeBlueprintUnion } from "@graph/types";
import { KV, ModelRows, PromptToggle } from "./shared";
import { labelFromLlmChoice } from "./llmChoice";

/**
 * The words for what the step's engine prints from, keyed by the runtime's
 * `DocGenSource` token: an open set, so a token with no entry prints as itself.
 */
const DOC_GEN_SOURCE_LABELS: Readonly<Record<string, string>> = {
  layout: "auto-layout",
  html: "HTML template",
  template_file: "template file",
};

type PipeDocGenBlueprint = Extract<PipeBlueprintUnion, { type: "PipeDocGen" }>;

/**
 * The source token a step composes from, derived from the blueprint alone for a
 * graph that ran nothing, by the runtime's own rule: no template is the
 * auto-layout, and a template is HTML for a pdf, inline or read from its file,
 * and a template file for any other format, whether the method holds the file
 * or the run supplies it as an input.
 */
function declaredSource(blueprint: PipeDocGenBlueprint): string {
  if (
    blueprint.template == null &&
    blueprint.template_file == null &&
    blueprint.template_input == null
  )
    return "layout";
  if (blueprint.template != null || blueprint.doc_gen_format === "pdf") return "html";
  return "template_file";
}

function nonEmpty(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/**
 * What a step naming a `template_role` prints on when it does not print on the
 * template bound to its role, keyed by the runtime's fallback token: an open set,
 * so a token with no entry prints as itself.
 */
const TEMPLATE_ROLE_FALLBACK_WORDS: Readonly<Record<string, string>> = {
  template_file: "its template file",
  auto_layout: "the auto-layout",
};

/**
 * Why such a step falls back, keyed by the runtime's reason token, each a clause
 * about the template bound to the role. `no_binding` has its own wording.
 */
const TEMPLATE_ROLE_REASON_WORDS: Readonly<Record<string, string>> = {
  unfit: "does not fit the step",
  unavailable: "could not be read",
  unchecked: "was not checked",
};

/** The template a run printed a role-naming step on, as its execution data records it. */
interface TemplateRoleOutcome {
  role: string;
  printedOnBound: boolean;
  fallback?: string;
  reason?: string;
  finding?: string;
}

/**
 * Reads the `template_role` entry of a run's execution data: the role, the bound
 * file it printed on or the fallback it took, and why. Anything not shaped so
 * reads as nothing rather than a guess.
 */
function readTemplateRoleOutcome(value: unknown): TemplateRoleOutcome | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const entry = value as Record<string, unknown>;
  const role = nonEmpty(entry.role);
  if (!role) return undefined;
  return {
    role,
    printedOnBound: nonEmpty(entry.bound_sha256) !== undefined,
    fallback: nonEmpty(entry.fallback),
    reason: nonEmpty(entry.reason),
    finding: nonEmpty(entry.finding),
  };
}

/** The outcome in plain words: which template the run printed on, and why. */
function templateRoleOutcomeWords(outcome: TemplateRoleOutcome): string {
  const bound = `the template bound to ${outcome.role}`;
  if (outcome.printedOnBound) return bound;
  const fallback = outcome.fallback
    ? (TEMPLATE_ROLE_FALLBACK_WORDS[outcome.fallback] ?? outcome.fallback)
    : "its fallback";
  if (!outcome.reason || outcome.reason === "no_binding") {
    return `${fallback}, as the run bound no template to ${outcome.role}`;
  }
  const why = TEMPLATE_ROLE_REASON_WORDS[outcome.reason] ?? `was set aside (${outcome.reason})`;
  return `${fallback}, as ${bound} ${why}`;
}

/**
 * A PipeDocGen step: the document it prints, the engine that prints it, what it
 * prints from, the template role it names and, in a run, the template the run
 * printed it on, and the name it is stored under.
 *
 * It never shows the stored document's `url`, which the run's execution data
 * carries: the document is the step's output, which the graph shows through its
 * data panel, and a second, raw copy here is, with an inlined document, a wall
 * of base64.
 */
export function PipeDocGenSection({
  blueprint,
  executionData,
  modelsRan,
  modelHandles,
}: {
  blueprint: PipeDocGenBlueprint;
  /** execution_data of a real run only: the rendered file name is a product of the run. */
  executionData?: Record<string, unknown>;
  /** Models that actually ran on this node; absent for a dry or static graph. */
  modelsRan?: GraphSpecModelUsage[];
  /**
   * execution_data, ungated: the engine the deck resolves and the source the step
   * composes from are decided before anything runs, so a dry graph carries both.
   */
  modelHandles?: Record<string, unknown>;
}) {
  const format = nonEmpty(blueprint.doc_gen_format);
  const authoredEngine = labelFromLlmChoice(blueprint.doc_gen_choice);
  const resolvedEngine = nonEmpty(modelHandles?.resolved_model);
  const hasEngine = !!authoredEngine || !!resolvedEngine || (modelsRan?.length ?? 0) > 0;
  const source = nonEmpty(modelHandles?.source) ?? declaredSource(blueprint);
  const sourceWords = DOC_GEN_SOURCE_LABELS[source] ?? source;
  const renderedFilename = nonEmpty(executionData?.filename);
  const templateRole = nonEmpty(blueprint.template_role);
  const roleOutcome = readTemplateRoleOutcome(executionData?.template_role);
  // The fallback is the step's own source, as the runtime declares it: a dry run
  // may already have printed on a bound template, which its `source` records.
  const declared = declaredSource(blueprint);
  const fallbackWords = DOC_GEN_SOURCE_LABELS[declared] ?? declared;

  return (
    <>
      <KV label="Format" value={format?.toUpperCase()} />
      {hasEngine ? (
        <ModelRows
          label="Engine"
          modelsRan={modelsRan}
          authored={authoredEngine}
          handle={resolvedEngine}
        />
      ) : (
        <KV label="Engine" value="deck default" />
      )}
      {/*
        A step naming a role prints from what the run binds to it, so until a run
        says what it printed from, its own source is only the fallback.
      */}
      <KV
        label="Source"
        value={
          templateRole && !roleOutcome
            ? `the template bound to its role, else ${fallbackWords}`
            : sourceWords
        }
      />
      <KV label="Template Role" value={templateRole} />
      {roleOutcome && <KV label="Printed On" value={templateRoleOutcomeWords(roleOutcome)} />}
      {roleOutcome?.finding && <KV label="Template Finding" value={roleOutcome.finding} />}
      <KV label="Template File" value={blueprint.template_file} />
      <KV label="Template Input" value={blueprint.template_input} />
      <KV label="Table Fill" value={blueprint.table_fill} />
      <KV label="File Name" value={blueprint.filename} />
      {renderedFilename && renderedFilename !== blueprint.filename && (
        <KV label="Stored As" value={renderedFilename} />
      )}
      {blueprint.template && (
        <PromptToggle label="Template" templateText={blueprint.template} renderedText={null} />
      )}
    </>
  );
}
