# Static Graphs

Static graphs render a MTHDS method from authored `.mthds` TOML without running
Pipelex. They are deterministic, best-effort, and intended for method-preview
surfaces such as editors, build tools, hub pages, and Storybook fixtures.

## API

```ts
import { buildStaticGraphSpecFromToml } from "@pipelex/mthds-ui/static-graph";

const { spec, diagnostics } = buildStaticGraphSpecFromToml(tomlText);
```

`spec` is a normal `GraphSpec` and can be passed straight to `GraphViewer`.
`diagnostics` contains non-fatal parse, merge, and walk notes. The static path is
best-effort: malformed or incomplete bundles should still produce whatever graph
can be inferred.

### Multi-file method packages

A method may span several `.mthds` files: a root file carrying the boundary concepts and the entry pipe declared as a signature, plus one file per pipe that fills a forward declaration in. Pass them together — `buildStaticGraphSpecFromToml` accepts an array and merges before it walks:

```ts
const { spec, diagnostics } = buildStaticGraphSpecFromToml([rootToml, ...libraryTomls]);
```

Order only decides which bundle's `main_pipe` and `description` the merged set adopts, so lead with the entry point. It does **not** decide which definition of a pipe wins: a signature is a forward declaration and the concrete pipe of the same code is its definition, so **the concrete always wins**, matching how pipelex reconciles the same collision when it loads a library. The collision is silent when the two halves agree — that is, when the signature's `signature_for` is absent (it is an optional hint) or names the concrete's own type. A signature promising `signature_for = "PipeSequence"` that is filled by a `PipeLLM` still resolves to the `PipeLLM`, because a renderer draws what was built, but reports `signature-type-mismatch`: the merge is the only place that ever sees both halves at once. A clash the merge cannot resolve this way — two concrete pipes, or two signatures — keeps the first declaration and reports `duplicate-pipe`. A signature's `file_formats` on an input slot bind its implementation, as pipelex reconciles them, in whichever order the files come: a slot the implementation leaves unlisted takes the signature's list, before a slot falls back to its concept's, and a slot it lists keeps its own, the narrowing the standard allows.

Passing the root file alone is not a smaller version of this: the entry pipe is a signature there, so the walk renders a single unexpanded leaf card.

### Which file leads

A host holding a method as a list of files puts them in order with `orderMthdsSources`, the rule every host shares rather than each keeping its own copy:

```ts
import { buildStaticGraphSpecFromToml, orderMthdsSources } from "@pipelex/mthds-ui/static-graph";

const ordered = orderMthdsSources(files); // files: { name, content }[]
const { spec, diagnostics } = buildStaticGraphSpecFromToml(ordered.map((file) => file.content));
```

The file declaring a top-level `main_pipe` leads, `bundle.mthds` when several do, and the rest keep the order they were given in, so a host wanting a deterministic merge only has to list its files deterministically. When no file declares `main_pipe`, the order stays as given. `selectPrimaryMthdsSource` returns the leading file alone.

Both take an optional `preferred` file, the one an editor has open. It leads whenever it declares `main_pipe` itself, which is how a directory holding several variants of an entry point graphs the variant being edited, and it also leads when no file declares one. Both find it in the list by its exact `name` and read the listed entry, so a host can pass its own plain `{ name, content }` object for the open file, the result keeps the type of the list's own entries with whatever fields a host adds to them, and the two always agree on which file leads. The whole `name` is compared: `variant.mthds` does not find a listed `method/variant.mthds`, and a `preferred` whose name is not in the list is ignored.

`hasTopLevelMainPipe` is a line scan rather than a TOML parse, so a syntax error further down a half-written file does not demote the file that plainly declares the entry point. Only the last path segment of a file's `name` is compared with `bundle.mthds`, without regard to case.

## Drawing a method in a standalone page

The standalone viewer bundle, `dist/standalone/graph-viewer.js`, is one script a page loads with a plain `<script>` tag, from jsDelivr for instance. It carries the static builder, so a page that embeds a method's `.mthds` files draws the method by itself, the way a Mermaid page carries its diagram's text and loads the renderer: no build step, no Pipelex install, no run. This is the complete page:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Research brief</title>
    <link
      rel="stylesheet"
      href="https://cdn.jsdelivr.net/npm/@pipelex/mthds-ui@X.Y.Z/dist/standalone/graph-viewer.css"
    />
  </head>
  <body>
    <div id="app-container"><div id="root"></div></div>
    <script type="application/json" id="mthds-sources">
      [
        {
          "name": "bundle.mthds",
          "content": "domain = \"market_research\"\nmain_pipe = \"write_research_brief\"\n…"
        }
      ]
    </script>
    <script type="application/json" id="pipelex-config">
      { "direction": "TB", "theme": "system" }
    </script>
    <script src="https://cdn.jsdelivr.net/npm/elkjs@0.11.1/lib/elk.bundled.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/@pipelex/mthds-ui@X.Y.Z/dist/standalone/graph-viewer.js"></script>
  </body>
</html>
```

The embed contract:

- **The element** is `<script type="application/json" id="mthds-sources">`. The JSON type keeps the browser from running it. Its id carries no `pipelex-` prefix, unlike the `pipelex-graphspec` and `pipelex-config` embeds, because what it holds is the standard's own artifact.
- **Its content** is a JSON array with one `{ "name": string, "content": string }` object per `.mthds` file of the method, the same shape as an `mthds_sources[]` entry on the hosted API. `name` is the file name, non-empty and distinct from the others; `content` is the file's text. Any other key is ignored.
- **Every `<` is written as `\u003c`**. JSON reads the escape back as `<`, while the HTML parser never meets one inside the element. Without it, a method whose text contains `</script>` ends the element early and the rest of its text is parsed as HTML, and a `<!--` changes how the element is tokenized; a prompt quoting a line of HTML is enough. Escaping every `<`, rather than matching `</script>`, is what makes it hold: the parser also ends the element on `</script ` and `</script/`, in any case.
- **The files may come in any order.** The bundle applies `orderMthdsSources` itself (see [Which file leads](#which-file-leads)), so an embedder never implements the rule; listing the rest in name order keeps the merge deterministic.
- **`pipelex-config` is optional** and takes the same keys as on a GraphSpec page: `direction`, `foldMode`, `showControllers`, `theme`, `toolbarPosition` and the rest of `GraphConfig`, plus `styleMenu`, which offers the toolbar's style menu as `GraphViewer`'s `styleMenu` prop does (see [graph-styles.md](graph-styles.md#choosing-a-style)): `true` offers every style, a list such as `["simple", "detailed"]` offers those, in that order, and `false`, or leaving it out, offers none. A page that sets `graphStyle` to `"simple"` sets `styleMenu` too when its reader may want the detailed style. A `direction`, `foldMode`, `theme`, `toolbarPosition` or `styleMenu` the viewer does not recognise, a list naming a style it does not know included, shows the error screen rather than a graph drawn some other way.
- **Beside a GraphSpec, the files give it its readings.** A page that embeds a `pipelex-graphspec`, such as a run's graph, draws that graph; when it embeds the method's files too, the bundle reads the method's default readings off them onto the spec (`withDefaultReadings`), so the simple style says what each step is for. The files must be the version of the method the graph was built from. They change nothing else: no graph is built from them, their readings take the place of any the spec carried, and the only notes shown are the errors that kept a file from being read, such as invalid TOML. An element that is empty or holds only whitespace counts as absent.
- **The graph's recorded values need their own embed**, `mthds-pipe-io-artifacts`: see [Showing a run's values](#showing-a-runs-values).
- **The page needs `#root` inside `#app-container`**: the viewer mounts on `#root`, and `graph-viewer.css` sizes `#app-container` to the window. The bundle mounts once, when the document has loaded, and reads every embed before it draws anything, so the first drawing already has the configured direction, controllers and folds; the viewer takes those three only once, when it first draws.

A TypeScript host writes the element's text with `serializeMthdsSourcesEmbed(files)` from `@pipelex/mthds-ui/static-graph`, which checks the list against this contract, keeps only `name` and `content`, and applies the escape; `MTHDS_SOURCES_EMBED_ID` is the element's id. `JSON.stringify` has no HTML-safe mode, so a host in another language writes the escape itself, as `json.dumps(sources).replace("<", "\\u003c")` in Python, or lets Jinja's `tojson` filter do it, which escapes `<` among a few other characters.

