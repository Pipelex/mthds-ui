# A designed page: the generative entry

A method's form or its result can be shown as a **designed page**: a layout a model wrote once for the method, rendered over the form kernel's own controls, with the kernel's plain form as the fallback whenever the layout cannot be trusted. The layer that renders it, and the method that designs it, both belong to the form kernel `@pipelex/mthds-form`. This package carries them to a host under these names:

| Import path                                  | What it is                                                                                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `@pipelex/mthds-ui/form/generative`          | The kernel's `./generative` entry, re-exported wholesale: the page, the checks, and the designer's inputs. A client module                     |
| `@pipelex/mthds-ui/form/generative/headless` | The kernel's `./generative/headless` entry, re-exported wholesale: the designer's inputs and the checks, with no React and no client directive |
| `@pipelex/mthds-ui/form/layout-design.mthds` | The designer method, a `.mthds` bundle a producer reads as text and hands to a runner, the kernel's own file                                   |
| `@pipelex/mthds-ui/form/layout-sample.mthds` | The designer's entry for a result page with no run to read, which writes its own sample first, the kernel's own file                           |

The layer's whole contract — the layout's wire format, what each check refuses, the fallback rule, the escape hatches, the brief and the catalog as data — is the kernel's, and it is documented once, in the kernel's [`docs/generative-ui.md`](https://github.com/Pipelex/mthds-form/blob/main/docs/generative-ui.md). This page says what this package adds to it: where a host imports each half from, and what holds about the method file.

## Installing

Nothing beyond this package, as for the rest of the form: the kernel is a dependency of `@pipelex/mthds-ui`, and a host reaches it through this package's entries and never names it ([run-form-panel.md](run-form-panel.md#installing)). That rule matters more here than anywhere. A designed page renders the kernel's controls inside the kernel's React contexts, `FieldStringsProvider` and `FieldPresentationProvider` among them, so a host that imported `@pipelex/mthds-form/generative` directly could end up with a second copy of the kernel, whose page reads none of the providers the host mounted for the plain form.

Both entries are re-exported wholesale (`export *`), so they follow the kernel from release to release: whatever the kernel's `./generative` and `./generative/headless` export at the version this package depends on, these entries export too, the kernel's own functions rather than copies of them. `src/form/__tests__/generativeEntry.test.ts` and `src/form/__tests__/generativeHeadlessEntry.test.ts` pin that, and each runs a layout through the checks to show its entry is wired to code that works.

## Which entry, where

The two entries are one layer split by where its code may run. **`./form/generative/headless` renders nothing**: the designer's catalog and the frames' vocabularies (`designerCatalog`, `frameCatalog`, `FRAMES`), the brief (`inputBrief`, `resultBrief`), the concepts the designer's inputs travel under, the prompt pin (`PROMPT_HASH`, `promptHashSubject`), the provenance a stored layout records (`LayoutProvenance`, `LAYOUT_PRODUCERS`, `isLayoutCurrent`), `seedLine`, the JSONL compiler (`specFromJsonl`, `specToJsonl`), the checks (`validateAgainstCatalog`, `layoutFits`, `layoutProblems`, `layoutCheck`, `layoutCheckProblems`, `REPAIR_ATTEMPTS`), the check on a sample the designer wrote (`writtenSampleOf`), the state paths and `payloadToState`. It has no React and no `"use client"` directive. **`./form/generative` is all of that, plus what renders**: `GenerativePage`, `FrameHostProvider`, `createStateStore`, `useCheckedField`, `RevealPanel` and the rest of the page's React surface. Its first line is `"use client"`.

The directive is why the split exists. In a host running React Server Components, the server's module graph sees every export of a client module as a client reference, the plain functions included, and calling one there throws. So:

| Where the code runs                                                  | Import from                                  |
| -------------------------------------------------------------------- | -------------------------------------------- |
| A server component or a server action: producing, checking, stamping | `@pipelex/mthds-ui/form/generative/headless` |
| A client component: rendering a page                                 | `@pipelex/mthds-ui/form/generative`          |
| A script or a worker with no React Server Components                 | either; the headless entry needs no React    |

Nothing a client imports moved when the headless entry was added: `./form/generative` still carries every function the headless entry does, the same functions, so a client component that checks a layout before rendering it keeps importing everything from one place. The two entries carry the same `PROMPT_HASH`, so a layout stamped on the server compares equal on the client.

## Rendering a stored layout

A host compiles the stored JSONL, runs the checks, and renders the page only when all of them pass, falling back to the plain form otherwise:

```tsx
"use client";

import { useState } from "react";
import {
  GenerativePage,
  isLayoutCurrent,
  layoutFits,
  specFromJsonl,
  validateAgainstCatalog,
} from "@pipelex/mthds-ui/form/generative";

function MethodPage({ stored, fields, store, onRun, plainForm }) {
  const [broken, setBroken] = useState(false);
  // `specFromJsonl` never throws: a line it cannot apply is dropped, and what
  // survives is a partial spec the two checks then refuse.
  const spec = stored ? specFromJsonl(stored.jsonl) : null;
  const renderable =
    !broken &&
    spec !== null &&
    isLayoutCurrent(stored.provenance) &&
    validateAgainstCatalog(spec).ok &&
    layoutFits({ inputs: fields }, spec);

  if (!renderable) return plainForm; // the kernel's plain form, which always works
  return (
    <GenerativePage
      spec={spec}
      store={store}
      scope={{ inputs: fields }}
      onRun={onRun}
      onElementError={() => setBroken(true)}
    />
  );
}
```

**Who wrote a layout decides whether the prompt hash binds it.** Since kernel 0.53.0 a stored layout records its provenance as a `LayoutProvenance`: `{ producer: "designer-method", promptHash }` for a layout the designer method produced, stamped with the `PROMPT_HASH` it ran under, or `{ producer: "agent", agent? }` for one an agent wrote itself against a frame's catalog, which carries no hash because no designer prompt was involved. `isLayoutCurrent(provenance)` is the hash condition alone: true for a designer-method layout whose hash is the installed pin and for an agent's, false for a stale hash, a missing or malformed record and a producer it does not know, and it never throws. A layout it calls current is still held to the two checks before it renders. A host whose stored records predate the provenance builds one from the hash it kept, `{ producer: "designer-method", promptHash: record.promptHash }`, since a missing record reads as stale. `LAYOUT_PRODUCERS` lists the producers a record may name. The kernel's document, under "The prompt hash binds only the designer method's layouts", is the full rule.

`fields` is the descriptor the host already derives for the plain form, through `@pipelex/mthds-ui/form`, and `plainForm` is that form, such as a `RunPanel` from `@pipelex/mthds-ui/form/react`. `store` is the json-render state store the host owns, made with the entry's own `createStateStore`, seeded with `seedInputs(fields)` and read back to start the run. The kernel's document, under "Rendering a page", says what the store and the scope each carry.

**An element that throws is the fallback's last case**, and the page reports it rather than a boundary around it. Since kernel 0.32.0 a layout the checks accept no longer throws in a renderer, since every renderer is held to the catalog's declaration of its props; for anything left, `GenerativePage` takes `onElementError(error, { type, componentStack })`, called once per element that threw, the root included, after the element has been dropped from the page. A host that would rather show the plain form than a page with a hole in it switches to it there. The handler's two types, `ElementErrorHandler` and `ElementErrorInfo`, come from the same entry.

**The page's chrome and the brand are the host's.** Since kernel 0.45.0 the host's own page shell draws the bar, the footer and the brand around a produced page, so the catalog has no `AppBar` and no `Footer`, `GenerativePage` takes no `brand`, and the entries no longer carry `BrandBar`, `BrandProvider`, `useBrand`, `brandManifestSchema` or `BrandManifest`. A host that drew `BrandBar` draws its own chrome in its place, over the plain form and around a designed page alike.

**A host's own control on a produced page is held to the same run gate.** A control a host drew itself that carries checks calls `useCheckedField(path, config)` from this entry in place of json-render's `useFieldValidation`, so that since kernel 0.33.0 its checks hold the run only while it is mounted and combine with those of any other control bound to the same path. The `CheckedField` it returns carries, since kernel 0.34.0, a `focusRef` to attach to the element a refused run should put the focus on, and a host's own component that hides part of a page wraps each hidden panel in `<RevealPanel open={…}>`, so a run its fields refuse takes the person there and shows the message. `useCheckedField`, `CheckedField` and `RevealPanel` render or hold the page's React state, so they are on `./form/generative` and never on the headless entry.

**The checks refuse more since kernel 0.32.0, and a stored layout may fall back because of it.** `validateAgainstCatalog` accepts the `run` action only directly under a `press` or a `submit` (Enter in a field), and refuses it under `change`, `focus` or `blur`, under a `watch`, and anywhere in an `onSuccess` or `onError` chain, because a run is billed and starts only from a deliberate gesture; `layoutCheckProblems` asks for a `run` under some element's `on.press`. It also refuses a `Picture` whose `path` is an expression, and `layoutFits` refuses a repeat over a path that holds no list and the props that take a list bound to something else. A layout stored before that relied on any of these shapes now fails its checks, so the host renders the plain form until the layout is designed again, as it does for any layout it cannot trust.

**They refuse more again since kernels 0.33.0 and 0.34.0.** An object carrying an expression key json-render would not resolve (`{ "$state": 7 }`, a `$cond` without both branches) is held to the prop's schema as the literal it renders as; a fixed-set prop nested inside another, such as a `DataTable` column's `format`, takes a literal alone; a named slot the component does not declare or one named `default` is refused; a `ProportionBar`'s `total` and `of` refuse a `$template`, the repeat's `$index` and a path holding no number, in each branch of a `$cond`, and a part's amount must be a number, a text writing one out or a path reading one; a `root` or child that is not a text key, or a `repeat` with a relative path naming no `$item`, is a malformed layout; and a layout offering nothing of a required structure whose members are all optional is refused, since a person could never complete the page, where offering any one member covers it, as does a member whose default holds something the seed reaches. A stored layout relying on any of these shapes falls back to the plain form until it is designed again; `PROMPT_HASH` has not moved, so nothing else about it goes stale.

**What a produced page draws differently since kernel 0.34.0.** `DataTable`, `Metric`, `ProportionBar` and `DateText` format through one formatter in en-GB, so a compact `Metric` reads "1.3m" rather than "1.3M", an amount in USD reads "US$5", and a day its month does not have shows no day at all. A vertical `Stack` asked to centre lays its children out in one column as wide as the widest of them, centred by an outer `div` it adds, so a host's selector or test that reads the children as direct children of the element finds that column between them. A `Composer`'s action row names the fields the run still needs, worded by `FieldStrings.runWaitsFor(names, more)`, so a host supplying a complete `FieldStrings` rather than a partial override adds that key.

**What a produced page shows since kernel 0.45.0: the method's meaning.** The catalog gains blocks that read a fact the method states rather than one the layout writes: `Amount` writes a number in its unit, `Meter` draws one against its bounds, `ToneBadge` shows a choice in its option's words and tone, `VerdictHeader` heads a result with its verdict, `ExampleChips` fills an input from its examples, `ReferencePicker` offers the value a reference input was given last, and `SettingsFold` folds the settings away. A tone is drawn in the status tokens (`--positive`, `--caution`, `--negative`, `--neutral`), never a colour the layout picked. `ReferencePicker` asks the host for that last value through `FrameHost.lastValue(path)`, on the `FrameHostProvider` the host mounts, answered with the value and the words its button shows, or `undefined` to offer nothing. `DataTable` now names its list literally with `path`, in place of `rows`, and each column by its `path`. The brief carries each path's meaning as facts (its role, its unit, its options' words and tones among them), so `PROMPT_HASH` has moved and every stored layout is designed again, and the checks refuse a layout that writes a toned choice out as plain text, on an input page or a result page, or a number with a unit out without its unit on a result page, names a `rows` table, an `AppBar` or a `Footer`, or puts a setting before the subject.

