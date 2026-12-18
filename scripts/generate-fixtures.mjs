/**
 * Regenerate every generated artifact in data/pipelines/ from the bundles that live
 * there. Each bundle is run through the sibling `../pipelex` checkout; the resulting
 * graphspec.json becomes a typed Storybook fixture, and the rest of the run's output
 * is committed next to the bundle.
 *
 * Per pipeline, per mode (`dry_` / `live_` prefix):
 *
 *   <mode>_run_graph_spec.json    the GraphSpec — the contract the fixtures are built from
 *   <mode>_run_graph.html         standalone ReactFlow viewer for that run
 *   <mode>_run_mermaidflow.mmd    Mermaid source
 *   <mode>_run_mermaidflow.html   rendered Mermaid page
 *   live_run_main_stuff.json      what the live run actually produced (LIVE only)
 *   inputs_template.json          fill-in inputs template (offline, refreshed on DRY)
 *   pipe_io_contracts.json        every pipe's IO contract (offline, refreshed on DRY)
 *   input_form.json               every pipe's input-form descriptor (offline, refreshed on DRY)
 *
 * This script is the ONLY writer of those files. Anything else in a pipeline directory
 * (bundle.mthds, inputs.json, inputs/, structures/) is hand-authored input.
 *
 * `pipe_io_contracts.json` and `input_form.json` are the pair the run form renders —
 * the two views the hosted `/validate` returns together — and both are mode-independent:
 * each is a projection of what a pipe DECLARES, not of what a run produced. They
 * therefore need no execution, which is why `--contracts` exists as its own fast,
 * offline pass — and why the form fixtures can be rebuilt without every bundle in the
 * corpus being currently runnable. They are dumped in ONE call so they come from one
 * library window and share one key set.
 *
 *   node scripts/generate-fixtures.mjs                            DRY specs  -> _generated.dry.ts
 *   node scripts/generate-fixtures.mjs --live                     LIVE specs -> _generated.live.ts
 *   node scripts/generate-fixtures.mjs --contracts                contracts only -> _generated.contracts.ts
 *   node scripts/generate-fixtures.mjs --only pipeline_04,...     restrict to a comma-separated list
 *   node scripts/generate-fixtures.mjs --missing                  only pipelines lacking an on-disk spec
 *   node scripts/generate-fixtures.mjs --from-disk                reassemble fixtures from on-disk specs, run nothing
 *   node scripts/generate-fixtures.mjs --check                    run + validate, write nothing
 *
 * DRY runs use --dry-run --mock-inputs (no inference, so zero tokens and no cost).
 * LIVE runs perform real inference and need a key for each backend .pipelex/ enables;
 * DRY runs need none: pipelex 0.75.0 and later boot a dry run without credentials
 * and still load every enabled backend with its models.
 * Both resolve config from the repo-local .pipelex/ directory.
 * A fixture that prints a Word, Excel or PowerPoint file runs through
 * PIPELEX_DOCGEN_BIN instead, a pipelex with the document generation plugin
 * installed, which a stock pipelex lacks; the generator refuses a selection
 * holding such a fixture when that variable is unset, naming the fixtures.
 * --check is a smoke test: useful with --live --only to confirm the live path
 * works before committing to a full regeneration. It is rejected with
 * --contracts, which is already offline and fast — a no-write variant of that
 * pass would have no caller, and writing when asked not to is worse than
 * refusing. A mistyped --only is rejected on every path, so a targeted refresh
 * can never report success while leaving the pipeline you meant untouched.
 *
 * ALWAYS pass --only for a LIVE run. A full-corpus `make fixtures-live` sweeps
 * every fixture onto whatever pipelex the local CLI happens to be, and has no
 * skip path — any failure aborts partway, leaving a half-swept, mixed-version
 * tree. L-260929-6a07c8 makes the generator refuse it.
 *
 * --only and --missing are partial runs: they regenerate just the selected
 * pipelines and reuse every other pipeline's existing *_run_graph_spec.json
 * from disk, so the emitted _generated.<mode>.ts always stays complete.
 * --missing selects the pipelines whose <mode>_run_graph_spec.json is absent —
 * the way to fill in just the gaps after a partial or failed run.
 */
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import prettier from "prettier";
import { parse as parseToml } from "smol-toml";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PIPELEX_REPO = path.resolve(REPO, "../pipelex");
/**
 * Where a virtualenv puts its executables, which is NOT the same directory on
 * every platform: `Scripts` on native Windows, `bin` everywhere else. Both
 * halves have to move together — naming `python.exe` inside `bin` describes no
 * venv that has ever existed, so a win32 branch that changes only the filename
 * is worse than none: it looks handled and resolves to a path that cannot be.
 */
const VENV_BIN_DIR = process.platform === "win32" ? "Scripts" : "bin";
const EXE_SUFFIX = process.platform === "win32" ? ".exe" : "";
const PIPELEX_BIN =
  process.env.PIPELEX_BIN ??
  path.join(PIPELEX_REPO, ".venv", VENV_BIN_DIR, `pipelex${EXE_SUFFIX}`);
const PIPELEX_PYTHON =
  process.env.PIPELEX_PYTHON ??
  path.join(PIPELEX_REPO, ".venv", VENV_BIN_DIR, `python${EXE_SUFFIX}`);
/**
 * A pipelex that can lay out Word, Excel and PowerPoint files, for the
 * fixtures that make one. Those engines come with a document generation
 * plugin a stock pipelex does not ship, and a stock pipelex refuses such a
 * bundle outright, so every fixture with a `PipeDocGen` step printing one of
 * those formats runs through this executable instead of `PIPELEX_BIN`, its
 * contracts through the interpreter beside it (`PIPELEX_DOCGEN_PYTHON` to
 * name another). There is no default: a machine either has such a pipelex or
 * cannot regenerate those fixtures, and the generator says which fixtures
 * wait on it rather than failing inside pipelex (`docs/static-graph.md`,
 * "Regenerating the fixtures").
 */
const PIPELEX_DOCGEN_BIN = process.env.PIPELEX_DOCGEN_BIN || null;
const PIPELEX_DOCGEN_PYTHON =
  process.env.PIPELEX_DOCGEN_PYTHON ||
  (PIPELEX_DOCGEN_BIN === null
    ? null
    : path.join(path.dirname(PIPELEX_DOCGEN_BIN), `python${EXE_SUFFIX}`));
/** The formats only the document generation plugin lays out. */
const DOCGEN_PLUGIN_FORMATS = new Set(["docx", "xlsx", "pptx"]);
const PIPELINES_DIR = path.join(REPO, "data/pipelines");
const SPECS_DIR = path.join(REPO, "src/graph/react/viewer/__stories__/pipelines/specs");
/**
 * The contracts fixture lives under `src/form/` rather than beside the graph
 * specs, because it is typed with the form kernel's `PipeIOContracts` and the
 * eslint import-isolation rule confines `@pipelex/mthds-form` to that module.
 */