The builder's diagnostics reach the viewer through `staticDiagnosticsToValidationIssues`, under the toolbar widget's `unvalidated` state (see `docs/validation-widget.md`): the toolbar shows an information mark with the count, its dropdown lists every note, and a note the builder pinned to a pipe rings that pipe's nodes. The state exists because nothing validated the method. The notes are what reading the source turned up, and a note the builder could not pin to any node, such as a file that is not valid TOML, would otherwise leave an empty canvas and no explanation. A method the builder read without a note shows no widget at all. A malformed embed (JSON that does not parse, anything other than a non-empty array, an entry without a `name` or `content` string, a repeated name) shows the error screen, naming the entry at fault.

### Showing a run's values

A run's GraphSpec records each value the run produced, and a page showing it only says what a value is and how it is laid out when it also embeds the artifacts that describe the data of the graph's pipes. With them, a click on a data node of the detailed style, and on a value in the simple style's panel, shows the recorded value; without them it shows the concept and its structure alone (see [stuff-result-panel.md](stuff-result-panel.md#in-a-standalone-page)). The page embeds them beside its `pipelex-graphspec`:

```html
<script type="application/json" id="mthds-pipe-io-artifacts">
  {
    "pipe_io_contracts": { "invoice_review.read_invoice": { "inputs": {}, "output": {} } },
    "output_form": { "invoice_review.read_invoice": { "field": {} } },
    "input_form": { "invoice_review.read_invoice": { "fields": [] } }
  }
</script>
```

- **The element** is `<script type="application/json" id="mthds-pipe-io-artifacts">`, with no `pipelex-` prefix because the artifacts are the standard's own.
- **Its content** is one JSON object holding the three artifacts under the names a run's results and a validate report give them, each keyed by `pipe_ref` (`domain.pipe_code`) and each entry exactly as the MTHDS protocol serializes it; the entries above are shortened. `pipe_io_contracts` and `output_form` are required. `input_form` may be left out or `null`, and the method's own inputs then show their raw value rather than a laid out one. Any other key is ignored. The contracts are typed as the form kernel types them, so an output may leave out `presence`, as a runtime older than MTHDS 13.0.0 does, and a list declared `X?[]` carries `optional_items: true`. It is what pipelex's `PipeIOArtifacts` serializes to, `pipe_output.pipe_io_artifacts.model_dump(mode="json")`.
- **They come from the run whose graph the page embeds**, since the viewer looks each pipe up by the graph's own `pipe_ref`s. A value whose pipe they do not describe is shown as raw JSON, with a line saying so.
- **Every `<` is written as `\u003c`**, for the reason given above, which holds all the more for text a run was given.
- **An absent element changes nothing**, and so does one that is empty, holds only whitespace or holds JSON `null`, how a run without artifacts is spelled on the wire.
- **A malformed element never costs the page its graph**, unlike a malformed `mthds-sources`: the artifacts describe the values and not the graph, so the graph is drawn as if the element were absent, and the toolbar's validation widget holds a warning naming the element and the place at fault.

A TypeScript host writes the element's text with `serializePipeIoArtifactsEmbed(results)` from `@pipelex/mthds-ui/static-graph`, which takes the three artifacts (`PipeIoArtifacts`) out of a run's results or a validate report, checks them against this contract and applies the escape; `PIPE_IO_ARTIFACTS_EMBED_ID` is the element's id.

### Loading the bundle

Pin an exact version in both URLs, and add `integrity` and `crossorigin="anonymous"` attributes as pipelex's generated graph pages do, so the page keeps drawing the same way and the browser refuses a file that changed. Carrying the builder adds about 40 KB to a viewer bundle of about 800 KB.

## Mode Contract

GraphSpec metadata now has an explicit mode:

```ts
meta: {
  format: "mthds";
  mode?: "dry" | "live" | "static";
}
```

Static behavior is enabled only by `meta.mode === "static"`. A missing mode is a
legacy runtime graph, not a static graph.

`validateGraphSpec` accepts `mode: "static"`, `"dry"`, `"live"`, and legacy
missing `mode`. Unknown modes are rejected.

## Node Ids

A static graph has one node per place a pipe or a binding step stands at in the method, and the node's id is that place's **site path**, as the MTHDS standard writes it ("Site Paths"). The same string therefore names the step in the method's default readings (`readings.sites`), and it names the step in a run's progress once each batch item's number is taken out of the invocation path (`readingSite` of [run-timeline.md](run-timeline.md#reading-the-method)), so a host joins any of them with no translation.

| Place                               | Segment                                                                                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The entry pipe                      | its `domain.code`                                                                                                                                                         |
| A sequence's step                   | `step_<n>`, counted from 1 over the steps the author wrote, binding steps included                                                                                        |
| A parallel's branch                 | `branch_<n>`, counted from 1                                                                                                                                              |
| A condition's outcome               | `outcome_<key>`, the key percent-encoded (`outcome_high%20risk`); a pipe several keys route to is one node, named by the first of them the method declares, and `default` |
| A batch's run, for any of its items | `item`                                                                                                                                                                    |

So `screening.process_cv/step_2/item/step_1` is the first step of what the second step runs for each item. A step or a branch the author wrote after one the builder skipped keeps the number the author's order gives it (`authored_index`). The default outcome's segment is `default` unless a key routes to the same pipe, whose segment it then shares.