**What a produced page does differently since kernel 0.35.0.** `GenerativePage`'s root is a query container, and the composer's and the result page's components lay out by the width of that container, with one threshold of 512 pixels, where they used the viewport's. A page in a narrow pane on a wide screen therefore lays out for the pane, and a host places the page in a box sized from outside, since a query container takes its width from its parent. `GenerativePage` also mounts the `app` presentation around the page rather than inheriting the host's, so a delegated field reads with the app's label and chrome and a layout's `Select`, `Radio` and `Segmented` word their options; its new `presentation` prop takes `studio` for a builder's preview. `PROMPT_HASH` has not moved, so none of this stales a stored layout.

## The designer method

The method that produces a layout is the kernel's `layout-design.mthds`: a bundle whose main pipe, `design_layout`, takes the catalog and the brief as data and an optional seed, and whose second pipe, `repair_layout`, takes a refused page with the problems `layoutCheckProblems` found in it and writes the page again. A producer reads it as text and hands it to a runner with the two inputs the headless entry builds, on a server or in a script:

```ts
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  DESIGNER_BRIEF_CONCEPT,
  DESIGNER_CATALOG_CONCEPT,
  designerCatalog,
  inputBrief,
} from "@pipelex/mthds-ui/form/generative/headless";

const methodFile = createRequire(import.meta.url).resolve(
  "@pipelex/mthds-ui/form/layout-design.mthds",
);
const request = {
  mthds_contents: [readFileSync(methodFile, "utf8")],
  pipe_code: "design_layout",
  inputs: {
    catalog: { concept: DESIGNER_CATALOG_CONCEPT, content: designerCatalog() },
    brief: { concept: DESIGNER_BRIEF_CONCEPT, content: inputBrief({ pipeRef }, fields) },
  },
};
```