const CONTRACTS_DIR = path.join(REPO, "src/form/react/__stories__/contracts");

/** Above this, prettier overflows its call stack on a single-line generated split. */
const PRETTIER_MAX_BYTES = 2 * 1024 * 1024;

/** pipeline_NN directory -> fixture export base name (DRY_<name> / LIVE_<name>). */
const NAME_MAP = {
  pipeline_01: "SINGLE_PIPE",
  pipeline_02: "TWO_PIPE_CHAIN",
  pipeline_03: "SIMPLE_SEQUENCE",
  pipeline_04: "LONG_SEQUENCE",
  pipeline_05: "SIMPLE_PARALLEL",
  pipeline_06: "THREE_WAY_PARALLEL",
  pipeline_07: "SIMPLE_CONDITION",
  pipeline_08: "SIMPLE_BATCH",
  pipeline_09: "CV_SCREENING",
  pipeline_10: "NESTED_SEQ_PAR_SEQ",
  pipeline_11: "NESTED_SEQ_COND_SEQ",
  pipeline_12: "BATCH_WITH_INNER_SEQ",
  pipeline_13: "DIAMOND_PATTERN",
  pipeline_14: "ALL_PIPE_TYPES",
  pipeline_15: "RAG_PIPELINE",
  pipeline_16: "IMAGE_PIPELINE",
  pipeline_17: "EMAIL_TRIAGE",
  pipeline_18: "CODE_REVIEW",
  pipeline_19: "CONTENT_MODERATION",
  pipeline_20: "WIDE_PARALLEL",
  pipeline_21: "MULTI_INPUT_CONVERGE",
  pipeline_22: "MULTI_OUTPUT_FANOUT",
  pipeline_23: "SIBLING_PARALLELS",
  pipeline_24: "DEEP_NESTING",
  pipeline_25: "ALL_CONTROLLER_TYPES",
  pipeline_26: "CV_MATCHING",
  pipeline_28: "CV_BATCH_SCREENING",
  pipeline_30: "CV_ANALYZER",
  pipeline_31: "RFP_QUALIFIER",
  pipeline_32: "MEETING_TRIAGE",
  pipeline_33: "AVAILABILITY_ROUTING",
  pipeline_34: "ALL_NATIVE_CONCEPTS",
  pipeline_35: "DOOR_NOTICE",
  pipeline_36: "CLAIM_TRIAGE",
  pipeline_37: "CANDIDATE_SHORTLIST",
  pipeline_38: "NDA_REDLINE",
  pipeline_39: "QUARTERLY_REVIEW_DECK",
  pipeline_40: "BUG_REPORT_TRIAGE",
};

/**
 * Vendored MTHDS Test Corpus entries swept for their contracts alongside the
 * pipelines, keyed entry name -> fixture export base name.
 *
 * The pipeline corpus has no OPTIONAL input anywhere, and optional inputs are
 * half of what the run form is about — they are the ones that fold away. These
 * two entries are where a real one lives, so the form fixtures come from
 * generated data rather than from a contract someone invented (a hand-authored
 * one gets the kernel's concept taxonomy subtly wrong; `native.Date` renders as
 * prose, for instance, which nobody guesses).
 *
 * Nothing is written into `data/mthds-corpus/` — it is a read-only copy of a
 * corpus `pipelex` owns. Only the generated split modules are produced.
 */
const CORPUS_CONTRACTS = {
  feature_optionals_village_notice: "OPTIONAL_STYLE_HINT",
  feature_smart_inputs_claims_triage: "SMART_INPUTS_TRIAGE",
};
const CORPUS_DIR = path.join(REPO, "data/mthds-corpus/entries");

const LIVE = process.argv.includes("--live");
const CHECK = process.argv.includes("--check");
/**
 * Refresh only the `pipe_io_contracts` layer, running no pipeline.
 *
 * A contract is a projection of what a pipe DECLARES, so unlike a graph spec it
 * needs no execution — which makes it worth having as its own pass: the form
 * fixtures can be rebuilt in seconds, and without depending on every bundle in
 * the corpus being currently runnable.
 */
const CONTRACTS_ONLY = process.argv.includes("--contracts");
const MISSING = process.argv.includes("--missing");
const FROM_DISK = process.argv.includes("--from-disk");
const MODE = LIVE ? "LIVE" : "DRY";
const MODE_VALUE = LIVE ? "live" : "dry";
const onlyArg = process.argv.indexOf("--only");
const ONLY = onlyArg !== -1 ? new Set(process.argv[onlyArg + 1].split(",")) : null;

/**
 * This invocation regenerates a SUBSET of the pipelines, whichever way it was
 * asked for. Every partial mode owes the same debt — anything outside the
 * subset must be reused from disk rather than re-sourced through the local
 * pipelex, or a targeted refresh quietly sweeps unrelated fixtures onto
 * whatever version the venv currently is.
 *
 * Declared once, at module scope, precisely because it was NOT: `--only` and
 * `--missing` were each spelled out at every site that needed them, and the
 * contracts pass ended up naming one and forgetting the other. A named
 * predicate makes the next partial mode a single edit here instead of a hunt.
 */
const PARTIAL = Boolean(MISSING || ONLY);

/** Per-pipeline graphspec JSON written alongside the bundle (mode-specific). */
const SPEC_JSON_NAME = LIVE ? "live_run_graph_spec.json" : "dry_run_graph_spec.json";
const specJsonPath = (pipelineDir) => path.join(PIPELINES_DIR, pipelineDir, SPEC_JSON_NAME);

/**
 * The rest of the run's output, kept alongside the spec: CLI filename -> local name.
 *
 * The graphspec is the contract (it is what the Storybook fixtures are built from);
 * these are the human-facing renders of the same run, committed so a reviewer can open
 * a pipeline's graph without a pipelex checkout. Every name is mode-prefixed, so a DRY
 * and a LIVE regeneration of the same pipeline never overwrite each other.
 *
 * `main_stuff.json` is LIVE-only on purpose: a dry run's main stuff is the mock string
 * the runtime invented for `--mock-inputs`, so committing it would be pure diff churn
 * over a value that carries no information about the pipeline.
 */
const RUN_ARTIFACTS = [
  { from: "reactflow.html", to: "graph.html" },
  { from: "mermaidflow.mmd", to: "mermaidflow.mmd" },
  { from: "mermaidflow.html", to: "mermaidflow.html" },
  ...(LIVE ? [{ from: "main_stuff.json", to: "main_stuff.json" }] : []),
];

