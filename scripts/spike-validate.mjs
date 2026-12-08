#!/usr/bin/env node
// Spike (experimental branch only): validate each method of data/experimental/
// with pipelex once the spike keys are removed, so the only difference between
// a spike method and a valid one is the additions themselves (D4 of the
// campaign design). The keys removed are those `src/static-graph/spikeKeys.ts`
// declares: a pipe's `action` and `hints`, and `file_formats` on a concept, a
// structure field and an input slot.
//
// Usage: PIPELEX_DOCGEN_BIN=<pipelex with the document generation plugin> \
//          node scripts/spike-validate.mjs [method ...]
// Word, Excel and PowerPoint steps validate only with that plugin installed.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parse, stringify } from "smol-toml";

const ROOT = resolve(import.meta.dirname, "..", "data", "experimental");
const BIN =
  process.env.PIPELEX_DOCGEN_BIN ??
  resolve(import.meta.dirname, "..", "..", "pipelex", ".venv", "bin", "pipelex");

if (!existsSync(BIN)) {
  console.error(`spike-validate: no pipelex at ${BIN}; set PIPELEX_DOCGEN_BIN`);
  process.exit(2);
}

const isTable = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

function stripSpikeKeys(root) {
  for (const concept of Object.values(root.concept ?? {})) {
    if (!isTable(concept)) continue;
    delete concept.file_formats;
    for (const field of Object.values(isTable(concept.structure) ? concept.structure : {})) {
      if (isTable(field)) delete field.file_formats;
    }
  }
  for (const pipe of Object.values(root.pipe ?? {})) {
    if (!isTable(pipe)) continue;
    delete pipe.action;
    delete pipe.hints;
    for (const slot of Object.values(isTable(pipe.inputs) ? pipe.inputs : {})) {
      if (isTable(slot)) delete slot.file_formats;
    }
  }
  return root;
}

const wanted = process.argv.slice(2);
const methods = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .filter((name) => wanted.length === 0 || wanted.includes(name));

const work = mkdtempSync(join(tmpdir(), "spike-validate-"));
for (const name of methods) {
  const source = readFileSync(join(ROOT, name, "bundle.mthds"), "utf8");
  const stripped = stringify(stripSpikeKeys(parse(source)));
  const target = join(work, `${name}.mthds`);
  writeFileSync(target, stripped);
  const run = spawnSync(BIN, ["validate", "bundle", target], {
    encoding: "utf8",
    env: { ...process.env, PIPELEX_NO_DECK_NOTICE: "1" },
  });
  const output = `${run.stdout}\n${run.stderr}`;
  if (run.status !== 0) {
    console.error(`✗ ${name}: pipelex refused it once the spike keys were removed\n${output}`);
    process.exit(1);
  }
  const warnings = output.split("\n").filter((line) => /warn/i.test(line));
  console.log(`✓ ${name}${warnings.length > 0 ? ` (${warnings.length} warning lines)` : ""}`);
  for (const line of warnings) console.log(`    ${line.trim()}`);
}