A layout for one moment of a host's app rather than a whole page takes the frame and the name of the page shell the host draws the app in: `designerCatalog({ frame: "composer" })` and `inputBrief({ pipeRef }, fields, { frame: "composer", shell: "Workspace" })` (`SpecFixture` records the same `shell`), then `layoutCheck(spec, { frame: "composer", descriptor: { inputs: fields } })` on what comes back, whose `problems` the producer sends to `repair_layout` while there are any, at most `REPAIR_ATTEMPTS` times. `layoutCheck` answers `{ problems, checksFailed }`: `checksFailed` is set when no repair of the layout can help, because a check itself threw, or the frame or the descriptor handed over is not one, so a producer stops there instead of paying the repair pass for a defect no layout can fix. A host deciding whether a stored layout renders needs only `layoutCheckProblems`, which answers the problems alone. The kernel's document describes the frames.

A host resolves the file through this package, from its own code, exactly as the kernel's document resolves it through the kernel. It works under every install layout, pnpm's included, where the kernel is linked beside this package and a host's own code cannot resolve `@pipelex/mthds-form` at all. `@pipelex/mthds-ui/form/layout-design.mthds` is a key of this package's `exports`, mapped to the file itself, so `require.resolve` and `import.meta.resolve` both return its path; a bundler that follows such a resolve to decide which files a server deploys must be told to keep a file nothing imports, which is the host's configuration rather than this package's.

