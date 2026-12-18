/**
 * What the standalone page embeds, turned into `GraphViewer` props. Pure and
 * DOM-free, so the whole load (parse, order, build, validate) is unit-tested
 * as the adapter runs it rather than through a replay that could drift.
 *
 * These embeds carry what the page draws:
 *
 * - `pipelex-graphspec`: a GraphSpec produced elsewhere, such as pipelex's own
 *   dry-run or live-run graph page. When it is there, it is the graph drawn.
 * - `mthds-sources`: the method's `.mthds` files. Alone, the static graph is
 *   built from them here, in the browser. Beside a GraphSpec, they are the
 *   method that graph was built from, and give it the method's default
 *   readings. Its id carries no `pipelex-` prefix because the files are the
 *   standard's own artifact, not a Pipelex one.
 * - `mthds-pipe-io-artifacts`: what describes the data of the graph's pipes, a
 *   run's `pipe_io_contracts`, `output_form` and `input_form`. The viewer lays
 *   each recorded value out from them when a reader opens a data node, and
 *   shows no value without them. Its id carries no `pipelex-` prefix either,
 *   for the same reason.
 */
import type { ValidationIssue } from "@graph/types";
import { VALIDATION_STATE } from "@graph/types";
import { withDefaultReadings } from "@graph/defaultReadings";
import { validateGraphSpec } from "@graph/validateGraphSpec";
import { buildStaticGraphSpec } from "@static-graph/buildStaticGraphSpec";
import { mergeBundles } from "@static-graph/mergeBundles";
import { MTHDS_SOURCES_EMBED_ID, parseMthdsSourcesEmbed } from "@static-graph/mthdsSourcesEmbed";
import { parseMthdsBundle } from "@static-graph/parseMthdsBundle";
import {
  PIPE_IO_ARTIFACTS_EMBED_ID,
  parsePipeIoArtifactsEmbed,
} from "@static-graph/pipeIoArtifactsEmbed";
import { orderMthdsSources, type MthdsSource } from "@static-graph/sourceOrder";
import type { Diagnostic } from "@static-graph/types";
import { staticDiagnosticsToValidationIssues } from "@static-graph/validationIssues";
import { isBlankScriptText, parseJsonScriptText } from "./readJsonScript";
import { buildViewerProps, type StandaloneViewerProps } from "./viewerProps";

/** The ids of the `<script type="application/json">` elements the adapter reads. */
export const EMBED_ID = {
  CONFIG: "pipelex-config",
  GRAPHSPEC: "pipelex-graphspec",
  MTHDS_SOURCES: MTHDS_SOURCES_EMBED_ID,
  PIPE_IO_ARTIFACTS: PIPE_IO_ARTIFACTS_EMBED_ID,
} as const;

/** The text content of each embed, as found in the page; absent ones are `null`. */
export interface EmbedTexts {
  config: string | null | undefined;
  graphspec: string | null | undefined;
  mthdsSources: string | null | undefined;
  pipeIoArtifacts: string | null | undefined;
}

/**
 * Build the static graph for an embedded method. The files are put in merge
 * order first (the one declaring `main_pipe` leads, `bundle.mthds` when
 * several do), so no embedder has to know the rule. The builder's diagnostics
 * become the viewer's validation issues under the `unvalidated` state: nothing
 * validated this method, and a note the builder could not pin to a node
 * (unparseable TOML, a missing entry pipe) would otherwise be invisible.
 *
 * The stages run one by one rather than through `buildStaticGraphSpecFromToml`
 * so each file's own notes carry its name: a parse error's message gives a
 * line number, and with several files embedded that alone does not say where.
 */
function loadFromSources(
  rawConfig: unknown,
  sources: readonly MthdsSource[],
): StandaloneViewerProps {
  const parsed = sources.map((file) => parseMthdsBundle(file.content));
  const merged = mergeBundles(parsed.map((result) => result.bundle));
  const built = buildStaticGraphSpec(merged);
  const diagnostics = built.diagnostics;
  // The method's default readings, read off the same files, so the simple
  // style presents them (docs/static-graph.md, "Default readings").
  const spec = withDefaultReadings(built.spec, sources);
  // Validated at the same boundary as an embedded spec: `GraphViewer` validates
  // during render, where a failure would blank the page instead of reaching the
  // error screen.
  const props = buildViewerProps(rawConfig, validateGraphSpec(spec));
  return withIssues(props, [
    ...sources.flatMap((file, index) => sourceIssues(file, parsed[index].diagnostics)),
    ...staticDiagnosticsToValidationIssues([...merged.diagnostics, ...diagnostics]),
  ]);
}

