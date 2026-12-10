// Plain words from identifiers: the simple style's fallback when a method
// declares nothing better. Pure, deterministic and tested — never a stand-in
// for an authored description, and never a guess at meaning: an identifier is
// split, cased and spelled, nothing more.

/**
 * Words spelled as acronyms although they hold a vowel. A word with no vowel at
 * all (`cv`, `pdf`, `rfp`, `html`) is spelled as an acronym without being
 * listed, unless it is one of the `VOWELLESS_WORDS`.
 */
const VOWELED_ACRONYMS: ReadonlySet<string> = new Set([
  "ai",
  "api",
  "faq",
  "iban",
  "id",
  "io",
  "ip",
  "json",
  "kpi",
  "ocr",
  "roi",
  "seo",
  "ui",
  "uri",
  "url",
  "uuid",
  "ux",
]);

const VOWELS = /[aeiouy]/;

/**
 * Words with no vowel that are written in lowercase rather than spelled out:
 * abbreviations, units and ordinal suffixes found in identifiers (`weight_kg`
 * is "Weight kg", `nth_item` is "Nth item"). A plural is covered by its
 * singular (`hrs` by `hr`).
 */
const VOWELLESS_WORDS: ReadonlySet<string> = new Set([
  "cfg",
  "cm",
  "cnt",
  "ctx",
  "dr",
  "dst",
  "fn",
  "ft",
  "hmm",
  "hr",
  "kg",
  "km",
  "lb",
  "mg",
  "ml",
  "mm",
  "mr",
  "mrs",
  "ms",
  "msg",
  "nd",
  "nth",
  "pkg",
  "pt",
  "rd",
  "src",
  "st",
  "th",
  "tmp",
  "vs",
]);

/** Vowelless acronyms that end in `s` without being plurals (`css` is not two `cs`). */
const SINGULAR_S_ACRONYMS: ReadonlySet<string> = new Set([
  "cms",
  "css",
  "dns",
  "gps",
  "rss",
  "sms",
]);

/**
 * The plain names of the natives whose code does not read as words once split
 * (`YesNo` is not "Yes no"). Every other native reads well humanized.
 */
const NATIVE_PLAIN_NAMES: Readonly<Record<string, string>> = {
  Html: "HTML",
  JSON: "JSON",
  TextAndImages: "Text and images",
  YesNo: "Yes or no",
  SearchResult: "Search result",
  Composite: "Combined results",
  Dynamic: "Data",
};

/**
 * Natives that say what kind of value something is without saying what it is:
 * a final output of one of these is named by its variable, not its concept.
 */
const GENERIC_NATIVES: ReadonlySet<string> = new Set(["Anything", "Dynamic", "Composite"]);

function isAcronymWord(lower: string): boolean {
  if (lower.length < 2 || !/^[a-z]+$/.test(lower)) return false;
  if (VOWELLESS_WORDS.has(lower)) return false;
  if (lower.endsWith("s") && VOWELLESS_WORDS.has(lower.slice(0, -1))) return false;
  return !VOWELS.test(lower) || VOWELED_ACRONYMS.has(lower);
}

/** Spell one lowercase word: an acronym in capitals (a plural keeps its `s`), anything else as is. */
function spellWord(lower: string, wasAllCaps: boolean): string {
  if (/^\d+$/.test(lower)) return lower;
  if (wasAllCaps && lower.length >= 2) return lower.toUpperCase();
  // A plural acronym keeps its lowercase `s`: `cvs` is "CVs", not "CVS".
  if (lower.endsWith("s") && !SINGULAR_S_ACRONYMS.has(lower) && isAcronymWord(lower.slice(0, -1))) {
    return lower.slice(0, -1).toUpperCase() + "s";
  }
  if (isAcronymWord(lower)) return lower.toUpperCase();
  return lower;
}

/** Stands in for the dot of a number while an identifier is split on its dots. */
const NUMBER_DOT = "\u0000";

/**
 * Split an identifier into its words: on `_`, `-`, `.` and spaces, and at the
 * case boundaries of camel and Pascal case, keeping a run of capitals together
 * (`PDFDocument` is `PDF` and `Document`).
 */
function splitIdentifier(
  identifier: string,
  keepNumbers = false,
): { word: string; wasAllCaps: boolean }[] {
  // A number written with dots (a version, `5.5`) is one word when asked:
  // its dots are set aside before the split and put back after it.
  const guarded = keepNumbers ? identifier.replace(/(\d)\.(?=\d)/g, `$1${NUMBER_DOT}`) : identifier;
  const parts = guarded
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d)/g, "$1 $2")
    .split(/[\s_\-.]+/)
    .filter((p) => p.length > 0)
    .map((p) => p.replaceAll(NUMBER_DOT, "."));
  return parts.map((p) => ({
    word: p.toLowerCase(),
    wasAllCaps: p.length >= 2 && p === p.toUpperCase() && /[A-Z]/.test(p),
  }));
}

