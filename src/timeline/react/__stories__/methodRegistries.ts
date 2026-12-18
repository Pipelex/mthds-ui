/**
 * The pipe registries of the methods the recorded runs ran, built from their
 * `.mthds` bundles by the static builder, never written by hand: the map a host
 * passes the timeline as `pipeRegistry`, keyed by `pipe_ref`, and the specs a
 * host passes it as `graphSpec`.
 */
import type { GraphSpec, PipeBlueprintUnion } from "@graph/types";
import { buildStaticGraphSpecFromToml } from "@static-graph/buildStaticGraphSpec";
import reviewFilingsBundle from "./methods/review_filings.mthds?raw";
import reviewNdaBundle from "./methods/review_nda.mthds?raw";
import vetCompanyBundle from "./methods/vet_company.mthds?raw";
import postLinesBundle from "./methods/post_lines.mthds?raw";
import screenCandidateBundle from "./methods/screen_candidate.mthds?raw";
import vetContractBundle from "./methods/vet_contract.mthds?raw";

export type PipeRegistry = Readonly<Record<string, PipeBlueprintUnion>>;

function registryOf(bundle: string): PipeRegistry {
  return buildStaticGraphSpecFromToml(bundle).spec.pipe_registry ?? {};
}

/** `filings.review_filings`, the method of `REVIEW_FILINGS_RUN`, `WIDE_BATCH_RUN` and the worked example. */
export const REVIEW_FILINGS_REGISTRY: PipeRegistry = registryOf(reviewFilingsBundle);

/** `diligence.vet_company`, the method of `VET_COMPANY_RUN`. */
export const VET_COMPANY_REGISTRY: PipeRegistry = registryOf(vetCompanyBundle);

/** `legal.review_nda`, the method of `REVIEW_NDA_RUN`: an `activity` on each pipe and labelled outcomes. */
export const REVIEW_NDA_REGISTRY: PipeRegistry = registryOf(reviewNdaBundle);

/** `books.post_lines`, the method of `POST_LINES_RUN`: a batch over a PipeCompose that states no `activity`. */
export const POST_LINES_REGISTRY: PipeRegistry = registryOf(postLinesBundle);

/**
 * The static graph spec of `hiring.screen_candidate`, the method of
 * `SCREEN_CANDIDATE_RUN`, which the guided style reads the method's stages
 * through: a host passes it as `graphSpec`, the same object while the method
 * is the same.
 */
export const SCREEN_CANDIDATE_SPEC: GraphSpec =
  buildStaticGraphSpecFromToml(screenCandidateBundle).spec;

/** The static graph spec of `legal.review_nda`, which reads as two stages, intake and analysis. */
export const REVIEW_NDA_SPEC: GraphSpec = buildStaticGraphSpecFromToml(reviewNdaBundle).spec;

/** The static graph spec of `filings.review_filings`: a decision between two ways to check, and a batch over the filings. */
export const REVIEW_FILINGS_SPEC: GraphSpec =
  buildStaticGraphSpecFromToml(reviewFilingsBundle).spec;

/**
 * The static graph spec of `procurement.vet_contract`, the method of
 * `VET_CONTRACT_RUN`: a group that reaches a verdict at a high-stakes step, a
 * decision routed on it and a file, which the guided style marks.
 */
export const VET_CONTRACT_SPEC: GraphSpec = buildStaticGraphSpecFromToml(vetContractBundle).spec;