/** One file's notes, each naming the file. */
function sourceIssues(file: MthdsSource, diagnostics: Diagnostic[]): ValidationIssue[] {
  return staticDiagnosticsToValidationIssues(diagnostics).map((issue) => ({
    ...issue,
    file: file.name,
  }));
}

function withIssues(
  props: StandaloneViewerProps,
  issues: ValidationIssue[],
): StandaloneViewerProps {
  if (issues.length === 0) return props;
  return {
    ...props,
    validationState: VALIDATION_STATE.UNVALIDATED,
    validationIssues: [...(props.validationIssues ?? []), ...issues],
  };
}

/**
 * Give the viewer the artifacts that describe the graph's data. They say how a
 * value is laid out and nothing about the graph, so a malformed element never
 * costs the page its drawing: the graph is drawn as if the element were absent,
 * and an issue says why its values are not shown. JSON `null` counts as absent,
 * since it is how a run without artifacts is spelled on the wire.
 */
function withPipeIoArtifacts(
  props: StandaloneViewerProps,
  text: string | null | undefined,
): StandaloneViewerProps {
  if (props.graphspec === null) return props;
  try {
    const raw = parseJsonScriptText(text, EMBED_ID.PIPE_IO_ARTIFACTS);
    return raw === null ? props : { ...props, pipeIoArtifacts: parsePipeIoArtifactsEmbed(raw) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return withIssues(props, [
      {
        severity: "warning",
        message: `The recorded values are not shown. ${message}`,
        origin: "static",
      },
    ]);
  }
}

/**
 * Turn the page's embeds into viewer props. Throws on a malformed config,
 * GraphSpec or sources embed (bad JSON, a bad config token, a failed GraphSpec
 * check), which the adapter shows on its error screen. With neither a GraphSpec
 * nor sources, the viewer renders its empty state.
 */
export function loadStandaloneEmbeds(texts: EmbedTexts): StandaloneViewerProps {
  return withPipeIoArtifacts(loadGraph(texts), texts.pipeIoArtifacts);
}

/**
 * The graph the page draws, from its GraphSpec, its sources or both.
 *
 * Sources beside a GraphSpec never change the graph, which may be a run's: they
 * are read for the method's default readings alone, in place of any the spec
 * carried, since the readings of the files on the page are the ones a reader
 * can check. The only notes they leave are the errors that kept a file from
 * being read: whoever produced the graph checked the method already.
 */
function loadGraph(texts: EmbedTexts): StandaloneViewerProps {
  const rawConfig = parseJsonScriptText(texts.config, EMBED_ID.CONFIG);
  const rawGraphspec = parseJsonScriptText(texts.graphspec, EMBED_ID.GRAPHSPEC);
  const rawSources = parseJsonScriptText(texts.mthdsSources, EMBED_ID.MTHDS_SOURCES);
  // Presence is read off the text, not the parsed value: a sources element
  // holding JSON `null` is a malformed embed for the error screen, not an
  // absent one that would quietly render the empty viewer.
  const sources = isBlankScriptText(texts.mthdsSources)
    ? null
    : orderMthdsSources(parseMthdsSourcesEmbed(rawSources));
  if (rawGraphspec === null) {
    return sources ? loadFromSources(rawConfig, sources) : buildViewerProps(rawConfig, null);
  }
  // Validate an embedded spec at the boundary — fail loudly on malformed input
  // rather than rendering fabricated content downstream.
  const graphspec = validateGraphSpec(rawGraphspec);
  if (!sources) return buildViewerProps(rawConfig, graphspec);
  const props = buildViewerProps(rawConfig, withDefaultReadings(graphspec, sources));
  const issues = sources.flatMap((file) =>
    sourceIssues(
      file,
      parseMthdsBundle(file.content).diagnostics.filter(({ severity }) => severity === "error"),
    ),
  );
  return withIssues(props, issues);
}