/**
 * A word table's own entry for a key, or undefined: a key named like an
 * inherited property (`constructor`, `__proto__`) is not in the table, and
 * plain indexing would return the property instead of falling through.
 */
function ownWords(table: Readonly<Record<string, string>>, key: string): string | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

/** Capitalize the first letter, leaving the rest as written. */
function capitalizeFirst(text: string): string {
  return text.length === 0 ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

/** The last segment of a dotted ref: the code without its domain (`recruitment.CandidateProfile` → `CandidateProfile`). */
export function stripDomain(ref: string): string {
  const dot = ref.lastIndexOf(".");
  return dot === -1 ? ref : ref.slice(dot + 1);
}

/**
 * An identifier as words in sentence case: `job_offer` → "Job offer",
 * `CandidateProfile` → "Candidate profile", `pr_url` → "PR URL",
 * `cvs` → "CVs". A dotted ref is humanized by its last segment.
 */
export function humanizeIdentifier(identifier: string): string {
  const words = splitIdentifier(stripDomain(identifier.trim()));
  if (words.length === 0) return "";
  return capitalizeFirst(words.map((w) => spellWord(w.word, w.wasAllCaps)).join(" "));
}

/**
 * A name as words, all of it: like `humanizeIdentifier`, but a dot separates
 * two words rather than a domain from a code, and a number written with dots
 * stays whole, so `claude-5.5-opus` is "Claude 5.5 opus", not "5 opus". For
 * names that carry no domain, such as a condition's outcomes and a choice's
 * values.
 */
export function humanizeName(name: string): string {
  const words = splitIdentifier(name.trim(), true);
  if (words.length === 0) return "";
  return capitalizeFirst(words.map((w) => spellWord(w.word, w.wasAllCaps)).join(" "));
}

/** A concept's plain name, from its code or ref: a native's own plain name, or the humanized code. */
export function conceptPlainName(conceptRef: string): string {
  const code = stripDomain(conceptRef.trim());
  return ownWords(NATIVE_PLAIN_NAMES, code) ?? humanizeIdentifier(code);
}

/** Whether a concept is a native that names no particular kind of content (`Anything`, `Dynamic`, `Composite`). */
export function isGenericConcept(conceptRef: string): boolean {
  return GENERIC_NATIVES.has(stripDomain(conceptRef.trim()));
}

/**
 * Authored text as a title: whitespace collapsed (descriptions are often
 * written across lines), the first letter capitalized, and a single closing
 * period dropped, since a label in a box reads as a heading. Nothing else is
 * touched: the words are the author's.
 */
export function sentenceCase(text: string): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  const trimmed =
    collapsed.endsWith(".") && !collapsed.endsWith("..") ? collapsed.slice(0, -1) : collapsed;
  return capitalizeFirst(trimmed);
}

/**
 * An identifier as words inside a sentence: `humanizeIdentifier`'s words with
 * their first letter in lower case, unless the first word is an acronym
 * (`filing` → "filing", `cv_file` → "CV file").
 */
export function humanizeInSentence(identifier: string): string {
  return wordsInSentence(humanizeIdentifier(identifier));
}

/**
 * Words in sentence case moved inside a sentence: the first letter in lower
 * case, unless the first word is an acronym ("High risk" → "high risk", "PDF
 * file" stays "PDF file").
 */
export function wordsInSentence(words: string): string {
  const first = words.split(" ")[0] ?? "";
  return first.length >= 2 && first === first.toUpperCase()
    ? words
    : words.charAt(0).toLowerCase() + words.slice(1);
}

/** The outcome keys that read better as other words: a yes-or-no test's. */
const OUTCOME_KEY_WORDS: Readonly<Record<string, string>> = {
  true: "Yes",
  false: "No",
};

/**
 * One key of a condition's outcome map in plain words: `high_priority` →
 * "High priority", a yes-or-no test's `true` and `false` → "Yes" and "No",
 * every word of a dotted key kept (`claude-5.5-opus` → "Claude 5.5 opus",
 * `humanizeName`). A key is always the method's own outcome, so one the method
 * names `default` reads "Default", never the default outcome's "Otherwise".
 */
export function outcomeKeyLabel(key: string): string {
  return ownWords(OUTCOME_KEY_WORDS, key.toLowerCase()) ?? humanizeName(key);
}