/** Mode-independent: the inputs template a caller fills in to run this pipeline. */
const INPUTS_TEMPLATE_NAME = "inputs_template.json";

/**
 * Mode-independent: every pipe's IO contract, keyed by namespaced `pipe_ref`.
 *
 * This is what the form kernel consumes and what `RunPanel` renders. It is a
 * projection of what the pipes DECLARE, so it does not vary between a dry and a
 * live run — refreshed on the free DRY pass, left alone by a paid LIVE one, the
 * same lifecycle as the inputs template.
 */
const PIPE_IO_CONTRACTS_NAME = "pipe_io_contracts.json";
/**
 * Mode-independent too, and the contract's SIBLING rather than a part of it:
 * every pipe's input-form descriptor, keyed by the same namespaced `pipe_ref`.
 *
 * The contract states what a slot ACCEPTS; the descriptor states what it IS —
 * kind, constraints, presence, gating, and the authored order the contract's
 * `inputs` map does not carry. Since form-kernel `0.5.0` the descriptor is what
 * drives the derivation, so a fixture carrying only the contract renders an
 * EMPTY form rather than a wrong one, which is the failure this file exists to
 * keep out of the stories.
 */
const INPUT_FORM_NAME = "input_form.json";
/**
 * The output twin of the descriptor above, and the third of the trio: every
 * pipe's OUTPUT-form descriptor, keyed by the same namespaced `pipe_ref`.
 *
 * One `field` rather than a list of them, always named `output`, carrying no
 * `presence` and no `gating` — a result is not a slot a caller fills. Paired
 * with `output.json_schema` off the contract it is everything `ResultPanel`
 * needs to render what a run produced, which is what makes the graph's stuff
 * panel a descriptor-driven view rather than a JSON dump.
 *
 * Mode-independent like its siblings: a projection of what a pipe DECLARES, so
 * the free DRY pass refreshes it and a paid LIVE one leaves it alone.
 */
const OUTPUT_FORM_NAME = "output_form.json";

function die(message) {
  console.error(`\n✗ generate-fixtures: ${message}\n`);
  process.exit(1);
}

function assertPipelexCliAvailable() {
  if (!existsSync(PIPELEX_BIN)) {
    die(
      `cannot find pipelex CLI at ${PIPELEX_BIN}. ` +
        `Set PIPELEX_BIN to an explicit CLI path or set up ../pipelex/.venv.`,
    );
  }
}

/**
 * Whether a fixture's bundle prints a file only the document generation
 * plugin lays out, read off the bundle itself so the list never drifts.
 */
function needsDocGenPlugin(pipelineDir) {
  const bundle = path.join(PIPELINES_DIR, pipelineDir, "bundle.mthds");
  const pipes = parseToml(readFileSync(bundle, "utf-8")).pipe ?? {};
  return Object.values(pipes).some(
    (pipe) => pipe?.type === "PipeDocGen" && DOCGEN_PLUGIN_FORMATS.has(pipe.format),
  );
}

/** Whether a fixture runs through the stock pipelex, the one `PIPELEX_BIN` and `PIPELEX_PYTHON` name. */
function runsOnStockPipelex(pipelineDir) {
  return !needsDocGenPlugin(pipelineDir);
}

/**
 * Whether this invocation re-sources the corpus entries' contracts, which go
 * through the stock interpreter (`writeFormFixture`): a full run that writes
 * them, never a partial one, a `--from-disk` one, a `--check` or a LIVE pass.
 */
function regeneratesCorpusContracts() {
  if (FROM_DISK || PARTIAL) return false;
  return CONTRACTS_ONLY || (!CHECK && !LIVE);
}

/** The pipelex CLI and interpreter a fixture runs through. */
function pipelexFor(pipelineDir) {
  if (!needsDocGenPlugin(pipelineDir)) return { bin: PIPELEX_BIN, python: PIPELEX_PYTHON };
  return { bin: PIPELEX_DOCGEN_BIN, python: PIPELEX_DOCGEN_PYTHON };
}

/**
 * Refuse up front, naming every fixture that waits, when a selection holds a
 * fixture that prints a Word, Excel or PowerPoint file and no pipelex that
 * can lay one out is named. `needs` is the executables this mode invokes.
 */
function assertDocGenPipelexAvailable(pipelineDirs, needs) {
  const waiting = pipelineDirs.filter(needsDocGenPlugin);
  if (waiting.length === 0) return;
  if (PIPELEX_DOCGEN_BIN === null) {
    die(
      `these fixtures print a Word, Excel or PowerPoint file, which a stock pipelex ` +
        `cannot lay out: ${waiting.join(", ")}. Set PIPELEX_DOCGEN_BIN to a pipelex CLI that has the document ` +
        `generation plugin installed, or leave these fixtures out with --only.`,
    );
  }
  if (needs.cli && !existsSync(PIPELEX_DOCGEN_BIN)) {
    die(`cannot find the pipelex CLI PIPELEX_DOCGEN_BIN names, ${PIPELEX_DOCGEN_BIN}.`);
  }
  if (needs.python && !existsSync(PIPELEX_DOCGEN_PYTHON)) {
    die(
      `cannot find the interpreter beside PIPELEX_DOCGEN_BIN, ${PIPELEX_DOCGEN_PYTHON}. ` +
        `Set PIPELEX_DOCGEN_PYTHON to the interpreter of that pipelex's venv.`,
    );
  }
}

/**
 * The contracts pass needs the venv INTERPRETER, not the CLI.
 *
 * No pipelex CLI surfaces the validate views, so `dumpViews` runs
 * `scripts/dump_validate_views.py` through `PIPELEX_PYTHON` and never
 * touches `PIPELEX_BIN`. Guarding that path on the CLI checked the wrong
 * executable in both directions: it refused a machine with a working
 * interpreter and no sibling checkout — the exact case `PIPELEX_PYTHON`
 * exists to support — and it waved through a machine with a CLI and no
 * interpreter, which then died later inside `execFileSync` with a bare
 * ENOENT naming neither the variable to set nor the mode that needed it.
 */
function assertPipelexPythonAvailable() {
  if (!existsSync(PIPELEX_PYTHON)) {
    die(
      `cannot find the pipelex venv interpreter at ${PIPELEX_PYTHON}. ` +
        `Contracts are dumped through it rather than through the CLI, so this is ` +
        `required even when PIPELEX_BIN is set. ` +
        `Set PIPELEX_PYTHON to an explicit interpreter path or set up ../pipelex/.venv.`,
    );
  }
}

/**
 * Run one bundle through pipelex.
 *
 * Returns the parsed graphspec plus the run's output directory and a `cleanup()` the
 * caller MUST call. The temp dir outlives this function on purpose: the caller validates
 * the spec first and only then copies the rest of the run's artifacts, so a spec that
 * fails validation never leaves a refreshed graph.html next to a rejected spec.
 */