One node stands at no site, because no author wrote it as a step: the binding a dotted `batch_over` makes (see [Binding Steps](#binding-steps)). Its id is its batching step's site with `_batch_over` added.

A condition's outcomes are named in the order the method declares them, which a JavaScript object does not keep for a key that reads as an integer. `PipeConditionBlueprint.outcome_order` lists the keys as written when that order differs from `outcome_map`'s own. The order is read from the bundle's text by `outcomeOrderReader` (`mthds/readings`), the reader the default readings name their own sites by, so the two always agree.

A value's digest is the site that writes it and its name, `<site>:<name>`; a method's input is `input:<name>`, and a batch's item is `<batch site>:item:<name>`. Everything above is an identifier for a program: the graph shows none of it.

## Static vs Dry vs Live

| Mode     | Source                                         | Purpose                                | Runtime chrome |
| -------- | ---------------------------------------------- | -------------------------------------- | -------------- |
| `static` | Authored `.mthds` TOML via `src/static-graph/` | Method structure preview               | Hidden         |
| `dry`    | Pipelex dry-run trace                          | Executability and mocked run structure | Status hidden  |
| `live`   | Pipelex live trace                             | Actual run state and data              | Shown          |

Static cards do not show status dots, pulse animation, or status titles.
Static pipe details hide status, duration, metrics, and execution-data dumps.
They keep authored blueprint sections, IO, concept links, descriptions, static
tags, and errors/diagnostics when present.

A dry run mocks every output and runs nothing, so its graph shows no run status
either: no status dot or mark on a card or step, no status, duration or cost in
a panel, and no count of runs done. Its statuses and timings are the mock's, and
a "done" there would say a step ran when it did not. Dry pipe details also hide
generated mock payloads, metrics, and rendered execution-data values; they keep
the authored sections, the resolved model, and a node's problem when it has one.
Dry stuff-node details show concept structure only, not the generated data
created by the fixture run. `specStatusesAreARun(mode)` is the one rule: true for
`live` and for a legacy spec with no mode, false for `static` and `dry`.

A host's `statusMap` is a run's status, so it shows on a dry graph: a host may
draw a method's dry graph as the scaffold and overlay a live run's statuses on
it. An entry marks the node it reaches (`statusOverlaid` on its payload, or
`overlaidStatus` on an expanded controller group, which carries none), and the
card, the step and both panels show that status (`showsRunStatus`). A panel
never shows the spec's duration, cost or run counts beside a status a host
overlaid, on any graph, since they describe the trace's state and not the
host's. `onNavigateToPipe` hands a host the status the node shows
(`shownRunStatus`), so a click on a dry run's step reports none unless a host's `statusMap` gave it a status.

`statusMap` overlays are ignored for static cards. Live-status overlay onto a
static graph needs a separate identity-mapping design because repeated
invocations can share a `pipe_code`.

## Concept Refs

An io ref names a concept and then, optionally, two suffixes in a fixed order — multiplicity before presence — but for `?[]`, which is one suffix and takes no other:

| Ref       | Multiplicity    | Presence                                                                                                            |
| --------- | --------------- | ------------------------------------------------------------------------------------------------------------------- |
| `Text`    | `null` (single) | `plain`                                                                                                             |
| `Text[]`  | `true` (many)   | `plain`                                                                                                             |
| `Text[3]` | `3`             | `plain`                                                                                                             |
| `Text?`   | `null`          | `optional` — the slot may legitimately hold no value                                                                |
| `Text??`  | `null`          | `tolerant` — an output that may hold no value, and holds none when the pipe fails with a failure the method accepts |
| `Text!`   | `null`          | `force` — a use-site assertion that a value is there                                                                |
| `Text[]?` | `true`          | `optional`                                                                                                          |
| `Text?[]` | `true`          | `plain`, with `optional_items: true` — a list whose items may be missing, each keeping its place                    |

`parseConceptRef` mirrors the suffix half of the runtime's `MULTIPLICITY_PATTERN` (`pipelex/core/pipes/variable_multiplicity.py`) exactly, so the two agree on every multiplicity/presence combination and reject the same malformed ones — `Text?[3]` and `Text??[]` are not refs. The identifier half is deliberately looser here, as everywhere in this module: the runtime requires each dotted segment to start with a letter or underscore, while this parser accepts a leading digit (`1Text`) and repeated dots (`a..b.C`). A static renderer gains nothing from rejecting a name the runtime would reject anyway, so it renders what it was given. Both suffixes land on `StuffSpecInfo`, as `multiplicity` and `presence`, matching what pipelex serializes into a dry or live spec's `pipe_registry`; an absent `presence` reads as `plain`, the runtime's own default, and `optional_items` is written only when it is true, as the runtime writes it.

Both suffixes belong to an **io slot**, never to concept inheritance: `refines` names a concept, so a `refines` carrying either is refused with an `invalid-concept-ref` warning rather than silently stripped down to the bare code.

A ref the grammar does not accept is not fatal, but it is lossy in a way worth knowing: an input whose ref will not parse is **dropped from the pipe entirely** with an `invalid-concept-ref` warning, and an output that will not parse falls back to `native.Anything` with a `missing-pipe-output` warning. That is why the fixture sweep tolerates no warnings at all — a suffix the parser has not learned yet looks exactly like a method that never declared the slot, and a slot form it has not learned yet looks the same (see [Input Slot Declarations](#input-slot-declarations)).

### The markers on the graph

The detailed style writes a concept as the method does, markers included: `Text?`, `Text??`, `Text!`, `Text?[]`, on a value's node, on a card's pills and in both detail panels. A list as a whole is never absent, so `Text[]?` reads `Text[]`. The simple style names no concept ref, so it shows none.

No io item carries a marker, in a static spec or in a run's, so `readSlotMarkers` (`src/graph/slotMarkers.ts`) reads them from the `pipe_registry`, the same way for both:

- **A pill** shows what the card's own pipe declares for that input or output.
- **A value** shows what the outermost pipe that gives it declares on its output, since that is what the rest of the method sees: a text written by a step declared `Text`, inside a condition declared `Text??`, is a `Text??` on its node and a `Text` on the step's card. A method input, which no pipe gives, takes the marker of the first pipe reading it, without `!`, which says how that pipe reads the value and nothing of the value.
- **The list a step's `batch_over` gives** is declared by no one, so it follows the standard's rule: it is a `Text?[]` when the batched pipe is declared `Text??`, or when the list it runs over may have gaps and it reads its item through a plain input, so a missing item is skipped.
- **A bound value** (`{ from = "note", result = "memo" }`) keeps the markers of what it renames; one bound to a field, by a dotted path, has none.

A declaration that disagrees with the graph on whether the value is a list is not read, as on a step asked for several items with `nb_output`; the next pipe giving or reading the value is asked instead, so a condition declared `Anything` shows the `Text?[]` its outcome declares. A list that may have gaps promises no count, so it reads `Text?[]` even where a step asks for three items. A spec with no registry shows the list markers alone.

## Input Slot Declarations

A value in a pipe's `inputs` table has two forms, and the standard (`docs/spec/mthds-format.md`, "Input slot declarations") states them equivalent:

```toml
[pipe.write_card.inputs]
title = "BookTitle"
notes = { concept = "Text?", hints = { intent = "prose" } }
```

`concept` is required and carries exactly the same grammar as the string form — ref, then its markers — so `{ concept = "Text?" }` resolves optional just as `"Text?"` does. `parseInputSlot` unwraps the table and hands `concept` to `parseConceptRef`, which means the resulting `StuffSpecInfo` is identical whichever form authored the slot, apart from the `hints` the table may carry. That identity is the point: a hinted input is an ordinary edge in the graph, and only a renderer drawing meaning reads its hints.

The expanded form is **inputs only**. `output` is always a string, so `output = { concept = "Text" }` does not parse and falls back to `native.Anything` with the usual `missing-pipe-output` warning.

`concept` being required means a slot can fail two ways, and the `invalid-concept-ref` warning words itself for the one that happened: a slot table with no `concept` key at all is told the key is required, while a `concept` that was written and will not parse is told its ref is uninterpretable. The distinction matters because a hints-only slot — `notes = { hints = { intent = "prose" } }` — is the natural slip when reaching for the expanded form, and blaming a ref the author never wrote reads as a grammar problem when the fix is to add the key.

An input name is a plain name (`^[a-z][a-z0-9_]*$` in the schema), and a field of an input is reached by a [binding step](#binding-steps), never by a dotted input name. The runtime refuses any other name with `invalid_input_name`, so the builder skips it with an `invalid-input-name` warning rather than draw an input nothing in scope holds. A quoted dotted name (`"doc.title" = "Text"`) is told to declare `doc` and read the field through it, or to have the calling sequence bind the field with `{ from = "doc.title", result = "title" }`. Unquoted, TOML nests the same name into a table, `doc = { title = "Text" }`, which the slot form would read as a slot with an unknown key and no `concept`; a table with no `concept` whose every key leads to a concept ref can only be that, because a concept code is PascalCase, so it gets the same warning, naming the dotted name it was written as, and nothing else.

A name a step stores a value under is held to the same grammar, because a pipe reads the stored value through an input: a `PipeSequence` step's or a `PipeParallel` branch's `result` and `batch_as`, and a `PipeBatch`'s `input_item_name`. The schema carries the plain-name pattern on each of those fields, and the runtime refuses any other name there with `invalid_input_name`, one taking the reserved `_bound_` prefix among them. The builder reports such a name with an `invalid-input-name` warning at the field (`pipe.<code>.steps[<i>].result`, `pipe.<code>.branches[<i>].batch_as`, `pipe.<code>.input_item_name`) and draws the step as written, since unlike an input the name belongs to a step that still runs a pipe the graph has to show. A parallel branch skipped for batching over a dotted path reports only that, as the runtime refuses it before reading its names. A binding step's `result` is a stored name too, refused as a malformed binding step instead (see [Binding Steps](#binding-steps)). Two names a batch reads get the same warning at their field and are drawn the same way: a `PipeBatch`'s `input_list_name`, which names one of the batch's own inputs and so is a plain input name, a dotted one being told to declare the list under a plain name that the calling sequence binds the field to, or to batch over the field in a step instead; and a `batch_over` with no dot that takes the `_bound_` prefix, which the runtime keeps for the list a dotted `batch_over` binds. A dotted `batch_over` is a path, so one with an underscore-led segment stays a malformed binding step.

`hints` is read and carried on the slot's `StuffSpecInfo.hints`, as described under [Meaning facts](#meaning-facts) below.

The keys MTHDS 9.2.0 adds to the slot table are read past the same way: the slot's own `description`, its `choices`, and the contract facts a value-valued slot may state (`minimum`, `maximum`, `exclusive_minimum`, `exclusive_maximum`, `min_length`, `max_length`, `pattern`, `format`, `unit`, `examples`; `aggregate` is a field's alone, so the runtime refuses it on a slot and the builder still reports it as an unknown key). Each says how the slot is filled in, which is the input-form descriptor's to carry, and none changes the edge the slot draws, so the builder knows them, reports nothing for them and checks neither their shape nor whether the slot's concept admits them.

### Meaning facts

A GraphSpec carries the meaning a method states about its values, for a renderer to draw (the simple style draws them, `docs/graph-styles.md`, "The meaning the simple style draws"). They live in two places, and every key is absent when the method states nothing: never `null`, `{}` or `[]`.

| Where                                                | Key            | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An input slot (`StuffSpecInfo`)                      | `hints`        | The slot's own hints table, a map of word to word with its keys sorted (`{ role: "subject", intent: "photo" }`).                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| A `concept_registry` entry (`ConceptInfo`)           | `hints`        | The concept's own hints as written, keys sorted, never inherited from the concepts it refines.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| A `concept_registry` entry                           | `unit`         | The concept's unit, resolved through `refines`: its own, else the nearest one its refinement chain declares.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A `concept_registry` entry                           | `file_formats` | The formats a file of the concept may be in, resolved through `refines`: its own list, else the nearest one its refinement chain declares, the nearer list winning whole, never merged.                                                                                                                                                                                                                                                                                                                                                                                      |
| A `concept_registry` entry                           | `fields`       | Its structure's fields in declaration order, each carrying what it states: its `hints`, its `unit` and its `choices` (`{ value, label?, description?, tone? }`). A concept refining a structured concept reports its base's fields. A field takes the unit of the concept it holds only when its `type` is `"concept"`, so a list of number concepts takes none. A field whose `choices` is empty, or holds no well-formed option, carries no `choices`. A field's `file_formats` is its own list, else, for a `"concept"` field, the resolved list of the concept it holds. |
| An input slot or a pipe's `output` (`StuffSpecInfo`) | `file_formats` | The site's effective formats: a slot's own list, else, for a pipe implementing a signature, the signature's list for that slot, else its concept's resolved list; an output's is its concept's. A token written twice is kept once, at its first place.                                                                                                                                                                                                                                                                                                                      |
| A `pipe_registry` entry                              | `hints`        | The pipe's own hints table (`stage`, `task`, `focus`, `stakes`), keys sorted, an unknown key kept as written.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| A `pipe_registry` entry and its nodes                | `action`       | The pipe's imperative title ("Read the NDA"), carried as written, like its `activity`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Concepts embedded in a pipe's inputs and output carry none of these: a renderer looks a concept up in `concept_registry` by its reference. The static builder fills them from the bundle's TOML (`readConceptFacts` and `resolveMeaningFacts` in `src/static-graph/meaningFacts.ts`; the resolution writes on the merge's own copies of the concepts, so merging one parsed bundle with two different bases gives each merge its own inherited facts) and pipelex fills them from its blueprints, so the two agree, which the parity sweep checks on every fixture with a generated spec: its `meaning` signature compares each registry concept's hints, unit, file formats and fields, each pipe's action and hints, each slot's and output's hints and file formats, each node's action, and any fact found on an embedded concept. `validateGraphSpec` refuses a spec whose meaning facts have the wrong shape, with one exception: a hints table's value that is not a string under a key the standard does not define (a value hint's `role`, `intent` and `part`, a pipe's `stage`, `task`, `focus` and `stakes`) is dropped rather than refused, since no style reads it, and a table left with no word is dropped whole, so `hints` is absent as when the method states none, while a non-string under one of the standard's keys, which the runtime cannot write, still refuses the spec.

A field's bounds stay in the concept's `json_schema`, beside these facts, so a concept refining a structured concept carries its base's `json_schema` too, under its own `title` (its structure class name) and `description`, as pipelex emits it: an inherited rating keeps its scale, and a condition routing on an inherited verdict field keeps its question. The static builder copies the schema of the nearest base along `refines` that declares a structure, on the merge's own copies, for a concept that declares none; a concept refining a native, or a base the method does not declare, has none.

The builder carries a word of the pipe's hints, and a `file_formats` token, whether or not the standard's vocabulary has it, as pipelex does; the renderer decides what a word it does not know draws.

### Default readings

Where a method's intent hints are silent, the MTHDS standard reads it by fixed rules ("Default Readings"): each step's stage, task, focus and stakes, each method input's role, each value's standing and the subject's thread. The `mthds` package implements them once, reading the method's `.mthds` texts (`defaultReadings` of `mthds/readings`), and a GraphSpec carries what it returns as `readings` (`GraphSpec.readings`, the package's `MethodReadings`), which the simple style and the run timeline present ([graph-styles.md](graph-styles.md#where-the-readings-come-from)).

`buildStaticGraphSpecFromToml` attaches them, from the texts it builds from and the main pipe its root runs, and so does the standalone page's loader, for the graph it builds from the page's `mthds-sources` as for a `pipelex-graphspec` embedded beside them (see [Drawing a method in a standalone page](#drawing-a-method-in-a-standalone-page)). `buildStaticGraphSpec`, which takes an already merged method, has no texts and attaches none. A run's graph spec, as pipelex writes it, carries none either: a host that draws one with the simple style, or hands it to the run timeline, attaches them itself, from the texts of the version that ran:

```ts
import { withDefaultReadings } from "@pipelex/mthds-ui/graph";

const drawn = withDefaultReadings(runGraphSpec, methodTexts);
```

`withDefaultReadings(spec, texts, mainPipe?)` reads from the pipe the spec's root runs, else the main pipe its `pipeline_ref` names, unless `mainPipe` names another; a spec that names neither reads from no entry (`mainPipe: null`), never from the `main_pipe` the texts declare. A method too large for the standard's bounds (`READINGS_MAX_SITES`, `READINGS_MAX_DEPTH`) is read up to them, with a `readings-truncated` diagnostic in `readings.diagnostics`, and the sites past them give no reading. The readings are joined to the spec's nodes by site (`readingsJoin`): a static node by its id, which is its site (see [Node Ids](#node-ids)), a run's node by the invocation path it records (`path`), and a run's binding step, which records none, by the binding site of its sequence that writes its result, so the texts must be the method the spec was built from. A site stands for a node only where it runs the node's pipe type and pipe, so readings of other texts give a node no reading rather than another step's. A step or a branch the builder kept after skipping an invalid one records the position its author wrote it at (`authored_index`), which its site path is numbered by, as the standard numbers it. A value is found at the address its maker's sites write when the graph names it otherwise, a parallel's `combined_output` or a condition's output named after its default branch. A spec without readings is drawn all the same, with no reading presented. `validateGraphSpec` drops a `null` `readings` and refuses one missing a field the join reads: each site's four readings with their `source`, its `pipe`, `writes` and `onThread`; each pipe's `sites`; each value's `name`, `makers`, `standing` and `onThread`; each input's `name` and `role`. A spec it refuses is drawn as the viewer's error state.

The `mthds/readings` entry runs in a browser: it imports no Node built-in, only `smol-toml`, which this package already depends on, and the rest of `mthds`'s protocol vocabulary; it weighs about 50 KB minified, 18 KB compressed.

### Unknown slot keys

The slot table is closed: the spec says an unknown key MUST be rejected, and pipelex implements that as `extra="forbid"` on `InputSlotBlueprint`. This module renders rather than adjudicates, so it does neither of the two extremes. It reports the key with an `unknown-input-slot-key` warning naming it, and still resolves the slot from its `concept` — dropping the edge would lose more than the unknown key was worth, and staying silent would draw a clean graph for a bundle the runtime refuses.

That is also the line between a key and a malformed `hints` table — and the line is not "what the runtime refuses", because the runtime refuses both (`hints` is typed `dict[str, str] | None`, so `hints = "prose"` is as invalid as an unknown key). The line is what could change the graph. An unknown key may be where a future version of the standard puts something that changes the slot, so it is named. A malformed `hints` cannot be: it is dropped without a warning, since at worst it costs a drawing a mark, and reporting it belongs to a validating implementation, not to the renderer.

## Native Concepts

`src/static-graph/conceptRefs.ts` carries a hand-kept catalog of the MTHDS native concepts: each code with its description, the native it refines where the runtime records one (`Markdown` refines `Text`), and its pinned fields. It is the one place this module knows a native, so a ref that resolves as a native is one the [binding walk](#binding-steps) can walk, and the two cannot drift apart. Its authority is the standard's pinned set — `docs/spec/native-concepts.md` in the sibling `mthds/` repo — which pipelex mirrors in `pipelex/core/concepts/native/concept_native.py` (`NativeConceptCode`) and `native/pinned_blueprints.py` (the descriptions and fields), together with `Markdown`, which pipelex defines ahead of the standard. Copy the code list, the wording and the fields from there, in `NativeConceptCode`'s order; if the mirror and the spec page ever disagree on a native the standard pins, the spec page wins.

The catalog is what makes a native ref resolve as native: it decides whether a bare `YesNo` resolves into the `native` domain (description, `YesNoContent` structure class) or falls through to the authoring domain, and whether `refines = "YesNo"` qualifies to `native.YesNo`. A code the catalog does not know does not throw — it degrades into a stub with the wrong domain, an empty description, and a synthetic `<domain>__<Code>` structure class name.

Nothing this repo diffs enumerates the codes (the bundled `data/schema/mthds_schema.json` does not list them), so a native added upstream does not announce itself. Two tests cover this from opposite directions:

- `src/static-graph/__tests__/nativeConcepts.test.ts` pins the expected code list and its canonical order, which makes any edit to the catalog a deliberate two-place change. Both lists live here, so it cannot see an upstream change on its own — it holds the ordering, and the codes the corpus does not reach.
- `src/static-graph/__tests__/nativeConceptsCorpus.test.ts` compares the catalog against an oracle this repo did not author. Every `data/pipelines/*/dry_run_graph_spec.json` is pipelex output, so each `concept_registry` entry with `domain_code === "native"` carries pipelex's own code, description, and structure class name. **A native code pipelex emits into the corpus that our catalog lacks fails this test**, as does a reworded description or a renamed structure class. The set of codes the corpus reaches is written out explicitly, so deleting a fixture fails the test rather than silently emptying it.

Read that scope precisely. A dry spec's `concept_registry` holds the concepts that spec **references**, not every native pipelex knows — `pipeline_01` contributes only `Text`. So the oracle catches a change to a native some bundle actually uses, on the next `make fixtures`. A brand-new native that no bundle references is still invisible, and stays a job for tooling outside this repo. Adding a bundle that uses a native is what brings it in scope — which is what `pipeline_32`/`33`/`34` do.

Coverage is every catalog code except **`Dynamic`**, which has no authorable output position and therefore cannot appear in a corpus bundle, **`Markdown`**, **`Choice`** and **`Rating`**, which no pipeline fixture uses yet, and **`Audio`**, **`Transcript`** and **`TranscriptSegment`**, which no pipeline fixture uses either. `Dynamic` remains covered only by the pinned-list test. `Markdown`, `Choice` and `Rating` were checked against a dry run of the vendored corpus entries that use them, which carry no committed spec. The three audio natives were copied from the runtime's own pinned descriptions and structure classes, before any released runtime could dry-run them, so nothing here compares them with pipelex output until a pipeline fixture uses them.

That test fails in a confusing place — regenerating pipeline fixtures breaks a native-concepts unit test — so it carries a failure guide at the top of the file pointing at the catalog. Fix `conceptRefs.ts`, not the test.

Catching the drift _before_ it reaches a consumer — and for natives no bundle references — still needs tooling outside this repo.

The catalog's pinned fields are what the binding walk reads, not a schema: `ConceptInfo.json_schema` is optional and `nativeConceptInfo` has never populated it for any native, so a native's concept panel reads "Schema not available" where a pipelex-produced dry or live spec shows a field table.

## Authored Annotations

Static condition children show an outcome badge from `node.tags.outcome`. This
keeps the route label attached to the child card and survives layout changes and
folded controller cards.

Static batch graphs show a multiplicity badge on the representative branch in
expanded mode, and on the folded batch card when the controller is folded:

- `xN` for exact declared list multiplicity such as `Text[3]`
- `xmany` for unbounded list multiplicity such as `Text[]`
- `x?` when the list multiplicity cannot be inferred

A list-valued stuff carries its marker wherever the graph names its concept. The static builder writes `multiplicity` on every io item of a plural stuff — `true` for `Document[]`, the count for `Document[5]` — and leaves the key off a single-valued one, `Document[1]` included, because the standard reads a count of one as single. The renderer appends the marker to the concept on the stuff node, on the pipe card's pills and on the pipe detail panel's pills, and a stuff's own detail panel heads with `Document[]` and states that it is a list before the concept's description, which describes one item. A batch's item stuff is single and its aggregate is a list, as the runtime has them. Opening a concept from a pipe's pill shows the bare concept, since that view is about the type rather than a stuff. `validateGraphSpec` refuses a present `multiplicity` that is not a boolean, a positive integer or `null`, since a malformed one would otherwise display as single without a word. A graph produced by a run carries the same field from its producer: pipelex reads it off each stuff's value, writing `true` on every io item of a list — an empty or one-item list included — and `null` on a single value, and never an item count, so a run graph shows `Document[]` where the static graph of the same method may show `Document[5]`. The renderer takes the field as its producer wrote it and infers nothing from declarations or payloads, so a spec recorded by a producer that writes no `multiplicity` reads every stuff as single. The parity harness (`src/static-graph/__tests__/parityHarness.ts`) holds the two producers to each other: for every fixture pipeline, the stuffs the static builder marks as lists are exactly the ones the dry run marks, compared as list or single since only the static side can carry a declared count.

Producer-less `parallel_combine` targets are classified as combined stuff rather
than external inputs. This applies to both dry and static graphs.

## Activities and Outcome Words

A pipe's `activity`, the present-tense phrase a method writes for the person waiting on a run (`activity = "Reading the NDA"`), is carried onto its registry blueprint and its node, as a run's graph spec carries it, and the styles title the step by it ([graph-styles.md](graph-styles.md)). A pipe without one has no `activity` key, and the validator drops one a run serialized as `null`. Its `action`, the imperative title a method writes for the step (`action = "Read the NDA"`), is carried the same way, and neither is ever derived from the other: a method view titles a step by its action, else its activity, and a running view by its activity, else its action. The default style's detail panel shows the same words beside the description: the action under "What it does" and the activity under "During a run", each when the pipe states it.

A `PipeCondition`'s expression is held as written, in `expression`, whichever field the bundle writes it in, and `expression_field` names that field, `expression` or `expression_template`, as a run's registry does. A run's registry holds an `expression` wrapped in `{{ … }}`, the template the run renders, so a reader of `expression` that needs to know whether text outside braces is a path or literal text reads `expression_field`.

A `PipeCondition`'s outcome may be written as a table rather than a pipe code, `high = { pipe = "detailed_check", label = "Detailed check", description = "A lawyer-grade review of every clause", tone = "caution" }`, and so may its `default_outcome`. The builder reads the `pipe` into `outcome_map` or `default_outcome` as before, and the words into `outcome_words`, keyed like `outcome_map`, and `default_outcome_words`, each `{ label, description, tone }`, the shape a run's registry carries. An outcome written as a bare pipe code has no words. The builder does not check the words the standard constrains (labels unique per condition, a tone from its vocabulary); a tone outside it is read as no tone.

## Condition Outputs

A `PipeCondition`'s output is one stuff that every outcome produces. Every outcome writes the condition's one slot, and only one of them runs, so a step after the condition reads that slot without knowing which outcome filled it. The static builder therefore mints the condition's output once, at `<condition node id>:<slot name>`, and renames each outcome's output onto it after walking the outcomes. When an outcome is itself a controller, the rename reaches the operator that wrote the stuff, and stuffs inside the outcome keep their own digests. The graph shows one card for the slot, with an edge from every outcome and an edge to every step reading it.

The shared stuff is typed by the outcomes when they all write the same concept and multiplicity, since that is the most precise true answer. When they differ, it is typed by the condition's declared output, since the slot then holds either and only the declaration covers both. Each outcome's own io item keeps the concept that outcome declares, so its card still shows what it produces. It is named like the default route's output when there is one, otherwise like the first producing outcome's. An expression alias (`add_alias_from_expression_to`) is a separate stuff typed `Dynamic`, at `<condition node id>:alias:<alias name>`, so an alias named like the slot never merges with the condition's output.

The renderer supports this with `DataflowAnalysis.stuffProducers`, which lists every operator writing each stuff. A stuff with several producers starts in the deepest controller holding all of them, which for a condition's output is the condition itself, and is then promoted like any other stuff until a step reading it is inside. Folding the condition makes its card the stuff's one producer.

A dry run does not emit this shape yet. pipelex runs every outcome into the same slot and keeps a separate digest per outcome, reporting the last outcome in sorted pipe-code order as the condition's output, so only that outcome is wired to a step reading the slot and the others dead-end at the graph's edge. The parity harness renames the dry outcomes onto the condition's output before comparing (its rule 6), which is the shape pipelex is to emit itself. A live run is unaffected: only the chosen outcome runs, and its output is the condition's.

## Binding Steps

A sequence step written `{ from = "invoice.total", result = "total_amount" }` runs no pipe: it stores the value at a path under a new name, for the steps after it to read. The static builder draws it as a run graph does, as a node of its own:

| Field            | Value                                                                       |
| ---------------- | --------------------------------------------------------------------------- |
| `kind`           | `"binding"`                                                                 |
| `pipe_type`      | `"BindingStep"` (`BINDING_STEP_TYPE`), the step's own class, never a pipe's |
| `pipe_code`      | the `from` path                                                             |
| `description`    | `Binds '<from>' to '<result>'`                                              |
| `domain_code`    | the sequence's domain                                                       |
| `execution_data` | `{ from, result }`                                                          |
| `io.inputs`      | the root's stuff, under the root's name                                     |
| `io.outputs`     | the bound stuff, under the `result` name, at `<node id>:<result>`           |

A `contains` edge joins it to its sequence, and the registry holds no entry for it, since no pipe declares it. The bound stuff is written into scope under its `result` name, so a later step reading that name is wired to the binding, and a binding that ends its sequence is the sequence's output, as the runtime stores it as the main stuff. A root nothing in scope holds draws a dangling input, as any unbound name does. Working memory is matched by exact name: an input is satisfied by a stuff of the same name, and by nothing else.

**What a binding binds is derived, never declared.** `src/static-graph/bindingWalk.ts` walks the path through the structures the method's concepts declare, as the runtime does, one segment at a time:

| The segment names a field declared as                              | The walk continues into, or the result is     |
| ------------------------------------------------------------------ | --------------------------------------------- |
| `concept`, `concept_ref = X`                                       | `X`, whose structure the next segment walks   |
| `list`, `item_type = "concept"`, `item_concept_ref = X`            | `X`, crossing a list                          |
| `text`, or no `type` (a field of `choices`), or a shorthand string | `native.Text`, a leaf                         |
| `number` or `integer`                                              | `native.Number`, a leaf                       |
| `boolean`                                                          | `native.YesNo`, a leaf                        |
| `date` or `datetime`                                               | `native.Date`, a leaf                         |
| `time`                                                             | `native.Time`, a leaf                         |
| `dict`                                                             | `native.JSON`, a leaf                         |
| `list` with a scalar `item_type`                                   | that scalar's native, a leaf, crossing a list |

Crossing any list, or starting from a plural root, makes the result a list (`true`); a bare name keeps its root's concept and multiplicity. A refinement inherits the structure it refines. Natives are walked through their pinned fields, read off the [native concept catalog](#native-concepts): a single-field native (`Text`, `Number`, `Time`, `JSON`, `Markdown`) is a leaf a path may end on but never enter, and `Dynamic`, `Anything` and `Composite` have no structure. A concept declared with a description alone, one whose `structure` names a Python class, and one of a dependency have nothing a bundle shows, so a path cannot walk into them. A path the walk cannot follow binds `native.Anything` and reports a `binding-path-unresolved` warning naming the segment that failed and, where there is one, the fields available there.

**A dotted `batch_over` is a binding followed by the batch.** A pipe step batching over `catalog.pages` is held as the runtime holds it: a binding of the path under the private name `_bound_catalog_pages` (the path's dots as underscores, with `_2`, `_3`… appended when a name the sequence's inputs and steps write or read already holds that spelling), then the same step batching over that name, drawn as the usual `<pipe>_batch` controller. The two are the one step the author wrote, so they take one number, as the standard numbers it: `…/step_1` is the batch, and the binding, which stands at no site of its own, is `…/step_1_batch_over`. Hovering either highlights both ([graph-styles.md](graph-styles.md#hovering-a-step-in-the-graph-and-in-the-runs-timeline)).

What the runtime refuses is reported with an `invalid-binding-step` warning: a step carrying both `from` and `pipe`, one with no `result`, a `result` that is not a plain name (`^[a-z][a-z0-9_]*$`, which also keeps the reserved `_bound_` prefix out of an author's reach), a `from` that is not a path of identifiers separated by dots, and, since only a sequence binds, a binding step or a dotted `batch_over` as a parallel branch. Each is skipped, as none names a value a later step could read. A pipe step's key carried beside `from` (`batch_as`, `nb_output`…) is reported and the binding still drawn.

**In a run graph** the same node arrives from pipelex. `validateGraphSpec` accepts the `binding` kind with `BindingStep` as its class, and refuses any other class on it, and `BindingStep` on a pipe-call node. The dataflow graph draws it as a pipe card between the root it reads and the value it binds, with a `Binding` badge and a dashed accent, and its detail panel says what it binds (`From`, `Result`) in every mode. It is drawn even when it carries no data flow: pipelex closes a binding whose root was absent with no input, and one that bound no single value with no output, skipped or failed, and such a card still sits in its sequence's group with its status and error. `NodePipeType` (`PipeType | "BindingStep"`) is the type of everything that names a card's class.

A binding's `pipe_code` is a path, which a pipe's code may spell (`from = "summary"` beside a pipe coded `summary`), so nothing keyed by pipe code ever reaches a binding: `pipeRefOf` returns nothing for it, so the value it binds is described through the pipe reading it, a validation issue keyed by `pipeRef` decorates only pipe nodes, a `statusMap` entry never sets a binding card's status, and clicking one calls no `onNavigateToPipe`. A card's detail panel finds its node by node id, which is also what tells two bindings of one path apart.

The corpus sweep asks more of the entries covering `feature.binding_step` than zero diagnostics: every sequence the walk reaches must draw one binding node per binding step it holds. It also reads the `invalid` entries authored to trigger a refusal this builder can see, `binding_step_invalid`, `binding_path_unresolved` or `invalid_input_name` (see [Input Slot Declarations](#input-slot-declarations)), and expects each to report the matching diagnostic and nothing else. The stories in `StaticBindingSteps.stories.tsx` draw two of those entries, and a screenshot test keeps their picture (see [Visual regression](#visual-regression)).

## PipeJudge and PipeDocGen

Both operators parse into registry blueprints shaped as pipelex serializes them, and draw as operator cards badged `Judge` and `DocGen`. A judge's question is read into `judgment_question`, whose `kind` is decided by what the pipe declares: `options` make a choice, `levels` a rating, and neither a yes/no question with its `criteria`. `prompt` is read in place of `question`, as the runtime reads it. A document generation step keeps its `format`, `model`, `template`, `template_file`, `template_input`, `template_role` and `filename`.

A document step's card shows its format beside its badge, as a chip in capitals (`PDF`, `XLSX`, `DOCX`, `PPTX`), in every mode. The format is read from the step's blueprint in `pipe_registry`, the one place all three modes carry it, never from the node: `buildPipeCardPayload` takes the blueprint `resolveNodeBlueprint` finds for the node and sets `docGenFormat` on the card's payload. A graph without a registry, or a bundle that omits the format, draws the card without a chip rather than guessing one. Its detail panel shows the format, the engine (the one the run resolved, else the one the step names, else the deck's default), what it prints from (the auto-layout of its inputs, an HTML template or a template file, the last whether the method holds the file or the run supplies it as the input `template_input` names), its template, the input a supplied workbook arrives in and how its Tables fill (`table_fill`), and its file name with, in a run, the name the document was stored under. A step naming a `template_role`, such as `letterhead`, prints on the office template the host running the method binds to that role, when it fits, and otherwise on its own template file or auto-layout: its panel shows the role as `Template Role` and, until a run says what it printed from, its source as the template bound to its role, else its own. A run's execution data records the outcome under `template_role`, and the panel says it in plain words as `Printed On`: the template bound to the role, or the fallback and why (no template bound, the bound one does not fit, could not be read or was not checked), with what the run found in the bound template as `Template Finding`. It never shows the bound file's hash. It never shows the stored document's `url`, which a run's execution data carries: the document is the step's output and is shown as one, and an inlined one would be a wall of base64.

`resolveNodeBlueprint` is the one lookup the card and the detail panel share. A node carrying its domain resolves by its qualified ref and nothing else, since two domains may declare the same code; one without resolves in the pipeline's domain, then by the one registry key ending in its code, and by none when two do. A judge's card does not show its verdict yet.

`StaticDocGen.stories.tsx` draws the corpus entry `operator_doc_gen_door_notice` through the static builder. Its run-produced twin is `pipeline_35` (`DOOR_NOTICE`), where a `PipeLLM` writes a shop's hours up as a notice and a `PipeDocGen` prints it as a pdf from the auto-layout: its dry and live specs carry what pipelex actually serializes for the step, the registry entry, the execution data, and in the dry run the printed document inlined as a `data:` URL, and its stories check the card's chip and the panel's rows against them.

## PipeTranscribe and PipeSpeechGen

The two audio operators parse into registry blueprints shaped as pipelex serializes them, and draw in every mode: a viewer that did not know them would refuse the whole graph, so a method holding either one is drawn rather than turned away. A transcription step keeps its `model` as `transcription_choice`, its `language` (absent when the model detects it), its `vocabulary` and its `speakers`, false when the method does not ask for speakers to be told apart. A speech step keeps its `text`, the template it speaks, its `model` as `speech_gen_choice`, and its `voice`, `speed` and `output_format`. A `model` written as a table is kept whole, as a judge's and a document step's are.

**Each step has a look of its own.** `audioStepFacts` (`src/graph/audioSteps.ts`) reads what matters about either one from its blueprint, once for every view: a speech step's voice, its own `voice` else the `voice` an inline model setting names, and where it comes from (`voiceFrom`): `null` from the `deck` when neither names one and the step's model is a preset or the deck's default, whose setting may pair the model with a voice the viewer cannot read, `null` from the `model` when its model (an alias, a waterfall, a handle or an inline setting) carries none and the model's default voice speaks, and in a live run the voice the run recorded under `job_params`, which wins, or the `model` when the run recorded its settings without a voice and the step names none, a voice the method names being kept; a transcription step's `speakers` and its `language`, `null` when the model detects it. `buildPipeCardPayload` puts those facts on the card's payload as `audio`, and the simple style's detail model on the step's detail.

- **The detailed style** draws each on a card of its own, `PipeTranscribeCard` and `PipeSpeechGenCard` (`src/graph/react/nodes/pipe/PipeAudioCards.tsx`), registered in place of the base card: its badge, still `Transcribe` or `SpeechGen`, carries a waveform or a speaker before its word, and a row of chips under its outputs names its settings as the method states them, `voice: Emma`, `speakers`, `language: fr`, on one row, each chip's words ending in an ellipsis when the card is too narrow for them. A step stating none gets no row. The chips come from `audioStepChips`, which the layout also reads to make room for the row, so the card and its box agree. The detail panel has a section for each: a transcription step's model, speakers, language and vocabulary, and from a run the language its transcript came back in and its number of segments; a speech step's model, the text it speaks (the template, and from a run the text as rendered), its voice, speed and output format, the voice and the speed falling back to those an inline model setting names and a voice left to a preset or the deck's default reading "set by the model setting", where a run's own settings, recorded under `job_params`, win over the method's. Both merge their execution data into the section, so no raw dump repeats it.
- **The simple style** gives each a category of its own, as an image step has: a transcription step reads "Transcription" under a waveform, a speech step "Speech" under a speaker, in the quiet ink of a document step, as the Studio's canvas draws them. Its detail panel names, under "How it works", a speech step's voice (the one a live run spoke with when it records one, "Set by the model setting" when the method leaves it to a preset or the deck's default, "The model's default voice" when it names none and its model carries none or a live run recorded speaking with none) and a transcription step's speakers, told apart or "Not requested", and its language, in words and code ("French (fr)") when it states one; a speech step's text is folded under "What is spoken".

A run view shows both as steps, never as plumbing, and an output of `native.Audio`, or of a concept refining it, is file-valued as an image or a document is (MTHDS, "Naming Produced Files"). `StaticAudioSteps.stories.tsx` draws a method that transcribes and one that speaks, in both styles and both themes, and checks each step's look and its panel.

The natives they read and write, `Audio`, `Transcript` and `TranscriptSegment`, are in the [native concept catalog](#native-concepts) with their pinned fields, so a binding step can walk a transcript's `segments` or a recording's `duration_seconds`. The corpus entries `operator_transcribe_harbour_call`, `operator_speech_gen_ferry_notice` and `native_transcript_segment_key_quote` are swept with the rest, and `src/static-graph/__tests__/audioPipes.test.ts` builds a static graph and a live graph holding both steps.

## Fixture Catalog

Storybook and tests expose `STATIC_*` specs and `STATIC_RUN_CATALOG` from
`src/graph/react/viewer/__stories__/staticGraphSpec.ts`. The catalog is built
from checked-in raw `.mthds` fixture bundles through the TypeScript static
builder. It does not require the Pipelex CLI, Python, a provider API key, or
network access.

Representative static-vs-live stories live in:

- `StaticGraphDev.stories.tsx`
- `StaticVsLive.stories.tsx`
- `StaticGraphInvalid.stories.tsx`

`StaticBindingSteps.stories.tsx` builds two entries of the vendored corpus (below) through the same builder, importing their `bundle.mthds` as raw text: `feature_binding_step_catalog_review`, the composite binding a catalog's title, the page view of every page, its cheapest price and its optional note around a batch, a judge and a compose, and `feature_binding_step_batch_over_catalog_pages`, a dotted `batch_over`.

### Visual regression

`*.screenshot.tsx` files render a story in Playwright Chromium, with the project annotations of `.storybook/preview.ts` so with Storybook's stylesheets, and compare it with a reference image committed beside the test under `__screenshots__/`. `StaticBindingSteps.screenshot.tsx` keeps the picture of both binding stories.

```bash
make test-screenshots    # compare with the references
make update-screenshots  # rewrite them after an intended change, then review the new images
```

They run from their own config, `vitest.screenshots.config.mts`, and so outside `make test` and CI. A reference is one platform's font rendering, named for it (`catalog-review-chromium-darwin.png`), and a machine of another platform has no reference to compare with: the first run there writes one and fails, asking for a review. The comparison is strict, since a dashed accent turned solid differs in too few pixels for any tolerance to see. On a mismatch, the actual and diff images land in `.vitest-attachments/`, which git ignores.

Three bundles exist specifically to give the native concepts fixture coverage, so that the sweeps which auto-discover `data/pipelines/pipeline_*` (parse, build, parity, and the corpus oracle above) actually see them:

| Directory     | Catalog entry          | What it covers                                                                                                                              |
| ------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `pipeline_32` | `MEETING_TRIAGE`       | `Date[]`, `Time`, and a bare `YesNo` as stuff nodes, plus a local concept refining a native — the four resolution paths, in one graph.      |
| `pipeline_33` | `AVAILABILITY_ROUTING` | The natives through the controllers: `batch_over` a native `Date[]`, and a `PipeCondition` on a native's structure field (`urgent.yes_no`). |
| `pipeline_34` | `ALL_NATIVE_CONCEPTS`  | One `PipeLLM` per remaining native output — `Number`, `Html`, `TextAndImages`, `JSON` — to lift the corpus oracle's coverage.               |

`pipeline_32` and `pipeline_33` carry real LIVE fixtures. They briefly could not: a `PipeLLM` outputting `Date`, `Date[]`, or `Time` failed validation because structured output delivers a date as a JSON string, so both shipped a placeholder LIVE spec (the DRY spec re-tagged). Fixed upstream in [pipelex#1089](https://github.com/Pipelex/pipelex/pull/1089) and regenerated; `make fixtures-live ONLY=pipeline_32` remains the end-to-end check that the temporal natives survive a live run.

A set of bundles carries the meaning a flowchart draws: the methods the simple style's meaning marks were designed on, each written to state input roles, value intents, record parts, units, choice and outcome tones, actions and activities, the step words of its pipes' hints, file formats and document formats, and each stressing a different pattern:

| Directory     | Catalog entry           | What it stresses                                                                                           |
| ------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `pipeline_36` | `CLAIM_TRIAGE`          | Photos and a scan in, a three-way decision in tones, a different file out of each branch.                  |
| `pipeline_37` | `CANDIDATE_SHORTLIST`   | A batch over every CV as the method's heart, with a rating and a verdict per candidate, a spreadsheet out. |
| `pipeline_38` | `NDA_REDLINE`           | A three-step core among reference reading, template and binding steps.                                     |
| `pipeline_39` | `QUARTERLY_REVIEW_DECK` | A workbook in, three analyses side by side, a four-tone verdict, a deck and a spreadsheet out.             |
| `pipeline_40` | `BUG_REPORT_TRIAGE`     | The richest intent icons, and a decision whose deep branch nests a parallel inside a sequence.             |

Four of them print a Word, Excel or PowerPoint file, which a stock pipelex cannot lay out, so the generator runs them through `PIPELEX_DOCGEN_BIN`, a pipelex CLI whose environment has the document generation plugin installed, with `PIPELEX_DOCGEN_PYTHON` (defaulting to the interpreter beside it) for the contracts dump. It decides per bundle, from the formats its `PipeDocGen` steps print, and refuses up front, naming the bundles, when such a bundle is selected and the variable is unset. The other bundles keep going through `PIPELEX_BIN`. The generator passes `--local` to every run, so a pipelex whose run configuration defaults to a hosted runner still runs the fixture on the machine.

## The vendored MTHDS Test Corpus

`data/mthds-corpus/` is a byte-identical copy of the MTHDS Test Corpus — the one canonical, tagged set of `.mthds` methods every repo in the workspace draws its language-level fixtures from. It is owned by `pipelex` (`pipelex/test_extras/mthds_corpus/`), where the corpus gates run, and it arrives here through the workspace's `mthds-corpus-sync` skill. **Nothing under `data/mthds-corpus/` is edited in this repo.** An entry that needs fixing is fixed in `pipelex`, where a change is checked against the vocabulary, the exhaustivity gate and the entry-validation gate; then the copy is re-synced. Editing it here would fork the corpus, which is the one failure mode the whole arrangement exists to prevent.

Why a copy at all, when the corpus ships inside the `pipelex` wheel: a TypeScript repo cannot read a Python wheel. Consumers that _can_ import `pipelex` use the wheel and keep no copy, so they are in lockstep by construction; the vendored channel exists for the cross-language repos.

**What it feeds, and what it deliberately does not.** The corpus carries methods and their manifests — no generated graph specs. So it feeds exactly the two sweeps that need nothing but the method text, and those two run over both piles through the shared discovery in `src/static-graph/__tests__/fixtureBundles.ts`:

- `parseFixtureBundles` — every file of every entry parses with no error diagnostics, fragments included.
- `buildFixtureGraphs` — the static builder turns each entry, merged, into a `validateGraphSpec`-clean spec, deterministically and with no diagnostics at all.

That is the valuable half. Running this repo's builder — a second, independent implementation of MTHDS — over the canonical corpus is precisely the cross-language conformance the corpus was built to provide.

`parity` and `nativeConceptsCorpus` keep reading `data/pipelines/` only, because both need a `dry_run_graph_spec.json` produced by actually running pipelex, and the corpus has none. **`data/pipelines/` is therefore not superseded and is not going away**; the two piles answer different questions, which is why `fixtureBundles.ts` keeps them apart rather than merging them into one list.

A fixture is a set of files, not a file. A multi-file entry keeps its library files beside the entry point — forward-declared signatures and the pipes that fill them — and those are fragments that only mean something merged, so both sweeps take every `.mthds` file in the entry directory. `parseFixtureBundles` reads them one at a time, because each file must parse on its own; `buildFixtureGraphs` passes the whole set in, with `bundle.mthds` (when there is one) leading so the merge is deterministic. Sweeping the entry point alone would build the corpus's multi-file entry into a one-node signature stub and report it as a pass.

The corpus brings operators and steps this builder has to keep up with: the binding entries are why it draws [binding steps](#binding-steps), a judge or document generation entry is why it parses [PipeJudge and PipeDocGen](#pipejudge-and-pipedocgen), and the audio entries are why it parses [PipeTranscribe and PipeSpeechGen](#pipetranscribe-and-pipespeechgen).

That is also why `buildFixtureGraphs` tolerates no diagnostic whatsoever, warnings included. Every entry is a canonical, runnable method, and almost every diagnostic means the builder could not read what the method wrote — so on this material a warning and an error are the same news: either the builder has a gap or a fixture regressed. `unknown-input-slot-key` is the one exception and the one to watch, because it reports a slot the builder read perfectly: when the standard adds a slot-table key and pipelex ships a `valid` entry using it, this sweep goes red on a bundle nothing is wrong with, and the cure is to teach `INPUT_SLOT_KEYS` the new key. A `duplicate-pipe` warning would mean the merge stopped reading a signature and its concrete definition as one pipe; an `invalid-concept-ref` warning would mean a declared input silently vanished. Both pass every other assertion in the sweep, which is why severity is not the bar here.

**Only the entries the corpus marks `valid` are swept.** Each entry's `entry.toml` carries a `validity` of `valid` or `invalid`, and an invalid entry is surgically authored to trigger exactly one declared error — so under a zero-diagnostic rule it would report the corpus doing its job as a builder gap. This repo's declared slice takes the whole corpus rather than a filtered one (see the consumer registry in the `mthds-corpus-sync` skill), so the filter lives here, in `fixtureBundles.ts`. That red would be the mirror image of the vacuous green: a failure that means nothing, and that trains the next reader to loosen the gate. The one sweep that reads invalid entries is the refusal sweep described under [binding steps](#binding-steps), and it selects them by their `expected_error`, so it asks each only for the diagnostic it was authored to trigger.

**`validity` is the right axis here, and `fails_at` is not — measured against `pipelex` v0.51.0.** That release gave each non-excluded `error.*` vocabulary tag a `fails_at` of `schema` or `runtime`, naming the earliest layer of checking that rejects a bundle carrying the fault, and the contract's consumer rule is that a _structural_ sweep expects a diagnostic exactly on the `schema` ones. This builder is not a structural sweep. It resolves pipe references, so it sits between a schema check and the `pipelex` runtime, and it sees faults on both sides of that line: running it over every invalid entry, the two `schema` entries (`invalid_missing_pipe_type`, `invalid_unknown_pipe_type`) report diagnostics as the rule predicts — but so do two `runtime` ones, `invalid_pipe_code_syntax` and `invalid_unresolved_pipe_dependency`, each on an unresolvable `main_pipe` or step. Branching on `fails_at` here would therefore go red on those two. `validity` stays the filter, and the fact that four entries produce diagnostics is what makes it load-bearing rather than decorative.

A directory holding no `.mthds` file at all throws, rather than dropping silently from the sweep — and so does an entry whose manifest is missing, unreadable, or carries a validity the contract does not define, because an entry the helper cannot classify is an entry it would otherwise drop unnoticed.

## Limitations

- Static graphs are not execution proof. Validation and dry runs still own
  executability.
- Runtime data, rendered prompts, timings, metrics, and live statuses are absent.
- Batch graphs render one representative branch, not sampled fan-out.
- The builder renders methods as authored; it does not mirror runtime
  elaboration rewrites such as possible preliminary-text expansion.
- Dependency refs without bundled source render as opaque `PipeSignature` leaves.
