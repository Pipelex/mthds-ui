// ─── mergeBundles: ParsedBundle[] → MergedMethodSet ──────────────────────────
// A method package may span several `.mthds` files; files sharing a domain
// merge into one namespace. Duplicate codes keep the first declaration and
// record a diagnostic — except when a pipe signature meets its concrete
// definition, which is the multi-file idiom rather than a duplication: the
// concrete wins whichever file it came from, and nothing is reported unless the
// two halves disagree about the pipe type the signature promised. After
// merging, io concept stubs are re-pointed at the declarations that other files
// contributed (a pipe in file A can reference a concept declared in file B).

import type { ConceptInfo, PipeBlueprintUnion, StuffSpecInfo } from "@graph/types";

import type {
  ConceptStructure,
  Diagnostic,
  DomainNamespace,
  MergedMethodSet,
  ParsedBundle,
} from "./types";
import { resolveMeaningFacts, withEffectiveFileFormats, withoutMeaningFacts } from "./meaningFacts";
import { authoredRecord, UNKNOWN_DOMAIN } from "./types";

/**
 * The implementation, each input slot it lists no `file_formats` for taking
 * its signature's list: the signature's formats bind the pipe it declares, so
 * a slot left unlisted accepts what the signature says, and one the
 * implementation lists keeps its own, the narrowing the standard allows. This
 * runs before a slot falls back to its concept's formats (`enrichPipeConcepts`).
 */
function withSignatureFileFormats(
  signature: PipeBlueprintUnion,
  implementation: PipeBlueprintUnion,
): PipeBlueprintUnion {
  let inputs: Record<string, StuffSpecInfo> | null = null;
  for (const [name, slot] of Object.entries(implementation.inputs)) {
    const declared = Object.hasOwn(signature.inputs, name) ? signature.inputs[name] : undefined;
    if (slot.file_formats !== undefined || declared?.file_formats === undefined) continue;
    inputs ??= Object.assign(authoredRecord<StuffSpecInfo>(), implementation.inputs);
    inputs[name] = { ...slot, file_formats: [...declared.file_formats] };
  }
  return inputs ? { ...implementation, inputs } : implementation;
}

function enrichPipeConcepts(
  pipe: PipeBlueprintUnion,
  domains: Record<string, DomainNamespace>,
): PipeBlueprintUnion {
  // The embedded concept carries no meaning facts: the registry entry states
  // them. The site carries its effective file formats, which its concept may give it.
  const enrichSpec = (spec: StuffSpecInfo): StuffSpecInfo => {
    const namespace = domains[spec.concept.domain_code];
    const declared =
      namespace && Object.hasOwn(namespace.concepts, spec.concept.code)
        ? namespace.concepts[spec.concept.code]
        : undefined;
    const site = withEffectiveFileFormats(spec, declared);
    const concept = withoutMeaningFacts(declared ?? spec.concept);
    return concept !== site.concept ? { ...site, concept } : site;
  };
  const inputs = authoredRecord<StuffSpecInfo>();
  for (const [name, spec] of Object.entries(pipe.inputs)) {
    inputs[name] = enrichSpec(spec);
  }
  return { ...pipe, inputs, output: enrichSpec(pipe.output) };
}

/**
 * Merge parsed bundles into one namespace per domain. Order matters: on
 * duplicate codes the first bundle wins. `mainDomain` and `mainPipe` are taken
 * together from the first bundle declaring `main_pipe`, so a bare entry ref
 * always resolves in its declaring bundle's namespace; when no bundle declares
 * one, `mainDomain` falls back to the first domained bundle. `description`
 * comes from the first bundle that declares it.
 */