function runBundle(pipelineDir) {
  const bundle = path.join(PIPELINES_DIR, pipelineDir, "bundle.mthds");
  if (!existsSync(bundle)) die(`${pipelineDir}: missing bundle.mthds`);

  const tmp = mkdtempSync(path.join(tmpdir(), `fixtures-${pipelineDir}-`));
  const cleanup = () => rmSync(tmp, { recursive: true, force: true });
  try {
    // `--local`: a fixture is this machine's run, whatever the user's own
    // configuration says about where runs execute.
    const args = ["run", "bundle", bundle, "--local", "--graph", "-o", tmp];
    if (LIVE) {
      const inputs = path.join(PIPELINES_DIR, pipelineDir, "inputs.json");
      if (!existsSync(inputs)) die(`${pipelineDir}: missing inputs.json (required for a LIVE run)`);
      args.push("-i", inputs);
    } else {
      // Deliberately NOT --mock-usage. That flag makes a dry run report invented
      // token counts, and a dry run executes nothing — the numbers would be
      // fabrications rendered as measurements. A DRY spec carries usage objects
      // with zero tokens and a null cost, which is the truth about a dry run.
      args.push("--dry-run", "--mock-inputs");
    }

    try {
      execFileSync(pipelexFor(pipelineDir).bin, args, {
        cwd: REPO,
        env: { ...process.env, PIPELEX_NO_DECK_NOTICE: "1" },
        stdio: ["ignore", "pipe", "pipe"],
        // Node defaults maxBuffer to 1MB and throws ENOBUFS past it, which this
        // script would then report as "pipelex run failed" — blaming the pipeline
        // for a pipe-capacity problem. pipelex echoes every pipe's output, so a
        // batch pipeline over a dozen records clears 1MB easily (pipeline_12 emits
        // ~3MB while exiting 0). Generous ceiling; the output is only read on error.
        maxBuffer: 256 * 1024 * 1024,
      });
    } catch (err) {
      console.error(err.stdout?.toString() ?? "");
      console.error(err.stderr?.toString() ?? "");
      die(`${pipelineDir}: pipelex run failed`);
    }

    const outputDirs = readdirSync(tmp).filter((d) => d.includes("_output_"));
    if (outputDirs.length === 0) die(`${pipelineDir}: pipelex produced no *_output_* directory`);
    if (outputDirs.length > 1) {
      die(
        `${pipelineDir}: pipelex produced multiple *_output_* directories ` +
          `(${outputDirs.join(", ")}) — cannot pick the graphspec unambiguously`,
      );
    }
    const outDir = path.join(tmp, outputDirs[0]);
    const specPath = path.join(outDir, "graphspec.json");
    if (!existsSync(specPath)) die(`${pipelineDir}: no graphspec.json at ${specPath}`);

    return { spec: JSON.parse(readFileSync(specPath, "utf-8")), outDir, cleanup };
  } catch (err) {
    cleanup();
    throw err;
  }
}

/**
 * Copy the run's non-spec artifacts next to the bundle under their mode-prefixed names.
 *
 * Every entry in RUN_ARTIFACTS must be present: the CLI emits them from one config
 * (`graphs_inclusion` in .pipelex/pipelex.toml), so a missing file means that config
 * drifted, not that this pipeline is special. Failing loudly here beats silently
 * committing a pipeline with half its renders.
 */
function copyRunArtifacts(pipelineDir, outDir) {
  for (const { from, to } of RUN_ARTIFACTS) {
    const src = path.join(outDir, from);
    if (!existsSync(src)) {
      die(
        `${pipelineDir}: pipelex emitted no ${from} — check graphs_inclusion in ` +
          `.pipelex/pipelex.toml (all outputs must stay enabled for fixture generation)`,
      );
    }
    copyFileSync(src, path.join(PIPELINES_DIR, pipelineDir, `${MODE_VALUE}_run_${to}`));
  }
}

/**
 * Write the pipe's inputs template alongside the bundle.
 *
 * Offline projection from the resolved crate — no engine, no inference — so it is
 * regenerated on the free DRY pass and left untouched by a paid LIVE one.
 */
function writeInputsTemplate(pipelineDir) {
  const out = path.join(PIPELINES_DIR, pipelineDir, INPUTS_TEMPLATE_NAME);
  try {
    execFileSync(
      pipelexFor(pipelineDir).bin,
      ["codegen", "inputs", path.join(PIPELINES_DIR, pipelineDir), "--explicit", "-o", out],
      {
        cwd: REPO,
        env: { ...process.env, PIPELEX_NO_DECK_NOTICE: "1" },
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 16 * 1024 * 1024,
      },
    );
  } catch (err) {
    console.error(err.stdout?.toString() ?? "");
    console.error(err.stderr?.toString() ?? "");
    die(`${pipelineDir}: pipelex codegen inputs failed`);
  }
}

/**
 * The bundle's three validate views — `pipe_io_contracts`, `input_form` and
 * `output_form` — parsed, under those same names.
 *
 * No pipelex CLI surfaces either today, so this goes through
 * `scripts/dump_validate_views.py` in the pipelex venv — see that file's header
 * for why, and for the ledger item that retires it. Offline and inference-free,
 * so it rides the free DRY pass.
 *
 * One invocation returns all three because they must come from one library
 * window: the builders iterate the same loaded pipes and therefore share one
 * key set, which separate dumps could not promise.
 */
function dumpViews(bundle, label, python) {
  let raw;
  try {
    raw = execFileSync(
      python,
      [path.join(REPO, "scripts/dump_validate_views.py"), bundle],
      {
        cwd: REPO,
        env: { ...process.env, PIPELEX_NO_DECK_NOTICE: "1" },
        stdio: ["ignore", "pipe", "pipe"],
        encoding: "utf-8",
        maxBuffer: 64 * 1024 * 1024,
      },
    );
  } catch (err) {
    console.error(err.stdout?.toString() ?? "");
    console.error(err.stderr?.toString() ?? "");
    die(`${label}: dump_validate_views.py failed`);
  }
  try {
    return JSON.parse(raw);
  } catch {
    die(`${label}: dump_validate_views.py emitted unparseable JSON`);
  }
}

/** Every view, serialized the way they are committed beside the bundle. */
function serializeViews(views) {
  return {
    contracts: `${JSON.stringify(views.pipe_io_contracts, null, 2)}\n`,
    inputForm: `${JSON.stringify(views.input_form, null, 2)}\n`,
    outputForm: `${JSON.stringify(views.output_form, null, 2)}\n`,
  };
}

