# Shiki module — MTHDS syntax highlighting

`src/shiki/` ships the MTHDS TextMate grammar (`mthds.tmLanguage.json`) plus the two Pipelex themes, consumed by the Pipelex Studio's Monaco editor, the playroom highlight API, and anyone calling `highlightMthds()`.

## The grammar

`mthds.tmLanguage.json` is a copy of the one the MTHDS editor extension generates (`editors/vscode/mthds.tmLanguage.json` in `vscode-pipelex`), so a method reads the same in the editor and on a page. Change a rule there first, then copy the file, keeping the two differences it has here: the offset date-time pattern, `[T ]` where the editor's `[T| ]` also takes a `|`, and the header of a `hints` table, which is never `[pipe.hints]`, a pipe called `hints`.

A concept reference is coloured with its suffixes or not at all, and only the forms the standard allows where it stands: `X?`, `X??` and `X?[]` on an `output`, `X?`, `X!` and `X?[]` on an input slot, in `inputs = { … }`, in a `[pipe.x.inputs]` section and in a slot's own `concept`, and no marker on `refines`. The marker's scope is `punctuation.definition.presence.mthds`. A form the standard refuses, such as `X[]?` or `X??[]`, is coloured as a plain string. In a prompt, `@?name` is coloured as `@name` is.

## Themes

Exactly two themes, both hand-authored here (no stock shiki themes are bundled):

- `pipelex-dark` (`pipelexDarkTheme.ts`) — editor chrome and generic tokens use VS Code Dark+ values; MTHDS-specific scopes use the brand palette (coral pipes, teal concepts, pale-green variables, magenta sigils/Jinja, orange model refs).
- `pipelex-light` (`pipelexLightTheme.ts`) — scope-for-scope mirror of the dark theme. Generic tokens use VS Code Light+ values; brand accents are darkened for contrast on white. A test asserts the two themes cover identical scopes, so adding a scope to one without the other fails CI.

## API (`@pipelex/mthds-ui/shiki`)

- `highlightMthds(code, theme?)` — **async**, resolves to shiki HTML (`Promise<string>`); theme defaults to `pipelex-dark`. The first call also initializes the shared highlighter, so always `await` it.
- `getMthdsTheme(name?)` / `getMthdsThemes()` — raw theme registrations; `getMthdsThemes()` returns both for editors that register every theme up front (e.g. Monaco via `shikiToMonaco`).
- `pipelexDarkTheme` / `pipelexLightTheme` — the raw `ThemeRegistrationRaw` objects themselves, for consumers that build their own highlighter.
- `getMthdsGrammar()`, `getAvailableThemes()`, `MthdsThemeName` (`"pipelex-dark" | "pipelex-light"`).

## Visual testing

Storybook stories live in `src/shiki/__stories__/ShikiThemes.stories.tsx` (`Shiki/Themes`): each theme alone plus a side-by-side comparison over a sample exercising every themed scope. Run `npm run storybook` to eyeball palette changes before publishing.