### A result page with no run to read

A result page is normally designed from the state of one real run. A producer that has none leaves `state` `undefined` in `resultBrief`, so the brief carries no `sample_state`, and starts the method's written-sample entry, `layout_sample.design_from_written_sample`, which invents one state of the result and then designs from it. That entry is a second file, `@pipelex/mthds-ui/form/layout-sample.mthds`, kept apart so that writing a sample moves no `PROMPT_HASH`. Its stages read the designer's own concepts and pipes, so a producer sends the text of both files and names the entry as the run's pipe:

```ts
const resolveFromHere = createRequire(import.meta.url).resolve;
const request = {
  mthds_contents: [
    readFileSync(resolveFromHere("@pipelex/mthds-ui/form/layout-design.mthds"), "utf8"),
    readFileSync(resolveFromHere("@pipelex/mthds-ui/form/layout-sample.mthds"), "utf8"),
  ],
  pipe_code: "layout_sample.design_from_written_sample",
  inputs: {
    catalog: { concept: DESIGNER_CATALOG_CONCEPT, content: designerCatalog({ frame: "result" }) },
    brief: {
      concept: DESIGNER_BRIEF_CONCEPT,
      content: resultBrief({ pipeRef }, resultField, undefined, { frame: "result" }),
    },
  },
};
```