function writeValidateViews(pipelineDir) {
  const bundle = path.join(PIPELINES_DIR, pipelineDir, "bundle.mthds");
  const { contracts, inputForm, outputForm } = serializeViews(
    dumpViews(bundle, pipelineDir, pipelexFor(pipelineDir).python),
  );
  writeFileSync(path.join(PIPELINES_DIR, pipelineDir, PIPE_IO_CONTRACTS_NAME), contracts);
  writeFileSync(path.join(PIPELINES_DIR, pipelineDir, INPUT_FORM_NAME), inputForm);
  writeFileSync(path.join(PIPELINES_DIR, pipelineDir, OUTPUT_FORM_NAME), outputForm);
}

/**
 * Gate the per-node usage attribution a FRESHLY generated spec must carry.
 *
 * Applied only to specs this invocation ran through pipelex — a spec reused from
 * disk may predate usage attribution, and failing on it would brick every partial
 * (`--only` / `--missing`) run against an older corpus.
 *
 * The checks are deliberately NOT "every node made an inference call": controllers,
 * PipeFunc, PipeCompose, skipped and lifted pipes legitimately report zero. What must
 * hold is the shape of the attribution itself.
 */
function assertUsageAttribution(spec, pipelineDir) {
  if (!spec.usage) {
    die(
      `${pipelineDir}: spec carries no graph-level usage — the ../pipelex checkout predates ` +
        `per-node usage attribution, or usage collection was off for the run`,
    );
  }
  if (spec.usage.unattributed?.inference_calls !== 0) {
    die(
      `${pipelineDir}: ${spec.usage.unattributed?.inference_calls} inference call(s) could not be ` +
        `attributed to a node (graph.usage.unattributed) — every call in a local run should name its pipe`,
    );
  }

  // Invariant 1 is all-or-nothing: once any usage was reported, EVERY node carries a
  // spec, zeroed where nothing ran. A null here means the attribution half-landed.
  for (const node of spec.nodes) {
    if (!node.usage) die(`${pipelineDir}: node ${node.id} has no usage while the graph has some`);
  }

  if (!LIVE) {
    // A dry/mock run has no rate table, so it is unrated by construction. A number here
    // would mean a synthetic call was priced — the exact thing that must never render
    // as a real dollar in Storybook.
    for (const node of spec.nodes) {
      if (node.usage.cost !== null || node.usage.subtree_cost !== null) {
        die(
          `${pipelineDir}: node ${node.id} has a non-null DRY cost (${node.usage.cost}) — DRY must always be unrated`,
        );
      }
    }
    // No token assertion here on purpose: a dry run executes nothing, so zero
    // tokens is the correct result, not a symptom.
  }

  // Rollup sanity: a CONTAINS parent's subtree must cover each of its children's.
  const usageById = new Map(spec.nodes.map((node) => [node.id, node.usage]));
  for (const edge of spec.edges ?? []) {
    if (edge.kind !== "contains") continue;
    const parent = usageById.get(edge.source);
    const child = usageById.get(edge.target);
    if (!parent || !child) continue;
    if (
      parent.subtree_total_tokens < child.subtree_total_tokens ||
      parent.subtree_inference_calls < child.subtree_inference_calls
    ) {
      die(
        `${pipelineDir}: subtree rollup is inconsistent — ${edge.source} contains ${edge.target} ` +
          `but reports fewer subtree tokens/calls (${parent.subtree_total_tokens} < ${child.subtree_total_tokens})`,
      );
    }
  }
}

/**
 * Reject any spec the wired-in validateGraphSpec would also reject.
 *
 * `isFresh` marks a spec this invocation just generated; only those are held to the
 * usage-attribution gate (see assertUsageAttribution).
 */
function assertValid(spec, pipelineDir, { isFresh } = { isFresh: true }) {
  if (spec?.meta?.format !== "mthds") {
    die(`${pipelineDir}: meta.format is not "mthds" (got ${JSON.stringify(spec?.meta)})`);
  }
  if (spec.meta.mode !== MODE_VALUE) {
    die(`${pipelineDir}: meta.mode is not "${MODE_VALUE}" (got ${JSON.stringify(spec.meta)})`);
  }
  if (!Array.isArray(spec.nodes) || spec.nodes.length === 0) {
    die(`${pipelineDir}: spec has no nodes`);
  }
  for (const node of spec.nodes) {
    if (!node.description) die(`${pipelineDir}: node ${node.id} has no description`);
    if (!node.domain_code) die(`${pipelineDir}: node ${node.id} has no domain_code`);
  }
  if (isFresh) assertUsageAttribution(spec, pipelineDir);
}

/**
 * Prettier-format a generated split, falling back to the raw text when it is too big.
 *
 * The split is one enormous single-line `JSON.stringify`, and prettier parses that
 * into an AST deep enough to blow Node's call stack past a few megabytes — it throws
 * `RangeError: Maximum call stack size exceeded`. That is fatal in a way out of all
 * proportion to what formatting buys here: the file is machine-written, machine-read,
 * and marked DO NOT EDIT, so nobody is reading its indentation. Worse, every
 * invocation rewrites *every* split, so a single oversized fixture would fail the
 * generator for pipelines that ran perfectly — after their inference was paid for.
 *
 * Unformatted output is still valid TypeScript; prettier's own check is scoped to
 * `src/**` and these live under it, so `.prettierignore` covers the generated dir.
 */
async function formatSplit(splitRaw, prettierConfig) {
  if (splitRaw.length > PRETTIER_MAX_BYTES) {
    console.warn(
      `  ⚠ split is ${(splitRaw.length / 1048576).toFixed(1)}MB — writing unformatted ` +
        `(prettier overflows its stack past ~${(PRETTIER_MAX_BYTES / 1048576).toFixed(0)}MB)`,
    );
    return splitRaw;
  }
  return prettier.format(splitRaw, { ...prettierConfig, parser: "typescript" });
}

/**
 * (Re)write the form fixture from the `pipe_io_contracts.json`,
 * `input_form.json` and `output_form.json` files on disk.
 *
 * Derived from disk rather than from whatever this invocation happened to
 * refresh, for the same reason the spec barrels are: a partial run must still
 * emit a complete module, or the stories lose exports they import.
 *
 * ALL THREE files are required for a pipeline to appear. A pipeline holding
 * fewer is a tree half-swept by an older generator, and the two ways of
 * treating it are not equally safe: emitting its split without a descriptor
 * would compile and render an EMPTY form or an empty result, while dropping it
 * fails the story that imports the missing export — loudly, at build time,
 * naming the pipeline.
 */
