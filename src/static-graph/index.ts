// Barrel export for the static method-graph module: pure TypeScript parsing
// of `.mthds` TOML into blueprint-shaped bundles. No React, no file system —
// callers pass TOML strings.

export type {
  ConceptStructure,
  Diagnostic,
  DiagnosticCode,
  DiagnosticSeverity,
  DomainNamespace,
  MergedMethodSet,
  ParsedBundle,
  ParseMthdsBundleResult,
  StructureField,
} from "./types";
export { UNKNOWN_DOMAIN } from "./types";
export type { ConceptRefParts, InputSlotParts } from "./conceptRefs";
export {
  NATIVE_CONCEPT_CODES,
  NATIVE_DOMAIN,
  parseConceptRef,
  parseInputSlot,
} from "./conceptRefs";
export { parseMthdsBundle } from "./parseMthdsBundle";
export { mergeBundles } from "./mergeBundles";
export type { StaticGraphOptions, StaticGraphResult } from "./buildStaticGraphSpec";
export { buildStaticGraphSpec, buildStaticGraphSpecFromToml } from "./buildStaticGraphSpec";
export { staticDiagnosticsToValidationIssues } from "./validationIssues";
export type { MthdsSource } from "./sourceOrder";
export {
  DEFAULT_BUNDLE_FILE_NAME,
  hasTopLevelMainPipe,
  orderMthdsSources,
  selectPrimaryMthdsSource,
} from "./sourceOrder";
export { MTHDS_SOURCES_EMBED_ID, serializeMthdsSourcesEmbed } from "./mthdsSourcesEmbed";
export type { PipeIoArtifacts } from "./pipeIoArtifactsEmbed";
export { PIPE_IO_ARTIFACTS_EMBED_ID, serializePipeIoArtifactsEmbed } from "./pipeIoArtifactsEmbed";
// Re-exported here so React-free hosts (e.g. the VS Code extension host) can
// consume the canonical pipe-ref parsing without importing the graph module.
export type { ParsedPipeRef } from "@graph/pipeRefs";
export { makePipeRef, parsePipeRef } from "@graph/pipeRefs";