export function mergeBundles(bundles: ParsedBundle[]): MergedMethodSet {
  const diagnostics: Diagnostic[] = [];
  const domains = authoredRecord<DomainNamespace>();
  let mainDomain: string | null = null;
  let mainPipe: string | null = null;
  let description: string | null = null;

  for (const bundle of bundles) {
    const domain = bundle.domain ?? UNKNOWN_DOMAIN;
    const namespace = (domains[domain] ??= {
      domain,
      concepts: authoredRecord<ConceptInfo>(),
      structures: authoredRecord<ConceptStructure>(),
      pipes: authoredRecord<PipeBlueprintUnion>(),
    });
    if (mainDomain === null && bundle.domain !== null) mainDomain = bundle.domain;
    if (mainPipe === null && bundle.main_pipe !== null) {
      mainPipe = bundle.main_pipe;
      // A bare main_pipe must resolve in the namespace of the bundle declaring
      // it, not whichever bundle happened to come first.
      mainDomain = domain;
    }
    if (description === null && bundle.description !== null) description = bundle.description;

    for (const [code, concept] of Object.entries(bundle.concepts)) {
      if (code in namespace.concepts) {
        diagnostics.push({
          severity: "warning",
          code: "duplicate-concept",
          message: `concept "${domain}.${code}" declared more than once — keeping the first declaration`,
          path: `concept.${code}`,
          domain_code: domain,
        });
        continue;
      }
      // The merge's own copy: resolving the meaning facts writes onto it, and
      // the caller's parsed bundle may be merged again with other files.
      namespace.concepts[code] = { ...concept };
      // The structure travels with the declaration it belongs to: keep-first, like the concept.
      if (Object.hasOwn(bundle.structures, code)) {
        namespace.structures[code] = bundle.structures[code];
      }
    }
    for (const [code, pipe] of Object.entries(bundle.pipes)) {
      const existing = namespace.pipes[code];
      if (existing === undefined) {
        namespace.pipes[code] = pipe;
        continue;
      }
      // A signature is a forward declaration; the concrete pipe of the same code
      // is its definition, not a duplicate of it. Which file each landed in — and
      // therefore which one the merge sees first — is an authoring choice, so the
      // concrete always wins.
      const existingIsSignature = existing.type === "PipeSignature";
      const incomingIsSignature = pipe.type === "PipeSignature";
      if (existingIsSignature !== incomingIsSignature) {
        const signature = existing.type === "PipeSignature" ? existing : pipe;
        const concrete = existing.type === "PipeSignature" ? pipe : existing;
        namespace.pipes[code] = withSignatureFileFormats(signature, concrete);
        // Silent only when the two halves agree. `signature_for` is the type the
        // forward declaration promised, and it is an optional hint — an absent one
        // has nothing to disagree with. A present one naming a different type means
        // the package did not honour its own contract, and the merge is the only
        // place that ever sees both halves at once. The concrete still wins: it is
        // the implementation, and a renderer's job is to draw what was built.
        const promised =
          signature.type === "PipeSignature" ? (signature.signature_for ?? null) : null;
        if (promised !== null && promised !== concrete.type) {
          diagnostics.push({
            severity: "warning",
            code: "signature-type-mismatch",
            message:
              `pipe "${domain}.${code}": the signature promises \`signature_for = "${promised}"\` ` +
              `but the concrete definition is a ${concrete.type} — using the concrete definition`,
            path: `pipe.${code}`,
            domain_code: domain,
          });
        }
        continue;
      }
      diagnostics.push({
        severity: "warning",
        code: "duplicate-pipe",
        message: `pipe "${domain}.${code}" declared more than once — keeping the first declaration`,
        path: `pipe.${code}`,
        domain_code: domain,
      });
    }
  }

  // A concept's unit and inherited fields are resolved along its refinements, across the files.
  resolveMeaningFacts(domains);
  for (const namespace of Object.values(domains)) {
    for (const [code, pipe] of Object.entries(namespace.pipes)) {
      namespace.pipes[code] = enrichPipeConcepts(pipe, domains);
    }
  }

  return { domains, mainDomain, mainPipe, description, diagnostics };
}
