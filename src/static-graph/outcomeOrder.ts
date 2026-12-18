// ─── The order a method writes a condition's outcomes in ────────────────────
// The standard names an outcome group's site by the first of its keys in the
// order the method declares them. A parsed TOML table keeps that order except
// for a key that reads as an array index (`9`, `"10"`): a JavaScript object
// lists those first, in numeric order, whatever order they were written in.
//
// The order is read back through the TOML parser itself rather than by a
// parser of our own: the same text is parsed again with every index-like key
// renamed so it no longer reads as one, and the outcome table's keys are then
// listed as written. Finding the keys takes only the text's tokens: a key
// stands in a table's header or before an `=`, whole or as one part of a
// dotted one, and a string or a comment is stepped over whole.

import { parse as parseToml } from "smol-toml";

import { isPlainObject } from "./types";

const INDEX_LIKE_KEY = /^(?:0|[1-9][0-9]{0,9})$/;

const KEY_PART = String.raw`(?:[A-Za-z0-9_-]+|"(?:[^"\\\n]|\\.)*"|'[^'\n]*')`;
const DOTTED_KEY = String.raw`${KEY_PART}(?:[ \t]*\.[ \t]*${KEY_PART})*`;

/** The text's tokens, the ones that write a key captured as `header` or `entry`. */
const TOKENS = new RegExp(
  [
    String.raw`"""(?:[^\\]|\\[\s\S])*?"""`,
    String.raw`'''[\s\S]*?'''`,
    String.raw`#[^\n]*`,
    String.raw`(?<header>^[ \t]*\[\[?[ \t]*${DOTTED_KEY}[ \t]*\]\]?(?=[ \t]*(?:#|\r?$)))`,
    String.raw`(?<entry>${DOTTED_KEY})(?=[ \t]*=)`,
    String.raw`"(?:[^"\\\n]|\\.)*"`,
    String.raw`'[^'\n]*'`,
    String.raw`[A-Za-z0-9_+.:-]+`,
  ].join("|"),
  "gm",
);
const KEY_PARTS = new RegExp(KEY_PART, "g");

/** What a part of a key spells, its quotes and escapes resolved as TOML does. */
function spelled(part: string): string {
  if (part.startsWith("'")) return part.slice(1, -1);
  if (!part.startsWith('"')) return part;
  if (!part.includes("\\")) return part.slice(1, -1);
  const value = parseToml(`key = ${part}`).key;
  return typeof value === "string" ? value : part;
}

/** The text with `prefix` put before every key part that reads as an array index. */
function withRenamedKeys(content: string, prefix: string): string {
  const renamed = (key: string) =>
    key.replace(KEY_PARTS, (part) => {
      const name = spelled(part);
      return INDEX_LIKE_KEY.test(name) ? `${prefix}${name}` : part;
    });
  return content.replace(TOKENS, (token: string, ...rest: unknown[]) => {
    const groups = rest[rest.length - 1] as { header?: string; entry?: string };
    return groups.header !== undefined || groups.entry !== undefined ? renamed(token) : token;
  });
}

/** One pipe's outcome keys in the order its file writes them, given as JavaScript lists them. */
export type OutcomeOrderReader = (pipeCode: string, keys: readonly string[]) => string[];

/**
 * The reader of one `.mthds` file's outcome orders. It returns the keys
 * unchanged when JavaScript's order is the written one, or when the written one
 * cannot be read back. The file is parsed again at most once, and only when a
 * condition asks for an order JavaScript may have changed.
 */
export function outcomeOrderReader(content: string): OutcomeOrderReader {
  // A prefix made of bare-key characters, found nowhere in the text, so every
  // key carrying it was given it here.
  let prefix = "index_";
  while (content.includes(prefix)) prefix = `_${prefix}`;
  let pipes: Record<string, unknown> | undefined;
  const pipeTables = (): Record<string, unknown> => {
    if (pipes) return pipes;
    pipes = {};
    try {
      const { pipe } = parseToml(withRenamedKeys(content, prefix));
      if (isPlainObject(pipe)) pipes = pipe;
    } catch {
      // Not read back: every table keeps the order it is listed in.
    }
    return pipes;
  };
  return (pipeCode, keys) => {
    if (keys.length < 2 || !keys.some((key) => INDEX_LIKE_KEY.test(key))) return [...keys];
    const pipe = pipeTables()[pipeCode];
    const outcomes = isPlainObject(pipe) ? pipe.outcomes : undefined;
    if (!isPlainObject(outcomes)) return [...keys];
    const written = Object.keys(outcomes).map((key) =>
      key.startsWith(prefix) ? key.slice(prefix.length) : key,
    );
    const known = new Set(keys);
    const isSameTable = written.length === keys.length && written.every((key) => known.has(key));
    return isSameTable ? written : [...keys];
  };
}