async function writeFormFixture(allPipelines, prettierConfig) {
  const present = allPipelines.filter(
    (p) =>
      existsSync(path.join(PIPELINES_DIR, p, PIPE_IO_CONTRACTS_NAME)) &&
      existsSync(path.join(PIPELINES_DIR, p, INPUT_FORM_NAME)) &&
      existsSync(path.join(PIPELINES_DIR, p, OUTPUT_FORM_NAME)),
  );
  const splitDir = path.join(CONTRACTS_DIR, "_generated");
  mkdirSync(splitDir, { recursive: true });

  // Per-pipeline splits plus a barrel, the same shape as the graph specs: one
  // pipeline's contract changing then produces a small diff instead of
  // rewriting a single half-megabyte module.
  const sources = [
    ...present.map((pipelineDir) => ({
      slug: pipelineDir,
      name: NAME_MAP[pipelineDir],
      contracts: readFileSync(
        path.join(PIPELINES_DIR, pipelineDir, PIPE_IO_CONTRACTS_NAME),
        "utf-8",
      ),
      inputForm: readFileSync(path.join(PIPELINES_DIR, pipelineDir, INPUT_FORM_NAME), "utf-8"),
      outputForm: readFileSync(path.join(PIPELINES_DIR, pipelineDir, OUTPUT_FORM_NAME), "utf-8"),
    })),
    // Corpus entries have no writable directory of their own (the vendored copy
    // is read-only), so their contracts go straight into the split module —
    // which makes that split their ONLY on-disk representation. `--from-disk`
    // runs nothing by contract, so it reuses the split rather than re-sourcing
    // the entry onto whatever pipelex the local venv happens to be.
    //
    // A PARTIAL run is skipped for the same reason, and it is the same rule the
    // pipelines already follow: an unselected pipeline is read from the JSON
    // committed beside it rather than re-run. Without this, a targeted refresh
    // of one pipeline also re-sourced both corpus entries — silently rewriting
    // fixtures outside the requested selection, and mixing fixture versions
    // whenever the local venv differs from the one that produced them.
    //
    // `--missing` counts, and reads as an afterthought only because it was one:
    // the first fix here named `--only` alone, which left `make fixtures-missing`
    // — a DRY run, so it reaches this fixture — re-sourcing both corpus entries
    // while claiming to touch nothing but the specs it found absent.
    ...(FROM_DISK || PARTIAL
      ? []
      : Object.entries(CORPUS_CONTRACTS).map(([entry, name]) => ({
          slug: entry,
          name,
          ...serializeViews(
            dumpViews(path.join(CORPUS_DIR, entry, "bundle.mthds"), entry, PIPELEX_PYTHON),
          ),
        }))),
  ];

  if (PARTIAL && !FROM_DISK) {
    console.log(
      `  corpus entries reused from their splits, not re-sourced: ${Object.keys(CORPUS_CONTRACTS).join(", ")}`,
    );
  }

  for (const { slug, name, contracts, inputForm, outputForm } of sources) {
    const splitRaw =
      `/**\n` +
      ` * Auto-generated by scripts/generate-fixtures.mjs — this bundle's three\n` +
      ` * validate views, each keyed by namespaced pipe_ref. DO NOT EDIT.\n` +
      ` * Regenerate with \`make fixtures-contracts\`.\n` +
      ` */\n` +
      `import type { InputForm, OutputForm, PipeIOContracts } from "@pipelex/mthds-form";\n\n` +
      `export const CONTRACTS_${name} = ${contracts.trim()} as unknown as PipeIOContracts;\n\n` +
      `export const INPUT_FORM_${name} = ${inputForm.trim()} as unknown as InputForm;\n\n` +
      `export const OUTPUT_FORM_${name} = ${outputForm.trim()} as unknown as OutputForm;\n`;
    writeFileSync(path.join(splitDir, `${slug}.ts`), await formatSplit(splitRaw, prettierConfig));
  }

  // The barrel re-exports every split on disk, not just the ones this
  // invocation rewrote — the same rule writeBarrel() follows for graph specs.
  const exported = [
    ...present.map((pipelineDir) => ({ slug: pipelineDir, name: NAME_MAP[pipelineDir] })),
    ...Object.entries(CORPUS_CONTRACTS)
      .filter(([entry]) => existsSync(path.join(splitDir, `${entry}.ts`)))
      .map(([entry, name]) => ({ slug: entry, name })),
  ];

  const barrelRaw =
    `/**\n` +
    ` * Auto-generated by scripts/generate-fixtures.mjs — re-exports the\n` +
    ` * per-bundle validate-view split modules. DO NOT EDIT.\n` +
    ` * Regenerate with \`make fixtures-contracts\`.\n` +
    ` */\n` +
    `import type { InputForm, OutputForm, PipeIOContracts } from "@pipelex/mthds-form";\n\n` +
    exported
      .map(
        ({ slug, name }) =>
          `export { CONTRACTS_${name}, INPUT_FORM_${name}, OUTPUT_FORM_${name} } from "./_generated/${slug}";`,
      )
      .join("\n") +
    `\n\n` +
    exported
      .map(
        ({ slug, name }) =>
          `import { CONTRACTS_${name}, INPUT_FORM_${name}, OUTPUT_FORM_${name} } from "./_generated/${slug}";`,
      )
      .join("\n") +
    `\n\n` +
    `/** One method's three views, together — the shape a consumer actually holds. */\n` +
    `export interface ArtifactSet {\n` +
    `  contracts: PipeIOContracts;\n` +
    `  inputForm: InputForm;\n` +
    `  outputForm: OutputForm;\n` +
    `}\n\n` +
    `/**\n` +
    ` * Every generated method's artifacts, keyed by the name its exports carry.\n` +
    ` *\n` +
    ` * The named exports above are what a story reaches for when it knows which\n` +
    ` * method it is about; this map is for the stories that are PARAMETERISED by\n` +
    ` * one — the 34 per-pipeline graph stories, which all want the same wiring\n` +
    ` * against a different method. Without it each of those would restate three\n` +
    ` * imports, and adding a fourth artifact later would mean editing 34 files.\n` +
    ` */\n` +
    `export const ARTIFACT_SETS: Record<string, ArtifactSet> = {\n` +
    exported
      .map(
        ({ name }) =>
          `  ${name}: { contracts: CONTRACTS_${name}, inputForm: INPUT_FORM_${name}, outputForm: OUTPUT_FORM_${name} },`,
      )
      .join("\n") +
    `\n};\n`;

  const outPath = path.join(CONTRACTS_DIR, "_generated.contracts.ts");
  writeFileSync(outPath, await prettier.format(barrelRaw, { ...prettierConfig, parser: "typescript" }));
  return { outPath, count: exported.length };
}

