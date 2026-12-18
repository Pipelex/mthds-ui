/**
 * What the standalone page embeds, turned into `GraphViewer` props. Pure and
 * DOM-free, so the whole load (parse, order, build, validate) is unit-tested
 * as the adapter runs it rather than through a replay that could drift.
 *
 * Two embeds carry what the page draws:
 *
 * - `pipelex-graphspec`: a GraphSpec produced elsewhere, such as pipelex's own
 *   dry-run or live-run graph page. When it is there, it is the graph drawn.
 * - `mthds-sources`: the method's `.mthds` files. Alone, the static graph is
 *   built from them here, in the browser. Beside a GraphSpec, they are the
 *   method that graph was built from, and give it the method's default
 *   readings. Its id carries no `pipelex-` prefix because the files are the
 *   standard's own artifact, not a Pipelex one.
 */
import type { ValidationIssue } from "@graph/types";
import { VALIDATION_STATE } from "@graph/types";
import { withDefaultReadings } from "@graph/defaultReadings";
import { validateGraphSpec } from "@graph/validateGraphSpec";
import { buildStaticGraphSpec } from "@static-graph/buildStaticGraphSpec";
import { mergeBundles } from "@static-graph/mergeBundles";
import { MTHDS_SOURCES_EMBED_ID, parseMthdsSourcesEmbed } from "@static-graph/mthdsSourcesEmbed";
import { parseMthdsBundle } from "@static-graph/parseMthdsBundle";
import { orderMthdsSources, type MthdsSource } from "@static-graph/sourceOrder";
import { staticDiagnosticsToValidationIssues } from "@static-graph/validationIssues";
import { isBlankScriptText, parseJsonScriptText } from "./readJsonScript";
import { buildViewerProps, type StandaloneViewerProps } from "./viewerProps";

/** The ids of the `<script type="application/json">` elements the adapter reads. */
export const EMBED_ID = {
  CONFIG: "pipelex-config",
  GRAPHSPEC: "pipelex-graphspec",
  MTHDS_SOURCES: MTHDS_SOURCES_EMBED_ID,
} as const;

/** The text content of each embed, as found in the page; absent ones are `null`. */
export interface EmbedTexts {
  config: string | null | undefined;
  graphspec: string | null | undefined;
  mthdsSources: string | null | undefined;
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
  const issues: ValidationIssue[] = [
    ...sources.flatMap((file, index) =>
      staticDiagnosticsToValidationIssues(parsed[index].diagnostics).map((issue) => ({
        ...issue,
        file: file.name,
      })),
    ),
    ...staticDiagnosticsToValidationIssues([...merged.diagnostics, ...diagnostics]),
  ];
  if (issues.length === 0) return props;
  return { ...props, validationState: VALIDATION_STATE.UNVALIDATED, validationIssues: issues };
}

/**
 * Turn the page's embeds into viewer props. Throws on anything malformed (bad
 * JSON, a bad config token, a failed GraphSpec check, a malformed sources
 * embed), which the adapter shows on its error screen. With neither a GraphSpec
 * nor sources, the viewer renders its empty state.
 *
 * Sources beside a GraphSpec never change the graph, which may be a run's: they
 * are read for the method's default readings alone, in place of any the spec
 * carried, since the readings of the files on the page are the ones a reader
 * can check. They leave no validation note either: whoever produced the graph
 * read the method already.
 */
export function loadStandaloneEmbeds(texts: EmbedTexts): StandaloneViewerProps {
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
  return buildViewerProps(rawConfig, sources ? withDefaultReadings(graphspec, sources) : graphspec);
}