The sample is invented, so it holds no customer data, and it leaves out files and images, since a made-up link would draw nothing. A producer that stores it beside the layout reads it out of the run's working memory under `written_sample` and checks it with `writtenSampleOf(field, text)` from the headless entry, which answers `{ state, problems }`: the parsed sample, a code fence around it tolerated, and what it gets wrong against the result's descriptor. It never throws, and a sample with problems never blocks a layout. The kernel's document describes the entry in full.

### The files are copies, and what keeps them the kernel's

An export map cannot point into a dependency, so the two files this package exports are copies: the build copies the kernel's `layout-design.mthds` and `layout-sample.mthds` into `dist/form/` from the kernel it resolves, which `package-lock.json` pins. The copy of `layout-design.mthds` has to be the kernel's file exactly, because the two halves of a produced layout come from different places. The method a host sends comes from this package, while the `PROMPT_HASH` the host stamps the layout with, and later compares against, comes from the kernel the host installed. The kernel's pin names its own file, so a copy that differed from it would stamp every layout produced from it with a hash that names another method, and the stale-prompt check would never fire for them. `layout-sample.mthds` is hashed by nothing a layout records, but it reads that file's concepts and pipes by name, so it has to come from the same kernel.

Two things keep the two in step, and the second has had one exception:

- **`make smoke-pack` compares them, byte for byte**, in a consumer that installed the packed tarball: each file resolved through `@pipelex/mthds-ui/form/` from the consumer's root against the kernel's own file resolved from this package. CI runs it on every pull request, the release pull request included, so a release whose copies drifted from the kernel a consumer installs does not ship.
- **The kernel ships a changed method in a minor release, never in a patch.** A changed `layout-design.mthds` moves `PROMPT_HASH` and stales every stored layout the designer method produced at once, a change a host observes in what it stores and compares, and the kernel's release rule keeps such a change out of a patch; an edit to `layout-sample.mthds` stales no stored layout, but it moves what the designer writes for itself, and the same rule ships it in a minor. A caret range below 1.0 does not bridge a minor, so a kernel with a new method reaches a host only through a release of this package that moves the kernel's range, and that release's build copies the new file.
- **The exception was a kernel patch to `layout-sample.mthds`, which this package followed with a patch.** `0.45.1` fixed that file, which still copied the brief's former `style` member instead of `shell`, so a producer running the written-sample entry lost the shell it named. Nothing a layout records hashes that file, so the repair moved no `PROMPT_HASH`; a patch to `layout-design.mthds` would, and stays ruled out. A caret range lets a host install such a patch at once, but the copy this package ships stays the one its last build took, so this package moves its kernel floor and releases to ship the fixed file. `src/form/__tests__/generativeEntry.test.ts` reads the files the build copies and holds the brief the written-sample entry rebuilds to exactly the members the designer's `Brief` declares, each copied from the member of the same name.

## Styling

Nothing to add. A designed page renders the kernel's controls and the kernel's own page components, and both styling lanes already cover them: `@pipelex/mthds-ui/tailwind.css` points a Tailwind 4 host's scan at the kernel's whole `dist`, and `@pipelex/mthds-ui/form-kernel.css` is the kernel's prebuilt sheet, which the kernel compiles from both of its rendering entries. See [run-form-panel.md](run-form-panel.md#styling-and-the-trap-in-it).

## What `make smoke-pack` checks

From a consumer that declared only this package and React:

- `@pipelex/mthds-ui/form/generative`, `@pipelex/mthds-ui/form/generative/headless`, `@pipelex/mthds-ui/form/layout-design.mthds` and `@pipelex/mthds-ui/form/layout-sample.mthds` resolve through the export map, each to a file that ships;
- the client entry's built file starts with `"use client"`, and neither the headless entry's built file nor the kernel's `./generative/headless` file it re-exports carries the directive;
- each entry imports its one kernel entry, bare, and nothing else, which also rules out a bundled copy of the kernel;
- the client entry loads in plain Node and builds the designer's catalog, so the re-export reaches working code from a consumer that never named the kernel;
- the headless entry loads under Node's `react-server` condition, the module graph a React Server Components host gives its server, builds the composer's catalog, answers a malformed layout with problems rather than a throw and checks a written sample through `writtenSampleOf`, and its `PROMPT_HASH` is the client entry's;
- both method files are the kernel's own, byte for byte, in the kernel the consumer installed.