async function main() {
  const allPipelines = Object.keys(NAME_MAP)
    .filter((p) => existsSync(path.join(PIPELINES_DIR, p, "bundle.mthds")))
    .sort();

  if (allPipelines.length === 0) die("no pipelines found");

  // Validated once, for every path: a mistyped --only that silently selects
  // nothing would otherwise report a successful targeted refresh while leaving
  // the pipeline the caller actually meant untouched.
  if (ONLY) {
    const unknown = [...ONLY].filter((p) => !allPipelines.includes(p));
    if (unknown.length > 0) die(`unknown pipeline(s) in --only: ${unknown.join(",")}`);
  }

  if (CONTRACTS_ONLY) {
    // --check exists to smoke-test the LIVE path without writing. The contracts
    // pass is already offline and fast, so a no-write variant of it would be
    // machinery with no caller — and silently writing when asked not to is the
    // one outcome worth refusing outright.
    if (CHECK) die("--check is not supported with --contracts");
    // `--only` is the only way this pass takes a subset, so `--missing` would
    // make PARTIAL claim one that does not exist — every pipeline re-sourced
    // while the corpus entries are skipped as though a selection had been made.
    // Refusing beats implementing a mode with no caller.
    if (MISSING) die("--missing is not supported with --contracts (use --only)");
    const selected = ONLY ? allPipelines.filter((p) => ONLY.has(p)) : allPipelines;
    console.log(
      `generate-fixtures: contracts over ${selected.length} pipeline(s)` +
        `${FROM_DISK ? " [from disk]" : ""}`,
    );
    // --from-disk runs nothing, here as everywhere: it reassembles the fixture
    // from the pipe_io_contracts.json already committed beside each bundle
    // rather than re-sourcing them through pipelex.
    if (!FROM_DISK) {
      // The interpreter, not the CLI: this whole branch runs through
      // `dumpViews`, which never invokes `pipelex`. The stock one only when a
      // selected pipeline or a corpus entry is dumped through it.
      if (selected.some(runsOnStockPipelex) || regeneratesCorpusContracts()) {
        assertPipelexPythonAvailable();
      }
      assertDocGenPipelexAvailable(selected, { cli: false, python: true });
      for (const pipelineDir of selected) {
        process.stdout.write(`  ${pipelineDir} ... `);
        writeValidateViews(pipelineDir);
        console.log("ok");
      }
    }
    const prettierConfig = (await prettier.resolveConfig(CONTRACTS_DIR)) ?? {};
    const fixture = await writeFormFixture(allPipelines, prettierConfig);
    console.log(
      `\n✓ wrote ${path.relative(REPO, fixture.outPath)} (${fixture.count} contract set(s))`,
    );
    return;
  }

  // toProcess: pipelines actually run through pipelex this invocation.
  let toProcess;
  if (FROM_DISK) {
    toProcess = [];
  } else if (MISSING) {
    toProcess = allPipelines.filter((p) => !existsSync(specJsonPath(p)));
  } else if (ONLY) {
    toProcess = allPipelines.filter((p) => ONLY.has(p));
  } else {
    toProcess = allPipelines;
  }
  if (toProcess.length === 0 && !FROM_DISK) {
    // Only reachable via --missing when every spec is already present.
    console.log(`generate-fixtures: ${MODE} — nothing missing, all ${SPEC_JSON_NAME} present`);
    return;
  }

  console.log(
    `generate-fixtures: ${MODE} run over ${toProcess.length}` +
      `${PARTIAL ? `/${allPipelines.length}` : ""} pipeline(s)` +
      `${CHECK ? " [check — no files written]" : ""}` +
      `${FROM_DISK ? " [from disk]" : ""}`,
  );
  // Each executable is demanded only when this selection, in this mode, will
  // invoke it: the stock CLI when a selected pipeline runs on the stock
  // pipelex, the document generation one when a selected pipeline prints a
  // Word, Excel or PowerPoint file. Pure-disk flows (--from-disk, or --missing
  // with nothing missing) invoke neither.
  const stockRuns = toProcess.filter(runsOnStockPipelex);
  if (stockRuns.length > 0) {
    assertPipelexCliAvailable();
    console.log(`  using pipelex CLI: ${path.relative(REPO, PIPELEX_BIN)}`);
  }
  if (toProcess.length > 0) {
    assertDocGenPipelexAvailable(toProcess, { cli: true, python: !CHECK && !LIVE });
    if (toProcess.some(needsDocGenPlugin)) {
      console.log(`  for Word, Excel and PowerPoint steps: ${PIPELEX_DOCGEN_BIN}`);
    }
  }
  // A DRY pass also refreshes the contracts, and those go through the venv
  // interpreter rather than the CLI — so demand it up front instead of dying
  // halfway through, after the run artifacts have already been rewritten.
  // The condition mirrors the `writeValidateViews` call site below exactly,
  // `!CHECK` included: --check writes nothing, so it never reaches the
  // interpreter, and a guard that outruns the call it protects turns a
  // validate-only smoke test into one that needs a sibling venv it will not use.
  // The stock interpreter dumps the stock pipelines' contracts, and the
  // corpus entries' when this run re-sources them (`regeneratesCorpusContracts`).
  if ((stockRuns.length > 0 && !CHECK && !LIVE) || regeneratesCorpusContracts()) {
    assertPipelexPythonAvailable();
  }

  // name -> spec, assembled in allPipelines order for a stable output file.
  const specByName = new Map();
  for (const pipelineDir of toProcess) {
    process.stdout.write(`  ${pipelineDir} ... `);
    const { spec, outDir, cleanup } = runBundle(pipelineDir);
    try {
      assertValid(spec, pipelineDir);
      specByName.set(NAME_MAP[pipelineDir], spec);

      // Keep the on-disk artifacts in sync with the emitted fixture: the spec is the
      // contract, the rest of the run's output is the reviewable render of it.
      if (!CHECK) {
        writeFileSync(specJsonPath(pipelineDir), JSON.stringify(spec, null, 2) + "\n");
        copyRunArtifacts(pipelineDir, outDir);
        if (!LIVE) {
          writeInputsTemplate(pipelineDir);
          writeValidateViews(pipelineDir);
        }
      }
    } finally {
      cleanup();
    }
    console.log(`ok (${spec.nodes.length} nodes)`);
  }

  if (CHECK) {
    console.log(`\n✓ check passed — ${specByName.size} ${MODE} spec(s) validated, nothing written`);
    return;
  }

  // A partial/from-disk run only regenerated a subset; reuse every other
  // pipeline's on-disk spec so the emitted fixtures stay complete.
  if (PARTIAL || FROM_DISK) {
    const reused = [];
    const omitted = [];
    for (const p of allPipelines) {
      if (specByName.has(NAME_MAP[p])) continue;
      if (existsSync(specJsonPath(p))) {
        const spec = JSON.parse(readFileSync(specJsonPath(p), "utf-8"));
        assertValid(spec, p, { isFresh: false });
        specByName.set(NAME_MAP[p], spec);
        reused.push(p);
      } else {
        omitted.push(p);
      }
    }
    console.log(`  (reused ${reused.length} existing ${MODE} spec(s) from disk)`);
    if (omitted.length > 0) {
      console.warn(
        `  ⚠ omitted ${omitted.length} pipeline(s) with no ${SPEC_JSON_NAME}: ${omitted.join(", ")}`,
      );
    }
  }

  const specs = allPipelines
    .filter((p) => specByName.has(NAME_MAP[p]))
    .map((p) => ({ pipelineDir: p, name: NAME_MAP[p], spec: specByName.get(NAME_MAP[p]) }));

  const prefix = LIVE ? "LIVE" : "DRY";
  const generatedDir = path.join(SPECS_DIR, "_generated", LIVE ? "live" : "dry");
  const prettierConfig = (await prettier.resolveConfig(SPECS_DIR)) ?? {};
  mkdirSync(generatedDir, { recursive: true });

  // Each split carries the run's graph spec as pipelex wrote it, with the
  // method's default readings attached the way a host attaches them: read off
  // the bundle's own text by the `mthds` package (`withDefaultReadings`), so a
  // story or a test drawing the simple style reads the method as a host would.
  for (const { pipelineDir, name, spec } of specs) {
    const splitRaw =
      `/**\n` +
      ` * Auto-generated by scripts/generate-fixtures.mjs from pipelex ${MODE} runs.\n` +
      ` * DO NOT EDIT — regenerate with \`make fixtures${LIVE ? "-live" : ""}\`.\n` +
      ` */\n` +
      `import type { GraphSpec } from "@graph/types";\n` +
      `import { withDefaultReadings } from "@graph/defaultReadings";\n` +
      `import bundle from "../../../../../../../../../data/pipelines/${pipelineDir}/bundle.mthds?raw";\n\n` +
      `const RUN_GRAPH_SPEC = ${JSON.stringify(spec)} as unknown as GraphSpec;\n\n` +
      `export const ${prefix}_${name} = withDefaultReadings(RUN_GRAPH_SPEC, [bundle]);\n`;
    writeFileSync(
      path.join(generatedDir, `${pipelineDir}.ts`),
      await formatSplit(splitRaw, prettierConfig),
    );
  }

  /**
   * (Re)write a mode's barrel from the split modules present on disk.
   *
   * The barrel's contract is "re-export every per-pipeline split", so it must be
   * derived from the splits themselves — never from the specs a given invocation
   * happened to assemble. A partial run (`--only`) reuses most pipelines from
   * disk and omits any with no on-disk spec at all (a pipeline pipelex cannot
   * run live has no `live_run_graph_spec.json`); deriving the barrel from that
   * truncated list drops exports the stories import and breaks typecheck.
   */
  async function writeBarrel(mode) {
    const barrelPrefix = mode === "live" ? "LIVE" : "DRY";
    const splitDir = path.join(SPECS_DIR, "_generated", mode);
    const present = allPipelines.filter((p) => existsSync(path.join(splitDir, `${p}.ts`)));
    const raw =
      `/**\n` +
      ` * Auto-generated by scripts/generate-fixtures.mjs — re-exports the\n` +
      ` * per-pipeline ${barrelPrefix} split modules. DO NOT EDIT.\n` +
      ` * Regenerate with \`make fixtures${mode === "live" ? "-live" : ""}\`.\n` +
      ` */\n` +
      present
        .map((p) => `export { ${barrelPrefix}_${NAME_MAP[p]} } from "./_generated/${mode}/${p}";`)
        .join("\n\n") +
      `\n`;
    const outPath = path.join(SPECS_DIR, `_generated.${mode}.ts`);
    writeFileSync(outPath, await prettier.format(raw, { ...prettierConfig, parser: "typescript" }));
    return { outPath, count: present.length };
  }

  const barrel = await writeBarrel(MODE_VALUE);
  console.log(`\n✓ wrote ${path.relative(REPO, barrel.outPath)} (${barrel.count} specs)`);

  // Bootstrap a LIVE placeholder layer so a plain `make fixtures` is enough to
  // build Storybook without a paid live run. The pipeline stories import LIVE
  // specs from the per-pipeline split modules (not the barrel), so a barrel-only
  // placeholder is not enough — we must emit a matching split for every pipeline
  // that lacks real LIVE data. Each write is guarded by existsSync so a real
  // `make fixtures-live` output is never clobbered.
  //
  // Partial runs bootstrap too: a newly added pipeline is generated with
  // `--only`, and without this its story's LIVE import would not resolve.
  if (!LIVE) {
    const liveDir = path.join(SPECS_DIR, "_generated", "live");
    mkdirSync(liveDir, { recursive: true });

    let placeholdersWritten = 0;
    for (const { pipelineDir, name } of specs) {
      const liveSplit = path.join(liveDir, `${pipelineDir}.ts`);
      if (existsSync(liveSplit)) continue; // keep real LIVE data
      const placeholderRaw =
        `/**\n` +
        ` * PLACEHOLDER — wraps the DRY spec as LIVE so Storybook builds\n` +
        ` * without a paid live run. Run \`make fixtures-live\` for real LIVE data.\n` +
        ` */\n` +
        `import type { GraphSpec } from "@graph/types";\n` +
        `import { DRY_${name} } from "../dry/${pipelineDir}";\n\n` +
        `export const LIVE_${name} = {\n` +
        `  ...DRY_${name},\n` +
        `  meta: { ...DRY_${name}.meta, format: "mthds", mode: "live" },\n` +
        `} as GraphSpec;\n`;
      writeFileSync(
        liveSplit,
        await prettier.format(placeholderRaw, { ...prettierConfig, parser: "typescript" }),
      );
      placeholdersWritten++;
    }

    // Always (re)write the LIVE barrel. It is derived from the splits on disk, so
    // it is idempotent when nothing changed and never loses real LIVE data —
    // and writing it unconditionally self-heals a barrel left stale by an
    // earlier partial LIVE run.
    await writeBarrel("live");

    if (placeholdersWritten > 0) {
      console.log(
        `  wrote ${placeholdersWritten} LIVE placeholder split(s) — run \`make fixtures-live\` for real data`,
      );
    }

    // The contracts are mode-independent and refreshed on the DRY pass, so the
    // fixture is re-emitted here — idempotent when nothing moved. The pipeline
    // contracts come off disk; the corpus ones are re-sourced through pipelex
    // unless --from-disk, which reuses their split modules instead.
    const fixture = await writeFormFixture(allPipelines, prettierConfig);
    console.log(
      `✓ wrote ${path.relative(REPO, fixture.outPath)} (${fixture.count} contract set(s))`,
    );
  }
}

main();
