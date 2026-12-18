// ─── What every embed of the standalone page shares ─────────────────────────
// The standalone page reads its data from `<script type="application/json">`
// elements, each found by its id. How an error names one, and how a host writes
// the text of one, are the same for all of them and live here.

/**
 * How an error names an embed element: as a CSS selector, `script#<id>`, which
 * a reader can hand to `document.querySelector` as it stands.
 *
 * Never as markup. These messages are compiled into the standalone bundle,
 * which `graph-standalone.html` carries inline in a `<script>` element, after
 * the form kernel's code, and that code holds a `<!--` no `-->` follows (its
 * reader of extracted pages drops HTML comments). A `<script` opener in any
 * string after it would keep the HTML tokenizer from ending the element, so
 * the build refuses the bundle (`scripts/inlineHazards.mjs`).
 */
export function embedSelector(id: string): string {
  return `script#${id}`;
}

/**
 * A value as the text of an embed element: its JSON, with every `<` written as
 * `\u003c`.
 *
 * The escape is what makes the text safe inside the element. `JSON.parse`
 * reads it back as `<`, while the HTML parser never meets one, so no text of a
 * method or of a run can end the element early, whichever spelling of
 * `</script` it uses, or switch the element into the states a `<!--` opens. A
 * prompt quoting a line of HTML is enough to need it. Neither `JSON.stringify`
 * nor any platform API has an HTML-safe mode, which is why this function
 * exists.
 */
export function embedJsonText(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
