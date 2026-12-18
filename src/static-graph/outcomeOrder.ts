// ─── The order a method writes a condition's outcomes in ────────────────────
// The standard names an outcome group's site by the first of its keys in the
// order the method declares them. A parsed TOML table keeps that order except
// for a key that reads as an array index (`9`, `"10"`): a JavaScript object
// lists those first, in numeric order, whatever order they were written in.
//
// The order is read back through the TOML parser itself rather than by a
// scanner of our own: the same text is parsed again with every index-like key
// renamed so it no longer reads as one, and the outcome table's keys are then
// listed as written.

import { parse as parseToml } from "smol-toml";

import { isPlainObject } from "./types";

/** An index-like key of a table entry, bare or quoted, with the `=` that follows it. */
const INDEX_LIKE_ENTRY = /(?<![A-Za-z0-9_-])(["']?)(0|[1-9][0-9]{0,9})\1(?=[ \t]*=)/g;
const INDEX_LIKE_KEY = /^(?:0|[1-9][0-9]{0,9})$/;

/**
 * The keys of one pipe's `outcomes` table in the order `content` writes them.
 * `keys` is the table's keys as JavaScript lists them, returned unchanged when
 * that order is the written one, or when the written one cannot be read back.
 */
export function declaredOutcomeOrder(
  content: string,
  pipeCode: string,
  keys: readonly string[],
): string[] {
  if (keys.length < 2 || !keys.some((key) => INDEX_LIKE_KEY.test(key))) return [...keys];
  // A prefix made of bare-key characters, found nowhere in the text, so every
  // key carrying it was given it here. Renaming an entry-like piece of a
  // comment or a string changes nothing that is read below.
  let prefix = "index_";
  while (content.includes(prefix)) prefix = `_${prefix}`;
  let root: unknown;
  try {
    root = parseToml(content.replace(INDEX_LIKE_ENTRY, `$1${prefix}$2$1`));
  } catch {
    return [...keys];
  }
  const pipes = isPlainObject(root) ? root.pipe : undefined;
  const pipe = isPlainObject(pipes) ? pipes[pipeCode] : undefined;
  const outcomes = isPlainObject(pipe) ? pipe.outcomes : undefined;
  if (!isPlainObject(outcomes)) return [...keys];
  const written = Object.keys(outcomes).map((key) =>
    key.startsWith(prefix) ? key.slice(prefix.length) : key,
  );
  const known = new Set(keys);
  const isSameTable = written.length === keys.length && written.every((key) => known.has(key));
  return isSameTable ? written : [...keys];
}
