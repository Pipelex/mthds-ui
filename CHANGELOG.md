# Changelog

## [v0.89.0] - 2026-12-31

### Changed

- **`@pipelex/mthds-form` ^0.63.0 (Breaking)**: the form kernel's range moves from `^0.62.0`. An integer past `Number.MAX_SAFE_INTEGER` typed in a box of JSON reaches `onRun` as a `bigint`, on which `JSON.stringify` throws: write the payload with `stringifyJsonExactly`, which `./form` re-exports with `parseJsonExactly`. `storeInputDataFromRunValues` returns the value of such a box where it returned its text. `FieldStrings` gains `problemNotJson`, `problemJsonType` and `jsonSentAsText`, in English and French, and `ValueProblem` the codes `not_json` and `json_type`: a host with a whole language pack of its own adds them, and one that overrides single keys changes nothing. A host that also names the kernel itself moves it to `0.63`, or it ends up with a second copy. See [docs/run-form-panel.md](docs/run-form-panel.md).

### Fixed

- **A method that takes JSON runs from the form**: a filled `native.JSON` input, a `dict` and an input of any type were refused with "must be object". Text that is not JSON, or is JSON of another type, now holds Run and is named among the inputs "to correct".
- **An item of a list with no item type reaches the run as what it is**: an object, a number or a yes-or-no was sent as its text.
- **A structure held only by a wrong value is "to correct"** in the line beside Run, where it was "still needed" though nothing in it was empty.
- **A refused input that has a title is "to correct"** in that line, where it was "still needed".

## [v0.88.0] - 2026-12-28

### Added

- **A missing result in the graph's panels**: a list with gaps shows each missing item at its position, in words and with its reason, and counts them, where it showed the raw document the runtime wrote. An output that is missing whole says so in one sentence. The view as data shows each gap as one line, and copied and saved data keep the full document. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#what-is-missing).
- **`readAbsenceReason`**: `GraphViewer` and `StuffResultPanel` take the host's answer to what its reader may read of a reason, so a host can leave out one that names the method's inner parts. Pass it on the graph, as the panel reads no provider set around it once the graph takes any result setting of its own.
- **`itemPipeRef` on `StuffLocation` and `StuffResultPanel`**, the pipe a batch ran on each item, which a host mounting the panel itself passes on, and `qualifyPipeRef`, exported from `./graph`.
- **`failureTrailFrom`** in `./timeline`: the way down a run's invocations to the one a failed run failed at.

### Changed

- **`@pipelex/mthds-form` ^0.62.0 (Breaking)**: the form kernel's range moves from `^0.61.0`. `FieldStrings`, re-exported by `./form`, gains `absenceLabel`, `absenceExpected`, `absenceNoReason`, `outputMissing`, `outputNothing`, `absenceInData`, `missingCount`, `resultsCount` and `positionColumn`, in English and French: a host with a whole language pack of its own adds them, and one that overrides single keys changes nothing. A host that also names the kernel itself moves it to `0.62`, or it ends up with a second copy.
- **A decision's `fail` outcome reads "This step fails"** in the simple style's panel, where it read "The method stops with a failure", since a run may go on without the step.

### Fixed

- **The list a repeated step gives, and a list the method takes, are laid out**: the data panel showed them as raw JSON under a notice that no descriptor describes them.
- **A failed run names the step that ended it**: the simple and guided timelines named the deepest failure of the run, which could be one the method tolerates (`??`) and went on from. Among several failed branches of a parallel the first is still named, since a snapshot does not say which was tolerated. See [docs/timeline-styles.md](docs/timeline-styles.md#the-simple-style).

## [v0.87.0] - 2026-12-28

### Added

- **`X??` and `X?[]` in a method's graph (Breaking)**: the static builder reads an output that tolerates its failure and a list whose items may be missing, where it used to drop the input and to type the output `native.Anything`. `PresenceMarker` gains `"tolerant"` and `StuffSpecInfo` gains `optional_items`, so a host that switches over every `PresenceMarker` adds the new case.
- **`readSlotMarkers` and `slotSuffix`**: they read what a method writes after a concept from a graph's pipe registry, and `buildPipeCardPayload` and `ConceptDetailPanel` take the result as an optional `markers`.
- **`X??`, `X?[]` and `@?name` in highlighted methods**: `highlightMthds` and `getMthdsGrammar` colour an output that tolerates its failure, a list whose items may be missing and an optional value named in a prompt, where they used to read them as plain text.

### Changed

- **`isFailingPipeNode` takes the graph (Breaking)**: its second argument is the spec the node comes from, whose steps tell a controller that failed because of one of them from the pipe at fault. `buildPipeCardPayload` takes the same spec as an optional last argument.
- **The MTHDS grammar follows the editor's**: a marker is coloured only where the standard allows it, so `X[]?`, `X!` on an output and prose such as `title = "Ready?"` now read as plain strings; an input slot is coloured as a concept whatever its name, and the values of a `hints` table are plain strings. In a `model` value, `preset:`, `alias:`, `waterfall:` and `handle:` are coloured as `$`, `@` and `~` are, and `#` no longer is. See [docs/shiki.md](docs/shiki.md#the-grammar).
- **Markers on the detailed graph**: a value's node, a card's pills and the detail panels show a concept as the method writes it, `Text?`, `Text??`, `Text!` and `Text?[]` included, on a run's graph as on a static one. See [docs/static-graph.md](docs/static-graph.md#the-markers-on-the-graph).
- **Input names on a static graph**: a pipe's input is named as the pipe declares it, as in a run's graph, instead of by the name its value had where it was made.

### Fixed

- **A failed step that read and gave no value**: the graph now draws it, so a run that went on without it still shows the failure.
- **The tooltip of a failing pipe**: it says that the failure began in this pipe, and no longer that the run failed, which is untrue of a run that went on.
- **The ring of the failing pipe**: only the pipe at fault wears it, and only its panel reads "(this pipe)". Every failed controller above it did too, on a graph recorded by pipelex.

## [v0.86.0] - 2026-12-28

### Changed

- **`@pipelex/mthds-form` ^0.61.0 and `mthds` ^0.52.0 (Breaking)**: the form kernel's range moves from `^0.60.1` to `^0.61.0` and the `mthds` client's from `^0.48.1` to `^0.52.0`, the range the new kernel asks for, so a host carries a single copy of each. A caret below 1.0 does not bridge a minor, so a host that also names the kernel or `mthds` itself moves it to `0.61` or `0.52` with this release, or it ends up with a second copy. What a host now sees: the contracts and descriptors of a method that declares a list whose items may be absent, `X?[]`, which carry `optional_items: true` (MTHDS 14.0.0), compile and are read; `RunPanel` fills such an input like `X[]` and never sends a gap. An output contract may state `presence` (MTHDS 13.0.0) or leave it out, as one written by an older runtime does. The default readings read an output declared `X??` as they read `X?`, and a slot declared `X?[]` as they read `X[]`, so a reading of what a step does no longer goes missing over the marker. The graph does not draw these markers or a list's gaps yet, and a graph built from the method's files still notes that it cannot read a slot declared so.
- **`PipeIoArtifacts` takes the form kernel's contracts**: `serializePipeIoArtifactsEmbed` (`./static-graph`) types `pipe_io_contracts` with the kernel's `PipeIOContracts`, as `GraphViewer` does, so the contracts of a run older than MTHDS 13.0.0 still compile. See [docs/static-graph.md](docs/static-graph.md#showing-a-runs-values).

## [v0.85.1] - 2026-12-23

### Changed

- **`@pipelex/mthds-form` ^0.60.1**: the form kernel's range moves from `^0.60.0` to `^0.60.1`, a patch the caret already admits, raised so every install resolves it. A result's view toggles are now square icons with no word: `{}` shows a picture's or the pages' JSON and an icon comes back from it, and `</>` shows a formatted text's source, drawn pressed in with `aria-pressed` true while the source shows, its accessible name still "Show source". The full name of what a press shows is the toggle's tooltip, and the accessible name of `{}` and its way back, so a host's tests that find a toggle by role and name keep finding it. A result a generative layout's `MthdsResult` binds keeps its own toggle, an empty list of pages or formatted texts offers none, an empty page reads as one dash, an HTML text opening on its own heading draws no label over it, and a picture's button keeps a 44px hit area on a phone while its picture loads. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md).

## [v0.85.0] - 2026-12-23

### Changed

- **`@pipelex/mthds-form` ^0.60.0 (Breaking)**: the form kernel's range moves from `^0.59.0` to `^0.60.0`. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves it to `0.60` with this release, or it ends up with a second copy. What a host rendering the kernel's results, in the graph's data panel or its own result view, now sees: a picture result is sized to its column with its format and size under it and a "Show JSON" toggle; a text holding HTML is drawn formatted from an allow-list, its source one toggle away; a page of an extracted document shows its picture beside its text and images; an empty list reads a dash and "0 items"; a structure's label column is sized to its labels; and a list of records inside a structure is a table that scrolls sideways. In the `app` presentation, a recording given as a link shows as the link's line with no player and is no longer measured before the run. A host that builds a whole `FieldStrings` without spreading one of the kernel's packs adds `showJson`, `showPicture`, `showSource`, `showFormatted`, `showPages`, `textNumber(position)`, `htmlFigure(caption)`, `pageView`, `textAndImages`, `pageImages` and `imageNotShown`.

## [v0.84.0] - 2026-12-23

### Changed

- **`@pipelex/mthds-form` ^0.59.0 (Breaking)**: the form kernel's range moves from `^0.58.0` to `^0.59.0`. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves it to `0.59` with this release, or it ends up with a second copy. What a host rendering the kernel's fields in the `app` presentation now sees: a list of files beside small inputs takes half the row; a description saying "A document" under a document input is shown; the optional inputs' toggle is 14px with the canvas's spacing; a held PDF says how many pages it has before its size, "24 pages · 1.3 MB", where the host gives `pdfWorker`; a held recording says the size its value carries; "or paste a link" stands 8px under the formats; and an app drop zone outlines its edge only while its file input has the keyboard's focus. The `studio` presentation, which `RunPanel` uses by default, is unchanged. A host that builds a whole `FieldStrings` without spreading one of the kernel's packs adds `pageCount(count)`.

## [v0.83.0] - 2026-12-23

### Changed

- **`@pipelex/mthds-form` ^0.58.0 (Breaking)**: the form kernel's range moves from `^0.57.0` to `^0.58.0`. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves it to `0.58` with this release, or it ends up with a second copy. What a host rendering `RunPanel`, or the kernel's fields in the `app` presentation, now sees: a `native.Date` input is one date picker; a list of images, documents or recordings is one file input with no Form / Paste JSON switch; an empty drop zone reads "Drop … or browse", with "or paste a link" inside it where the host takes links; a file given as a link is written on Add, only as an `https://` or `pipelex-storage://` address, and shows as the file's line with its host; every number is a stepper, a yes or no a switch, and a choice code that opens with a count reads in words. In every presentation, the English default of `chooseFromSource` is now "Pick from your team's files" where it was "Choose from your team's files", so a host whose test finds the team's files by that name updates it. The `studio` presentation, which `RunPanel` uses by default, keeps its controls. A host that builds a whole `FieldStrings` without spreading one of the kernel's packs adds `dropZoneLine`, `orPasteALink`, `givenLinkPlaceholder`, `linkRefused`, `cancelLink`, `pasteALink`, `linkFetchedAtRun` and `linkReadFromStorage`, and the kernel's optional `--file-pdf`, `--file-word` and `--file-excel` tokens colour a given file's badge, each falling back to its own value.

## [v0.82.0] - 2026-12-22

### Changed

- **`@pipelex/mthds-form` ^0.57.0 and `mthds` ^0.48.1 (Breaking)**: the form kernel's range moves from `^0.56.0` to `^0.57.0` and the `mthds` client's from `^0.48.0` to `^0.48.1`, the range the new kernel asks for, so a host carries a single copy of `mthds` where it carried two. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves it to `0.57` with this release, or it ends up with a second copy.
- **The MTHDS Test Corpus copy follows pipelex v0.143.0**: `data/mthds-corpus` gains the valid entries `controller_condition_contract_pages`, `controller_condition_delivery_stops` and `controller_sequence_single_recipe`, in which a condition or a sequence declaring a list ends on a single item, which becomes a list of one. The static sweeps build a graph from each of them.

### Fixed

- **A blank row of a plural text input no longer fails the run**: leaving a row of a `Text[]` list empty in `RunPanel` sent `{}`, which the runtime refuses, and the same held for a list of `Markdown`, `Html` or `JSON` and of any concept refining one. With the new kernel, a wholly blank row of a variable list is dropped from the payload `onRun` receives, at any depth, and from the kernel's `MethodForm` `inputs`, so a method receives only the rows a person filled. A half-filled row is kept and still refused, a list that states a count (`Concept[N]`) keeps its rows so a blank one still holds Run, and a schema error the gate reports for a list indexes the rows that remain. See [docs/run-form-panel.md](docs/run-form-panel.md).

## [v0.81.0] - 2026-12-18

### Added

- **`mthds-pipe-io-artifacts` on a standalone page**: a page that embeds a run's `pipe_io_contracts`, `output_form` and `input_form` beside its `pipelex-graphspec` shows the recorded value when a reader opens a data node, in both styles, where it showed the concept and its structure alone. A host writes the element with `serializePipeIoArtifactsEmbed` and `PIPE_IO_ARTIFACTS_EMBED_ID` (`./static-graph`); a page without it is drawn as before. See [docs/static-graph.md](docs/static-graph.md#showing-a-runs-values).

### Fixed

- **The standalone page draws values in its own theme**: `dist/standalone/graph-viewer.css` carries the form kernel's tokens and the page sets its `dark` class, so a value is readable in the dark theme, and the controls around it keep their padding.
- **The detailed style's cards have room for all they say**: laid out left to right, a card whose description wraps to one more line than expected, a static graph's card with an outcome or a batch chip, and a card with more inputs than it lists were too low, and cut the description. A card is now as tall as what it lists, where it stopped at 320px.
- **The run timeline's style buttons are 44px on every touch screen**: on a tablet, or a phone held sideways, they had the mouse's 30 by 28px.
- **No Data tab for a value the graph does not hold**: the detailed style's panel shows the structure alone for a graph recorded without its values, or a static one, where it opened a tab saying "Not provided" of every field.

## [v0.80.0] - 2026-12-18

### Added

- **The `guided` timeline style draws the method's readings on each line**: the flowchart's task icon and AI sparkle, a flag on a high-stakes step, the badge of the file a step produces and "PDF ready" once it is, the outcomes a decision may still take in their tones, and a last line naming the method's result. Its headline names what the run is about ("Reviewing your NDA" in place of "Working on it", or the entry pipe's own `activity`) and the high-stakes step under way or failed at, which the live region announces too. The arc says how long each stage took, over a bar of their shares. With no readings, what is added is the entry pipe's activity and the outcomes ahead, which the pipe registry gives, and the method's result when a graph spec names it. See [docs/timeline-styles.md](docs/timeline-styles.md#the-guided-style).
- **`readingsByPipe` on `RunTimeline`**: a host that holds no graph spec, because the person it serves may run the method but not read it, hands each pipe's `stage`, `task`, `focus` and `stakes` by `pipe_ref`, each a word of the MTHDS standard or `null`. The `guided` style draws its chapters, icons and high-stakes marks from them, for the steps the run has shown, and nothing they cannot tell; a word this version does not know reads as `null`, and a `graphSpec` that gives any step a reading wins over them whole. `methodReadingsByPipe` and `timelineReadings` (`./timeline`) do the same outside React. See [docs/run-timeline.md](docs/run-timeline.md#readings-by-pipe).
- **`stepHover` on `GraphViewer` and `RunTimeline`**: hand both the same hover, from `useStepHover()` (`./graph/react`), and a step the reader hovers in the flowchart or in the run's timeline is highlighted in both, matched by site path, in every style of each. `createStepHover()` (`./graph`) makes one outside React, and a host reads or sets the hovered step through its `getSite`, `setSite` and `subscribe`. See [docs/run-timeline.md](docs/run-timeline.md#hovering-a-step-in-the-timeline-and-in-the-graph).
- **`mthds-sources` beside `pipelex-graphspec` on a standalone page**: the page draws the embedded graph, such as a run's, with the method's default readings read off the embedded files, so the simple style says what each step is for. Embedding both used to be refused. See [docs/static-graph.md](docs/static-graph.md#drawing-a-method-in-a-standalone-page).
- **`GuidedProgress.highStakes`, `.about` and `.result`, `foreseenOutcomes`, `chapterTimeMs` and `staysOpen`** from `./timeline`: the data the `guided` style's marks are drawn from, with the `opensByDefault` option of `buildSimpleProgress`, `pipeRef` on its lines and `path` on its `failure`, the invocation the run failed at.
- **`PipeConditionBlueprint.outcome_order` and `declaredOutcomeKeys`**: a static graph's registry lists a condition's outcome keys in the order the method declares them when a key that reads as an integer makes `outcome_map` list them otherwise. The flowchart and the detail panel follow it, and `declaredOutcomeKeys(condition)` (`./graph`) gives the keys in that order either way.

### Changed

- **A static graph's node ids are the standard's site paths (Breaking)**: a batch's one branch is `item` (it was `batch_branch`), an outcome's key is percent-encoded and a pipe several keys route to is named by the first key the method declares, whether the keys spell the pipe bare or with its domain, and a dotted `batch_over` takes one step number, its binding being `step_<n>_batch_over`. Digests follow, and a batch's item is `<batch id>:item:<name>`. A host that stored or matched static node ids, such as a persisted selection or list of folds, matches the new ones. See [docs/static-graph.md](docs/static-graph.md#node-ids).
- **`MethodReadings` says more of the method, and less where it does not know (Breaking)**: it carries the method's `output`, a `StepReading` its `category` and `answers`, and an `InputReading` its `words` and `isFile`, all of them required of a host that builds readings of its own. A `StepReading`'s `category`, `callsModel` and `onThread` may be `null`, and a reading's `source` may be `{ from: "host" }`, where the readings were given by pipe, so a host that reads them handles both.
- **The `guided` style keeps a finished group open** when the flowchart's interest score would, as one that reached a verdict or holds a key step, where it folded every group that ended well. The `simple` and `detailed` styles are unchanged.
- **`mthds` ^0.48.0**: the range moves from `^0.46.0`. A static graph reads the order a condition declares its outcomes in with that package's `outcomeOrderReader` (`mthds/readings`), the one the default readings name their sites by, so the two name an outcome group alike however the method spells its `outcomes` table. In a method past the readings' bounds, a pipe the main pipe runs that the walk did not reach now has no reading, where it read as a method of its own.

### Fixed

- **Keyboard focus stays on a step's toggle in the timeline** when the step is drawn elsewhere, as when the `guided` style's first chapters appear. It used to fall back to the page.

## [v0.79.0] - 2026-12-18

### Added

- **`GraphSpec.readings`, `withDefaultReadings` and `readingsJoin`**: a spec carries the method's default readings, the MTHDS standard's, as the `mthds` package reads them off the method's `.mthds` texts (`mthds/readings`), and `readingsJoin` meets them with its nodes and values. `buildStaticGraphSpecFromToml` and the standalone page's loader attach them; a host drawing a run's graph spec attaches them with `withDefaultReadings(spec, texts)`. `GraphSpecNode.path` types the invocation path a run's graph records, through which a run's node is joined to its site; a run's binding step, which records none, is joined through its sequence's site and its result. A site stands for a node only where it runs the node's pipe type and pipe. `SubPipeSpec.authored_index` and `BindingStepSpec.authored_index` record the position an author wrote a step or branch at when the static builder kept it after skipping an invalid one, and its site is numbered by it. `validateGraphSpec` refuses readings missing a field the join reads. `MethodMeaning.join` holds the readings join the meaning was built from. See [docs/static-graph.md](docs/static-graph.md#default-readings).
- **The `guided` timeline style**: `RunTimeline` draws the simple style's steps laid out by the method's stages, one chapter per stage, with the method's arc in the head ("Intake ✓ → Analysis ✓ → Judgment → Delivery"), read through `graphSpec`. A host turns it on with `timelineStyle="guided"`, or offers it in the style switch with `styleMenu={true}` or by adding `"guided"` to its list. See [docs/timeline-styles.md](docs/timeline-styles.md#the-guided-style).

### Changed

- **The simple style and the run timeline present the standard's readings, not their own guesses (Breaking)**: each step's stage, task, focus and stakes, each input's role, each value's standing and the subject's thread now come from `spec.readings`, a derived one naming the standard's rule id (`{ from: "guess", rule: "stage.intake" }`), and the guess tables are gone. A spec without readings, such as a run's graph a host has not given them, presents none: `StepMeaning.read` is false and its keys name the rule `NO_READING`, and `InputMeaning.role`, `InputMeaning.weight` and `ValueMeaning.standing` are `null`. `StepMeaning.asOneStep` carries a batch read as one step. Where the old guesses differed, the drawing changes with the standard: a step writing a concept that refines `Text` or reaches `Choice` is tasked writing or classification, Markdown output is no longer writing, only file inputs are read alike, a step writing the main output through a batch or a condition is drafting, a parallel's exposed branch outputs are working rather than deliverables, and a run's graph reads as the method's static graph does. See [docs/graph-styles.md](docs/graph-styles.md#where-the-readings-come-from).
- **`mthds` ^0.46.0**: the readings come from `mthds` 0.46, whose walk stops at `READINGS_MAX_SITES` sites and `READINGS_MAX_DEPTH` levels with a `readings-truncated` diagnostic, so a method too large reads quickly in a browser and the sites past the bound give no reading. `withDefaultReadings` passes the entry as the spec states it, the pipe it runs or `null` for a spec that names none (its `mainPipe` argument now takes `null`), so the readings never fall back to the texts' or a manifest's main pipe in the spec's place. No fixture's reading changed.
- **Timeline sites are the standard's site paths (Breaking)**: `MethodReadings.sites` is keyed by site path, every batch item written `item` (`readingSite("a.b/step_3/item_2")` is `"a.b/step_3/item"`, and a line's `*` reads the same), an outcome group several keys route to stands at the one site its first declared key names, and a run's graph spec names the site of each node by its recorded invocation path. A pipe whose sites read a key differently, by the method's readings, has no reading by pipe, and a site a run's graph has no node at, such as a step a partial run has not reached, reads as the method's readings declare it. See [docs/run-timeline.md](docs/run-timeline.md#reading-the-method).

## [v0.78.0] - 2026-12-18

### Added

- **`graphSpec` on `RunTimeline`, and the timeline's readings of the method**: given the method's graph spec, the timeline reads each step as the flowchart's simple style does (its stage, task, focus and stakes, each stated or guessed, whether it calls a model, whether it lies on the subject's thread, the file it produces) and joins each invocation to its step by invocation path, so one pipe used at two places reads as each place does and a batch reads with its own hints over its step's. Every line of `buildSimpleProgress` and every row of `buildTimelineRows` carries it as `reading` when given `readings`, built once per method by `methodReadingsOf`; the `simple` and `detailed` styles draw exactly what they drew before. `pipeRegistry` now defaults to the spec's `pipe_registry`. See [docs/run-timeline.md](docs/run-timeline.md#reading-the-method).

## [v0.77.0] - 2026-12-17

### Added

- **`onFullScreenChange` on `GraphViewer`**: called with the element a host draws its own panel, toasts and lists in while the viewer is full screen, and with `null` when it leaves the full screen or unmounts, in the browser's own full screen and in the overlay alike. See [docs/graph-toolbar.md](docs/graph-toolbar.md#the-hosts-own-layers-in-full-screen).
- **`hideDetailPanel` on `GraphViewer`**: the viewer opens no detail panel of its own, for a host that draws one from `onNodeSelect`. The callbacks still fire and the picked node stays marked. See [docs/graph-styles.md](docs/graph-styles.md#the-detail-panel).

### Changed

- **Fit view and Full screen have new icons**: Fit view is the chart in a frame, and Full screen takes the two diagonal arrows Fit view had.
- **Escape closes the topmost layer first in the browser's own full screen too**: the viewer asks the browser for the key, where the browser gives it, so the first press closes an open menu, the detail panel or a layer of the host's that takes it, and the next leaves the full screen. The browser then tells the reader to press and hold Escape to leave.

### Fixed

- **No Stage bands button on a graph without bands**: in the simple style the toolbar showed the button, looking switched on, on a graph it draws no band for. It now shows once a drawing of the graph has bands, which can be when the reader opens a group, and then stays for that graph. See [docs/graph-toolbar.md](docs/graph-toolbar.md#stage-bands).
- **Backspace no longer removes the selected node or arrow from the drawing.**

## [v0.76.0] - 2026-12-17

### Changed

- **The Direction button opens a menu (Breaking)**: Automatic, Top-down and Left-right by name, the current one checked and Automatic saying which way it drew the graph, in place of a button whose every click moved to the next. A graph the host opens bottom-up or right to left has an entry of its own. In `toolbarLabels`, `direction(current, next)` is removed, and `directionMenu`, `directionButton(directionName)`, `directionDescriptions` and `directionAutomaticDrawn(directionName)` are added. `nextDirectionChoice` is no longer exported.
- **The style menu's stylesheet and classes are the toolbar menu's (Breaking)**: the direction menu shares them, so `./graph/react/viewer/StyleMenu.css` is now `./graph/react/viewer/ToolbarMenu.css`, and the classes `graph-style-menu…` and `graph-toolbar-style` are now `graph-toolbar-menu…` and `graph-toolbar-menu-anchor`. Opening one menu closes the other.

### Fixed

- **The style menu stays inside the viewer**: on a phone, and in a narrow drawing with a step's panel open, it ran past the viewer's left edge and its style names were cut off. Both menus now open inside the viewer at every width and toolbar position, over the detail panel where there is no room beside it, so a host needs no CSS of its own for them. An open menu follows its button when the host scrolls or moves the viewer, and closes when the button leaves sight. See [docs/graph-toolbar.md](docs/graph-toolbar.md#the-menus).

## [v0.75.0] - 2026-12-17

### Added

- **`toolbarButtons` and `toolbarLabels` on `GraphViewer`**: a host lists the toolbar's buttons it lets show, by name (`TOOLBAR_BUTTON`, `ToolbarButton`, every one by default), and passes any label or tooltip translated (`GraphToolbarLabelOverrides`, over `DEFAULT_TOOLBAR_LABELS`), so it can use the viewer's toolbar as its own. See [docs/graph-toolbar.md](docs/graph-toolbar.md).
- **Download as image and Full screen in the toolbar**: Download as image saves the whole graph as a PNG at twice its size under `imageFileName`, through `saveFiles` when the host passes it, and reports a failure to `onImageDownloadError`; Full screen shows the same drawing over the whole screen, by the browser's Fullscreen API or, where it is missing, as an overlay in the browser's top layer, and leaves it with its close button or Escape. `modern-screenshot` is a new dependency, imported only when a picture is asked for.
- **`GraphViewerHandle` through `GraphViewer`'s `ref`**: `fit`, `foldAll`, `showAll`, `zoomIn` and `zoomOut`, for a host acting on the graph from outside the toolbar.

### Changed

- **Graphs open in the Automatic direction (Breaking)**: `initialDirection` and `config.direction` take `"auto"` (`GRAPH_DIRECTION_AUTO`, `GraphDirectionChoice`), now the default in `DEFAULT_GRAPH_CONFIG` and the standalone viewer, which lays a graph out both ways on its first draw and keeps the direction that draws the nodes larger in the canvas, a tie keeping left to right. Pass `initialDirection="LR"` to keep the previous default; a still drawing Automatic has not decided for yet opens left to right.
- **The Direction button has three states (Breaking)**: Automatic, Top-down and Left-right, each click moving to the next, labelled "Direction: Automatic — switch to Top-down" where it read "Switch to vertical layout". A pick holds for the graph on screen, and a new graph opens in the host's direction again.
- **The toolbar's order, name and wrapping**: the controller frames, the stage bands and the Direction now come before the fold buttons, the bar is a `role="toolbar"` named "Graph tools", and a bar longer than its canvas wraps at every size rather than only on a phone.
- **Escape closes only the topmost layer**: the style menu, the validation panel and the detail panel take the Escape that closes them (`preventDefault`), so the layer below them stays open.
- **The MTHDS Test Corpus copy follows pipelex v0.138.2**: `data/mthds-corpus` gains the valid entries `controller_batch_shelf_books`, `feature_optionals_allergy_notice` and `feature_optionals_parcel_label`, and the invalid entries for an inadequate output multiplicity on a batch and on a condition, a batch item's list mismatching its input, an optional input with a required field and an optional input left unguarded, with the vocabulary's new `optional_input_required_field` tag. The static sweeps build a graph from the three valid entries; the invalid entries keep the vendored copy whole.

### Fixed

- **The standalone viewer bundles current `dompurify` and `smol-toml`**: `dist/standalone/graph-viewer.js` and `graph-standalone.html` now embed `dompurify` 3.5.1 and `smol-toml` 1.9.1, so a page that loads or copies the standalone viewer picks them up by replacing it with this release's. The ESM entries declare the same dependency ranges as before, so a host importing them resolves its own versions. The development toolchain moves with it: Storybook to 10.6, Vitest and its browser packages to 4.1.12, and Vite to 7.3.8, now a devDependency held on its 7 line.

## [v0.74.0] - 2026-12-16

### Added

- **Another source for a recording the browser refuses**, in `./form/react`: `resolveAudioCopy` (`ResolveAudioCopy`) on the kernel's `ResultEnvProvider`, for an audio result and the recording beside a transcript, and `askCopy` and `onSourceState` on `AudioPlayer`, for a host that draws the player itself. An `.amr` voice memo then plays from the copy its host made, and the player's place says when the copy is being prepared or none came. `GraphViewer` takes no such prop. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#a-recording-a-transcript-and-a-spoken-result).
- **A form shows that its host is filling it**, in `./form/react`: `filling` on `MethodForm`, `InputsFillingProvider` around the `InputCard`s of a host's own layout, and `generated` on `InputCard`. See [docs/run-form-panel.md](docs/run-form-panel.md#what-to-know-about-the-gate).

### Changed

- **`@pipelex/mthds-form` ^0.56.0 (Breaking)**: the form kernel's range moves from `^0.55.0` to `^0.56.0`. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves it to `0.56` with this release, or it ends up with a second copy. `FieldStrings` gains `audioCopyPreparing`, `audioCopyFailed` and `audioCopyUnavailable`, in English and French, so a host supplying a complete `FieldStrings` adds them.

### Fixed

- **An optional input keeps the caret as it is filled and cleared**: in `MethodForm`'s grid, the first character typed in an empty optional input lost the focus and the rest of what was typed, and an optional input or a structure's optional field that showed because it held a value disappeared as its last character was cleared. The fix inside a structure reaches `RunPanel` too.
- **A read-only form no longer lets an optional structure be opened or closed**: its disclosure, which writes the structure's values, is now disabled with the other controls, in `MethodForm` and in the structures `RunPanel` draws.

## [v0.73.0] - 2026-12-16

### Added

- **`formatElapsed`, `entryStepCount`, `MAX_TICK_INTERVALS` and `SECONDS_READING_MAX_MS`** in `./timeline`: a running clock in whole seconds, how many steps a run's entry sequence has, the most intervals an axis is cut into, and how long a time reads in seconds alone.
- **A recording's size on its card, wherever it came from**: from the `size` of the `SourceFile` a host's picker hands back, or from `env.loadFileSize` (`LoadFileSize`, from `./form/react`) for a stored recording the run form holds by its address alone. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **`amountsHaveCents`** in `./form`, and a `cents` option on `formatFieldNumber`, write a column of money in a host's own table as the result view does.

### Changed

- **The run timeline's head is the same in both styles (Breaking)**: the detailed style now opens with the headline the simple style has, "Working on it · 12s" after a spinner, in place of its status word, counting on while the run finishes and no bar grows, and a finished run reads "Done in 6.4s" in both, where the simple style read "Done · 6.4s". Under it, the detailed style shows a "Running" pill beside the snapshot's `summary` while the run works and "All 5 steps done" in place of "Completed" once it is done. The headline's class is `.mthds-run-timeline-headline`, where it was `.mthds-run-timeline-status` or `.mthds-simple-progress-headline`.
- **The style switch is labelled "How to show the progress" (Breaking)**, where it was "Timeline style", and its buttons are named "Simple" and "Detailed" alone, without what each style draws. `TIMELINE_STYLE_IDS`, and the switch for `styleMenu: true`, list the simple style first. A test that finds either by its name changes with it.
- **The detailed style's axis ticks in whole seconds (Breaking)**, every 1, 2, 5, 10, 15, 20, 30 or 60 seconds, the smallest step that keeps it to eight intervals, with a faint gridline at each tick, and reads in seconds up to eight minutes. `timelineTicks` takes eight intervals by default, where it took six, and never ticks below a second.
- **Durations read alike in both styles (Breaking)**: in milliseconds under a second ("600ms", where the simple style read "<1s"), in seconds with one decimal above ("42.0s", "114.0s", where both read "42s" and "1m 54s"), and in minutes and hours past eight minutes. `formatDuration` follows the same rule.
- **`@pipelex/mthds-form` ^0.55.0 (Breaking)**: the form kernel's range moves from `^0.53.0` to `^0.55.0`. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves it to `0.55` with this release, or it ends up with a second copy. `FilePickerRequest` has a new required `recordings`, and `FieldStrings` the new `typeName` and `typeList`: a host that builds a whole one itself adds them.
- **A result's table ends with its totals (Breaking)**: in the graph's data panel, a "Total" or "Average" row sets each figure under its own column, where the totals were a strip under the table, so `data-aggregates` is now on the table's `tfoot` and `data-aggregate` on each figure's cell. Every column header is a tab stop whose tooltip gives the column's name in the method, its type and its description, a title column is bold and an identifier's is in the host's `font-mono`. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#a-table-of-records).
- **Amounts, negative numbers, untoned choices and absent values read differently (Breaking)**: a whole amount of money has no decimals (`€4,120`), a negative number takes the true minus sign (`−€971.05`, U+2212), a choice whose method gives it no tones is a neutral badge and an absent value shows `—`. A test or a comparison that reads the written text changes with it.

## [v0.72.1] - 2026-12-14

### Fixed

- **`RunPanel`'s Run works in a frame that forbids form submission**: in a sandboxed frame without `allow-forms`, as Mistral Vibe draws an MCP App's view in, the browser dropped the form's submission before the panel heard it, so Run did nothing and said nothing. The button now starts the run from its own click, as does Enter in a single-line input, through the same gate and once per press. `form.requestSubmit()` still needs a frame that allows submission.

## [v0.72.0] - 2026-12-14

### Added

- **`maxFlowLength` on `GraphViewer`**: the most items a still picture (`interactive={false}`) in the simple style draws one after the other along the flow, the inputs and the result included, in either direction, so a long method stays legible at the width a page gives it. A longer method is drawn with more of its groups folded, then with neighbouring steps drawn as one card titled by them, its key and high-stakes steps and its decisions kept as long as the limit allows; the interactive canvas and the detailed style always draw the method whole. `shortenSimpleFlow`, `simpleFlowLength` and `withMergedStatuses` are new in `./graph`. See [docs/still-presentation.md](docs/still-presentation.md#keeping-a-long-method-legible).

## [v0.71.0] - 2026-12-10

### Changed

- **A dry run's graph shows no run status (Breaking)**: a graph whose spec is `meta.mode: "dry"` no longer marks its steps as done, in either style: no status mark on a simple-style step, decision or frame, no status dot on a detailed card, and no status, duration or run count in either detail panel, since a dry run mocks every output and runs nothing. A host's `statusMap` is a run's status and still shows on a dry graph, marked on the node as `statusOverlaid` (or `overlaidStatus` on an expanded controller group), and both detail panels now show it too, without the spec's duration, cost or run counts, which belong to another state. `onNavigateToPipe` reports the status the node shows (`shownRunStatus`), so a dry run's step reports none unless a host's `statusMap` gave it one; a live graph and a legacy one with no mode otherwise draw as before. `specStatusesAreARun` and `showsRunStatus` state the rule. See [docs/static-graph.md](docs/static-graph.md#static-vs-dry-vs-live).

## [v0.70.0] - 2026-12-10

### Changed

- **`@pipelex/mthds-form` ^0.53.0 (Breaking)**: the form kernel's range moves from `^0.52.0` to `^0.53.0`, so `./form/generative` and `./form/generative/headless` carry the kernel's layout provenance: `LayoutProvenance` records whether a stored layout was produced by the designer method under a prompt hash or written by an agent against a frame's catalog, `isLayoutCurrent` answers whether that record still stands (a designer-method layout while its hash is `PROMPT_HASH`, an agent's always, a missing or malformed record never, without throwing), and `LAYOUT_PRODUCERS` lists the producers a record may name. A host can now render an agent-written layout without inventing a hash for it, and one whose records keep only a hash builds `{ producer: "designer-method", promptHash }` from it. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves it to `0.53` with this release, or it ends up with a second copy. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).

## [v0.69.0] - 2026-12-10

### Added

- **A pipe's `action` and `hints`, and `file_formats`, in the GraphSpec**: the static builder carries a pipe's `action` onto its registry blueprint and its node, and its `hints` table (`stage`, `task`, `focus`, `stakes`, keys sorted) onto `PipeBlueprintBase.hints`, typed `PipeHints`; `ConceptInfo` and `ConceptFieldFacts` gain `file_formats`, resolved along `refines` and from a field's held concept, and `StuffSpecInfo` gains the site's effective `file_formats`, a slot's own list else its concept's, in the shape pipelex emits from MTHDS 11.2.0. A pipe implementing a signature takes the signature's `file_formats` for every slot it lists none for, in either file order, and a token written twice is kept once. `PIPE_BATCH_TYPE` and `PIPE_CONDITION_TYPE` name the batch and condition controller types as typed constants. `validateGraphSpec` drops an unusable `action`, refuses `file_formats` that is not a list of tokens and checks a pipe's `hints` as it checks a slot's: a non-string under one of the standard's hint keys refuses the spec, one under a key the standard does not define is dropped, and a hints table left with no word is dropped whole, so `hints` is absent when the method states none.
- **The simple style reads what a method states about its steps and files**: a pipe's `hints` correct the stage, task, focus and stakes the meaning model guesses, the task words including `consolidation` (a step that merges several partial results into one), drawn with its own icon and the verb "Consolidate", a word outside the standard's vocabulary being read as no hint, so a step or a nested group stated `stakes = "high"` counts toward its group opening; a support step stated `key` or high-stakes, or one producing a file, keeps its card instead of a dot, and the AI sparkle counts the same cards, a support step that repeats under a batch or failed included, whatever is folded; a step merged with the layout step it writes for (or folded with it into one group) keeps the strongest focus either has, stated or guessed, and high stakes from either; a batch drawn as one card takes its own stated hints and words before its branch's, a folded batch inside an opened one included, a batch of a batch laying each batch's hints over the innermost step's from the inside out, a batch's stated stage guessing its focus again when no focus is stated, and an opened batch keeps its high-stakes flag in its frame's header; a condition stated high-stakes is flagged on its diamond; and a step or a decision in the support stage labels no stage band; an input or a value shows the badges of the `file_formats` its slot, output or concept states, a value a controller forwards read off the step that produced it, or off the controller's own output when no one step did, as for a value a binding step picks or one a condition's branches may each produce, past three the first two and a "+N" mark whose tooltip and accessible name list every format, its box widened to fit.

### Changed

- **`@pipelex/mthds-form` ^0.52.0 and `mthds` ^0.42.0 (Breaking)**: the form kernel's range moves from `^0.51.0` to `^0.52.0` and the `mthds` client's from `^0.40.0` to `^0.42.0`, the release carrying the MTHDS 11.2.0 standard's step words, `file_formats` tokens and the `consolidation` task word, which the simple style's vocabularies are held to; the new kernel asks for the same `mthds`, so a host carries a single copy of it. A caret below 1.0 does not bridge a minor, so a host that also names the kernel or the `mthds` client itself moves them to `0.52` and `0.42` with it, or it ends up with a second copy of each. With the new kernel, a file input in `RunPanel` whose method states `file_formats` offers and takes only those formats, `./form` carries `formatsForSite`, `everyFormatForKind` and `FileFormatToken`, a `FileValue` may carry the `mime_type` its format declares, and `FieldStrings` gains `noAcceptedFormat`, in English and French, so a host supplying a complete `FieldStrings` adds it.
- **A step is titled by its `action` in a method's view**: the simple graph style, its detail panel and its frames title a step, a decision and a batch by the pipe's `action`, else its `activity`, else its description, as the standard words a method view, every one of them through `methodOwnWording` so the box, the frames and the panel agree, the default style's detail panel shows the action under "What it does" and the activity under "During a run" beside the description, and the simple timeline titles a line by its `activity`, else its `action`, as it words a running view; a batch that states only an `action` keeps its line, and a step whose hints state `focus = "key"` or `stakes = "high"` is never left out as plumbing (`asksForEmphasis`). `stepWording` falls back to the action, `methodStepWording` gives the method view's order, and `WORDING_SOURCE` and the meaning model's title source gain `action`.
- **The vendored MTHDS Test Corpus and authoring schema**: `data/mthds-corpus/` and `data/schema/mthds_schema.json` are copied from pipelex v0.134.0, the release implementing MTHDS 11.2.0. The schema describes a pipe's `action` and `hints` and `file_formats` on a concept, a structure field and an input slot. The corpus gains the `native.audio`, `native.transcript` and `native.transcript_segment` entries, a voicemail turned into a callback line, a board meeting's minutes written from its transcript and a support call's turn judged for a refund request; the `feature.action`, `feature.pipe_hints` and `feature.file_formats` entries, among them complete methods (a bug report triage, a candidate shortlist, a claim triage, an NDA redline and a quarterly review deck); and the invalid entries for each `file_formats` refusal. The static sweeps parse and build each of them.

### Fixed

- **A step's title stops at its first clause**: the simple style titled a step by its description's whole first sentence, so a long one was set small and cut with an ellipsis, a decision's diamond ran past a semicolon, and two branches sharing one description read identically. A title taken from a description now stops before a semicolon, a colon or a dash, never inside a bracket or between two numbers, and at twelve words, at the last comma within them outside any bracket when there is one, else with an ellipsis placed before a bracket it would leave open. First steps of different branches of one decision that would read alike are each followed by their arrow's words ("… (Claude 5.5 opus)"), while steps one branch alone fans out to keep their titles, and a support dot's label takes a second line rather than being cut, a dot's title giving way to an ellipsis so those words stay whole. A branch taken on several outcomes, or on several options of a verdict, says each label once and by its first clause when those clauses still tell it from the decision's other branches, so "Not reviewed: client ambiguous" and "Not reviewed: client not a party" with the default, beside "Reviewed: client is a party", read "Not reviewed or otherwise", whereas "Risk level: high" and "Risk level: critical" beside "Risk level: low" stay whole; this holds in the simple graph and timeline styles alike. `firstClause`, `branchLabel` with its `SpokenOutcome` and `unclosedBracket` are new in `./graph`. See [docs/graph-styles.md](docs/graph-styles.md#what-the-simple-style-draws).
- **Inputs nothing tells apart are weighted alike**: the simple style guessed an input's role by its position, so two inputs of one concept read by the same steps, such as a panel review's `pictures` and `pages`, both `Image[]`, were drawn one large as the subject and the other dashed as a reference. When none of them states a role, each now takes the role and the weight of the first the method lists. A step that reads one of them item by item through a batch, or a condition that routes on one, tells them apart, so those keep the guess by position. See [docs/graph-styles.md](docs/graph-styles.md#the-guess-tables).
- **Sibling steps and frames start level in the simple style**: the layout centred every box on its row, so the branch of a decision whose title wrapped to fewer lines sat lower than its siblings when drawn top to bottom, a branch in the wide box sat to the left of its siblings when drawn left to right, and a shorter "for each" frame sat further along the flow than a longer one beside it. The simple style now aligns the steps and frames of each layer at the edge the flow enters by, through `alignLayerStart`, a new `LayoutConfig` option a style's `layout` may set, which applies to a style's groups as well as its boxes; the detailed style still centres them. See [docs/graph-styles.md](docs/graph-styles.md#legibility).

## [v0.68.1] - 2026-12-10

### Added

- **`styleMenu` in the standalone viewer's `pipelex-config`**: a page that embeds the standalone viewer offers the toolbar's style menu by setting `styleMenu` in its config, `true` for every style or a list of style ids for those, as `GraphViewer`'s `styleMenu` prop takes; leaving it out, `null` or `false` offers none, and any other value, a list naming an unknown style included, shows the error screen. See [docs/static-graph.md](docs/static-graph.md#drawing-a-method-in-a-standalone-page).

### Changed

- **`@xyflow/react` 12.5.0 or later**: the fit padding that leaves room for the toolbar gives each side its own padding, in pixels on the toolbar's side, which ReactFlow reads only from 12.5.0, so the dependency's range is raised from `^12` to `^12.5.0`. A host pinning an older 12.x moves up.

### Fixed

- **The standalone viewer reads its config before it first draws**: the standalone viewer used to render once with an empty config and read the page's `pipelex-config` a moment later, so a page could open left to right, with controllers hidden and every group expanded, whatever its `direction`, `showControllers` and `foldMode` said, whenever that first render was committed first. It now reads every embed when the document has loaded and renders once, from the page's config.
- **A run graph's decision asks its verdict's question**: the simple style read the verdict a condition routes on only from a bare path (`assessment.decision`), and a run's graph holds a condition's `expression` as the template the run renders, `{{ assessment.decision }}`, so the same method drew its decision differently once run: the diamond titled by its activity, its arrows by the outcome words, and the verdict's chips on the step that fills it. A path written as a template is now read too, and `PipeConditionBlueprint` gains `expression_field`, which pipelex sends and the static builder now fills, so a bare path in an `expression_template`, which is literal text, routes on nothing, and neither does a template whose `{{ … }}` has whitespace around it that Jinja keeps, since the runner looks the outcome up with that whitespace. A condition with no `expression_field`, as an older pipelex stored a run's graph, holds the template the run rendered, so a path in `{{ … }}` is read there by the same whitespace rules, and a bare path with no field, the static builder's shape, is read as before. See [docs/graph-styles.md](docs/graph-styles.md#the-meaning-the-simple-style-draws).
- **An outcome named with dots keeps all its words**: `outcomeKeyLabel` humanized a condition's outcome key as a code with a domain, dropping everything up to its last dot, so the branches `claude-5.5-opus` and `gemini-3.5-flash` read "5 opus" and "5 flash". It now humanizes the whole key, a dot separating words and a number written with dots kept whole ("Claude 5.5 opus"), through `humanizeName`, new in `./graph`, which the simple style also reads a verdict option's value with when the option gives no label. See [docs/graph-styles.md](docs/graph-styles.md#what-the-simple-style-draws).
- **An outcome named like a JavaScript built-in no longer breaks the simple style**: `outcomeKeyLabel` and `conceptPlainName` read their word tables with plain indexing, so an outcome named `constructor` or `__proto__` was labelled with the inherited function or object, and the simple style threw while wording a branch whose second outcome was one, drawing no graph. Both tables are now read by their own entries, and such a name is humanized like any other ("Constructor").
- **An outcome that states no tone is labelled neutral**: the simple style labelled a decision's branch in the decision's own amber until a tone was found for it, so an outcome stating no tone read like a caution one, amber in the light theme and yellow in the dark. Its label now takes `--simple-tone-neutral`, and its arrow stays plain. See [docs/graph-styles.md](docs/graph-styles.md#the-meaning-the-simple-style-draws).
- **The AI sparkle takes the host's AI accent**: the simple style's sparkle on a step whose model makes something was drawn in fixed orange and yellow gradients, so it kept its colours whatever a host mapped `--simple-ai-accent` to, while the step's border and fill followed it. It is now drawn in `currentColor`, set to `--simple-ai-accent`, its small star lighter. See [docs/graph-styles.md](docs/graph-styles.md#the-colours-a-host-maps).
- **The simple style's shadows follow the palette**: the glow around a key step and the faint shadow under the colour icons and file badges were literals in the stylesheet, so a host whose design casts no shadow could not turn them off. They are now read from `--simple-focus-shadow` and `--simple-icon-shadow`, set in both palettes to the shadows drawn before, which a host maps to `none` through `paletteColors`. See [docs/graph-styles.md](docs/graph-styles.md#the-colours-a-host-maps).
- **Every fit leaves room for the toolbar**: `GraphViewer` fitted the drawing to the whole canvas, under the toolbar it overlays, so the first input or the first stage band's label sat under its buttons, the more so in a short canvas or on a phone, where the bar wraps onto two rows. Every fit the viewer makes, the first one, the fit button, fold-all, expand-all, "Back to the suggested folds" and the zoom onto a node included, now pads the side the toolbar covers by the toolbar's reach into the canvas, measured when the fit is made, plus a small gap. The toolbar's room is given up before a drawing that fits only at the least zoom is pushed off the opposite edge, a toolbar the detail panel pushes off the canvas gets none, and a host that scales the viewer with a CSS `transform`, on both axes or on one alone, gets the fit an unscaled one does. See [docs/toolbar-position.md](docs/toolbar-position.md#every-fit-leaves-room-for-the-toolbar).
- **A host learns which steps a merged simple step stands for**: when the simple style draws a writing step together with the `PipeDocGen` step that prints what it wrote, the box keeps the writer's id and the printing step is not drawn, and `onNodeSelect` passed the writer's id alone, so a host with its own panel showed only the writer's facts and a failed print read as done. The drawn step's `data.simple.absorbed` now lists the spec node ids of the steps drawn as part of it, which `onNodeSelect` and `renderDetailExtra` receive with the rest of its data. See [docs/graph-styles.md](docs/graph-styles.md#the-detail-panel).

## [v0.68.0] - 2026-12-09

### Added

- **"Back to the suggested folds" in the graph toolbar**: beside fold-all and expand-all, `GraphViewer`'s toolbar offers a button that returns every controller to the folds a fresh drawing opens with, those the host's `foldMode` gave the spec when it was first drawn plus the active style's own folds, and forgets what the reader folded and opened; it is disabled when the folds are already the suggested ones, and like the other two it re-frames the whole chart. See [docs/graph-styles.md](docs/graph-styles.md#what-a-fold-does-to-the-view).
- **The GraphSpec's meaning facts, from the static builder and the validator**: `ConceptInfo` gains `hints` (the concept's own, keys sorted), `unit` (resolved through `refines`) and `fields` (declaration order, each with its `hints`, `unit` and `choices`), and `StuffSpecInfo` gains `hints`, the input slot's own; every key is absent when the method states nothing, an empty `choices` list included. The static builder fills them, on the merge's own copies so a parsed bundle merged with two bases is never written to, from the bundle as pipelex does, and gives a concept refining a structured concept its base's `json_schema` under its own title and description, as pipelex does, so an inherited rating keeps its scale and an inherited verdict its question; the parity sweep compares them on every fixture, and `validateGraphSpec` refuses a spec whose facts have the wrong shape. See [docs/static-graph.md](docs/static-graph.md#meaning-facts).
- **Simple-style colour variables for hosts**: the simple style's marks are coloured through `--simple-thread`, `--simple-edge`, `--simple-ai-accent`, `--simple-ai-border`, `--simple-ai-fill` and `--simple-tone-positive`, `-caution`, `-negative` and `-neutral` (defaulting to the palette's `--positive`, `--caution`, `--negative` and `--neutral`), set in both palettes; a host recolours them per theme through `paletteColors`, like any other colour of the graph. See [docs/graph-styles.md](docs/graph-styles.md#the-colours-a-host-maps).
- **Fixtures that state their meaning**: `CLAIM_TRIAGE`, `CANDIDATE_SHORTLIST`, `NDA_REDLINE`, `QUARTERLY_REVIEW_DECK` and `BUG_REPORT_TRIAGE` (`pipeline_36` to `pipeline_40`) state input roles, value intents, record parts, units, tones and document formats, and join the static, dry and style-review catalogs, the last also with every fact removed, as do their stories under "Graph - simple style/Meaningful methods".
- **The fixture generator runs Office-printing bundles through `PIPELEX_DOCGEN_BIN`**: a bundle whose `PipeDocGen` prints Word, Excel or PowerPoint is generated with a pipelex that has the document generation plugin, named by `PIPELEX_DOCGEN_BIN` (and `PIPELEX_DOCGEN_PYTHON`), and the generator refuses up front, naming the bundles, when one is selected without it. It demands the stock `PIPELEX_BIN` and `PIPELEX_PYTHON` only when the selection runs on them, so `--check --only` an Office-printing bundle needs no stock pipelex. It also passes `--local` to every run, so a pipelex configured for a hosted runner still runs the fixtures on the machine.

### Changed

- **`NOTICE` ships in the package**: the simple style's icons are copied from Microsoft's MIT-licensed Fluent colour set, whose licence asks that its copyright and permission notice travel with every copy, so `NOTICE` now holds that notice in full and is listed in `package.json` `files`.
- **The simple style draws the meaning a method states**: steps are coloured along the subject's thread, and arrows by the values they carry, inputs weighted by their role, values marked by their intent (an icon for each word the standard has, none for any other), verdicts drawn as chips in their tones and asked by the decision that routes on them, metrics and evidence at a step's foot, an optional field read off its non-null schema, printed files as their Office or PDF icon, support steps shrunk to a dot, stage bands drawn under the steps in every flow direction, and arrows that flow in curves and meet at junctions, where the detail panel names the steps on the far side; where the method states nothing, the style guesses, by tables written down in [docs/graph-styles.md](docs/graph-styles.md#the-meaning-the-simple-style-draws). A sequence, a parallel or a batch now opens on a fresh drawing by what it holds, a verdict, a decision or a file, and is folded otherwise, at any depth, where only sequences three levels down were folded before; a step with no `activity` is titled by its description's first sentence, never cut at an abbreviation, a batch's single step by the batch's activity when it states one, else by its own words, and a writing step drawn with the layout step that prints its file counts its own runs only, its detail panel showing the worse status of the two.
- **A fold keeps the reader's place**: folding or opening one group, in the detailed and the simple style alike, no longer re-frames the whole chart: the zoom stays and the clicked group keeps its place on screen, the view panning only when the group would spill past an edge and zooming out onto it only when it is larger than the part of the canvas the reader sees, a detail panel's share left out. The steps glide to their new places and the new ones fade in, unless the reader's system asks for reduced motion, and the view moves with them on the same curve and the same clock, so the clicked group holds still all through the glide; when no canvas is visible, the view keeps that place alone, at the same zoom. See [docs/graph-styles.md](docs/graph-styles.md#what-a-fold-does-to-the-view).
- **`toAppNodes` declares each node's size to ReactFlow**: a node whose style gives its width or height in pixels (`"240px"` or `240`) now also carries them as ReactFlow's `width` and `height`, so ReactFlow draws a node handed to it anew at its place and size at once, rather than hidden for a frame with its children pressed into its group's corner until it has measured them.

### Removed

- **`SIMPLE_FOLD_DEPTH` (Breaking)**: the constant is gone from `./graph`, since the simple style no longer folds a group by how deep it sits but by what it holds; a host that read it asks `simpleDefaultFolds` which groups a fresh drawing folds.

## [v0.67.0] - 2026-12-09

### Added

- **`pictureOrigins` keeps a third party's picture a link**: `RunPanel`'s `env.pictureOrigins` and `MethodForm`'s `pictureOrigins`, a `PictureOrigins` from `@pipelex/mthds-ui/form/react`, name the web origins, beside the page's own, that a file field paints a picture from, `[]` for the page's own alone; an image input's address, or a document's that names a picture, on any other origin is never loaded and shows as a link, so a host whose Content-Security-Policy holds `img-src` to its own origin gets no broken picture and no violation report from a form's file field; a result view is not governed by it. Left unset, every address is painted as before. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **An `app` list of files takes an address**: where the host offers the link on the item's kind, "Paste a link instead" under the list's drop area opens an input and an "Add link" button, and each address added becomes a file of the list. A host supplying a complete `FieldStrings` adds `openLink`, `listUrlAria` and `addLink`.

### Changed

- **`@pipelex/mthds-form` ^0.51.0 (Breaking)**: the form kernel's range moves from `^0.50.0` to `^0.51.0`, so the classes a Tailwind 4 host compiles through `@pipelex/mthds-ui/tailwind.css`, and the sheet a host without Tailwind loads through `@pipelex/mthds-ui/form-kernel.css`, are now the new kernel's. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves to `0.51` with it, or it ends up with a second copy.

### Fixed

- **A filled file in an `app` list row keeps its actions**: a file field of a structure in a list's row, once filled, shows Replace, Remove and, where the link is offered, "Paste a link instead", where it was a bare file line that only removing the whole row could change. A file that fills a collapsed list from the keyboard lands focus on its row, and a disabled "Paste a link instead" or "Upload a file instead" no longer brightens on hover.

## [v0.66.0] - 2026-12-08

### Added

- **`RunPanel`'s `env.allowUrl` takes the file kinds it offers the link on**: besides `true` and `false`, it is a list of file kinds, so `env={{ allowUrl: ["document"] }}` keeps "Paste a link instead" on document inputs and leaves image and audio inputs upload-only, a kind left out reading as `false`. The types `AllowUrl` and `FileKind` come from `@pipelex/mthds-ui/form/react`. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **A web page input asks for its address first**: a document input the method marks `intent = "webpage"` opens on its link input wherever a document's link is offered, with the upload folded behind "Upload a file instead", and in the `app` presentation a list of them is drawn as rows that each lead with an address input. A typed link is now written trimmed with its scheme in lower case, and a typed picture address is previewed once the typing pauses rather than on every keystroke. A host supplying a complete `FieldStrings` adds `uploadFileInstead` and `webpageUrlAria`.

### Changed

- **`@pipelex/mthds-form` ^0.50.0 and `mthds` ^0.40.0 (Breaking)**: the form kernel's range moves from `^0.48.0` to `^0.50.0` and the `mthds` client's from `^0.39.0` to `^0.40.0`, so the classes a Tailwind 4 host compiles through `@pipelex/mthds-ui/tailwind.css`, and the sheet a host without Tailwind loads through `@pipelex/mthds-ui/form-kernel.css`, are now the new kernel's. A caret below 1.0 does not bridge a minor, so a host that also names the kernel or the `mthds` client itself moves them to `0.50` and `0.40` with it, or it ends up with a second copy of each. The range also brings the kernel's 0.48.1 and 0.48.2 to a host whose lockfile held 0.48.0: a spoken result's file line in the graph's data panel reads "name · length · size", with no link and no copy of the address, and a host's own styles can set `--mthds-audio-sticky-top`, how far below a sticky header of its own the audio player sticks, and `--mthds-audio-band-bg`, the fill of the band behind the player.
- **`IntentWord` names `webpage` (Breaking)**: the intent word `intentOf` returns, re-exported from `@pipelex/mthds-ui/form`, gains `webpage`, so a host switching over it exhaustively adds a `webpage` arm.
- **The bundled MTHDS schema follows the runtime's release that bounds `page_views_dpi`**: `data/schema/mthds_schema.json` is refreshed from pipelex v0.132.0, which holds a PipeExtract's `page_views_dpi` to at least 1, as MTHDS 11.0.0 states. The graph reads the field as before.

## [v0.65.1] - 2026-12-07

### Added

- **`stuffValueOf` and `GraphSpec.stuff_data`**: `./graph` exports `stuffValueOf(spec, item)`, which reads a stuff's value from the graph's top-level `stuff_data` under the item's digest and falls back to the item's own `data` when the table or its entry is absent, and `GraphSpec` declares `stuff_data`. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#where-a-stuffs-value-is-read).

### Fixed

- **Graph values recorded once in `stuff_data`**: a run graph that records each value once in `stuff_data`, its io items carrying none, shows each stuff's value in the data panel, the simple style's values and the item `onStuffNodeClick` hands a host, where it showed none; `findStuffByDigest` hands back the item with its `data` set to the value. A graph whose items carry their values themselves shows them as before.

## [v0.65.0] - 2026-12-07

### Added

- **Transcription and speech steps with a look of their own (Breaking)**: in the detailed style, `PipeTranscribe` and `PipeSpeechGen` draw on cards of their own, a waveform or a speaker on the badge and a row of chips naming the voice, the speakers and the language the method states, and the detail panel has a section for each, merging a run's execution data rather than dumping it. In the simple style each has a category of its own, `transcription` and `speech`, in place of `AI`, with its voice, speakers and language under "How it works" and a speech step's text under "What is spoken". `StepCategory` gains both members, so a table keyed by it must place them. `./graph` adds `audioStepFacts`, `audioStepChips` and the `AudioStepFacts`, `AudioStepChip` and `SpeechVoiceSource` types, and `PipeCardPayload` gains `audio`. See [docs/static-graph.md](docs/static-graph.md#pipetranscribe-and-pipespeechgen).
- **The kernel's audio player, transcript view and spoken result through the form entries**: `./form/react` carries the kernel's `AudioPlayer` (`AudioPlayerProps`, `AudioPlayerHandle`), `TranscriptView` (`TranscriptViewProps`) and `ResultEnvProvider`'s `transcriptRecording` (`TranscriptRecording`, `TranscriptRecordingFor`), and `./form` the transcript readers such as `readTranscriptContent`, so a host draws a recording or a transcript outside a result view without naming the kernel; a spoken result is drawn by `StuffViewer`. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#a-recording-a-transcript-and-a-spoken-result).

### Changed

- **`@pipelex/mthds-form` ^0.48.0 (Breaking)**: the form kernel's range moves from `^0.47.0` to `^0.48.0`, whose result view plays every recording, draws a transcript beside its recording's player and says a generated speech's voice is AI, and whose audio input shows a recording's length and plays it. Its `FieldStrings` gains the keys of the audio input, the player, the transcript and a spoken result, so a host that supplies a complete `FieldStrings` rather than a partial override adds them, and its `SaveFileKind` gains `transcript`. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves to `0.48` with it. `./form/layout-design.mthds` and `./form/layout-sample.mthds` are copied from that release.

## [v0.64.0] - 2026-12-04

### Added

- **PipeTranscribe and PipeSpeechGen in the graph (Breaking)**: a static or run graph holding a transcription step or a speech step validates and draws it on the base operator card, badged `Transcribe` and `SpeechGen`, where the viewer drew its error state in place of the whole graph. `PipeTranscribeBlueprint` and `PipeSpeechGenBlueprint` join `PipeBlueprintUnion` in the runtime's shape, a run view shows both as steps, and the simple style reads both as `AI` steps until their own look is designed. `PipeOperatorType` gains both members, so a table keyed by it must place them. See [docs/static-graph.md](docs/static-graph.md#pipetranscribe-and-pipespeechgen).
- **The `Audio`, `Transcript` and `TranscriptSegment` natives**: the static builder resolves them as natives with their pinned fields, so a binding step can walk a transcript's segments, and an output of `native.Audio` or a concept refining it is file-valued. `data/schema/mthds_schema.json` and the vendored corpus copy are synced from the runtime that adds the audio operators, ahead of its release, and the corpus copy gains the `operator.transcribe`, `operator.speech_gen` and `native.transcript_segment` entries.

### Changed

- **`@pipelex/mthds-form` ^0.47.0 knows the `audio` kind**: the form kernel's range moves from `^0.46.0` to `^0.47.0`, whose kernel takes and shows a recording as a file input and result, so `./form`, `./form/react` and the graph's data panel carry it. `./form/layout-design.mthds` and `./form/layout-sample.mthds` are copied from that release.
- **`mthds` ^0.39.0**: the range of the MTHDS library moves from `^0.38.0` to `^0.39.0`, the release the form kernel above depends on, so a host resolves one copy of it.

## [v0.63.0] - 2026-11-30

### Changed

- **`RunTimeline`'s style switch (Breaking)**: `styleMenu` now shows two icon buttons side by side in the header, one per style, the current one pressed, instead of a button opening a drop-down menu; a host that drove the menu in a test finds a `group` named "Timeline style" holding a `button` per style, named `"<Style>: <what it draws>"` with `aria-pressed`. See [docs/timeline-styles.md](docs/timeline-styles.md).
- **`@pipelex/mthds-form` ^0.46.0 (Breaking)**: the form kernel's range moves from `^0.45.2` to `^0.46.0`, whose inputs in `app` are drawn as the Pipelex Studio canvas draws them and whose file source is now the host's own picker: `RunPanel`'s `fileSource` is a `FilePickerSource` with `renderPicker(request)`, and the kernel's team files sheet, `FileSource`, `FileSourceQuery`, `FileSourcePage`, `FileSourceScope`, `initialScope` and `renderGlyph` are gone. A host passing a listing source passes its own picker instead. `./form/layout-design.mthds` and `./form/layout-sample.mthds` are copied from that release. See [docs/run-form-panel.md](docs/run-form-panel.md#the-teams-files-and-the-methods-examples).

## [v0.62.3] - 2026-11-30

### Added

- **PipeDocGen's `template_role` in the graph**: a document step naming a template role, such as `letterhead`, keeps it in its registry blueprint, static or from a run, and its detail panel shows the role beside the template file, says the step prints on the template the run binds to that role and else on its own source, and, for a run, which template it printed on and why it fell back, with what the run found in the bound template. `data/schema/mthds_schema.json` is refreshed from the runtime that added the field. See [docs/static-graph.md](docs/static-graph.md).

## [v0.62.2] - 2026-11-29

### Changed

- **`@pipelex/mthds-form` ^0.45.2**: the form kernel's range moves from `^0.45.1` to `^0.45.2`, which writes a yes or no as a word, Yes or No in the form's language, in a designed page's `SummaryRow`, `Metric` and `DataTable` cell, where a `SummaryRow` or a `Metric` wrote `false` or `true` and a table cell an English `yes` or `no`, so an unpaid invoice's page no longer reads "Paid false". `./form/layout-design.mthds` and `./form/layout-sample.mthds` are copied from that release.

### Fixed

- **A batch over plumbing has no line in the simple timeline**: a batch whose branch is plumbing, such as a PipeCompose run for each item, is left out of the simple style's checklist like its branch unless the batch states an `activity` of its own, where it was drawn as a line of its own worded by the compose's description, a sentence written for the method's builder. A batch's own activity keeps its line, an activity on its branch does not, as the MTHDS standard never shows a plumbing pipe's activity; a batch with an item in trouble comes back as a line; the branch's type is read off its items before the registry; and a batching step over plumbing is left out of the steps a run has not reached and of a wide parallel's count. `isPlumbingPipe` judges a batch the registry declares by its branch, and `./timeline` exports `isPlumbingBatch` for a batch invocation and `isPlumbingBranch` for a batching step. See [docs/timeline-styles.md](docs/timeline-styles.md).

## [v0.62.1] - 2026-11-29

### Fixed

- **The written-sample method keeps the host's shell**: `@pipelex/mthds-ui/form/layout-sample.mthds` is copied from `@pipelex/mthds-form` `0.45.1`, whose written-sample entry copies the brief's `shell` into the brief it designs from. The copy shipped with `v0.62.0` still copied `style`, the member's name before `0.45.0`, so a producer that named a shell and had no run to read lost it, and the designer drew the page's look itself. The kernel's range moves to `^0.45.1`, which also brings its fixes for a toned choice in a fitted table, a yes or no written as a word in a `Fact` or a `Detail`, and the checks that refuse a literal stating a value the layout never reads.

## [v0.62.0] - 2026-11-29

### Changed

- **`@pipelex/mthds-form` ^0.45.0 (Breaking)**: the form kernel's range moves from `^0.44.0` to `^0.45.0`, so `./form/generative` and `./form/generative/headless` carry its generative layer at that release. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves to `0.45` with it.
- **A designed page draws the method's meaning (Breaking)**: through the kernel, the designer's catalog gains `Amount`, `Meter`, `ToneBadge`, `VerdictHeader`, `ExampleChips`, `ReferencePicker` and `SettingsFold`, which read a number's unit and bounds, a choice's words and tone, a verdict and an input's examples from the method, and `FrameHost.lastValue(path)` lets a host offer a reference input the value it was given last. The brief carries the method's meaning, so `PROMPT_HASH` moves and every stored layout is designed again; `inputBrief` and `resultBrief` take `shell`, the name of the host's page shell, in place of `style`, and `SpecFixture` records `shell` in place of `style`, so `fixtureId` and `fixtureLabel` name a fixture by its shell, `DataTable` names its list with `path` in place of `rows`, and a stored layout naming `rows`, an `AppBar` or a `Footer` is refused. See [docs/generative-layout.md](docs/generative-layout.md).

### Removed

- **The page's chrome and the brand leave `./form/generative` (Breaking)**: `BrandProvider`, `useBrand`, `BrandBar`, `BrandBarProps`, `brandManifestSchema`, `BrandManifest` and `GenerativePage`'s `brand` prop are gone, as are `AppStyleId`, `APP_STYLE_IDS` and `DesignerStyle` from both generative entries, since the host's shell draws the bar, the footer and the brand around the page. A host that drew `BrandBar` draws its own chrome.

## [v0.61.0] - 2026-11-28

### Changed

- **`@pipelex/mthds-form` ^0.44.0 (Breaking)**: the form kernel's range moves from `^0.43.0` to `^0.44.0`, the release on `mthds` ^0.38.0, so a host of this package now carries a single copy of `mthds` where the old kernel kept a nested `mthds@0.34` beside it. A caret below 1.0 does not bridge a minor, so a host that also names the kernel itself moves to `0.44` with it.
- **The run form draws a method's meaning (Breaking)**: through the kernel, a bounded number is a slider, a `rating` a row of steps, an amount carries its currency symbol, a text's `format` picks the browser's email, web address, time or date-and-time input, a `max_length` draws a counter, the method's `examples` are chips that fill the field, a number input takes a decimal at any precision, and the data panel reads a number in its unit, groups and rounds it, and puts a record's verdict first. A host supplying a complete `FieldStrings` rather than a partial override adds the new keys, among them `lengthCounter`, `lengthCounterAria`, `examplesLabel`, `useExampleAria`, `sliderUnset`, `numberLocale` and the `problem*` messages; `runWaitsToFix` takes the count of other refused inputs as a third argument.
- **A value its contract facts refuse holds Run (Breaking)**: readiness judges a filled value against the bounds, lengths and `format` a method states, so `RunPanel` holds Run over such an input and names it as one to correct, beside the empty inputs still needed; a method's `pattern` is judged when a run is attempted, by the gate. A host switching over the kernel's `gateRefusal` handles its new `invalid` arm, and one switching over `ValueProblem` codes handles `not_finite`, a number that is not finite, which JSON would otherwise have sent as `null`.

### Fixed

- **An entry a control cannot write holds Run**: `RunPanel` supplies the kernel's new `FieldEnv.onUnwritableInput`, so a date-time typed at a local time the clocks skip that day, which the control shows while its value stays empty, holds Run with a line saying an entry needs correcting, where an optional input would have gone out omitted while the person saw it filled. A host's own `env.onUnwritableInput` is called beside the panel's, as its `onPreparingFile` is.

## [v0.60.1] - 2026-11-28

### Changed

- **The bundled schema accepts the MTHDS 9.2.0 keys**: `data/schema/mthds_schema.json` is copied from pipelex v0.122.0. A structure field and an expanded input slot gain the contract facts `minimum`, `maximum`, `exclusive_minimum`, `exclusive_maximum`, `min_length`, `max_length`, `pattern`, `format`, `unit`, `aggregate` and `examples`, a concept gains `unit`, an input slot gains `description` and `choices`, a `choices` option may be a `{ value, label, description, tone }` table, every pipe gains `activity`, an operator gains `output_filename`, and a `PipeCondition` outcome or `default_outcome` may be a `{ pipe, label, description, tone }` table. Nothing is removed or renamed, so a bundle the schema accepted is still accepted.
- **The vendored MTHDS Test Corpus**: `data/mthds-corpus/` is copied from pipelex v0.122.0. It gains the entries for contract facts on fields, slots and Number concepts, choice options with words, outcome labels, `activity` and `output_filename`, the invalid entries the runtime refuses as `contract_fact_invalid` and the one naming an undeclared input in `output_filename`, and its vocabulary declares the matching tags and errors; the static sweeps parse and build each new valid entry.

### Fixed

- **The static graph no longer warns on the input-slot keys MTHDS 9.2.0 adds**: a slot table's `description`, `choices` and contract facts (`minimum`, `maximum`, `exclusive_minimum`, `exclusive_maximum`, `min_length`, `max_length`, `pattern`, `format`, `unit`, `examples`) drew an `unknown-input-slot-key` warning saying the runtime refuses the bundle, which pipelex v0.122.0 does not; they are now read past like `hints`. `aggregate`, which the runtime refuses on a slot, still draws the warning. A field's `choices` written as option tables reach the concept's derived `enum` by their `value`, where they were dropped, and a slot table with no `concept` whose keys are slot keys such as `unit` or `description` is no longer reported as a dotted input name.

## [v0.60.0] - 2026-11-28

### Added

- **A step is titled by its `activity`**: a pipe's `activity`, the present-tense phrase a method writes for the person waiting on a run, titles its step in the simple graph style, its decision diamond and detail panel, and its line in the simple timeline, ahead of its description, which remains the fallback; a batch that states one is titled by it in both, on the one step its branch is drawn as and on its "For each" frame. `GraphSpecNode` and `PipeBlueprintBase` take `activity`, the static builder carries it from a `.mthds` file, the validator drops one that is `null`, empty or not a string rather than refusing the spec, and the detailed style's panel shows it under the description. See [docs/graph-styles.md](docs/graph-styles.md) and [docs/timeline-styles.md](docs/timeline-styles.md).
- **A condition's outcomes in the method's words**: `PipeConditionBlueprint` takes `outcome_words` and `default_outcome_words` (`OutcomeWords`: `label`, `description`, `tone`), which the static builder reads from an outcome written as a table (`high = { pipe = "…", label = "…", tone = "caution" }`). The simple graph style labels a decision's arrows by them, its panel shows each outcome's label in its tone with its description, the detailed style's condition panel shows each outcome's label and the outcome a live run took from the condition's `selected_outcome_label`, `selected_outcome_description` and `selected_outcome_tone`, and the simple timeline's decision line shows the label in its tone with the description under it. Every view tones an outcome by one rule, `outcomeTone`: the tone the method states, else neutral for a labelled outcome, else none, never inferred, and a row standing for several outcomes, or a dry run's timeline branch several outcomes share, which reads as the whole branch ("if Approve or Standard check"), takes a tone only when all of them have one and agree (`sharedOutcomeTone`); the timeline's `SimpleOutcome.tone` holds the tone the outcome reads in by that rule. `OUTCOME_TONE`, `isOutcomeTone`, `stepWording`, `outcomeWordsOf`, `outcomeTone`, `sharedOutcomeTone`, `branchOutcomeWords`, `selectedOutcomeWords`, `conditionBranches`, `outcomeArrowLabel`, `outcomeKeysFromTag`, `sameOutcomes`, `outcomeKeyLabel`, `wordsInSentence`, `isFileValuedOutput`, `isPlumbingStep` and `registryConceptLookup` are exported from `./graph`.
- **Tone tokens**: `--positive`, `--caution`, `--negative` and `--neutral`, the names and values the form kernel's `theme.css` uses, colour an outcome's label wherever it is drawn. Their defaults, `OUTCOME_TONE_COLORS`, are declared per theme at zero specificity on the graph's and the timeline's containers rather than in the inline palette, so a host's stylesheet rule on a container wins over them and `paletteColors` wins over both. See [docs/theming.md](docs/theming.md#the-tone-tokens).

### Changed

- **The simple timeline leaves out plumbing (Breaking)**: a PipeCompose, a binding step and a PipeFunc whose output is not a file (`native.Image`, `native.Document` or a concept refining one, followed through the concepts the registry's pipes declare) have no line, unless they failed, are being tried again or are stuck, and are not listed among the steps a run has not reached; a PipeFunc whose output the registry cannot follow keeps its line, as does one whose concept arrives without its `refines` and that no fuller entry of the registry completes, and the entry pipe keeps its line even when it is itself plumbing. A wide parallel counts only the branches it shows, and a pipe whose only children are plumbing is a step. `buildSimpleProgress` takes `showPlumbing: true` to keep every step, and the detailed style still draws every invocation.
- **A simple line says where its title came from (Breaking)**: `SimpleProgressLine.titleFromDescription` is replaced by `titleSource`, a `WordingSource` (`activity`, `description` or `code`), `JoinedTitle` is `{ title, source }`, and `SimpleOutcome` carries `label`, `description` and `tone`, `null` when the outcome table gives none.
- **A decision's rows are identified by their branch (Breaking)**: the simple graph style's `SimpleOutcome` carries `target`, the pipe its outcomes lead to or `fail` or `continue`, and `outcomes`, the keys it stands for with `null` for the default outcome, and a decision's arrow carries the same `outcomes` as `GraphEdge.outcomes`. Two branches whose labels read alike are each followed by their outcome keys ("Check (high)", "Check (low)"). An arrow is matched to its branch by the fully resolved reference of its pipe, a dependency's included, and read off its static graph's outcome tag when no single branch answers.
- **`mthds` ^0.38.0 (Breaking)**: the dependency's range moves from `^0.34.0` to `^0.38.0`, the release carrying the MTHDS 9.2.0 standard, whose types are tighter (`choices` a list of strings, `examples` a non-empty tuple, a closed `ContractFormat`). A caret below 1.0 does not bridge a minor, so a host still on `mthds` 0.34 gets a second copy nested under this package, as `@pipelex/mthds-form`, which still takes `^0.34.0`, keeps one for itself until it moves; this package reads only the `Problem` type from `mthds/errors`, which did not change.

### Fixed

- **A decision's row leads to its own branch**: the simple graph style's decision panel found the arrow a row leads to by its label, so two outcomes sharing a label, or a label that read like two outcomes joined, linked a row to another branch's step and gave two rows one React key; a row now finds its arrow by the outcomes it is taken on and is keyed by its branch.
- **An outcome named `default` is the method's own**: a condition whose outcome map has a key `default` had that outcome read as its default outcome, labelled "Otherwise" and given the default outcome's words; it now reads as itself ("Default", or its own label).
- **The detailed condition panel highlights the outcome taken, the default included**: the row of the outcome a live run took is picked by the value its expression rendered and the pipe it ran, so the default outcome's row is highlighted when the default was taken, and an outcome sharing that pipe is not.

### Removed

- **`outcomeLabel` (Breaking)**: the helper is gone from `./graph`; `outcomeKeysFromTag` reads a static graph's outcome tag and `outcomeArrowLabel` words the outcomes, in the labels the condition gives them where it has a blueprint.
- **`pipeTitle` (Breaking)**: the helper is gone from `./graph`; `stepWording` titles a step by its `activity`, else its description, else its humanized code, and says which in `source`.

## [v0.59.0] - 2026-11-28

### Added

- **`AppStyleId` and `APP_STYLE_IDS` from `./form/generative/headless` and `./form/generative`**: the style ids `inputBrief` and `resultBrief` take (`quiet`, `soft`, `editorial` and `bold`), which a host imported from `./form/brand` before, now come through the kernel's generative entries this package re-exports.

### Changed

- **The form kernel moves to `@pipelex/mthds-form` ^0.43.0 (Breaking)**: the dependency range moves from `^0.42.3`, which a caret below 1.0 does not bridge, so a host resolves the 0.43 kernel through this package and a host that also names the kernel itself moves to `^0.43.0` to keep one copy. The kernel's `theme.css`, which a host resolves through this package, now defines the status colour tokens `--positive`, `--caution`, `--negative` and `--neutral`, each with a light and a dark default a host overrides like any token; no control reads them yet.

### Removed

- **The `./form/brand` entry (Breaking)**: `@pipelex/mthds-ui/form/brand`, which re-exported the form kernel's `./brand` entry (`deriveBrandRoles`, `deriveStyleRoles`, `APP_STYLES`, `TYPEFACES`, the brand contract and its compiler), is gone, as is the kernel entry it re-exported; producing and checking a brand, and deriving roles from a team's colours or style, are the host's, which writes the results onto the tokens the controls read (docs/run-form-panel.md, "Brand ink, and a team's own colours").

## [v0.58.3] - 2026-11-26

### Added

- **A converted Office document on another origin is drawn from the host's bytes, through `@pipelex/mthds-form` ^0.42.3**: when a host's `resolveDocumentPdf` answers `ready` with a PDF on another origin, such as a presigned storage link, and the host also passes `loadBytes` and `pdfWorker` to `GraphViewer` or `StuffResultPanel`, the data panel draws that PDF page by page, asking `loadBytes` with the answer's URL, where it used to show the document as unavailable; a host's `loadBytes` must therefore accept the URLs of its own `ready` answers. `DocumentPdfAnswer`'s `failed` member, re-exported from `./form/react`, takes `final: true` for a document asking again cannot help, and the preview then offers no Try again. The range also brings the kernel's 0.42.1 to a host whose lockfile held 0.42.0: the picture viewer and the form's sheets and dialogs lay themselves out in the part of a chat host's frame on screen rather than against its whole viewport. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#pictures-and-pdfs).

## [v0.58.2] - 2026-11-25

### Fixed

- **A pipe's run status follows the palette**: the status dot and label on a detailed-style card, the status in the detail panel and a condition's chosen outcome painted fixed colours (`#50FA7B`, `#FF5555`, `#8BE9FD`, `#6272a4`) whatever the theme or the host's `paletteColors`. They now read `--color-success`, `--color-error`, `--color-accent` and `--text-dim`, and the chosen outcome's row `--color-success-bg`, with the old colours as fallbacks outside a viewer, so a host's palette re-themes them. In the dark theme succeeded, failed and running keep their colours, while scheduled, skipped and canceled turn from blue-violet to the palette's slate `--text-dim` and the chosen outcome's row takes the palette's stronger success ground; the light theme takes its darker states throughout.

## [v0.58.1] - 2026-11-25

### Added

- **`RunPanel` takes `paletteColors`**, sparse overrides of its palette merged per key over `theme`'s, the same map `GraphViewer` takes as `config.paletteColors` and `RunTimeline` as `paletteColors`. The palette is set inline on the panel's `<form>`, so a host could not recolour the panel's container, header, footer, focus ring or error summary from a stylesheet; now it passes the map it gives the graph and gets one look across the three. The Run button keeps its literal colours and is restyled from a stylesheet, as before. See [docs/run-form-panel.md](docs/run-form-panel.md#the-theme-bridge-and-the-hook-for-overriding-tokens).

## [v0.58.0] - 2026-11-24

### Changed

- **`RunPanel`'s file fields preview through the result view's file settings, through `@pipelex/mthds-form` ^0.42.0 (Breaking)**: the kernel's range moves from `^0.41.0` to `^0.42.0`, which a caret below 1.0 does not bridge. `FieldEnv`, and so `RunPanel`'s `env`, takes the `loadBytes`, `pdfWorker` and `openExternal` a host hands `GraphViewer`, and with `pdfWorker` a file field draws a PDF's pages, a dropped one from its own bytes and a stored one through `loadBytes`; a PDF is never previewed in an `<object>` any more, and without `pdfWorker` it is a compact card with its format and size or its link, so a host that relied on the browser's PDF viewer in the form passes `pdfWorker`. A dropped picture and each camera page paint from a `data:` URL rather than a `blob:` one, so a host whose frame policy refuses `blob:` images shows them. `FieldEnv.resolveUrl` is typed by the new `FormResolveUrl`, re-exported from `./form/react`, the result view's synchronous `ResolveUrl` or an asynchronous resolver, so one function serves the form and the graph. See [docs/run-form-panel.md](docs/run-form-panel.md).

### Fixed

- **An HTML result's links open beside it, in the graph's data panel and every result view a host draws through `./form/react` (Breaking)**: a `native.Html` page's links are rewritten before it is framed, so a link to another site or a relative one opens in a new tab, an in-page `#` link scrolls the frame, a link of another scheme than `http:`, `https:` and `mailto:` loses its `href`, and a meta refresh is removed, where a click used to load the other page inside the frame; the frame is sandboxed with popups allowed, and a page that moves its frame twice is replaced by a notice. A host that supplies a complete `FieldStrings` rather than a partial override adds the kernel's `pageLeftFrame`. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#pictures-and-pdfs).

## [v0.57.0] - 2026-11-22

### Added

- **A PDF the graph's data panel cannot frame is drawn from the host's bytes, through `@pipelex/mthds-form` ^0.41.0 (Breaking)**: the kernel's range moves from `^0.40.0` to `^0.41.0`, which a caret below 1.0 does not bridge, and `GraphViewer` and `StuffResultPanel` take the kernel's `loadBytes`, `pdfWorker` and `openExternal` and install them on the panel's own result provider, so a PDF served from another origin, such as a presigned storage URL, is drawn page by page with pdf.js when the host reads its bytes and names pdf.js's worker, and its links leave through `openExternal` when the view cannot open a tab. `./form/react` re-exports `LoadBytes`, `BytesRequest`, `PdfWorkerConfig`, `PdfWorkerSource`, `OpenExternal`, `useLoadBytes`, `usePdfWorker`, `useOpenExternal`, `PDF_PAGES_MAX_BYTES`, `PDF_PAGES_MAX_PAGES` and `PDF_PAGES_MAX_IMAGE_PIXELS`, and a host that supplies a complete `FieldStrings` adds the kernel's `pdfPageNotDrawn` and `pdfPagesContinue`. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#pictures-and-pdfs).
- **`@pipelex/mthds-ui/pdf-layers.css`**: the text and annotation layer styles of the pages the kernel draws, for a host with Tailwind 4 that supplies `loadBytes`, imported beside `@pipelex/mthds-ui/tailwind.css` without naming the kernel; `form-kernel.css` already carries them for a host without Tailwind. See [docs/run-form-panel.md](docs/run-form-panel.md#a-host-with-tailwind-4).

### Changed

- **The package needs Node.js 22.13 or later (Breaking)**: `engines.node` is `>=22.13`, the kernel's own floor since it brings `react-pdf`, whose `pdfjs-dist` requires it.

## [v0.56.0] - 2026-11-21

### Changed

- **The bundled schema checks a structure field's `item_type` and `value_type` (Breaking)**: `data/schema/mthds_schema.json` is copied from pipelex v0.110.0. A concept structure field's `item_type` or `value_type` must now be one of `text`, `list`, `dict`, `integer`, `boolean`, `number`, `date`, `datetime`, `time`, `concept` or `Any`, where the schema accepted any string, so a bundle declaring another value is no longer accepted. Nothing is added or renamed. The vendored MTHDS Test Corpus in `data/mthds-corpus/` is pipelex v0.110.0's, whose structured-output entry now names its list items with `item_type = "concept"` and `item_concept_ref`.

### Fixed

- **A description-only concept input is runnable from `RunPanel` again, through `@pipelex/mthds-form` ^0.40.0 (Breaking)**: the kernel's range moves from `^0.39.0` to `^0.40.0`, which a caret below 1.0 does not bridge, so an input whose concept declares only a description (`Topic = "A subject to write about"`), refines one or carries a `label` intent is sent as `{text: "…"}`, where the panel sent the bare string and the run gate refused every value with `'topic' must be object` ("This value couldn't be used as Topic."). Such a value read back from a run, and such a result in the graph's data panel, may also be a stored reference, kept and shown as a stored text as for `native.Text`. The range also brings the kernel's 0.39 patches to a host whose lockfile held 0.39.0: the run gate validates without `eval`, so it runs under a Content Security Policy refusing `'unsafe-eval'` and `ajv` is no longer installed, a document input takes Word, Excel, PowerPoint and CSV files, and every preview starts open, so a host's `resolveUrl` and `resolveDocumentPdf` are called as it mounts rather than on a click.

## [v0.55.1] - 2026-11-19

### Fixed

- **The simple style's detail panel describes a text as a text**: under "What it contains", an input or a result whose concept is `Text`, `Markdown`, `Html` or `JSON`, or refines one, no longer lists the members of the form in which such a value travels as a reference to storage (URL, size, MIME type and preview), which the schema of these natives carries since pipelex 0.106.0. A concept with a structure of its own still lists every field it declares, one called `url` included, and the other natives keep their members. See [docs/graph-styles.md](docs/graph-styles.md#the-detail-panel).

## [v0.55.0] - 2026-11-17

### Changed

- **The bundled schema describes `sheet_range`**: `data/schema/mthds_schema.json` is copied from pipelex v0.108.0. A `PipeStructure` gains the optional `sheet_range`, with an optional `sheet` and `header_row`, which reads a plain range on a worksheet holding no Excel Table, and a `PipeDocGen` gains a `sheet_range` that also names, in its required `list`, the list of records filling the range. Nothing is removed or renamed, so a bundle the schema accepted is still accepted.

### Security

- **A document is framed only from the host's own origin, through `@pipelex/mthds-form` ^0.39.0 (Breaking)**: the kernel's range moves from `^0.38.0` to `^0.39.0`, which a caret below 1.0 does not bridge, so the graph's data panel, and every result view a host draws through `./form/react`, previews a document in a frame only when the host's `resolveUrl` or `resolveDocumentPdf` answered it on the page's own origin, as a root-relative path or an absolute URL there. A URL the payload names, a third party's `https:` PDF included, a resolver's answer on another origin, such as a CDN or a presigned storage URL, and a resolver that hands the payload's URL back unchanged all show the document as its link, with no Preview, so a method can no longer draw someone else's page inside the host's. A host that wants its documents previewed serves them on its own origin. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#pictures-and-pdfs).

## [v0.54.0] - 2026-11-17

### Added

- **`RunPanel`'s file inputs take photos on a touch screen**: wherever the panel can store a file, an empty document or image input, and each row of a list of them, shows the kernel's "Take photo", which stores a document's pages as one PDF, or an image's photo as a JPEG, through the panel's upload like a dropped file; on a computer nothing changes. `./form` exports `takesPhotos(field)`, and a host supplying a complete `FieldStrings` rather than a partial override adds `takePhoto`, `takePhotoAria`, `addPage`, `photoPage`, `photoImage`, `photoDocument`, `retakePhoto`, `removePhoto`, `readingPhoto`, `photoUndecodable`, `photoNotKept`, `photoPagesChip` and `photoChip`. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **A file the camera is still making holds `RunPanel`'s Run button**: the panel supplies the kernel's `FieldEnv.onPreparingFile` and counts each report as an upload in flight, so a list of files or an optional file input no longer lets a run go out while its photographed file is still being made. A host's own `env.onPreparingFile` is called beside the panel's, as its `uploadingIds` joins the panel's set, and `useMethodForm` from `./form/react` returns the same as `preparingIds` and `preparingFile`. See [docs/run-form-panel.md](docs/run-form-panel.md).

### Changed

- **`@pipelex/mthds-form` ^0.38.0 (Breaking)**: the kernel's range moves from `^0.37.0` to `^0.38.0`, which a caret below 1.0 does not bridge, so a host resolves the kernel's camera only through this release. Its `useMethodForm` counts a file being made in `uploading`, `ready` and `touched`, so a host driving its own form sees `uploading` true and `ready` false while a photo is read; `PROMPT_HASH` stays `30cf9bc059f6`, so no stored layout goes stale. See [docs/run-form-panel.md](docs/run-form-panel.md).

## [v0.53.2] - 2026-11-17

### Changed

- **The bundled schema describes the spreadsheet-reading `PipeStructure` and the workbook-editing `PipeDocGen`**: `data/schema/mthds_schema.json` is copied from pipelex v0.107.0. A `PipeStructure` gains the optional `table` and `row_field`, which read an Excel Table or a CSV file into a list of records, and a `PipeDocGen` gains the optional `template_input`, `table_fill` (`replace`, `append` or `update`), `match_on`, `match_row` and `cells` (`fill_empty` or `overwrite`), which return an edited copy of a workbook supplied as a run input. Nothing is removed or renamed, so a bundle the schema accepted is still accepted.

### Fixed

- **A document step that fills a workbook the run supplies prints from a template file**: a `PipeDocGen` step with `template_input`, which fills the workbook a run is given, read as printing "auto-layout" in a static graph, since the bundle reader dropped the field. The reader now keeps `template_input` and `table_fill` on the step's blueprint, and the detail panel names the source a template file, as the runtime does, with the input and the fill as their own rows. See [docs/static-graph.md](docs/static-graph.md).

## [v0.53.1] - 2026-11-16

### Fixed

- **A stored text nested in a value shows in the graph's data panel**: a text the runtime stored inside another value, such as a `Page[]` whose `text_and_images.text` arrives as its reference, read as "Not provided" in the panel, since the kernel's page view reads a page's text only when it arrived inline. Given `loadText`, the panel now loads every stored text in the opened node's value with the kernel's `loadStoredValues`, showing the value as it came, with a line saying its stored texts are being loaded, until the texts are read and then with them inline, keeps them on screen when a host hands it a new value of equal content while showing changed content as it came, reads nothing for a value holding none, and reads afresh when a node whose read failed is opened again. A text it could not read keeps its reference, and the whole-result Download, which loads the texts again itself, says how many it could not load. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#stored-texts).

## [v0.53.0] - 2026-11-16

### Added

- **`loadText` on `GraphViewer`, `StuffResultPanel` and `RunPanel`**: a host whose runtime stores large texts passes the form kernel's `loadText` (`(url) => Promise<string>`), and a `Text`, `Markdown`, `Html` or `JSON` value that arrives as its stored reference, `{url, size, mime_type, preview}`, shows its start and size in the graph's data panel until the host's text arrives, then the value as if it had arrived inline; the panel loads it when its node is opened, never while the graph draws. `RunPanel` hands it to every control as `env.loadText`, so an input holding a stored text offers "Edit the text", and a host rendering the result view itself passes it to `ResultEnvProvider` from `./form/react`, which also exports `useLoadText`, while `./form` exports `LoadText`, `loadStoredValues` and the readers of a stored value. A host that supplies a complete `FieldStrings` rather than a partial override adds the kernel's `storedTextLoading`, `storedTextStart`, `storedTextUnloaded`, `storedTextHeld`, `storedTextEdit`, `storedTextReplace`, `storedTextEditFailed` and `storedTextsNotLoaded`. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#stored-texts).

### Changed

- **`@pipelex/mthds-form` ^0.37.0 (Breaking)**: the kernel's range moves from `^0.36.0` to `^0.37.0`, which a caret below 1.0 does not bridge, so a host resolves the kernel's 0.37.0, the release that reads stored texts and carries their eight strings, only through this release. The same kernel names a text's wrapper by its concept, so a `native.Text` input still goes out as `{text}` against a runtime whose text schema declares the stored reference's members beside `text`. `PROMPT_HASH` stays `30cf9bc059f6` and `./form/layout-design.mthds` and `./form/layout-sample.mthds` are the same methods, so no stored layout goes stale by its hash. See [docs/run-form-panel.md](docs/run-form-panel.md).

## [v0.52.0] - 2026-11-10

### Added

- **`resolveDocumentPdf` on `GraphViewer` and `StuffResultPanel`**: a host that can make a PDF of a document the browser cannot render, such as a Word, Excel or PowerPoint file, passes the form kernel's `resolveDocumentPdf` (`(url, { filename, mimeType }) => AskDocumentPdf | undefined`), and that document in the graph's data panel offers its Preview toggle and opens onto the PDF's pages, the kernel asking the host only when a reader opens it; a host that passes nothing sees no change. It goes on the panel's own result provider beside `resolveUrl`, since a provider set around the graph does not reach the panel, and a host rendering the result view itself passes it to `ResultEnvProvider` from `./form/react`, which also exports `ResolveDocumentPdf`, `AskDocumentPdf`, `DocumentPdfAnswer`, `DocumentPdfRequest` and `useResolveDocumentPdf`. A host that supplies a complete `FieldStrings` rather than a partial override adds the kernel's `documentPdfPreparing`, `documentPdfFailed` and `documentPdfUnavailable`. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#pictures-and-pdfs).

### Changed

- **`@pipelex/mthds-form` ^0.36.0 (Breaking)**: the kernel's range moves from `^0.35.0` to `^0.36.0`, which a caret below 1.0 does not bridge, so a host resolves the kernel's 0.36.0, the release that carries `resolveDocumentPdf` and its three strings, only through this release. `PROMPT_HASH` stays `30cf9bc059f6` and `./form/layout-design.mthds` and `./form/layout-sample.mthds` are the same methods, so no stored layout goes stale by its hash. See [docs/run-form-panel.md](docs/run-form-panel.md).

## [v0.51.0] - 2026-11-08

### Added

- **`@pipelex/mthds-ui/form/layout-sample.mthds`**: the designer method's entry for a result page with no run to read, whose pipe `layout_sample.design_from_written_sample` invents one state of the result and designs from it. A producer sends this file with `./form/layout-design.mthds`, and leaves `state` `undefined` in `resultBrief`, which then omits `sample_state`. The build copies it from the kernel, and `make smoke-pack` holds the copy to the kernel a consumer installs, byte for byte. See [docs/generative-layout.md](docs/generative-layout.md#a-result-page-with-no-run-to-read).
- **`writtenSampleOf` and `WrittenSample` in `./form/generative` and `./form/generative/headless`**: `writtenSampleOf(field, text)` parses a sample the designer wrote, a code fence around it tolerated, and answers `{ state, problems }`, what it gets wrong against the result's descriptor. It never throws, and a sample with problems never blocks a layout. See [docs/generative-layout.md](docs/generative-layout.md#a-result-page-with-no-run-to-read).

### Changed

- **`@pipelex/mthds-form` ^0.35.0 (Breaking)**: the kernel's range moves from `^0.34.0` to `^0.35.0`, which a caret below 1.0 does not bridge, so a host resolves the kernel's 0.35.0 only through this release. `PROMPT_HASH` stays `30cf9bc059f6` and `./form/layout-design.mthds` is the same method, so no stored layout goes stale by its hash. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **The file field and the optional mark speak in sentences (Breaking)**: the default `dropOrBrowse` is "Choose a file or drop it here", `dropFilesOrBrowse` "Choose files or drop them here", `pasteUrlInstead` "Paste a link instead" and `optionalBadge` "Optional", in English and French alike, so a host that finds a control by its English name, in a test for instance, updates it. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **The controls' chrome in the `app` presentation**: the optional mark is the word "Optional" in the page's face, a list's count, its row numbers and a file field's formats are in the page's face rather than in mono, an empty list shows its Add button alone, the Add button is a hairline row, and a description that only restates its label is left out. `studio` keeps its mono, its dashed slot and every description. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **A designed page fits the width it is given (Breaking)**: `GenerativePage`'s root is a query container and the composer's and the result page's components lay out by its width, with one threshold of 512 pixels, where they used the viewport's, so a page in a narrow pane on a wide screen lays out for the pane and a host places the page in a box sized from outside. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).
- **A generative page renders the kernel's controls in `app`**: `GenerativePage` mounts the `app` presentation around the page rather than inheriting the host's, so a delegated field reads with the app's label and chrome and a layout's `Select`, `Radio` and `Segmented` word their options; a new `presentation` prop takes `studio` for a builder's preview. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).

### Fixed

- **The date input reads as empty when it is, and its calendar follows a dark page**: its empty face is muted until a whole date is entered, and under `.dark` the browser's calendar icon and the calendar it opens are dark. See [docs/run-form-panel.md](docs/run-form-panel.md).

## [v0.50.0] - 2026-11-08

### Added

- **`useCheckedField`, `CheckedField` and `RevealPanel` in `./form/generative`**: a host's own control that carries checks calls `useCheckedField(path, config)` in place of json-render's `useFieldValidation`, so its checks hold the run only while it is mounted and combine with those of any other control bound to the same path, and it attaches the `focusRef` the returned `CheckedField` carries to the element a refused run should focus; a host's own component that hides part of a page wraps each hidden panel in `<RevealPanel open={…}>`, so a refused run reaches it. All three stay off `./form/generative/headless`, which a server imports. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).
- **`layoutCheck` in `./form/generative` and `./form/generative/headless`**: `layoutCheck(spec, { frame, descriptor })` answers `{ problems, checksFailed }`, the problems `layoutCheckProblems` returns beside a flag saying that no repair of the layout can help, because a check itself threw or the frame or the descriptor handed over is not one, so a producer stops there rather than paying the repair pass. See [docs/generative-layout.md](docs/generative-layout.md#the-designer-method).

- **`framed` on `StuffViewer` and `ResultEnvProvider` in `./form/react`**: a host that draws a result inside a panel of its own says so, and a table of records then draws no outline of its own inside it, keeping its header band and row rules; a host that sets nothing renders as before. The wrapper that outlines a field in error in the `app` presentation carries `data-error-outline`, for a host's stylesheet or test to find the mark. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#a-result-inside-a-hosts-own-panel).

### Changed

- **`@pipelex/mthds-form` ^0.34.0 (Breaking)**: the kernel's range moves from `^0.32.0` to `^0.34.0`, which a caret below 1.0 does not bridge, so a host resolves the kernel's 0.33.0 and 0.34.0 only through this release. `PROMPT_HASH` stays `30cf9bc059f6` and `./form/layout-design.mthds` is the same method, so no stored layout goes stale by its hash. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **`FieldStrings` gains `runWaitsFor` (Breaking)**: a `Composer`'s action row names the fields the run still needs, worded by `runWaitsFor(names, more)`, and a host supplying a complete `FieldStrings` rather than a partial override adds it.
- **Focus and error marks in `RunPanel` and on a designed page (Breaking)**: the toggle, the switch, a file field's drop target and a produced page's buttons draw a 2px outline in `--ring` with a 1px gap, a field in error in the `app` presentation is a 1px `--destructive` outline 4px off it, and a structure's card or rule in error is solid `border-destructive`, so a host's visual references for a focused or refused control move. See [docs/run-form-panel.md](docs/run-form-panel.md#the-theme-bridge-and-the-hook-for-overriding-tokens).
- **`soft` and `bold` lift their dark `field` (Breaking)**: `deriveStyleRoles` returns a dark `field` a step lighter than its panel where both styles returned `background`, so a host writing `field` onto `--input` sees that fill move. See [docs/run-form-panel.md](docs/run-form-panel.md#a-teams-style-and-typeface).
- **The layout checks refuse more, so a stored layout may fall back to the plain form (Breaking)**: `validateAgainstCatalog` and `layoutFits` refuse a layout offering nothing of a required structure whose members are all optional, an expression key json-render would not resolve, a fixed-set prop nested inside another unless written as a literal, a named slot the component does not declare, a `ProportionBar` amount or `total` that does not read as a number, and a `root` or a child that is not a text key; and a `layoutCheck` with an unknown frame or a misshapen descriptor sets `checksFailed`. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).
- **A produced page formats in en-GB (Breaking)**: `DataTable`, `Metric`, `ProportionBar` and `DateText` share one formatter, so a compact `Metric` reads "1.3m" rather than "1.3M" and an amount in USD reads "US$5"; a host asserting on a page's words updates them. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).
- **A vertical `Stack` asked to centre gains a DOM wrapper (Breaking)**: its children share one column centred by an outer `div`, so a host's selector or test that reads them as direct children of the element it draws finds that column between them. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).

## [v0.49.0] - 2026-11-08

### Added

- **`@pipelex/mthds-ui/form/generative/headless`, the generative layer for a server**: the new entry re-exports the kernel's `./generative/headless` entry wholesale, the designer's catalog and the frames, the brief, the concepts, `PROMPT_HASH`, `seedLine`, the JSONL compiler and the checks (`validateAgainstCatalog`, `layoutFits`, `layoutProblems`, `layoutCheckProblems`, `REPAIR_ATTEMPTS`), with no React and no `"use client"` directive, so a server component or a server action produces and checks a layout, which it cannot through the client-only `./form/generative`. `./form/generative` still carries every one of these functions, so no client import moves. See [docs/generative-layout.md](docs/generative-layout.md#which-entry-where).
- **`BrandBar` and `onElementError` in `./form/generative`**: `BrandBar` draws the brand's bar, the logo pair, the app's name, links and a tag, for a host to set as its own chrome inside a `BrandProvider`, and `GenerativePage` takes `onElementError(error, { type, componentStack })`, called once for each element that throws after it has been dropped from the page, so a host can fall back to its plain form; `ElementErrorHandler` and `ElementErrorInfo` are exported beside it. The same entry now carries the kernel's frames (`designerCatalog({ frame })`, `frameCatalog`, `FrameHostProvider`), the repair pass's `layoutCheckProblems` and `createStateStore`. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).

### Changed

- **`@pipelex/mthds-form` ^0.32.0 (Breaking)**: the kernel's range moves from `^0.30.0` to `^0.32.0`, which a caret below 1.0 does not bridge, so a host resolves the kernel's 0.32.x only through this release, and with it what the kernel's 0.31.0, which no release of this package carried, changed. `PROMPT_HASH` moves and `./form/layout-design.mthds` is the new method, so every layout stored under the previous hash is stale and renders as the plain form until it is designed again; `validateBrandTokens` in `./form/brand` refuses a brand whose `--muted-foreground` reads under 3:1 on its `--input`, or whose `--destructive` reads under 3:1 on its `--background` or `--card`; the graph's data panel draws and says the stuff's name over a result whose descriptor carries a root `title`; and an off switch's track is drawn in `--muted-foreground`. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **The layout checks refuse more, so a stored layout may fall back to the plain form (Breaking)**: `validateAgainstCatalog` accepts the `run` action only directly under a `press` or a `submit` and refuses it on an edit, under a `watch` or in an `onSuccess` or `onError` chain, `layoutCheckProblems` asks for a run under some element's `on.press`, a `Picture` whose path is an expression is refused, and `layoutFits` refuses a repeat or a list prop bound to something that is not a list. A host whose stored layout relied on a newly refused shape renders the plain form for it until it is designed again. See [docs/generative-layout.md](docs/generative-layout.md#rendering-a-stored-layout).
- **`UploadedFile` in `./form/react` is the kernel's (Breaking)**: `RunPanel`'s `uploadFile` resolves to the kernel's `UploadedFile`, the stored file's URL alone or `{ url, filename }`, the type the kernel's `MethodForm` takes, and the panel names a value after the dropped file when the upload gave no name. The panel's own narrower `UploadedFile` is gone: it shadowed the kernel's in `./form/react`, so a host typing `MethodForm`'s `uploadFile` through this package got the panel's type, and code reading `.url` off a value typed `UploadedFile` now narrows the string case first. See [docs/run-form-panel.md](docs/run-form-panel.md).

## [v0.48.0] - 2026-11-07

### Added

- **App styles and typefaces in `./form/brand`**: `@pipelex/mthds-ui/form/brand` carries the kernel's `APP_STYLES`, `APP_STYLE_IDS`, `TYPEFACES`, `deriveStyleRoles`, `isAppStyle`, `isTypeface` and `resolveRoleColor`, so a host turns a team's style (`quiet`, `soft`, `editorial` or `bold`) and typeface into the faces, heading weight and tracking, radius, panel and call-to-action treatment they set, returned as roles it writes onto the tokens the controls read: the body face onto `--font-sans` and the radius onto `--radius`, and the rest onto optional tokens the controls now read (`--font-heading`, `--heading-weight`, `--heading-tracking`, and a designed page's `--panel-fill`, `--panel-edge`, `--panel-edge-width`, `--panel-shadow` and `--action-shadow`), each falling back to what the control painted before; `quiet` with no typeface sets nothing, and `deriveBrandRoles` takes an optional third argument naming the other surfaces accent text sits on. See [docs/run-form-panel.md](docs/run-form-panel.md#a-teams-style-and-typeface).

### Changed

- **`@pipelex/mthds-form` ^0.30.0 (Breaking)**: the kernel's range moves from `^0.29.0` to `^0.30.0`, which a caret below 1.0 does not bridge, so a host reaches the kernel's 0.30.0 only through this release. A Tailwind 4 host that already defines `--font-heading` sees the kernel's headings and a structure's name in the form take that face; a structure nested in the form hangs its fields from a rule rather than a second card, and every control a finger taps is 44 pixels tall below `sm`; and in the `app` presentation the graph's data panel no longer draws a stuff's name over a text that opens with a heading of its own, saying the name to assistive technology instead, and with no title beside it the Download moves from the panel's top right to the result's foot, while `studio` keeps every title. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#the-heading-in-either-presentation).

## [v0.47.0] - 2026-11-07

### Added

- **`./form/generative`, the kernel's generative layer**: `@pipelex/mthds-ui/form/generative` re-exports the form kernel's `./generative` entry wholesale, so a host shows a method's form or its result as a designed page through this package and never names the kernel: `GenerativePage` renders a stored layout over the kernel's controls, `specFromJsonl` compiles the JSONL a layout is stored as, `validateAgainstCatalog`, `layoutFits` and `PROMPT_HASH` decide whether it can be rendered, and `designerCatalog`, `inputBrief` and `resultBrief` build what the designer method is handed. It is a client module, as the kernel's entry is, so in a host running React Server Components its functions run in client code or a plain Node process, never in a server component or a server action. See [docs/generative-layout.md](docs/generative-layout.md).
- **The designer method, as a file**: `@pipelex/mthds-ui/form/layout-design.mthds` is the kernel's `layout-design.mthds`, the bundle whose `design_layout` pipe produces a layout, which a producer reads as text and hands to a runner. A host resolves it from its own code under every install layout, pnpm's included, where it cannot resolve the kernel itself. The build copies it from the kernel, and `make smoke-pack` holds the copy to the kernel a consumer installs, byte for byte, because the kernel's `PROMPT_HASH` names that file. See [docs/generative-layout.md](docs/generative-layout.md#the-file-is-a-copy-and-what-keeps-it-the-kernels).

### Changed

- **`@pipelex/mthds-form` ^0.29.0 (Breaking)**: the kernel's range moves from `^0.28.0` to `^0.29.0`, which a caret below 1.0 does not bridge, so a host reaches the kernel's 0.29.0 only through this release. With it, `./form` carries `humanizeEnumValue`, which words one enum code (`HIGH_RISK` → "High risk"), `enumValueLabeler`, which words one enum's values and falls back to the codes when two would read the same, and `humanizeFieldName`, so a host drawing a choice of its own words its options as the kernel's controls do, with no React; and a designed page's `Select`, `Radio` and `Segmented` show each option in those words in the `app` presentation, while `studio` keeps the codes. Nothing a host renders through `RunPanel` or `GraphViewer` changes.

## [v0.46.0] - 2026-11-05

### Added

- **`RunPanel` takes the controls' picker sources**: `fileSource` is typed `FilePickerSource` and `exampleSource` `ExamplePickerSource`, the shapes the kernel's controls take, so a host draws a file row's glyph with `renderGlyph` and an example row's second line with `renderDetail` through the panel, and a source typed over the host's own rows fits as it does for the kernel's own form. Every `FileSource` and `ExampleSource` a host already passes still fits. See [docs/run-form-panel.md](docs/run-form-panel.md#the-teams-files-and-the-methods-examples).

### Changed

- **`@pipelex/mthds-form` ^0.28.0 (Breaking)**: the kernel's range moves from `^0.27.0` to `^0.28.0`, which a caret below 1.0 does not bridge, so a host reaches the kernel's 0.28.0 only through this release. With it, `ExampleSource`, re-exported from `./form` and `./form/react`, gains `open(example, fill)`, which puts Open first in each row's menu of the examples list and hands the host the example with `fill`, the row's own choice of it, so a source given to `RunPanel` with `open` gets the Open item and its `fill` resets the panel as choosing the row does; and `./form/react` carries the kernel's new `ExamplePickerSource`, an `ExampleSource` with an optional `renderDetail(example, fields)` drawn under a row's name and read with it, which `FillWithExample`, `MethodForm` and `useMethodForm` take. `open`, `rename` and `delete` are declared as optional methods, so a source typed over the host's own example or written as a class compiles under `strictFunctionTypes`, a `renderGlyph` or `renderDetail` returning an array of nothing draws nothing, and `FieldStrings` gains `openExample`, in English and French, so a host supplying a complete `FieldStrings` adds it. See [docs/run-form-panel.md](docs/run-form-panel.md#the-teams-files-and-the-methods-examples).

## [v0.45.0] - 2026-11-04

### Added

- **The simple style's detail panel**: in `GraphViewer`'s simple style, a click on a step, a decision, a "For each" frame, the method's input or its result opens a panel in the canvas's own words, with what the node uses and produces, where each value comes from and goes as links that open and pan to the node they name, a decision's outcomes and which one the run took, a step's runs counted when a batch ran it per item, the prompt folded, and in a live run each value drawn by the form kernel's result view; a "Technical details" fold holds the detailed style's panel. An arrow now takes a click in the simple style and opens the values it carries. The model behind the panel is exported from the graph entry as `buildSimpleNodeDetail`, the projection returns `valueFlows` and `runs`, an edge carries `carries`, and a style's capabilities gain `valueArrows`. The panel's stylesheet, `@pipelex/mthds-ui/graph/react/styles/simple/SimpleDetailPanel.css`, is imported by the `./graph/react` entry, so a host that copies the graph's stylesheets by hand copies this one too. See [docs/graph-styles.md](docs/graph-styles.md#the-detail-panel).

## [v0.44.0] - 2026-11-02

### Changed

- **`@pipelex/mthds-form` ^0.27.0 (Breaking)**: the kernel's range moves from `^0.26.0` to `^0.27.0`, which a caret below 1.0 does not bridge, so a host reaches the kernel's 0.27.0 only through this release. With it, in the `app` presentation, `GraphViewer`'s data panel, `StuffResultPanel` and every host rendering the kernel's result view through `./form/react` draw a `native.SearchResult` as its answer, typeset as Markdown with each inline citation a link to the source it counts to, then a "Sources" list holding each page once as a link opening in a new tab, and a list of search results as one card per search, while `studio` keeps the record; a search result's Download saves its JSON copy and fetches none of its sources. `./form` carries the kernel's `readSearchResultContent`, `isNativeSearchResultNode`, `citedSource` and `splitCitations`, the `Markdown` that `./form/react` re-exports takes `citations`, and `FieldStrings` gains `searchSources`, in English and French, so a host supplying a complete `FieldStrings` adds it. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#a-search-result).

### Fixed

- **The graph's data panel describes a parallel branch's result by the branch**: `findStuffByDigest`, and with it `GraphViewer`'s data panel, names the innermost pipe listing a value as its producer, so a branch's result that a `PipeParallel` with `add_each_output` lists among its own outputs is drawn with the branch pipe's descriptor. It used to be drawn with the parallel's `native.Composite` descriptor, so a search run as a branch showed no answer-and-sources view, an HTML page no page and a gallery no tiles. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#the-producer-join-and-its-two-wrinkles).
- **Escape closes a dialog above `DetailPanel` before the panel**: in `GraphViewer`'s detail panel, and in a `DetailPanel` a host renders itself, an Escape pressed while a dialog is open above the panel, such as the picture viewer a gallery tile opens, now closes that dialog alone and returns focus to the control that opened it, where it used to close the panel too and leave focus on the page's body; the next Escape closes the panel as before. The panel leaves the key to a dialog that has called `preventDefault()` on it, as Radix and shadcn dialogs do, or that the key was pressed inside. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#pictures-and-pdfs).

## [v0.43.0] - 2026-11-02

### Added

- **`resolveRendition` on `GraphViewer` and `StuffResultPanel`**: a host that keeps smaller copies of its pictures passes the form kernel's `resolveRendition` (`(url, { width }) => string | undefined`), and the graph's data panel draws a gallery's tiles and a table cell's thumbnails from the copies it answers, while the picture viewer, "Open the original", the copy control and every download keep the whole picture. It goes on the panel's own result provider beside `resolveUrl`, since a provider set around the graph does not reach the panel; a host rendering the result view itself passes it to `ResultEnvProvider` from `./form/react`, which also exports `ResolveRendition`, `RenditionRequest` and `useResolveRendition`. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#pictures-and-pdfs).

### Changed

- **`@pipelex/mthds-form` ^0.26.0 (Breaking)**: the kernel's range moves from `^0.25.0` to `^0.26.0`, which a caret below 1.0 does not bridge, so a host reaches the kernel's 0.26.0 only through this release. With it, a picture painted in `GraphViewer`'s data panel, in `StuffResultPanel` or in any result view a host renders through `./form/react` is a button that opens the kernel's picture viewer over the result, where it was a link opening the file in a new tab, and the original opens from the viewer; in the `app` presentation a gallery's tiles show the picture and its caption alone and a result that is one PDF opens on its pages, a browser that cannot draw a PDF shows a card with a link to it instead of a blank frame, and a gallery keeps its layout while its pictures load. `FieldStrings` gains `pdfViewerUnavailable`, `openInNewTab`, `viewImage`, `imagePosition`, `previousImage`, `nextImage` and `openOriginal`, in English and French, so a host supplying a complete `FieldStrings` adds them. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#pictures-and-pdfs).

## [v0.42.0] - 2026-11-01

### Changed

- **`@pipelex/mthds-form` ^0.25.0 (Breaking)**: the kernel's range moves from `^0.24.0` to `^0.25.0`, which a caret below 1.0 does not bridge, so a host reaches the kernel's 0.25.0 only through this release. With it, `GraphViewer`'s data panel, `StuffResultPanel` and every host rendering the kernel's result view through `./form/react` draw a page of an extracted document as its text, its tables and its pictures, a `native.Composite` member that is a picture or a list of structures as a picture or a table, and a list of stored pictures resolved through `resolveUrl` as a gallery; in the `app` presentation a `YesNo`, `Rating` or `Choice` verdict reads as its answer and a long text value is typeset as Markdown. In `app` the kernel's `StuffViewer` no longer draws an "Output" title, nor a whole-result list's count, when it is given no `name`; the graph's panel always passes the stuff's name, so every result but an HTML page keeps its heading and a whole-result list its count, while a `native.Html` result is drawn as the page itself with no title above it, by the kernel's design. `FieldStrings` gains `yesProbability`, `verdictConfidence`, `ratingLevel`, `pageNumber` and `extractedTable`, in English and French, so a host supplying a complete `FieldStrings` adds them. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#the-heading-in-either-presentation).
- **The standalone viewer's embed errors name the element as a selector**: a malformed or doubled embed is reported as `script#mthds-sources`, `script#pipelex-graphspec` or `script#pipelex-config` where the message wrote the element as markup, `<script id="…">`, and `serializeMthdsSourcesEmbed`'s errors read the same way. The kernel's 0.25.0 code carries an HTML comment opener that, followed by such markup, would keep `graph-standalone.html`'s inline `<script>` element from ending, and the build refuses a bundle that would.

## [v0.41.0] - 2026-10-31

### Added

- **`RunTimeline` pages a wide batch's items**: an expanded batch holding more items than `batchPageSize`, ten by default (`DEFAULT_BATCH_PAGE_SIZE`), draws them a page at a time by item number, with a pager row beneath them holding Previous, Next, the range drawn and a jump to the next failed or stuck item off the page, and a collapsed batch keeps at most one page of its failed or stuck items in view, the stuck ones first, a row beneath them saying how many more there are with a button that opens the batch on the page of the first. The page the reader turns to is remembered per batch, like the expansion, and a new snapshot never moves it. See [docs/run-timeline.md](docs/run-timeline.md).

### Changed

- **`@pipelex/mthds-form` ^0.24.0 (Breaking)**: the kernel's range moves from `^0.23.0` to `^0.24.0`, which a caret below 1.0 does not bridge, so a host reaches the kernel's 0.24.0 only through this release. With it, `RunPanel` and every host rendering the kernel's controls through `./form/react` offer a drop area under a list of files that takes several files dropped or picked at once, one row per file, each uploading on its own through the panel's `uploadFile` or the host's `env.onDropFile`. The panel already writes each upload over its latest values, which is what the kernel now asks of a host writing its own uploads back; a host on `env.onDropFile` owes the same. `FieldStrings` gains `dropFilesOrBrowse`, `dropFilesToAdd`, `addFilesAria`, `filesAdded`, `filesRefused`, `filesLeftOut`, `oneFileOnly` and `oneFileOnlyInList`, in English and French, so a host supplying a complete `FieldStrings` adds them. Kernel 0.24.0 also carries forward 0.23.2's typing change, which this package's earlier lock never installed: `FieldEnv.fileSource` and `FilePicker`'s `source` are typed `FilePickerSource`, a `FileSource` with an optional `renderGlyph`, so every `FileSource` a host passes still fits. See [docs/run-form-panel.md](docs/run-form-panel.md).
- **`buildTimelineRows` returns pager entries (Breaking)**: it returns `TimelineEntry[]`, the union of `TimelineRow`, which now carries `kind: "invocation"`, and `TimelineItemPager` (`kind: "pager"`), placed after the last row of a paged batch's items; `isTimelineRow` keeps the rows alone. `TimelineRowsOptions` gains `batchPages` and `batchPageSize`, `TimelineBatch` gains `page`, `nextTrouble` and `troubleNotShown`, and its `hiddenItemCount` now counts the items off the current page too, so a consumer that reads every entry as a row narrows on `kind` first.
- **`mthds` ^0.34.0 (Breaking)**: the dependency's range moves from `^0.33.0` to `^0.34.0`, the release that carries the MTHDS standard's v8.0.1 error registry, whose problem titles and next steps are reworded for someone following a run of a method they did not write. A caret below 1.0 does not bridge a minor, so a host still on `mthds` 0.33 gets a second copy nested under this package until it moves to 0.34, and `@pipelex/mthds-form`, which still takes `^0.33.0`, keeps a 0.33 copy for the standard's types it reads; this package reads only the `Problem` type from `mthds/errors`, which did not change. The stories' recorded failed runs now show the v8.0.1 titles and next steps, as a run on that release reports them.

### Fixed

- **`RunTimeline` starts afresh on a run it drew before**: what the reader opened, closed or paged in one run is dropped once the timeline draws another run's snapshot, so a return to the first run starts from its defaults, as the docs describe; it used to bring the first run's choices back when nothing had been touched in between.

## [v0.40.0] - 2026-10-28

### Added

- **`RunTimeline` draws in a simple style**: `timelineStyle="simple"` draws a run as a checklist of its steps in the method's own words, for a reader who did not write the method: titled from the registry of the method's pipes the host passes as `pipeRegistry`, the steps not reached yet listed from it (from the start with `entryPipeRef`), each batch as one line with a bar and its counts, decisions with the outcome they took, retries and stuck work as plain phrases, a failure's problem on the line holding it, and a live region announcing what changed; `detailed` stays the default, so no host sees a change until it opts in. `styleMenu` shows a style menu in the header and `onTimelineStyleChange` reports the reader's choice, `timelineStyle` being reactive as `GraphViewer`'s `graphStyle` is, and `wideParallelThreshold` sets when a wide parallel folds its finished branches. See [docs/timeline-styles.md](docs/timeline-styles.md).
- **Timeline styles and the simple style's projection**: `./timeline` exports the registry of the run timeline's styles, `TIMELINE_STYLES` with `TIMELINE_STYLE`, `TIMELINE_STYLE_IDS`, `DEFAULT_TIMELINE_STYLE`, `resolveTimelineStyle` and `resolveTimelineStyleMenu`, and `buildSimpleProgress`, which reads a snapshot as the simple style's checklist as data, never as a sentence, with `simpleProgressChanges`, what changed between two readings; `buildInvocationTree` gives a snapshot's invocations as the tree their paths make. `./graph` exports `pipeTitle`, a pipe's title from its description or its code, and `humanizeInSentence`, an identifier as words inside a sentence.
- **`StyleMenu.css`**: the graph viewer's style menu has a stylesheet of its own, `@pipelex/mthds-ui/graph/react/viewer/StyleMenu.css`, imported by both React entries, where its rules were part of `GraphToolbar.css`. A host that copies the toolbar's stylesheet by hand copies this one too.

### Fixed

- **`last_failure` is a problem document (Breaking)**: an invocation's `last_failure` in `./timeline` is `{ problem, at }`, `problem` being the MTHDS problem document in the caller's view, typed as `Problem` from `mthds/errors`, as the progress contract now defines it, where it was `{ message, at }`. `RunTimeline`'s row tooltip shows the problem's title and detail, where it read "Last failure: undefined" against a snapshot of the current contract, and a host that builds snapshots itself writes the problem instead of a message.

## [v0.39.0] - 2026-10-24

### Changed

- **`@pipelex/mthds-form` with role-named colour tokens (Breaking)**: the dependency's range moves from `^0.21.0` to `^0.23.0`, the kernel release that names its optional colour tokens after the roles they paint, and a caret below 1.0 does not bridge a minor, so a host resolves the newer kernel through `./form`, `./form/brand` and `./form/react`. The controls read the accent as text from `--link` and the pale selected fill from `--selected` where they read `--brand` and `--brand-muted`, no longer read `--brand-muted-foreground`, draw every focus, a text field's border and ring included, in `--ring`, and paint a pressed toggle with `--selected`, so a branding host renames its two tokens, drops the third and writes its accent ink onto `--ring` as well. See [docs/run-form-panel.md](docs/run-form-panel.md#brand-ink-and-a-teams-own-colours).
- **`./form/brand` derives no fallback colour, and `PIPELEX_GREEN` is gone (Breaking)**: `deriveBrandRoles` returns only the roles a colour the team set produces, so an unset button colour no longer falls back to Pipelex green, an unset header no longer to the page, and the accent's roles are absent when neither the accent nor the button colour is set; with no colour set the result is `{}`, `BrandRoles` types each group of roles as present whole or absent whole, and `@pipelex/mthds-ui/form/brand` no longer exports `PIPELEX_GREEN`. A host writes a token only for a role that is present, mapping `accentInk` onto `--link` and `--ring` and `accentFill` onto `--selected`, and keeps its own token wherever the team set nothing.
- **A host's `onDropFile` answers with its upload (Breaking)**: the form kernel's file field now keeps a dropped file's preview for the value holding the URL its upload says it stored, so a host running its own uploads through `RunPanel`'s `env.onDropFile`, or rendering the re-exported controls itself, returns a promise of what it stored, resolving to the file it wrote and rejecting when it wrote nothing. A host whose `onDropFile` returns nothing writes the value in the same render as it takes the id out of `uploadingIds`, since a value written a render earlier is now read as another writer's file and the field drops the preview. See [docs/run-form-panel.md](docs/run-form-panel.md#what-the-host-still-owns).
- **`mthds` ^0.33.0 (Breaking)**: the dependency's range moves from `^0.32.1`, which a caret below 1.0 keeps below 0.33, to `^0.33.0`, the range the form kernel takes, so the package installs one copy of the standard's types where it installed two, and a host still on `mthds` 0.32 gets a second copy nested under this package until it moves to 0.33. The package reads only the `Problem` type from `mthds/errors`, which did not change in any way it reads.

### Fixed

- **`RunPanel`'s dropped file keeps its preview**: the panel answers the kernel's field with the file each upload wrote, so the card keeps showing the dropped file once the upload lands whichever render the host's values reach the screen in. A host applying its values after the panel's busy mark had gone, through a store or a transition, used to see the preview replaced by the stored file's own, which a stored reference with no `resolveUrl` cannot show.

## [v0.38.0] - 2026-10-23

### Added

- **`@pipelex/mthds-ui/form/brand`, the form kernel's brand entry**: the new entry re-exports the kernel's React-free `./brand` entry, so a host derives a team's colours without naming the kernel: `deriveBrandRoles` turns up to three seed colours into colour roles whose text reads at WCAG AA on the theme's page, beside `resolveDarkSeeds`, `isActionFaint`, `isAccentAdjusted`, `readableTextOn`, `PIPELEX_GREEN` and their types, and the kernel's brand contract, token validator and compiler. See [docs/run-form-panel.md](docs/run-form-panel.md#brand-ink-and-a-teams-own-colours).

### Changed

- **`@pipelex/mthds-form` 0.21.0 (Breaking)**: the dependency's range moves from `^0.20.0` to `^0.21.0`, and a caret below 1.0 does not bridge a minor, so a host resolves the newer kernel through `./form`, `./form/brand` and `./form/react`. The controls take a field's focus border and ring, brand-coloured text and the pale fill behind it from three optional tokens, `--brand`, `--brand-muted` and `--brand-muted-foreground`, each falling back to the `--primary` expression it replaced, so a host that defines none of them renders exactly as before, on either stylesheet entry, with no change on its side.

### Fixed

- **`GraphViewer` draws an error state instead of throwing**: a spec `validateGraphSpec` refuses, such as one carrying a pipe class the viewer does not know or a failed node whose `error` is no MTHDS problem document, no longer throws out of render and takes the host's page down with it: the viewer draws an alert in place of the graph, naming the location refused and what was found there, styled from the graph's tokens so it follows the theme, and a spec the validator accepts but the build or its first layout cannot draw is shown the same way until the host passes another spec. A layout that fails to redraw a spec already drawn, after a change of direction, folds or style, is drawn instead as an alert over the dimmed drawing with the toolbar kept usable, so the reader can change the view back, and a layout that settles after the host replaced its spec no longer writes its drawing or its failure over the newer one. `validateGraphSpec` still throws for every other caller. See [docs/error-state.md](docs/error-state.md).

## [v0.37.0] - 2026-10-22

### Added

- **`RunPanel`'s `fileSource`, `exampleSource` and `onFill`**: the panel takes the form kernel's two new host seams, typed as its `FileSource` and `ExampleSource`, and a panel given neither is unchanged. A file source reaches every file field, which then offers "Choose from your team's files", and an example source puts "Fill with an example" above the fields, which sets every value through `onValuesChange`, never starts a run, asks "Replace what you entered?" over the person's own work, abandons the panel's uploads in flight and then calls `onFill`, where a host running its own uploads abandons them. See [docs/run-form-panel.md](docs/run-form-panel.md#the-teams-files-and-the-methods-examples).

### Changed

- **`@pipelex/mthds-form` 0.20.0 (Breaking)**: the dependency's range moves from `^0.19.0` to `^0.20.0`, and a caret below 1.0 does not bridge a minor, so a host resolves the newer kernel through `./form` and `./form/react`, which now carry the sources' shapes, their controls (`FilePicker`, `FilePickerEntry`, `FillWithExample`) and the kernel's `sourceFileValue`, `addChosenFiles`, `roomForChosenFiles`, `chosenFilesAdded`, `runValuesFromInputs` and `sameRunValues`. `FieldStrings` gains the keys those controls speak, in English and French, so a host supplying a complete `FieldStrings` of its own rather than a partial override adds them. The run form's existing controls and its wire format are unchanged, and the two stylesheet entries, `./tailwind.css` and `./form-kernel.css`, style the new controls with no change on the host's side.

## [v0.36.0] - 2026-10-19

### Added

- **The failing pipe's ring**: in a run's graph, the pipe the run failed in, the node whose own problem's `location` names its pipe, wears a ring in the error colour (`pipe-card--failing-pipe`, or `controller-group-node--failing-pipe` on a controller at fault), and the controllers that failed because of it do not. `isFailingPipeNode` and `problemFailingPipe` in `./graph` tell the same, and a `statusMap` entry giving that pipe another status takes the ring off.

### Changed

- **A failed node's `error` is the MTHDS problem document (Breaking)**: `GraphSpecNode.error` is the `Problem` type of `mthds/errors`, a new dependency at `^0.32.1`, the range the form kernel names too, used for that type alone, and `GraphSpecNodeError`, with its `error_type`, `message` and `stack`, is removed. The detail panel shows the problem first, by its core members only: its title and code, its detail, the pipe it failed in with the path down to it, and its next step, never a member a runtime adds of its own such as a stack trace. `validateGraphSpec` drops a `null` error and refuses a present one that lacks a core member the protocol requires, so a spec carrying the former shape is refused.
- **The bundled schema names a `PipeFunc`'s function by its import path (Breaking)**: `data/schema/mthds_schema.json` is copied from pipelex v0.87.0. A `PipeFunc`'s `function_name` is now the function's import path from the root of the method tree, such as `funcs.totals.compute_totals`, and the schema refuses one with no dot or with an empty segment, where it accepted any string; a `PipeDocGen`'s `template_file` is described as lying inside its bundle and written with forward slashes.
- **The vendored MTHDS Test Corpus**: `data/mthds-corpus/` is copied from pipelex v0.87.0. Its vocabulary now says a `PipeFunc` names its function by its import path in the method tree when it explains why the corpus has no `PipeFunc` entry, and it declares as left out the `pipe_func_function_refused` error, which only a `PipeFunc` step produces, and the advisory `template_check_warning`, which never makes a verdict. No entry changes.
- **`@pipelex/mthds-form` 0.19.0 (Breaking)**: the dependency's range moves from `^0.17.0` to `^0.19.0`, and a caret below 1.0 does not bridge a minor, so a host using `@pipelex/mthds-ui` resolves the newer kernel through `./form` and `./form/react` and takes the kernel's `mthds` `^0.32.1` with it. `ResultEnvProvider`, re-exported from `./form/react` with the new `RenderPdf` type, takes `renderPdf`, which hands "Download PDF" the page to print with the host's own engine instead of rasterising it in the browser, and changes nothing when unset. The run form's controls, its wire format and the two stylesheet entries, `./tailwind.css` and `./form-kernel.css`, are unchanged, so a host on either needs no change of its own.

## [v0.35.0] - 2026-10-13

### Added

- **`RunTimeline`, in the new `./timeline/react` and `./timeline` entries**: a run's progress drawn from the hosted progress contract's snapshot alone, one row per invocation nested by its path, each with a bar that grows while it runs, a batch as one collapsible row with its counts and a strip of its items' states that, when collapsed, keeps in view every item holding a failed or stuck invocation, however deep beneath it, a condition's branch named by the outcome it took, and the retry and stuck annotations on the row they belong to. Hand it every snapshot read: it keeps the fresher by the contract's rule, never an older version and never a running run over an ended one, and repaints in place. `./timeline` is the React-free half, the snapshot's types, the invocation path grammar, `fresherSnapshot` and the row and time projection the component draws (see `docs/run-timeline.md`).

## [v0.34.1] - 2026-10-13

### Fixed

- **44×44 touch targets on a phone**: below 640px of viewport width, every `GraphViewer` toolbar button, the style menu's trigger and the validation button included, is 44×44 instead of 28×28, and the toolbar wraps into rows (or, on a `center-left` / `center-right` anchor, columns) inside the viewer, without its group separators; the detail panel's close button keeps its 24×24 look and takes taps over 44×44 through an invisible extended area. At 640px and above nothing changes, and a host needs no change of its own.

## [v0.34.0] - 2026-10-13

### Changed

- **`@pipelex/mthds-form` 0.17.0 (Breaking)**: the dependency's range moves from `^0.16.0` to `^0.17.0`, whose result view takes an opt-in `tableLayout`. `StuffViewer` and `ResultEnvProvider`, re-exported from `./form/react` together with the new `TableLayout` type, accept `tableLayout: "stack"`, under which a table of records never scrolls sideways, a wide one turning each row into a block of label and value pairs when its container is narrow, while `"scroll"`, the default, draws every table exactly as before. Nothing changes in the run form's controls or its wire format, and the stacked layout's classes arrive through the same two stylesheet entries, `./tailwind.css` and `./form-kernel.css`, so a host on either needs no change of its own.

## [v0.33.0] - 2026-10-13

### Added

- **`GraphViewer`'s still presentation**: `interactive={false}` draws the graph as a still picture laid in the page: nothing pans, zooms, drags or selects, the drawing is `inert` so no button inside a node takes a click or the keyboard, a click opens no detail panel and fires no callback, the wheel scrolls the page, and there is no background, toolbar or detail panel. The drawing is fitted to the container's width, never past its natural size, and the container takes the height the drawing needs, so the host gives it a width and no height. In the simple style an edge label's backing is now the `--simple-edge-label-bg` variable, which the still presentation sets to `transparent`.

### Changed

- **The bundled schema takes the reworked `PipeJudge` (Breaking)**: `data/schema/mthds_schema.json` is regenerated from pipelex v0.82.0. A `PipeJudge` now requires its `prompt`, the evidence template its questions are asked about; its `criteria` must give both sides, `yes` and `no`, where either could be left out; its `levels` may be written as labelled tables, `{ label, description }`, as well as plain strings; and its multi form asks several named `questions` over the same evidence in one request, each with its own `question` and optional `options`, `levels`, `criteria` and `threshold`, so the single form's `question` is no longer required.

- **The vendored MTHDS Test Corpus**: `data/mthds-corpus/` is copied from pipelex v0.82.0. It gains `operator_judge_message_triage`, a judge asking several questions in one request whose verdicts fill a structure, and `operator_judge_roof_condition`, a rating on labelled levels, and the existing judge entries now declare the `prompt` they are judged on; the static sweeps parse and build each of them.

## [v0.32.0] - 2026-10-10

### Added

- **A document step's format on its card**: a `PipeDocGen` card shows the format its blueprint declares as a chip beside its badge (`PDF`, `XLSX`, `DOCX`, `PPTX`), in every mode, and none when the graph carries no `pipe_registry`. `PipeCardPayload` carries it as `docGenFormat`, and `buildPipeCardPayload` takes the node's blueprint as an optional third argument. `PipeCardData` is now an alias of `PipeCardPayload`.

- **A `PipeDocGen` section in the detail panel**: a document step's panel shows its format, its engine (resolved, named by the step, or the deck's default), what it prints from, its template file or inline template, and its file name with the name a run stored the document under.

- **`resolveNodeBlueprint`**: the pipe a node runs, as the registry holds it, the one lookup the card and the detail panel share. A node carrying its domain resolves by its qualified ref alone; one without resolves in the pipeline's domain, then by the one registry key ending in its code.

### Changed

- **Stored names are plain input names (Breaking)**: the bundled MTHDS JSON Schema, `data/schema/mthds_schema.json`, is regenerated from pipelex v0.80.0 and now refuses a name a step stores a value under unless it is a plain input name matching `[a-z][a-z0-9_]*`, on a `PipeSequence` step's or a `PipeParallel` branch's `result` and `batch_as` and on a `PipeBatch`'s `input_item_name`, where it used to refuse only a name taking the reserved `_bound_` prefix. The static builder reports such a name with an `invalid-input-name` warning at the field and still draws the step as written, and it now does the same for the two names a batch reads that the runtime already refused: a `PipeBatch`'s `input_list_name` that is not a plain input name, a dotted one included, and a plain `batch_over` taking the `_bound_` prefix.

- **`@pipelex/mthds-form` 0.16.0 (Breaking)**: the dependency's range moves from `^0.14.1` to `^0.16.0`, which brings the kernel onto `mthds` `^0.30.1`, so a host on `mthds` 0.30 now resolves one copy of the standard's types instead of two, and a host on an older `mthds` moves to 0.30 with it. The kernel's releases in between add a `./brand` entry this library does not import and change nothing in the form controls, their styles or their wire format.

- **The vendored MTHDS Test Corpus**: `data/mthds-corpus/` is copied from pipelex v0.80.0. Its vocabulary now points readers at the public corpus page alone, and it declares the `llm_setting_refused_by_model` error as one the corpus leaves out, since which settings a model takes depends on each consumer's model deck. It gains the invalid entries that test the stored-name rule, one each for a sequence step's `result` and `batch_as`, a parallel branch's `result` and `batch_as`, and a `PipeBatch`'s `input_item_name`, and the static sweep expects the builder to report each with `invalid-input-name`.

### Fixed

- **The detail panel shows a node's own domain's blueprint**: a node whose pipe code also exists in the method's main domain was shown the main domain's pipe, and with two other domains sharing the code, whichever came first. It now shows its own, or none when the registry cannot say which.

- **A document step's panel no longer dumps its run data**: a `PipeDocGen` step's panel printed its run's raw execution data, the stored document's `url` included, which an inlined document makes a `data:` URL carrying the whole file in base64. The data now feeds its section, and the `url` is never shown, even when the blueprint is missing.

- **The detail panel's Model row names the model type of a shared name**: when a node ran one model name as two model types, such as `gpt-6-luna` as an LLM and as a judgment model, each line now carries its type (`gpt-6-luna · LLM (1)`, `gpt-6-luna · judgment (1)`) instead of the two merging into one line when their call counts matched. Only the requested rungs above them still collapse when they repeat.

- **Judgment models' token counts are shown**: `hasRealTokenCounts` counts a `judgment` model as token-billed beside an `llm` one, since pipelex records the tokens a judgment call was billed for, so the usage details show token rows for a node or branch made of LLM and judgment calls.

## [v0.31.0] - 2026-10-08

### Changed

- **The simple style sets a long step title smaller before cutting it (Breaking)**: a title that does not fit its box at full size is set at 13 and then 12 pixels with more lines, so most authored descriptions now read whole, and only one too long for the 12-pixel floor is cut with an ellipsis, its full text in a tooltip and the detail panel. The sizes are `SIMPLE_STEP_TITLE_FITS`, the one a step is set at is `simpleTitleFit(title)` and rides on its payload as `titleFit`; `SIMPLE_STEP_TITLE_FONT_PX` and `SIMPLE_TITLE_MAX_LINES` are removed, and `simpleTitleWrap` takes a fit instead of a box width.

## [v0.30.1] - 2026-10-08

### Changed

- **Fixture regeneration uses the providers' own keys**: the repo-local `.pipelex/` configuration the fixture generator boots enables `openai`, `mistral` and `linkup` directly instead of routing through the retired Pipelex Gateway, so a DRY regeneration needs no key and a LIVE one needs `OPENAI_API_KEY`, `MISTRAL_API_KEY` and `LINKUP_API_KEY`. Nothing in the published package changes.

- **`@pipelex/mthds-form` 0.14.1**: the dependency's range moves from `^0.14.0` to `^0.14.1`. That release changes only one of its story bundles and nothing in its published package, so the form controls behave as before.

## [v0.30.0] - 2026-10-07

### Added

- **Graph styles, and a `simple` style**: `GraphViewer` draws a method in a style picked from a typed registry, through the `graphStyle` prop or `config.graphStyle` (resolved prop, then config, then the default by `resolveGraphStyle`, a value naming no style treated as unset), and reports every change through `onGraphStyleChange`. `detailed`, the default, is the drawing as it was. `simple` draws a flowchart in plain words: each step titled by its pipe's description, only the method's inputs and its final output as data, every other value as arrows from the step that produced it to each step that reads it, binding steps passed through unless one failed, a condition as a decision whose arrows carry the humanized outcomes, a batch as "for each" (a marked step or a frame, drawn once in a run), and sub-methods three levels down folded into one step; its arrows are routed around the steps between their ends, and a validation issue pinned to a node it does not draw badges the node drawn in its place (`StyleProjection.standIns`, an optional last argument of `buildValidationDecorations` and `resolveIssueTargetNodeId`). `GRAPH_STYLE`, `GraphStyleId`, `GRAPH_STYLES`, `GRAPH_STYLE_PIPELINES`, `isGraphStyleId` and the plain-words helpers (`humanizeIdentifier`, `conceptPlainName`, `outcomeLabel`, `sentenceCase`, `estimateWrap`, `textWidthPx`) are exported, and the style's stylesheet as `./graph/react/styles/simple/SimpleStyle.css` beside the other graph stylesheets. See `docs/graph-styles.md`.

- **A style menu in the toolbar**: `styleMenu` (`true`, or a list of styles in the order to offer them) adds a menu listing each style with its name and description, operable from the keyboard and placed by the toolbar's anchor. It is opt-in, and a style's unsupported controls leave the toolbar while it is active: the simple style has no controller groups to show.

- **Edges drawn along the layout's routes**: `LayoutConfig.routeEdges` has the layout return each edge's route (`GraphEdge.route`, points and label box in absolute coordinates) and reserve room for labels sized by `GraphEdge.labelSize`, and the `routed` edge type (`EDGE_TYPE_ROUTED`) draws an edge along it, falling back to a rounded step once a node is dragged away. `LayoutConfig.groupPadding` sets the room a group keeps around its children, and a node's `layoutSize` fixes the size it is laid out at.

### Fixed

- **Redrawing the same spec keeps the reader's folds**: a change of `config.edgeType` rebuilt the graph from the host's fold mode, unfolding every controller the reader had folded and closing every one they had opened. A change of edge type or of style now keeps both, swapping only the folds a style adds by itself; a new spec still starts afresh.

- **No unloaded stylesheet in the package**: the graph entry's components imported their own stylesheets, which the build bundled a second time into a `dist/graph/react/index.css` that nothing imports. Only the entry imports them now, and the package no longer ships that file.

- **A press on the graph's canvas closes the validation dropdown**: the pane stops its presses for panning before they bubble, so the dropdown stayed open until a press elsewhere or Escape; it now listens in the capture phase.

## [v0.29.1] - 2026-10-06

### Changed

- **The vendored MTHDS Test Corpus**: `data/mthds-corpus/` is copied from pipelex v0.76.0, so the static sweeps also build the `markdown` filter of an HTML template and a sequence handing a Markdown input to a step that reads it as plain text, and the corpus gains the invalid entries for a sequence step reading a list as a single item and for a package dependency that cannot be resolved.

## [v0.29.0] - 2026-10-06

### Added

- **Binding steps, in static and run graphs**: the static builder parses a sequence's binding step (`{ from = "invoice.total", result = "total_amount" }`) and draws it as a node of kind `binding`, class `BindingStep`, between the root it reads and the value it binds, typed by walking the path through the structures the method's concepts declare, and draws a dotted `batch_over` as a binding followed by the batch; a step the runtime refuses, a `result` that is not a plain name among them, is skipped with an `invalid-binding-step` diagnostic. A run graph's binding nodes pass `validateGraphSpec` and render as a card badged `Binding`, whose detail panel names the path and the result, even a binding that failed or was skipped with no input and no output, which no data flow reaches. A binding is never taken for a pipe: `pipeRefOf` returns nothing for it, and neither a validation issue keyed by pipe ref, a `statusMap` entry nor `onNavigateToPipe` treats its path as a pipe's code. `BINDING_STEP_TYPE`, `NodePipeType`, `BindingNode`, `isBindingNode`, `CardNode`, `asCardNode`, `BindingStepSpec` and `isBindingStepSpec` are exported for a host reading them.

- **`PipeJudge` and `PipeDocGen`**: both operators parse into registry blueprints (`PipeJudgeBlueprint`, `PipeDocGenBlueprint`) and render as cards badged `Judge` and `DocGen`; a run graph carrying either used to fail `validateGraphSpec` as an unrecognized pipe class.

### Changed

- **A sequence's steps include binding steps (Breaking)**: `PipeSequenceBlueprint.sequential_sub_pipes` is a `SequenceStepSpec[]`, each step a `SubPipeSpec` or a `BindingStepSpec`, so a host reading `pipe_code` off a step narrows with `isBindingStepSpec` first; `GraphSpecNode.pipe_type`, `PipeCardPayload.pipeType` and `GraphNodeData.pipeType` are a `NodePipeType`, `NodeKind` has `binding`, and the static module's `ParsedBundle` and `DomainNamespace` carry the `structures` their concepts declare, which a binding step walks.

- **The vendored schema and corpus**: `data/schema/mthds_schema.json` and `data/mthds-corpus/` are copied from pipelex v0.75.0, so they carry binding steps, `PipeJudge`, `PipeDocGen` and plain input names.

### Fixed

- **A card's detail panel shows the node clicked**: `GraphViewer` finds the selected card's node by node id; it found it by pipe code, so a second invocation of a pipe, or a second binding of one path, opened the first one's panel.

- **`Choice`, `Rating` and `Markdown` resolve as natives**: in a static graph, a bare `Choice`, `Rating` or `Markdown` ref, and a `refines` naming one, resolve into the native domain with the runtime's description, `Markdown` refining `Text` as the runtime records it; they used to resolve as an empty stub in the authoring domain.

- **A shorthand structure field is required**: a concept field written `name = "description"` is listed in the concept's `json_schema.required`, as the runtime reads it; it used to read as optional in the concept's detail panel.

- **A condition's output reaches the step that reads it, and `DataflowAnalysis.stuffProducers` lists every producer (Breaking)**: in a static graph, a `PipeCondition`'s output is now one stuff that every outcome produces, so a later step reading it is wired to all outcomes; it used to be wired to the default route's output only, and every other outcome's output dead-ended at the graph's edge. To draw that, `DataflowAnalysis.stuffProducers` maps each digest to the list of operators writing it rather than to one id, so a host reading it takes `stuffProducers[digest]?.[0]` where it read `stuffProducers[digest]`.

### Removed

- **Dotted input names (Breaking)**: the static builder no longer satisfies an input named `doc.title` from the stuff named `doc`: an input name is a plain name, and a field of an input is reached by a binding step. A name breaking the plain-name grammar, a dotted one quoted or unquoted among them, is skipped with an `invalid-input-name` warning, as the runtime refuses it with `invalid_input_name`, and the warning says to read the field through its root or to bind it.

## [v0.28.0] - 2026-10-02

### Added

- **`graphArtifactsFrom` and `resultDescriptors` on `./graph/react`**: `graphArtifactsFrom(results)` reads a run's `graph_spec`, `pipe_io_contracts`, `output_form` and `input_form` in one call and returns the `GraphArtifacts` object `GraphViewer` takes, or `null` when the results carry no graph; `resultDescriptors(graph)` returns the pair the detail panel renders a value from, or `null`, for a host rendering `StuffResultPanel` itself.

### Changed

- **`GraphViewer` takes the graph and its descriptors as one `graph` object (Breaking)**: `graphspec`, `contracts`, `outputForm` and `inputForm` are replaced by `graph: GraphArtifacts | null`, carrying `graphSpec`, `pipeIoContracts`, `outputForm` and `inputForm` from one run or one validate report, because the panel looks each value's descriptor up by the `pipe_ref`s of that graph and a graph paired with another source's descriptors (a past run beside a method whose pipes were since renamed) showed "No output descriptor for this pipe" on every node. Write `graph={{ graphSpec: spec }}` for a bare spec and `graph={graphArtifactsFrom(results)}` for a run; a graph without descriptors still shows structure tables and no data tab. `StuffResultPanel`'s `contracts` prop is renamed `pipeIoContracts`.

- **`@pipelex/mthds-form` moves to `^0.14.0` (Breaking)**: `./form` and `./form/react` now re-export the kernel's `useMethodForm`, `MethodForm`, `seedInputs`, `seedObjectValue`, `PdfDownloadButton`, `renderHtmlPdf`, `ResolveUrls`, the French `FR_FIELD_STRINGS` and `FieldStringsProvider`'s `locale`, and the graph's detail panel shows a one-page HTML result as that page with a "Download PDF" control made in the browser. A host supplying a complete `FieldStrings` adds `requiredField`, `incompleteField`, `uploadFailed`, `downloadPdf`, `downloadPdfBusy`, `downloadPdfFailed`, `downloadHtml`, `fileNameTitle`, `fileNameCancel`, `fileNameConfirm` and `pageLoading`, and a host calling `seedInputs` now gets an optional structure left closed unless it carries an authored default of its own.

## [v0.27.0] - 2026-09-27

### Added

- **`GraphViewer` takes `saveFiles` and `downloads`**: the graph's detail panel saves a result through the host's own delivery when the host passes `saveFiles`, and draws only the download controls `downloads` asks for, the whole-result Download and each file's own button set independently. A host whose view runs in a sandboxed frame, where the browser tab's download is refused, needed both: the panel installs its own `ResultEnvProvider` for `resolveUrl`, which replaced any provider the host set around the graph, so the panel's Download failed there without a word. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md#saving-a-result).

### Changed

- **`@pipelex/mthds-form` moves to `^0.12.0` (Breaking)**: a host reaching the kernel through `./form` or `./form/react` gets its save seam (`saveFiles` and `downloads` on `ResultEnvProvider`, `planStuffSave`, `planFileSave`, `saveInBrowser`), and every file in a rendered result, the graph's detail panel included, now carries its own download button by default. `StuffViewer`'s `hideDownload` is replaced by `downloads={{ result: false, files: false }}`, `downloadStuff` by `saveInBrowser(planStuffSave(…).files)`, and a host supplying a complete `FieldStrings` adds `downloadIncomplete`, `downloadFile` and `downloadFileFailed`.

## [v0.26.0] - 2026-09-27

### Changed

- **Nullable registry fields are optional too (Breaking)**: every `T | null` field of `ConceptInfo`, `StuffSpecInfo`, `TemplateBlueprint`, `SubPipeSpec` and the `PipeBlueprintUnion` members is now declared `field?: T | null`, because the pipe and concept registries pass `validateGraphSpec` unnormalized and a host that drops nulls delivers those fields absent. A TypeScript consumer that tested one with a strict `!== null` and then used the value now gets a compile error where it used to get a runtime `TypeError`; test with `!= null`, optional chaining or truthiness instead.

### Fixed

- **A list-valued stuff reads as a list**: a stuff declared `Document[]` or `Document[5]` now shows that marker on its canvas node, on the pipe card's and the pipe detail panel's pills, and in its detail panel's header, which also states that it is a list; each of them used to show a bare `Document`. The static builder writes a new optional `multiplicity` on `GraphSpecNodeIoItem` for a plural stuff (`true`, or the count), `validateGraphSpec` refuses a malformed one, and `isPluralMultiplicity` and `multiplicitySuffix` are exported for a host that renders io items itself. A graph produced by a run shows the marker from the `multiplicity` its producer writes on each io item, which pipelex writes as `true` for a list and never as a count, and reads every stuff as single when its producer writes none.

- **A graph relayed by a host that drops nulls renders**: ChatGPT removes `null` values from what it relays to an MCP App view, so an executed graph shown there arrived with every unrated cost missing, and `validateGraphSpec` threw inside `GraphViewer`, leaving the view blank. An absent `cost`, `subtree_cost` or per-model `cost` is now read as `null` when its rated-call count is zero, and still refused when calls were rated, so a missing price is never shown as unrated. Opening a template-mode PipeCompose in the detail panel no longer throws when its `construct_blueprint` arrived absent.

## [v0.25.0] - 2026-09-25

### Added

- **The standalone viewer draws a method from its `.mthds` sources**: `dist/standalone/graph-viewer.js` now carries the static builder, so a page embedding the method's files in `<script type="application/json" id="mthds-sources">`, one `{ "name", "content" }` entry per file with every `<` written as `\u003c`, renders the static graph with no GraphSpec built elsewhere. The builder's notes appear in the viewer's toolbar and on the nodes they concern, a note about one file naming that file; a malformed embed (JSON `null` included), or a page carrying both this and `pipelex-graphspec`, shows the error screen. The contract is in `docs/static-graph.md`, and the bundle grows by about 40 KB.

- **`orderMthdsSources` on the `./static-graph` entry**: the rule for which file of a multi-file method leads the merge (the one declaring a top-level `main_pipe`, `bundle.mthds` when several do, the rest kept in the order given) is exported with `selectPrimaryMthdsSource`, `hasTopLevelMainPipe`, `DEFAULT_BUNDLE_FILE_NAME` and the `MthdsSource` type, so a host no longer keeps a private copy. An optional `preferred` file, such as the one open in an editor, leads whenever it declares `main_pipe` itself; both functions find it in the list by `name` and read the listed entry, so a host can pass its own object for it and the two always agree on which file leads.

- **`serializeMthdsSourcesEmbed` and `MTHDS_SOURCES_EMBED_ID` on the `./static-graph` entry**: a TypeScript host writes the `mthds-sources` element's text with `serializeMthdsSourcesEmbed(files)`, which checks the list against the embed contract, keeps only `name` and `content`, and escapes every `<`, instead of copying the escape from the docs.

- **`unvalidated` validation widget state**: `VALIDATION_STATE.UNVALIDATED` is for a host that renders a method without validating it. It lists the issues reading the source turned up under the label "Not validated", where `invalid` or `valid` would have claimed a verdict nobody produced. A TypeScript host with an exhaustive `switch` or `Record` over `ValidationState` must add the new member.

### Changed

- **The React entries no longer load the form kernel's stylesheet (Breaking)**: `./graph/react` and `./form/react` stopped importing the kernel's prebuilt sheet, because no single position in the cascade served every host (`docs/run-form-panel.md` explains why). A Tailwind 4 host now follows the kernel's documented Tailwind 4 setup with `@import "@pipelex/mthds-ui/tailwind.css"` in place of its `@source` line, and no longer declares `@pipelex/mthds-form` or names the `mthds-form` layer; a host without Tailwind imports `@pipelex/mthds-ui/form-kernel.css` once, or the controls in `RunPanel` and in the graph's detail panel render unstyled. Tailwind 3 hosts and Tailwind 4 hosts with a prefix are not supported.

- **Bumped `@pipelex/mthds-form` to `0.11.0` (was `0.8.0`) (Breaking)**: the kernel is a dependency of this package, so the range moving from `^0.8.0` to `^0.11.0` changes the build every host resolves, and a caret range below 1.0 does not bridge a minor. What a host notices: the prebuilt sheet now reads every token with a fallback holding the light palette, so a host without Tailwind that imports `@pipelex/mthds-ui/form-kernel.css` and defines no tokens gets the kernel's light neutral controls, where under `0.8.0` its surfaces and switches rendered transparent; in `RunPanel`, a file input on a panel given no `uploadFile` offers a link field instead of a dropzone that accepted a file and silently discarded it; in the graph's detail panel, a result table shows five columns and moves the rest into the row's detail, an image inside a prose value renders as a link rather than loading on paint, a `data:` URL of a type outside the kernel's allow-list (`image/svg+xml` above all) is named rather than painted, and no default string shows an end user a `pipelex-storage://` reference. The kernel also brings `zod`, `@json-render/core`, `@json-render/react` and `@radix-ui/react-tabs` into a host's install, for its `./generative` entry, which nothing in this package imports; `@json-render/react` requires React `19.2.3`, so this package's `react` and `react-dom` peers rise from `^19` to `^19.2.3`, and a host on React 19.0 or 19.1 gets npm's `ERESOLVE` warning, or a failed install under `--strict-peer-deps`, until it upgrades. The documented Tailwind 4 setup now declares `@custom-variant dark (&:is(.dark *));`, as a shadcn/ui codebase already does, so a `dark:` utility in the kernel follows the `.dark` class rather than the operating system's preference.

## [v0.24.0] - 2026-09-08

### Added

- **Expanded input-slot form in the static graph builder**: `inputs` values authored as `x = { concept = "S", hints = { … } }` now parse. The standard states the expanded form equivalent to the string form `x = "S"`, and the resolved slot is identical either way — multiplicity and presence markers keep working inside `concept`. Previously any such slot was uninterpretable and the input was dropped from the built `GraphSpec` with an `invalid-concept-ref` warning, so a method using intent hints rendered with missing edges. The expanded form is inputs-only; `output` is still always a string.

- **`parseInputSlot` on the `./static-graph` entry**: The slot-form reader is exported beside `parseConceptRef`, with its `InputSlotParts` type. It returns the slot's ref parts (null when the concept ref is not interpretable), whether an expanded slot table declared no `concept` at all, and any keys the form does not define.

- **`unknown-input-slot-key` diagnostic**: A key the input-slot form does not define is now named in a warning, and the slot still resolves from its `concept`. The runtime rejects such a bundle outright, so the renderer says so rather than drawing a clean graph for it.

### Fixed

- **Authored keys can no longer collide with `Object.prototype`**: every record the static-graph module keys by authored `.mthds` text — input names, concept codes, pipe codes, domain names — is built with a null prototype. Three failures went with it, all of them silent or worse: an input named `__proto__` invoked the prototype setter instead of creating a key, so the slot vanished from the graph with no diagnostic at all; a concept code of `toString` or `constructor` resolved to a built-in function that then travelled into the concept registry as if it were a concept; and a bundle declaring `domain = "__proto__"` made the builder throw, breaking its contract that it never throws on content.

- **An unquoted dotted input name is reported as itself**: `inputs = { my_input.field_name = "Text" }` is the slip the standard names explicitly, since TOML nests it into a table the expanded slot form would misread. It now produces one warning naming the quoting rule instead of an undefined-key warning plus a missing-`concept` warning, neither of which mentioned the fix.

- **The release workflow is recoverable, and its notes reach GitHub as written**: tag creation and the `github-release` job were gated on the version being unpublished, so any failure after a successful `npm publish` was permanent — npm never hands a version number back, and every rerun skipped both steps. They now check `git ls-remote` and `gh release view` instead, so a rerun backfills whichever is missing, tagging the commit npm actually published (read from the version's `gitHead`) rather than whichever commit runs the recovery, while a push that does not move the version stays the deliberate no-op it always was. Notes extraction no longer demands the ` - <date>` suffix a documented dateless heading lacks, no longer drops the entry's last line, and no longer strips the blank lines and indentation that Markdown needs — filters that turned a structured entry into one run-on block on v0.23.0's release page. Because that makes extraction lenient, the publish job now refuses outright to publish a version carrying no `## [vX.Y.Z]` heading, and `changelog-check.yml` asserts the identical anchored dateless form on the release pull request.

### Changed

- **`pnpm-lock.yaml` is removed.** This repo installs with npm and tracks `package-lock.json`; the pnpm lockfile had not been regenerated since April, carried no `@pipelex/mthds-form` entry at all, and still listed `dompurify`, which left `dependencies` in v0.20.0. It never reached the npm tarball, so no consumer was affected — but `pnpm install` here produced a wrong tree.

- **Stale prose about the form kernel is swept.** Several comments still called `@pipelex/mthds-form` an optional peer, and one called it a required peer — it has been an ordinary `dependency` since v0.20.0, and the difference matters, because npm auto-installs a required peer and pnpm does not. `tsup.config.ts`, `eslint.config.mjs`, the `Makefile`, `src/standalone/__tests__/cssManifest.test.ts`, a `ConceptDetail` story and the `/bump-mthds-form` skill are corrected. `src/form/react/RunPanel.css` is the one that shipped: as `dist/form/react/RunPanel.css` it told hosts that bringing in the kernel's control styling was their lane, which stopped being true when both React entries began importing the stylesheet themselves.

- **The cascade layer's rationale is accurate for kernel 0.8.0.** `src/styles/form-kernel.css`, its regression test and `docs/run-form-panel.md` justified the layer partly by the kernel preflight's `border: 0 solid #e5e7eb` painting a pale grey hairline. Tailwind 4 defaults the border colour to `currentColor`, so 0.8.0 emits `border: 0 solid` and that symptom is gone. The layer is unchanged and still needed: the shorthand still resets what the host declared, and the `.hidden` versus `.sm:inline` collision it mainly exists for is untouched.

- **Intent hints are parsed and dropped, deliberately**: `hints` on an input slot is accepted and does not reach the `GraphSpec`. Hints travel to consumers on the input-form descriptor, which this library already reads through `@pipelex/mthds-form` — the runtime's `StuffSpec` has no `hints` field, so carrying them on a static spec would diverge from every dry and live spec. The rationale is written up in `docs/static-graph.md`.

## [v0.23.0] - 2026-09-04

### Changed

- **`@pipelex/mthds-form` moves to `^0.8.0`, and with it the controls' stylesheet changes what it asks of your tokens. This is breaking for a host that themes the form.** Both React entries import the kernel's prebuilt sheet themselves, so the kernel's Tailwind 4 migration arrives here whether or not your app ever names the package. A Tailwind 4 theme holds **whole colours**, so the sheet now emits `background-color: var(--background)` where it used to emit `background-color: hsl(var(--background))`. Define the shadcn tokens you override as complete colours — `hsl(240 10% 3.9%)`, `#0a0711`, `oklch(…)`, any of them — and not as the bare HSL triplets Tailwind 3 wanted.

  **Getting it wrong is silent, which is the part worth reading twice.** A leftover triplet computes to `background-color: 240 5.9% 10%`, which is not a colour, so the browser **discards** the declaration instead of overriding with it. Nothing fails: the build is green, the token is defined and inspects correctly in devtools, and the control simply falls back to `transparent` or to the initial `canvastext`. What you see is a panel with no surface colour and a white label on a pale background — which reads like a contrast bug or a broken design system, and sends you looking anywhere except at a stylesheet. Searching for a rule that sets the colour finds nothing, because the rule that wins sets it to something unparseable.

  **If your app declares `@pipelex/mthds-form` itself, the better move is to stop.** The kernel is a dependency of this package, so you get it without naming it, and a second declaration means a second copy in the tree — which breaks more than styling: the kernel ships React contexts, so `FieldStringsProvider` and `FieldPresentationProvider` mounted above the panel stop resolving inside it, and the panel reads the kernel's defaults while your app reads yours, silently. If you must keep the direct dependency because you import the kernel's own helpers, move it to `^0.8.0` in the **same commit** as this one: a caret range below 1.0 does not bridge a minor, so the two would otherwise resolve to different builds. And a git-commit pin taken to get a Tailwind 4 build ahead of its release has done its job — drop it.

  **One support note.** The Tailwind 4 sheet uses `color-mix()`, `@property` and `@layer`, none of which the previous build used at all. They are widely available, but if your support matrix reaches browsers older than roughly 2023, check the panel before shipping. `README.md` and `docs/run-form-panel.md` carry the corrected override example.

### Fixed

- **The documentation told hosts to write token overrides in exactly the form this release breaks.** `README.md` and both of `docs/run-form-panel.md` and `docs/theming.md` gave the worked example as `--primary: 142 71% 45%`, the bare triplet that now computes to something which is not a colour and is discarded. All three are corrected to complete colours, with the discard mechanism spelled out beside each. The README matters most of the three: it is the only one that ships in the npm tarball, so it is what a consumer reads on the registry page.

- **The README also carried pre-v0.20.0 styling advice that is now actively harmful.** It told hosts to add `./node_modules/@pipelex/mthds-form/dist/**/*.js` to their Tailwind globs, or to import the kernel's `theme.css` and `styles.css` themselves. Either one puts a second, unlayered copy of the kernel's utilities in the page — precisely the state the cascade layer introduced in v0.21.0 exists to prevent, and the one `src/styles/__tests__/formKernelLayer.test.ts` guards against. It now says the stylesheet ships with the package and that you add nothing.

- **Three documents still described the kernel as an optional peer, one of them contradicting itself.** `README.md` listed it in the peer-dependency table and told hosts to install it directly; `docs/run-form-panel.md` said "it is a peer, not a dependency" in its Installing section while its own later sections described a dependency; `CLAUDE.md`, the `Makefile` comments and `.claude/skills/bump-mthds-form/` said it was named twice, in `peerDependencies` and `devDependencies`. All of it stale since the kernel became an ordinary `dependency` declared once at a registry range. Declaring it yourself is now the thing to avoid, because a second declaration is a second copy and the kernel ships React contexts.

- **`make use-npm` was broken, and it deleted the kernel before failing.** It resolved the version to restore by reading `package.json`'s `devDependencies` entry, which has not existed since the kernel moved to `dependencies`, so it ran `npm install @pipelex/mthds-form@undefined` — a 404 — one line after having already removed `node_modules/@pipelex/mthds-form`. Leaving dev mode left you with no kernel at all.

- **The `/bump-mthds-form` skill's account of the contracts-fixture obligation is corrected** — that obligation has been discharged since the post-`0.3.0` adoption, and its note is kept rather than deleted, as the note itself asks.

- **No closed-source repository is named in this package any more.** A consuming application was named by name in a comment in `src/styles/form-kernel.css`, which ships as `dist/styles/form-kernel.css`, and in `src/shiki/pipelexLightTheme.ts`, which reaches consumers through the emitted `.d.ts` and the source map. Both now say "a consuming application". `CLAUDE.md` gains the rule so it stays that way; already-dated changelog entries are left as the historical record they are.

- **A second `## [Unreleased]` heading had been sitting in the middle of this changelog since v0.20.0, filing shipped work as unreleased.** The v0.20.0 cut inserted its own heading above the pending section instead of renaming it, so the `StuffViewer` deletion, the `output_form` fixtures and `findStuffByDigest` — all of which went out in v0.20.0 on 2026-09-02 — have been reading as unreleased ever since. The stray heading is removed and that content now sits under v0.20.0 where it shipped. Nothing moved between releases; only the heading that misfiled them is gone.

## [v0.22.0] - 2026-09-03

### Fixed

- **The graph's stuff panel names the STUFF, not the descriptor's root node.** Opening a data node headed its panel `output` — every result, every pipe. That is what `build_output_form` calls the root, and it is right in the artifact: the descriptor describes an output SLOT, which has no name of its own. It is wrong on screen, where the reader has just clicked a node called `report_pages` and the input panel beside it is headed `annual_report` — three surfaces naming one data item, and the middle one saying nothing. `StuffResultPanel` passes `stuff.name` through the kernel's new `StuffViewer` `name` prop. The graph is the one that knows which node was opened, so the graph is the one that says.

### Changed

- **`@pipelex/mthds-form` moves to ^0.7.0.** The release that carries the `name` prop above, and three layout fixes to the result view: a structure's values are flushed to the right edge of their column instead of trailing the label, a table's header is a filled `bg-muted` band rather than a near-invisible hairline, and the table fills its box instead of stopping mid-way. Its open-row detail also stops overhanging the scroller by the width of the chevron column — invisible while the detail's values started at the left, a clean cut through the last characters of each once they ended at the right.

## [v0.21.0] - 2026-09-03

### Fixed

- **The form kernel's stylesheet now arrives in a cascade layer, so it stops overriding the host's own Tailwind.** v0.20.0 was right that the kernel's classes are ours to ship and wrong to ship them raw. `@pipelex/mthds-form/styles.css` is a **complete** Tailwind build — preflight, plus every utility unprefixed and unscoped — and it is code-split, so it lands in the host's `<head>` _after_ the host's own stylesheet the moment a graph mounts. From that instant it won every tie it had no business winning, and the failure looked nothing like a stylesheet problem:
  - Its bare `.hidden { display: none }` outranked the host's `.sm\:inline` — equal specificity, ours last — so every `class="hidden sm:inline"` label in the host app vanished at every width. In `pipelex-app` that blanked the toolbar's Deploy / Dry Run / Run labels, the deploy dialog's tab labels and the responsive separators, leaving a row of unlabelled icons that appeared and disappeared with the flowchart.
  - Its preflight `*, ::before, ::after { border: 0 solid #e5e7eb }` replaced the host's default border colour, painting a pale hairline under anything carrying a border width and no explicit colour class.

  Both React entries now import `src/styles/form-kernel.css`, which is one line — `@import "@pipelex/mthds-form/styles.css" layer(mthds-form);`. Layered rules lose to unlayered rules regardless of source order, so a host keeps every declaration it makes itself and still gets the classes it never generated. A host with no Tailwind sees no change at all: a layer only decides conflicts, and there are none to decide. `theme.css` stays out as before — those tokens belong to the host.

  **Why a layer rather than the alternatives.** Dropping the import returns to the arrangement v0.20.0 fixed, where a Tailwind host silently renders a subset of the controls. A Tailwind `prefix` renames every class in the kernel's source. An `important` selector strategy raises specificity but still emits a bare `.hidden`. The layer is the only option that changes who wins without changing a single class name.

  `src/styles/__tests__/formKernelLayer.test.ts` guards the shape against a future edit that reinstates the direct import or drops the `layer()`, and `docs/run-form-panel.md` carries the full account.

### Changed

- **Storybook takes the shipped lane.** `.storybook/preview.ts` imported `@pipelex/mthds-form/styles.css` directly, which is the raw sheet this release exists to stop shipping — so the stories were exercising a lane no consumer takes. It now imports `src/styles/form-kernel.css`, the same wrapper the React entries use. It stays an explicit import rather than an inherited one because the stories reach components by their deep paths (`@form/react/RunPanel`, `@graph/react/viewer/GraphViewer`) and never through `index.ts`, so an entry's side-effect import never runs there. `theme.css` is still imported here: this repo runs no Tailwind of its own, and Storybook is the host that owes those tokens.

- **The standalone bundle ships the kernel's utilities.** It never had them: `scripts/standaloneCssFiles.mjs` is a hand-maintained allow-list and the kernel's sheet had only ever been reached through a bare package specifier, which the manifest's regression guard does not scan for. The resolved sheet is now listed beside `@xyflow`'s, ordered with the vendor base sheets so our own component CSS keeps the last word. It goes in unlayered on purpose — a self-contained HTML has no host stylesheet to lose a tie to, and the bundle is a plain `readFileSync` concatenation that cannot resolve an `@import` anyway. `STANDALONE_CSS_ALIASES` records that the wrapper stands for the resolved file, so the guard keeps its teeth: an unmapped, unlisted CSS import still fails.

## [v0.20.0] - 2026-09-02

### Fixed

- **The form kernel's styles ship with it, so a host stops rendering a subset of them.** Both React entries now import `@pipelex/mthds-form/styles.css`. A Tailwind host is supposed to generate those utilities by scanning the kernel and no host did: content globs stop at the host's own source and `node_modules` is off the sweep, so a host got exactly the classes it happened to use elsewhere and silently missed the rest. What showed was the result grid — its column template is an arbitrary value nothing else writes, so it was never generated, the grid fell back to a plain block, and a structured result rendered as a stack of labels each above its own value instead of two aligned columns. The gap was never limited to that class, and nothing reported it.

  The host cannot fix this itself, which is why the fix is here: it does not depend on the kernel directly — that indirection is the point of the re-export — neither package exports `./package.json`, and the export entries carry no `require` condition, so both routes a Tailwind config could take to locate the kernel are closed. `./graph/react` imports it as well as `./form/react`, because `GraphViewer` is usually pulled in on its own, often through a dynamic import, with the form entry never touched. `theme.css` stays out: it defines the semantic tokens a shadcn host already owns.

### Changed

- **The bundled MTHDS JSON Schema moves to `pipelex` v0.55.0.** The copy under `data/schema/` stood at v0.43.1 and described neither the `hints` members on a concept and a structure field nor `InputSlotBlueprint` — the expanded form in which a pipe's `inputs` value may be a table, `x = { concept = "S", hints = { intent = "prose" } }`, rather than only the string `x = "S"`. Also arriving with the version: `PipeLLMBlueprint.templating_style`, and the removal of `LLMSetting.prompting_target` with its `PromptingTarget` definition, which the old copy would otherwise keep accepting after the language dropped them. This repo's refresh copies `pipelex/derived/` directly rather than pulling the hosted chain, so the copy tracks the release without waiting on the mthds site deploy; the schema taken here was verified byte-identical to the one generated at the released `v0.55.0` tag, so no unreleased blueprint shape rides along.

- **BREAKING — `@pipelex/mthds-form` is a DEPENDENCY, re-exported from `./form` and `./form/react`, and the `renderStuffData` render prop is gone.** The kernel was optional and isolated behind `./form/react`, so `./graph/react` had to keep resolving without it and `GraphViewer` took a render function instead of importing `ResultPanel`. That was right while the kernel powered only the run form — a host embedding a graph viewer need not offer a way to run methods — and it stopped being right the moment `output_form` became how the viewer shows a result **at all**. A viewer whose detail panel cannot display data is not a viewer.

  Pass the artifacts instead: `<GraphViewer graphspec contracts outputForm inputForm />`. `StuffResultPanel` moved from `./form/react` to the graph's detail panel and is exported from `./graph/react`; `renderStuffResult`, `RenderStuffData` and `StuffRenderContext` are deleted. A consumer that passes no artifacts still gets the concept's structure table and no data tab — the floor for a static graph or a spec restored without its validate report.

  **A dependency, not a peer**, and the route there is worth recording because the obvious answer failed. A _required peer_ is auto-installed by npm — `make smoke-pack` proved it — and **not by pnpm**, which reports it unmet and installs nothing even with `auto-install-peers=true`. A property that holds on one package manager is not a property a library can offer, so a host would still have had to declare the kernel itself, which is the thing this change exists to remove.

  So it is a dependency, and the objection that used to rule that out — two copies means two React context identities, and a host's `FieldStringsProvider` silently fails to resolve inside our controls — is answered by the rule that comes with it: **a consumer imports the kernel through `@pipelex/mthds-ui/form` and `…/form/react`, never directly.** A host that declares nothing cannot produce a second copy. `make smoke-pack` asserts exactly that from a bare consumer declaring only this package and React: the kernel arrives, it is a dependency rather than a peer, there is **exactly one copy** in the tree, both React entries import it rather than inlining it, and `.`, `./graph` and `./static-graph` never reach it.

- **New `./form` entry** — the kernel's React-free surface, re-exported. The mirror of the kernel's own `.` entry (descriptor vocabulary, derivation, readiness, run gate, value plumbing), importable from a server action or a worker. `./form/react` re-exports the controls the same way.

  The `no-restricted-imports` / `no-restricted-syntax` block that policed the old boundary is removed — there is no boundary left to police. `shiki` is now the only optional peer.

- **BREAKING — `StuffViewer` is deleted; the graph's data panel renders through the form kernel.** The old viewer offered three tabs (HTML, JSON, Pretty), which was an honest admission of an unanswerable question: a `GraphSpec` states a concept and a payload and nothing about what that payload IS, so it sniffed URLs, guessed MIME types from extensions and ran model-authored `data_html` through DOMPurify. The standard answers that question in artifacts built for it — `output_form` gives a pipe's result one descriptor node, and the output half of `pipe_io_contracts` gives the payload's JSON Schema beside it — so the panel now pairs them through `@pipelex/mthds-form`'s `buildResultField` and renders `ResultPanel`: a table for a list of records, a two-column grid for a structure, a gallery for images, a sandboxed frame for markup, markdown for prose. Nothing inspects the value to decide. See [docs/stuff-result-panel.md](docs/stuff-result-panel.md).

  The kernel is an **optional** peer isolated behind `./form/react`, so `GraphViewer` takes a render prop rather than importing it: `renderStuffData={renderStuffResult({ contracts, outputForm })}`, exported from `@pipelex/mthds-ui/form/react`. The graph owns the selection, the lookup and the panel; the renderer owns the view. A consumer that passes nothing gets the concept's structure table and no data tab — the deliberate floor, because a tab opening onto an empty pane reads as data that failed to load.

  Removed from `GraphViewerProps`: `resolveStorageUrl`, `canEmbedPdf`, `onOpenExternally` — all three existed solely for `StuffViewer`. `onStuffNodeClick` now receives a `GraphSpecNodeIoItem` rather than the deleted `StuffViewerData`, and `ConceptDetailPanel`'s `ioData` takes the same one shape. The `./graph/react/stuff/StuffViewer.css` export-map entry is gone, and `dompurify` has left `dependencies` — it was there only to sanitize `data_html`.

  **One capability is genuinely lost and is not replaced here.** `resolveStorageUrl` exchanged `pipelex-storage://` URIs for presigned URLs before painting media; the kernel has no equivalent seam yet, so a result carrying a storage reference shows the file named rather than rendered. That belongs in the kernel's file arms, where every consumer gets it.

### Added

- **`output_form` in the generated fixtures.** `scripts/dump_validate_views.py` now calls pipelex's `build_output_form` beside the two builders it already ran — all three from one library window, since they iterate the same loaded pipes and share one key set — and the generator writes `output_form.json` beside each pipeline's bundle and an `OUTPUT_FORM_*` export in each split module. A pipeline must carry all three files to appear in the fixture; emitting a split without a descriptor would compile and render an empty result, while dropping it fails the story that imports the missing export, loudly and by name.

- **`findStuffByDigest` / `pipeRefOf`** (`@pipelex/mthds-ui/graph`) — the walk from a data item back to the pipe that produced it, which is the join both result artifacts are keyed by. Two passes, and the order is load-bearing: the same digest appears on the producer's `outputs` and on every consumer's `inputs`, and only the producer's copy is guaranteed to carry the payload. It also reports the first pipe that CONSUMES the item, which is the fallback identity for a method's own inputs.

- **A method's own inputs render too.** They have no producing pipe, so no output descriptor describes them — but the CONSUMING pipe's `input_form` entry for their slot does: the same field, seen from the other side. Pass `inputForm` alongside the other two to `renderStuffResult` and the top of a graph shows what the run was actually given. **Single-valued slots only**, and that is a correctness boundary rather than caution: an input's `json_schema` describes what a caller SENDS, so a plural slot's is a bare array, while a stuff's payload is what the runtime HOLDS, which for a plural value is a `ListContent {items}` envelope. On the single arm the two are byte-identical by construction; on the plural arm they provably disagree, so the fallback declines.

- **Every per-pipeline graph story shows its run's data.** All 34 `Graph - from run/NN …` stories now pass `renderStuffData`, wired through `stuffRendererFor(name)` and the generated `ARTIFACT_SETS` map — so clicking a data node in any of them shows what that step produced, or what the method was given, rather than a schema table. (`26 Wide Parallel` and `27 Wide Batch` are the exceptions and correctly so: their specs are built by generators, not by a bundle, so there are no artifacts to describe them.)

- **`RenderStuffData` / `StuffRenderContext`** (`@pipelex/mthds-ui/graph/react`) — the seam's types, for a host rendering stuff data its own way.

## [v0.19.0] - 2026-08-29

### Added

- **`idPrefix` prop on `RunPanel`**: New optional prop that explicitly namespaces control DOM ids, for when something outside the panel must address a control — `getElementById`, a deep link that focuses a field, an end-to-end selector. Unset, the prefix comes from `useId`; `""` writes the bare path ids back.
- **`input_form` fixtures**: `make fixtures-contracts` now generates and exports `input_form` descriptors alongside `pipe_io_contracts`, and both views are required to render the form fixtures — a pipeline carrying only one is skipped rather than half-emitted.

### Changed

- **`RunPanel` requires a `descriptor` prop**: `RunPanel` now requires the `input_form` `descriptor` prop in addition to `contract`. Form derivation is driven by that descriptor (field kinds, constraints, presence, and authored order), with the contract co-walked beside it; the kernel's old concept-name and schema-shape heuristics are gone. Both artifacts come from one `/validate` call — ask for `views: ["pipe_io_contracts", "input_form"]`. Required rather than optional because omitting it silently renders an empty form. (Breaking)
- **Bumped `@pipelex/mthds-form` to `0.5.0`**: Upgraded the core form kernel dependency, in both the peer range and the dev range. Below 1.0 a caret range does not bridge a minor, so hosts pinned to `^0.4.0` must bump too. (Breaking)
- **Wire-visible native types**: `native.Date` and `native.Html` now travel as their declared content models rather than falling back to prose — `native.Date` is an object over `DateContent { date, time }`, not `{ text }`. A concept refining `native.Text` is unchanged. If you persist run inputs, values captured before this bump are in the old shape.
- **`mthds` peer dependency**: Hosts of `./form/react` now install `mthds` as well — the kernel declares it a required peer (`^0.24.0`) and re-exports its protocol types, so a package manager with peer auto-installation adds it for you. This library neither imports nor re-declares it, and graph-only consumers are unaffected.
- **Fixture generation scripts**: Renamed `scripts/dump_pipe_io_contracts.py` to `scripts/dump_validate_views.py`; it now dumps both `pipe_io_contracts` and `input_form` from a single library window, so the two share one key set.
- **Documentation**: Updated `docs/run-form-panel.md` and `CLAUDE.md` for the new `descriptor` requirement, `idPrefix` behavior, and the renamed fixture script.

### Fixed

- **DOM id collisions across several `RunPanel`s**: A control's DOM id used to be the field's dotted path verbatim — unique within a form but not within a document — so two panels sharing an input name emitted duplicate ids (`id="match.score"`) and each `<label for>` bound to the first. The kernel now namespaces control ids and the panel scopes one prefix around its own form, restoring click-to-focus without touching the underlying value paths.

## [v0.18.0] - 2026-08-25

### Added

- **New `RunPanel` component** — Added the `@pipelex/mthds-ui/form/react` entry point exporting `RunPanel`, which renders a pipe's input form from its IO contract (field rendering, readiness gating, wire-ready payload generation) without executing the run. See `docs/run-form-panel.md`.
- **Optional form kernel** — Added `@pipelex/mthds-form` as an optional peer dependency. Graph-only consumers install nothing extra; form consumers install the kernel. Import isolation is enforced via ESLint to prevent bundle leakage.
- **Vendored MTHDS Test Corpus** — Added a read-only, byte-identical copy of the canonical MTHDS Test Corpus (`data/mthds-corpus/`) for cross-language conformance testing of the static graph builder.
- **Contracts fixture generation** — Added `make fixtures-contracts` to generate `pipe_io_contracts` fixtures offline, without full pipeline inference.
- **New developer commands** — Added `make smoke-pack` to verify the built tarball from a bare consumer's perspective, and `make use-local` / `make use-npm` to swap between local and published builds of the form kernel.
- **`bump-mthds-form` Claude skill** — Added a skill that automates and guides updating the form kernel dependency.
- **Documentation** — Added `docs/run-form-panel.md` for the new panel, plus static-graph multi-file package and theming notes.

### Changed

- Bumped `@pipelex/mthds-form` to `0.4.0` in both the peer and dev ranges; hosts using the form panel must update their kernel version to satisfy the caret range. (Breaking)
- **S2 contracts reshape** — Updated `pipe_io_contracts` fixtures to the new S2 wire format: the boolean `optional` flag is replaced by a three-valued `presence` marker, `multiplicity` gained a `fixed` arm, and `item_count` was added. (Breaking)
- **Unified submit validation** — The submit path now uses the kernel's `gateRunInputs`, so the Run button and the programmatic submit gate enforce identical validation rules (e.g. catching blank required text inputs).
- **Reduced browser bundle size** — The `ajv` validator is no longer shipped to the browser for hosts rendering the panel.
- **Corpus sync** — Synced the vendored MTHDS corpus to `pipelex` v0.51.0, adding invalid entries for negative testing and `fails_at` tags. The sweeps read each entry's `validity` and take only the valid ones.
- **Improved form gating** — Fixed-count list inputs (`Concept[N]`) now gate the Run button until the exact count is met, and required structured inputs must be interacted with before the Run button enables.
- **Better form controls, via the kernel bump** — An optional structured input stays absent until touched, `native.Number` travels inside its declared envelope, `native.YesNo` renders as a switch, a number's declared `minimum` / `maximum` reach the stepper, and a blocked run names the field the method wrote rather than the title pydantic gave it.
- **Storybook styling** — Storybook now uses the form kernel's prebuilt styling lane (`theme.css` + `styles.css`) to accurately test the default Tailwind preflight environment.
- **Shared fixture discovery** — Fixture generation scripts now use a shared discovery helper to sweep the local pipelines and the vendored corpus together.
- **Prop documentation** — `RunPanel`'s `env` prop now documents that `uploadingIds` unions with the panel's own set rather than overriding it, and `running` documents that a host must set it synchronously inside `onRun`.

### Fixed

- **Startup crash** — Updated `uri_format` in `.pipelex/pipelex.toml` to `{hash}.{extension}` to fix initialization failures with `pipelex` 0.51.0.
- **Contracts dump data loss** — Fixed the Python contracts dump script dropping the `item_count` field by removing `exclude_none=True`.
- **Error summary translation** — The host's `translate` function now receives the entire error summary instead of a subset of error routes.
- **UI state bugs** — Optional inputs no longer disappear from the UI when cleared, and `env.disabled` now disables the Run button in addition to the form fields.
- **Duplicate runs** — Fixed a race where two `requestSubmit()` calls in the same synchronous block started duplicate runs; a submit that passes the gate is now latched until the end of the current task.
- **Accessibility** — Fixed the Run button label contrast to meet WCAG AA in both light and dark themes.
- **Native validation veto** — Added `noValidate` to the panel's `<form>` so a decimal in a number field no longer silently vetoes submission.
- **Upload tracking** — The host's `uploadingIds` now joins the panel's internal tracking set instead of replacing it, so an in-flight upload the panel started can no longer be hidden.
- **Run gate hardening, via the kernel bump** — A deeply nested value no longer overflows the stack (the emptiness walk stops at a depth cap, which guards cycles at the same time), a request body that is not an object is refused rather than repaired into `{}` and accepted, and an input whose name collides with `Object.prototype` is read correctly.
- **Packaging & tooling** — The packaging smoke test now catches missing CSS imports and `"use client"` directives; the isolation guards catch a dynamic `import()` of the form kernel; the standalone CSS manifest guard works on Windows and in both directions; partial fixture generation (`--only`) no longer re-sources the vendored corpus entries; and each fixture generator mode demands exactly the executable it invokes (CLI vs. Python venv).
- **Static graph builder** — The concept reference parser handles optional (`?`) and force (`!`) presence markers; the fixture sweep fails on any diagnostic, including warnings; multi-file bundle merging lets a concrete pipe definition override a forward declaration, reporting `signature-type-mismatch` when the two disagree; and `refines` now refuses multiplicity and presence suffixes.
- **Syntax highlighting** — Fixed the MTHDS Shiki grammar to highlight presence markers.

## [v0.17.0] - 2026-08-14

### Added

- **The detail panel now shows the model that actually ran, not just the one that was requested.** A GraphSpec names a model at three rungs of one ladder — the authored choice (`$writing-factual`), the handle the pipe resolved to (`@default-premium`, frequently still an alias because aliases resolve at inference time), and the model that actually served the call. The panel showed the middle rung under a label promising the bottom one, so the same `Model` row read `claude-4.6-sonnet` on one node and `@default-premium` on another with nothing to distinguish them. pipelex now carries the real thing on `usage.by_model`, and `ModelRows` shows it as `Model`, adding a `Requested` row only when the handle differs — no duplicate row when a pipe named its model directly. A node that used several models (a `PipeLLM`'s text pass and object pass resolve separately) gets a row each with its call count. A dry or static graph, having nothing to report, falls back to the requested handle. `validateGraphSpec` normalizes an absent `by_model` to `[]` so specs generated before per-model attribution still load, while still rejecting a malformed one.

- **Per-node cost in the side panel.** pipelex now attributes each inference call to the graph node that made it, so `node.usage` and `spec.usage` come down with every run graph; this renders them. Clicking a card shows the cost on the status line, beside the duration and formatted like it — `● Succeeded  23.57s  $0.0138` — since those are three facts of the same kind about the same run. A thin chevron expands the diagnostics behind it: call counts, priced-call counts, total tokens, the per-category breakdown, and the node's own figures alongside its branch's. Nothing about cost appears on the graph cards themselves; the card is for structure. A controller runs no inference of its own, so it reports its `subtree_*` half — the rollup pipelex computes once, so no consumer re-derives it and disagrees.

  The design refuses three things, each of which would state something false about money: `cost: null` is never rendered as `$0.00` (it means nothing was priced, not that it was free); a node whose calls were only partly rated renders `≥ $0.0043`, because its cost is a lower bound; and a **dry run shows nothing at all** — it executes nothing, so its usage counts are simulated and presenting them as measurements would be a fabrication. Where there is no price the panel shows nothing rather than a `0` or a `—`, each of which would imply something. Cost therefore appears only on a real run.

  **No token counts are rendered anywhere**, which is also deliberate: extract, search and image generation are billed per request, and pipelex encodes that price by putting exactly `1_000_000` in each token category (rates are per-million, so the arithmetic reproduces the per-request price). A one-page extract reports 2,000,000 "tokens" — a scaled request counter, not a measurement — and a controller's subtree total sums those sentinels with real LLM tokens, so no token figure is trustworthy at any level of a graph. `cost` is the number that survives the encoding. `validateGraphSpec` gates the field at the boundary (`cost` must be `number | null`, counts must be present rather than defaulted to zero): types alone are a compile-time fiction, and a malformed usage would otherwise flow through as trusted data and be rendered as a price. See `docs/usage-attribution.md`.

- **The whole LIVE fixture corpus was regenerated against real models, so every `Live Run` story now shows real prices.** All 32 pipelines, $2.85 of inference. Live output is not reproducible — a model's content differs run to run — so five snapshot fingerprints shifted: four were pure relabeling (parallel branches numbered in the opposite order), and `RFP_QUALIFIER` genuinely changed shape, its `assess_single_requirement` batch fanning out over 30 requirements where the previous run's model extracted 46. Node and edge counts were checked against the previous fixtures before re-baselining, since a changed count is a content difference rather than relabeling.

- **The DRY fixture corpus records what a dry run really did: no cost, no tokens.** `scripts/generate-fixtures.mjs` deliberately does **not** pass `--mock-usage` — that flag makes a dry run report invented token counts, and a fabricated number on screen is the same class of error as a fabricated price. A DRY spec now carries usage objects with zero tokens and a null cost, which is the truth about a dry run. `assertValid` gains a matching gate on freshly generated specs — graph usage present, every node carrying a usage object, an empty `unattributed` bucket, all-null DRY costs, and each CONTAINS parent's subtree covering its children's — so an attribution that half-lands fails loudly instead of silently emptying the fixtures. There is deliberately no token assertion: zero tokens is the correct result, not a symptom. Specs reused from disk are exempt from the gate, since they may predate usage attribution and a partial `--only` run must still work against an older corpus.

### Changed

- **A pipeline directory now holds exactly what the current pipelex CLI emits, and `generate-fixtures.mjs` is its only writer.** The directories had accumulated a second, older generation of artifacts — `live_run.html`, `dry_run.json`, `live_run.json`, `input_schema.json`, an unprefixed `mermaidflow.mmd` — written by a script that no longer exists, from a `mthds-wip/` layout this repo has not had for months. They were dated April, present on some pipelines and absent on others (26 through 34 had none at all), referenced by nothing, and their ReactFlow HTML still loaded React from unpkg rather than the pinned `@pipelex/mthds-ui` bundle the CLI ships today. Nothing regenerated them, so they could only rot.

  The generator now writes the whole set, uniformly, from the same run that produces the spec: `<mode>_run_graph.html` (the standalone viewer), `<mode>_run_mermaidflow.mmd` / `.html`, `live_run_main_stuff.json`, and an `inputs_template.json` projected offline on the free DRY pass. Renders are copied only after the spec passes `assertValid`, so a rejected spec never leaves a refreshed render beside it, and a missing CLI output fails loudly rather than committing a pipeline with half its renders. A dry run's main stuff is deliberately not committed — it is the string `--mock-inputs` invented, so it would be diff churn carrying no information. The new HTML is an order of magnitude smaller (~10KB against ~93KB) because the viewer is fetched from jsDelivr under SRI instead of bundled.

  Three more dead things went with them. `all_graphspecs.json` and `all_graphspecs_with_io.json` were April-era aggregate dumps of the whole corpus, shaped `{pipeline_NN: {nodes, edges}}` with no `meta` block at all — they predate the `meta.format` / `meta.mode` contract, so `validateGraphSpec` would reject every entry, and nothing in the repo read them. Six PDFs under `pipeline_26/.pipelex/storage/normalized/` were run detritus committed before `.pipelex/storage/` was gitignored: `inputs.json` references `inputs/*.pdf` directly and never a `pipelex-storage://` URI, and a regenerated run writes storage to the repo-root `.pipelex/` instead, so nothing had touched them since April.

  `bundle.mthds`, `inputs.json`, `inputs/`, `structures/` and `shared_inputs/` are now the only authored files under `data/pipelines/`.

- **The whole corpus was regenerated against pipelex 0.43.1 — DRY and LIVE, all 32 pipelines, $2.82 of inference over 159 calls.** The LIVE half ran per-pipeline rather than as one sweep, so no failure could leave the half-swept mixed-version tree a failed full sweep leaves behind; all 32 succeeded. Live specs now carry the per-model attribution and the input/output cost split (`claude-4.6-sonnet`, `claude-4.8-opus`, `azure-document-intelligence`, `linkup-standard`, `nano-banana`), which is what the `Model` row and the cost line render.

  Live output is not reproducible, so three LIVE fingerprints shifted. `CV_BATCH_SCREENING` was pure relabeling — identical node and edge counts. The other two changed shape because a model extracted a different number of items from an unchanged input: `RFP_QUALIFIER` fanned out over 30 requirements against 31, and `BATCH_WITH_INNER_SEQ` over 3 records against 11. Counts were checked per pipe code before re-baselining, and both remained internally consistent across the batch's inner sequence.

- **The bundled MTHDS JSON Schema is refreshed to pipelex v0.43.1.** Only the generator's version stamp moved — the authoring surface `src/static-graph/` parses against is byte-identical between 0.41.0 and 0.43.1, so this confirms rather than corrects the reference contract.

- **The repo-local `.pipelex/` was four months stale and is refreshed from the pipelex kit.** Its model deck was generated 2026-04-28 and still named models that no longer exist (`gemini-3.0-pro`, `claude-4.7-opus` as `best-claude` and every `default-premium`), so fixture generation resolved aliases against a catalog the gateway had moved past. The config file also predated `is_generate_usage`, `max_concurrency`, `secrets_config` and `plugins`. Refreshed `pipelex.toml`, `telemetry.toml`, `plxt.toml`, `pipelex_service.toml`, the backend model catalogs and the deck (via `pipelex update`), keeping the one deliberate local delta: only `pipelex_gateway` and `internal` are enabled, since this repo has no BYOK credentials and runs fixtures through the gateway.

## [v0.16.0] - 2026-08-11

### Added

- **The `YesNo`, `Date`, and `Time` natives now have real fixture coverage.** They were taught to the static graph in the previous entry, but the only bundle using them was an inline Storybook string — invisible to every fixture-driven sweep in the repo, and not runnable by pipelex (its prompts put an `@ref` inline, which the runtime rejects). Three bundles in `data/pipelines/` replace it, so the three sweeps that auto-discover `pipeline_*` pick them up with no wiring: `parseFixtureBundles` (parses with no error diagnostics), `buildFixtureGraphs` (builds a `validateGraphSpec`-clean static spec, deterministically), and `parity` (static topology matches pipelex's own dry-run spec).
  - `pipeline_32` **Meeting Triage** — `Date[]`, `Time`, and a bare `YesNo` as stuff nodes, plus a local concept refining a native: the four resolution paths the catalog fix touched, in one graph. Replaces the inline `NATIVE_CONCEPTS_BUNDLE`; the `NativeConcepts` story now renders it.
  - `pipeline_33` **Availability Routing** — the natives where the graph machinery works on them: `batch_over` a native `Date[]` driving a `PipeBatch` fan-out with per-item stuff, and a `PipeCondition` branching on a native's structure field (`urgent.yes_no`). Parity holds for both, with no accepted divergences.
  - `pipeline_34` **All Native Concepts** — one `PipeLLM` per remaining native output (`Number`, `Html`, `TextAndImages`, `JSON`).
- **A corpus oracle for the native catalog, which narrows the upstream-addition gap.** `src/static-graph/__tests__/nativeConceptsCorpus.test.ts` sweeps every `data/pipelines/*/dry_run_graph_spec.json` — pipelex output, not something this repo authored — and asserts each `concept_registry` entry with `domain_code === "native"` against the catalog: the code is one the catalog knows, and its description and structure class name match exactly. A native pipelex emits **into the corpus** that our catalog lacks now fails a test, which `docs/static-graph.md` previously stated no in-repo test could detect. The scope is exactly that: a dry spec's registry holds the concepts that spec references, not every native pipelex knows, so a new native no bundle uses is still invisible and remains a job for tooling outside this repo. Coverage is every catalog code except `Dynamic`, which has no authorable output position; the set of codes the corpus reaches is written out explicitly so deleting a fixture fails rather than silently emptying the oracle. It fails in a confusing place — regenerating fixtures breaks a native-concepts unit test — so it carries a failure guide pointing at the catalog.

- **`pipeline_32` and `pipeline_33` now carry real LIVE fixtures.** They shipped with placeholder LIVE specs (the DRY spec re-tagged, the only two in the repo) because a `PipeLLM` outputting `Date`, `Date[]`, or `Time` failed pydantic validation on every real model response. That was an upstream bug — a `mode="before"` field validator forfeited pydantic's strict-JSON acceptance of ISO strings, and instructor validates structured output in strict mode — fixed in [pipelex#1089](https://github.com/Pipelex/pipelex/pull/1089). Both bundles were regenerated with `make fixtures-live ONLY=…`, so the `StaticVsLive` and per-pipeline `LiveRun` stories now compare against real inference, and `pipeline_33`'s batch fans out over live-produced dates. `make fixtures-live ONLY=pipeline_32` is the standing end-to-end check that the temporal natives survive a live run.

- **Smoke stories for the whole DRY catalog, and a guard so it stays that way.** `PipelineSmoke.stories.tsx` renders each fixture through `GraphViewer` in a browser and asserts nodes appear, but it is hand-written (Storybook indexes static exports, so the stories cannot be generated in a loop) and had drifted: pipelines 26, 28, 30 and 31 were each added to the catalog without a smoke story, across four separate changes, with nothing to notice. The four are added, and `fixturesConsistency.test.ts` now fails — naming the missing key — when a catalog entry has no smoke story.

### Changed

- **`scripts/generate-fixtures.mjs` derives each barrel from the split modules on disk.** Previously the barrel was written from the specs a given invocation happened to assemble, so a partial run (`--only`) that omitted any pipeline — one with no on-disk spec for that mode — silently dropped its export and broke typecheck. It became reachable when `pipeline_32`/`33` shipped without a `live_run_graph_spec.json` (they have real LIVE fixtures now, per the entry above); the fix is general and holds for any partial run. The LIVE placeholder bootstrap now also runs for partial runs (a new pipeline's story could not otherwise resolve its LIVE import), and the LIVE barrel is rewritten unconditionally on a DRY run — it is derived from disk, so it is idempotent and self-heals a barrel left stale by an earlier partial run. Split writes stay `existsSync`-guarded, so real LIVE data is never clobbered.

- **`make fixtures-live` is now documented as an `ONLY=`-only command.** A full-corpus live run rewrites each spec as it goes and has no skip path, so it sweeps every fixture onto whatever pipelex the local CLI happens to be, inside whatever change is in flight, and any single failure — network, quota, a model that will not produce a given output shape — aborts partway and leaves a half-swept, mixed-version tree. `make fixtures-live-missing` is the recovery, and only when the failure was transient. The caution now lives where it is read: a comment on the target in the `Makefile`, and both the regeneration section and the command table in `CLAUDE.md`. It is a convention, not a guard — the target still runs without `ONLY=`, so the argument is the contributor's to remember.

- **`PipeParallelBlueprint.combined_output` is now optional (breaking for anyone constructing the type by hand).** pipelex 0.41.0 removed the field — a parallel always combines now — so it is absent from every registry dump; it was declared **required** here, the same defect as `templating_style` below. Made optional rather than removed because, unlike `templating_style`, it is still read: `buildStaticGraphSpec` uses it to name the combined stuff and `PipeParallelDetail` renders it, so the static builder keeps honoring it as a legacy authoring key. Whether it should keep doing so now that the bundled schema rejects the key is still open. No fixture regeneration is pending — the committed corpus never carried it.

- **Updated the bundled MTHDS JSON Schema to pipelex v0.41.0.** The schema is generated from the pipelex blueprint models and gitignored there, so drift never shows up in a PR — this copy had fallen behind. Concept structure field types gain `datetime` and `time`: a `.mthds` declaring either was **valid at runtime but rejected by this copy**, which is the user-visible half of the drift. This copy was further behind than the other consumers' and also drops two members the language has since removed: `PipeParallelBlueprint.combined_output` and the `type` key on `PipeSignatureBlueprint` — a stale copy keeps accepting both. Refreshed from the released `pipelex` v0.41.0 tree via the same direct copy `make schema-refresh` performs (this consumer reads `pipelex/derived` directly and does not depend on the S3/`mthds.ai` release chain, which is still serving v0.27.0).

- **`PipeLLMBlueprint.llm_prompt_spec` drops `templating_style` (breaking for anyone constructing the type by hand).** pipelex 0.41.0 removed the field from `LLMPromptBlueprint`: it existed as a cache for a derived value, and the style now travels as a `make_llm_prompt` parameter instead, so the key is simply absent from every PipeLLM dump — graph specs included — run or no run. It was declared **required** here, so a spec generated by 0.41.0 no longer satisfies the type. No component ever read it. `normalizePipe` stops emitting it too.
  - **`TemplateBlueprint.templating_style` is unchanged** and stays declared — nested prompt blueprints, compose and img-gen still carry it. Only the spec-level key on PipeLLM is gone; the two are easy to confuse when grepping.
  - The pre-0.41 graph-spec fixtures under `data/pipelines/` and their `_generated` story specs still carry `"templating_style": null` at the spec level. They are harmless — the generated `.ts` specs are cast `as unknown as GraphSpec`, so no excess-property check applies — and each drops the key when it is next regenerated. `pipeline_32`/`33`/`34`, generated against 0.41.0, already lack it, which is what the corpus looks like once swept.

### Deprecated

- **The `type = "PipeSignature"` tag on a signature block is retired.** Omitting the type _is_ the signature, and that is the only spelling pipelex 0.41.0 accepts — it removed `PipeSignature` from the blueprint `type` discriminator, so a bundle still carrying the tag no longer loads there. This renderer keeps accepting it, because rejecting it would blank the graph for anyone mid-migration (see the type-less `PipeSignature` fix below for what that hole looks like). It now surfaces as a warning diagnostic instead: a new `retired-signature-tag` member on the exported `DiagnosticCode` union, carrying pipelex's own migration wording, so a host that renders diagnostics tells the author to drop the key. Drop it — the tolerance is a migration ramp, not a supported spelling.

### Fixed

- **The dry-run concept panel no longer hides optional schema fields.** `ConceptDetailPanel` filtered its structure table down to required fields whenever `isDryRun` was set. In dry mode that table is the _only_ view — the panel suppresses fabricated payloads, so there is no Data tab and nothing else to read — which made the filter land on a concept description and misreport the concept: `native.Date` is pinned as `date` + optional `time`, and the dry panel asserted date-only. It also made the `req` badge column vacuous, since every surviving row was required by construction. All fields render in dry mode now, badges included; suppressing fabricated dry-run data is untouched and stays. Non-dry rendering is unchanged (it never filtered).

- **The static graph now knows the `YesNo`, `Date`, and `Time` native concepts.** The catalog in `conceptRefs.ts` mirrors the standard's pinned native set by hand, and those three codes were never added — so a `.mthds` typing an input or output as `YesNo`, `Date`, or `Time` had it resolved as an ordinary concept of the authoring domain: the detail panel showed a **blank description and the wrong domain**, the structure class name was the synthetic `<domain>__YesNo` instead of `YesNoContent`, and `refines = "YesNo"` qualified to `<domain>.YesNo` — a refinement chain pointing at a concept that does not exist. Nothing threw; the codes were always valid MTHDS, the renderer just did not know them. All three now resolve into the `native` domain whether written bare or qualified (`native.Date`), with or without a multiplicity suffix.
  - The rest of the catalog's descriptions are now copied verbatim from the pinned set too (`Dynamic`, `TextAndImages`, `Page`, `JSON`, `SearchResult`, `Composite` had drifted into paraphrases). The wording is display-only, so this changes what a detail panel reads, nothing structural.
  - A new test pins the expected code list, so editing the catalog is a deliberate two-place change rather than a silent one. It cannot detect an upstream addition on its own — both lists live here, and nothing this repo diffs enumerates the native codes, which is why the drift went unseen in the first place. See `docs/static-graph.md` → "Native Concepts".
  - Also fixes the structure schema `parseMthdsBundle` derives for a concept, stale against the same release: `time` and `datetime` field types were missing from the mapping entirely and fell through to an untyped string, and `date` still carried `format: "date-time"` from before `datetime` existed as its own type. Squarely the natives' business — `native.Date`'s pinned structure is `date` + `time`, and `native.Time`'s is `time`. This corrects the `json_schema` a static `GraphSpec` hands to hosts; it changes nothing on screen in this repo, because `ConceptDetailPanel`'s type column reads `type` and ignores `format` (along with `enum`, `items`, and `default` — a separate gap, still open).

- **The static graph now recognizes a type-less `PipeSignature`, the only spelling pipelex 0.41.0 accepts.** A signature has no `type` in `.mthds` — omitting the type _is_ the signature — but `normalizePipe` still required a `type` from the known-classes set, so it reported `unknown-pipe-type` and dropped the pipe. The step that called it then failed to resolve and **vanished from the graph entirely**, edges included: a hole plus two panel errors, on exactly the half-written methods the static graph exists to render. The retired `type = "PipeSignature"` spelling still renders, now with a warning — see Deprecated above. `signature_for = "PipeSignature"` is dropped to `null`, matching pipelex's `PipeType`, which no longer has that member.
  - `KNOWN_PIPE_TYPES` keeps `PipeSignature`: the GraphSpec `pipe_type` / `pipe_registry` surface genuinely does carry it (the _runtime_ `PipeSignature` serializes its tag normally; only the _blueprint_ excludes it). The two surfaces disagree from 0.41.0 on, so the authored-surface split now lives in `normalizePipe`, its only reader.

## [v0.15.0] - 2026-07-21

### Changed

- **Validation targeting is now domain-qualified: `ValidationIssue.pipeRef` replaces `pipeCode` (breaking).** Node decorations identify pipes the way the pipelex runtime does — by fully-qualified pipe ref (`domain_code.pipe_code`) — never by bare code. In a bundle where two domains declare the same pipe code, a bare-code match rang every same-code node; the matcher now compares `issue.pipeRef` against each node's `domain_code`/`pipe_code` pair, and a node missing either field is never matched. An emitter that cannot qualify a bare code must leave the issue untargeted (panel-only) rather than decorate by guess. `nodeId` targeting and its precedence are unchanged. New `makePipeRef` / `parsePipeRef` helpers (exported from the root and the `static-graph` entry point) mirror pipelex's `QualifiedRef` semantics — last-dot split, malformed dot-forms rejected, cross-package `alias->…` refs opaque — so hosts consume the canonical parsing instead of re-implementing it.

### Added

- **`Diagnostic.domain_code` — the declaring bundle's domain on every static diagnostic (additive).** `parseMthdsBundle` stamps each file's diagnostics with that file's namespace domain (`UNKNOWN_DOMAIN` when the bundle declares none), `mergeBundles` and the static walk stamp theirs with the namespace being processed, and entry selection stamps the diagnostics it can attribute (a missing or unresolvable `main_pipe` names its declaring domain); only genuinely ownerless diagnostics stay unstamped (unparseable TOML, or entry selection with no resolvable owner). This is the file identity `staticDiagnosticsToValidationIssues` needs to qualify a `pipe.<code>` locator into a `pipeRef` — and the hook hosts need to resolve a diagnostic to its declaring file when pipe codes collide across domains.

## [v0.14.0] - 2026-07-17

### Added

- **Validation node decorations.** Targeted `ValidationIssue`s now decorate the graph nodes they concern — same `validationIssues` prop as the toolbar widget, no extra wiring. `ValidationIssue` gains optional targeting fields: `pipeCode` (decorates every rendered invocation of that pipe) and `nodeId` (one precise invocation; wins when both are set); issues with neither stay panel-only, and unresolvable targets (e.g. pipes skipped during the static walk) are silently panel-only too. Decorated pipe cards and controller groups render a severity ring (outline — layout-neutral, so a verdict flip never re-runs layout or resets the viewport) plus a corner count badge whose tooltip lists each issue's message and `Fix:` line; worst severity wins per node. Folding rolls issues up: a folded controller's badge aggregates its hidden descendants' issues, so folding never hides an error. `staticDiagnosticsToValidationIssues` auto-fills the targeting fields from diagnostic paths, so static diagnostics decorate the graph for free. New pure helpers exported from the root: `buildValidationDecorations`, `applyValidationDecorations`, `resolveIssueTargetNodeId`, `NodeValidationSummary`. See `docs/validation-widget.md`.
- **Validation navigation, both directions.** Clicking an issue row in the validation panel still fires `onValidationIssueClick` (host source-jump) and now also pans the viewport to the issue's target node with a temporary flash halo; clicking a node's count badge opens the validation panel. The dropdown open state moved from `GraphToolbar` into `GraphViewer` to make the latter possible (`GraphToolbar` gains controlled `validationOpen` / `onValidationOpenChange` props — breaking for direct `GraphToolbar` consumers).

## [v0.13.0] - 2026-07-17

### Added

- **Static method-graph parser (new `@pipelex/mthds-ui/static-graph` entry point).** A pure-TypeScript, React-free module that parses raw `.mthds` TOML text into blueprint-shaped bundles: `parseMthdsBundle(tomlText)` (smol-toml parse + lenient narrowing that never throws — uninterpretable content becomes diagnostics) and `mergeBundles(bundles)` (per-domain namespace merge with keep-first duplicate handling and cross-file concept enrichment). Parsed pipes normalize to the existing `PipeBlueprintUnion` registry shapes and concepts to `ConceptInfo` (with a best-effort derived `json_schema`), so parsed entries can feed a GraphSpec `pipe_registry` / `concept_registry` directly. First phase of the static graph builder; the authoring-surface schema is checked in under `data/schema/mthds_schema.json` (`make schema-refresh`).
- **Static↔dry parity harness.** A permanent Python↔TS drift detector: a vitest suite builds every fixture bundle statically and compares it against the checked-in pipelex dry-run GraphSpec, normalized to a canonical structural form (containment-path node identity, dry batch fan-out collapsed to one branch, runtime fields stripped) and compared over exactly what the renderer consumes — node multiset, containment tree, and the per-stuff producer/consumer relation derived with `buildDataflowAnalysis`. Every fixture pipeline matches with an empty allowlist; the harness's own sensitivity is tested so it cannot pass vacuously.
- **Toolbar validation widget (opt-in, hidden by default).** `GraphViewer` gains `validationState` / `validationIssues` / `onValidationIssueClick` props: when a host passes a `validationState` (`validating` | `valid` | `invalid` | `error`, new `VALIDATION_STATE` const + `ValidationState` / `ValidationIssue` types), the toolbar renders a status widget as its first section — spinner while validating, green check when valid, red cross with an issue-count badge when invalid, warning triangle when no verdict could be produced. Clicking it opens a dropdown (`ValidationPanel`, also exported with its pure helpers `validationLabel` / `validationPanelPlacement`) listing the issues — severity, locator chip, message, suggested fix, owning file — with row clicks forwarded to the host for source navigation; the dropdown placement derives from the toolbar anchor so it always unfolds toward the graph. The widget is presentation-only: the host owns the validation lifecycle and the issue list (e.g. the VS Code extension renders the static graph instantly, then drives `validating → valid | invalid | error` from `pipelex-agent validate`). A new `staticDiagnosticsToValidationIssues` helper on the `static-graph` entry point projects static-analysis diagnostics onto the same panel shape. See `docs/validation-widget.md`.
- **Static graph builder: `.mthds` TOML → renderable GraphSpec, no Python anywhere.** `buildStaticGraphSpec(mergedSet)` and `buildStaticGraphSpecFromToml(tomlText | tomlText[])` (both on the `static-graph` entry point) walk the parsed method statically — pipe invocations, scope-based input binding with dotted-prefix matching, controller recursion (sequence / parallel / condition / batch, including inline `batch_over` steps materialized as synthetic PipeBatch nodes like the runtime does) — and emit a `GraphSpec` with `meta.mode: "static"` that the existing `GraphViewer` renders unchanged. Identity is fully deterministic: invocation-path node ids, raw-string stuff digests, `static:`-namespaced edge ids. Best-effort by design: unresolvable refs are skipped with diagnostics, cycles render as leaves, `alias->…` dependency refs render as opaque signature cards, and half-written bundles still produce a graph. Every fixture bundle builds a validator-clean spec (sweep-tested).

### Changed

- **Static walk semantics aligned with the pipelex runtime** (driven by the parity harness, all verified against dry-run fixtures): working memory is one flat namespace — results produced inside a nested sub-sequence are now visible to later steps of ancestor sequences (parallel/batch branches still fork a copy); condition outcome children all carry the invoking step's `result` as their output stuff name; condition outcomes routing to the same target pipe (including `default_outcome`) merge into a single child node whose `tags.outcome` and `contains`-edge label carry all routing values; controllers expose transparent outputs on their io under the invoking slot name while the producing leaf keeps its local name.
- **Repo-local `.pipelex/pipelex.toml` updated for pipelex 0.36.x:** stripped config sections the current CLI rejects (`temporal`, `cogt.tenacity_config`, `pipelex.tracing_config.temporal_dynamodb`) so fixture generation runs again. Note: the fixture corpus itself remains pinned to the pre-0.36 pipelex generation — regenerating it is a separate task because PipeParallel semantics changed upstream (`combined_output` was deleted; parallels now always combine).

### Fixed

- **`PipeExtractBlueprint.document_stuff_name` is now `string | null`.** The pipelex runtime sets exactly one of `image_stuff_name` / `document_stuff_name` (an image-based extract serializes `document_stuff_name: null`), so the previous non-null `string` type misdescribed real registry payloads. Breaking for consumers reading the field without a null check.

## [v0.12.0] - 2026-07-06

### Added

- **`StuffViewer` renders native `Html` concepts in a real sandboxed iframe.** When a stuff is (or wraps) an MTHDS `Html` concept, the HTML tab now renders its `inner_html` inside a fully sandboxed `<iframe>` (`sandbox=""`, `srcDoc`) instead of flattening it with inline sanitization. A full `<!doctype html>` document with its own `<style>` — an invoice, quote or report — now renders faithfully and stays isolated from the host page (no style leakage, doctype/`<head>`/`<style>` preserved). The markup still passes through a whole-document DOMPurify sweep as defense in depth. A new `extractInnerHtml` helper (`stuffViewerUtils.ts`) finds `inner_html` either directly (`{ inner_html, css_class }`) or one level deep in a structured concept that holds an `Html` field (e.g. `{ title, date, html_repr: { inner_html, css_class } }`); whitespace-only values are treated as absent so the viewer falls through to the existing `data_html`/JSON paths. Copy and Download on the HTML tab prefer this `inner_html`. New stories `Graph/StuffViewer` → `NativeHtmlConcept` and `WrappedHtmlConcept`; see `docs/stuff-viewer.md`.

## [v0.11.0] - 2026-06-30

### Fixed

- **Render `PipeStructure` operator nodes in the method graph.** A node with `pipe_type: "PipeStructure"` — emitted by pipelex for a real LLM-backed operator that turns Text into a structured concept (via `structuring_method = preliminary_text` or explicit authoring) — now validates and renders as an ordinary operator card (badge `Structure`) instead of throwing `GraphSpecValidationError` and blanking the entire viewer (the standalone adapter's "Failed to render method graph" screen). `PipeStructure` joins `PipeOperatorType`, gains a `PipeStructureBlueprint` in the registry union, and the detail panel shows its structuring config (model, text variable, output multiplicity, rendered prompt).
- **`PipeStructure` detail panel: surface an inline `llm_choice` model, drop the constant structuring row.** When `llm_choice` is an inline LLM setting object (a serialized `LLMSetting`) rather than a string handle, the Model row now derives its label from the object's `model` field instead of disappearing; the runtime-resolved model still wins when present. The always-constant "Structuring" row is gone — pipelex hardcodes `structuring_path`, so it never carried information.
- **Don't drop runtime execution data when a blueprint can't be resolved.** For any recognized operator or controller node whose blueprint isn't in the registry (partial/streaming graph, missing entry), the detail panel now falls back to the generic execution-data dump instead of rendering nothing — matching how unrecognized pipe types already behave. Previously such a node showed only "Blueprint not available" and silently hid its resolved model, rendered prompt, and other runtime values.

## [v0.10.0] - 2026-06-29

### Added

- **Configurable toolbar position:** The built-in floating toolbar is now positionable via a new `toolbarPosition` prop on `GraphViewer` (and `config.toolbarPosition`). It accepts any of the `TOOLBAR_POSITION` anchors — `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, `bottom-right`, `center-left`, `center-right` — exposed as the `TOOLBAR_POSITION` constant / `ToolbarPosition` type. The bar's orientation is derived from the anchor (`toolbarOrientation` helper, also exported): the two edge-center anchors render a vertical column, every other position a horizontal row. The bar's side (left / center / right) is likewise derived via the exported `toolbarSide` helper. The prop is controlled and reactive (precedence: prop → `config.toolbarPosition` → `top-right`); persistence is the host's responsibility. The toolbar now renders inside a ReactFlow `<Panel>`, which owns all base positioning (anchor + margin), so the center anchors are truly centered. The default stays `top-right`, so existing consumers are unaffected. Right-anchored positions still dodge the open `DetailPanel`. The standalone config validates `toolbarPosition` and rejects unrecognized values. See `docs/toolbar-position.md`.

## [v0.9.0] - 2026-06-21

### Added

- **`system` theme mode:** The graph supports a tri-state theme mode (`system` → `light` → `dark`). In `system` mode it live-syncs with the host's `prefers-color-scheme` without a reload. New `GraphThemeMode` (`dark | light | system`) type and `GRAPH_THEME_MODE` constant; `GraphTheme` stays the resolved binary (`dark | light`) the palette consumes. The `system` value matches what pipelex emits (`ReactFlowTheme.SYSTEM`) and the React ecosystem convention (`next-themes` / shadcn).
- **`systemTheme` prop:** A new `GraphViewer` prop lets non-browser hosts (e.g. VS Code webviews) inject and authoritatively drive `system` theme detection. Omit it and `system` follows the browser.
- **Theme detection helpers:** Exported `useSystemTheme` and `detectSystemTheme` for external React and non-React consumers to read the environment's color scheme.
- **Standalone error screen:** The standalone HTML wrapper now renders a visible error screen for malformed embedded configs or specs (e.g. invalid JSON, bad `theme`/`direction`/`foldMode` tokens, a failed GraphSpec check) instead of failing silently to a blank page.
- **Documentation:** Added a `docs/theming.md` guide covering mode vs. resolved themes, SSR handling, and migration steps, plus design docs in `wip/` for theme auto-mode and `PipeSignature` node rendering.

### Changed

- **BREAKING:** The default theme is now `system` (previously `dark`). Consumers that don't set a `theme` will follow the OS/browser color scheme; pass `theme: "dark"` or `theme: "light"` to lock the appearance.
- **BREAKING:** `GraphViewer`'s `theme` prop and `config.theme` now accept `GraphThemeMode` (`dark | light | system`) instead of just `dark | light`.
- **BREAKING:** The `onThemeChange` callback signature changed from `(theme) => void` to `(mode, resolvedTheme) => void`. It now fires on toggle clicks, external prop updates, and live system changes, reporting both the selected `mode` (for persistence) and the `resolvedTheme` (for chrome sync). Handlers wired to the old single `theme` arg must handle the new `"system"` value (see `docs/theming.md` → "Migrating from the old `onThemeChange`").
- **Centralized theme management:** The library-owned in-graph toolbar is now the single source of truth for theme state. The standalone wrapper no longer manages page-level theme or its own toggle; page chrome stays in sync via `onThemeChange`.
- **Strict theme parsing:** The standalone config parser now throws on present-but-unrecognized theme values instead of silently coercing them to `dark`.

### Fixed

- **Standalone FOUC:** Added a static CSS fallback for `<body data-theme="system">` so page chrome is themed correctly on first paint, even before JS loads or if JS is disabled.
- **Legacy environment support:** Avoided a crash where `window.matchMedia` lacks the modern `addEventListener` API (e.g. older WebKit, some Electron/VS Code webviews) by falling back to the legacy `addListener`.
- **SSR hydration:** `useSystemTheme` now safely defaults to `dark` on the server to prevent crashes when `window` is undefined.

## [v0.8.0] - 2026-06-20

### Added

- **Render `PipeSignature` stub nodes in the method graph.** A node with `pipe_type: "PipeSignature"` — emitted by pipelex under `--allow-signatures` for a contract-only pipe that is declared but not yet implemented — now validates and renders as a distinct dashed, muted "stub" card (badge `Signature`) instead of throwing `GraphSpecValidationError` and blanking the entire viewer. `PipeSignature` joins `PipeOperatorType`, and the detail panel shows a "declared but not yet implemented" note for it.
- **`validateGraphSpec` — structural validation for GraphSpec JSON.** New exported function (`src/graph/validateGraphSpec.ts`) that enforces the GraphSpec contract before anything renders it: `meta.format` must be `"mthds"`, the spec must have nodes, every node needs a `description` and `domain_code`, and controller/operator nodes need a `pipe_code`. `GraphViewer` runs it at its input boundary, so a malformed or incomplete spec now fails fast with a descriptive error naming the offending node instead of silently rendering a broken or empty graph downstream.
- **`pipe_code` on graph nodes.** Controller and operator nodes now carry a `pipe_code` — the code of the pipe definition the node instantiates, distinct from the per-node `id`. It is used for node identification and to group cousin controllers (multiple instances of the same pipe). `validateGraphSpec` requires it on every controller and operator node.
- **`canceled` pipe status.** `PipeStatus` gains a `canceled` value, rendered across pipe cards, the pipe detail panel, and status badges alongside the existing `succeeded` / `failed` / `running` / `scheduled` / `skipped` states.

### Changed

- **GraphSpec JSON must now include `pipe_code` on controller and operator nodes, and a `status` on every node.** Breaking change for consumers feeding hand-built or pre-existing GraphSpecs: `validateGraphSpec` (invoked by `GraphViewer`) throws on a node missing `pipe_code`, and the node `status` field is no longer optional. GraphSpecs emitted by current pipelex already satisfy both. `buildPipeCardPayload` was refactored to consume the now-guaranteed `PipeCallNode` shape directly.
- **`StuffViewer` surfaces content serialization failures** instead of rendering empty on error, and ships its own `StuffViewer.css`.

### Internal

- **Pipeline fixtures are now generated from `.mthds` bundles instead of hand-maintained.** Removed the checked-in per-pipeline GraphSpec `.ts` files (`cvScreening.ts`, `rfpQualifier.ts`, …) and replaced them with `scripts/generate-fixtures.mjs`, which runs each bundle under `data/pipelines/` through the pipelex CLI and emits typed `_generated.dry.ts` (mock inputs, no inference) and `_generated.live.ts` (real inference) consumed by the Storybook stories. New Makefile targets: `make fixtures` / `make fixtures-live`, plus `ONLY=pipeline_NN` to regenerate specific pipelines and `make fixtures-live-missing` to fill only the gaps — partial runs merge into the complete fixture file rather than overwriting it.

## [v0.7.0] - 2026-06-11

### Changed

- **Detail panel close button scrolls with the content.** The "x" was an absolutely-positioned overlay pinned to the panel, floating over whatever scrolled beneath it; it now lives in a flow row at the top of the scrollable content, so it scrolls out of view with the content (close = scroll back up). It passes under the sticky pipe header on scroll.
- **Concept detail panel: structure behind a tab.** When a stuff node has instance data, the panel shows "Data" / "Structure" tabs with Data selected by default — the schema table no longer pushes the data viewer below the fold. Without data (dry run / unexecuted), the structure renders directly as before. Tab state resets when selecting a different node.

### Added

- **`pipelex-light` shiki theme.** Light counterpart of `pipelex-dark` — same scopes one-for-one, VS Code Light+ values for generic tokens, darkened brand accents (coral/teal/green/magenta/orange) for contrast on white. New exports: `pipelexLightTheme`, `getMthdsThemes()` (both themes, for editors like Monaco that register every theme up front); `getMthdsTheme(name?)` now takes an optional theme name (defaults to `pipelex-dark`).
- **Storybook stories for the shiki module** (`Shiki/Themes`): pipelex-dark, pipelex-light, and a side-by-side comparison.

### Removed

- **BREAKING: stock shiki themes dropped.** `dark-plus`, `monokai`, `dracula`, and `one-dark-pro` are no longer bundled or accepted by `highlightMthds` — `MthdsThemeName` is now `"pipelex-dark" | "pipelex-light"`. Consumers passing a removed theme name must switch to a pipelex theme (the playroom highlight API was updated in the same change).

## [v0.6.5] - 2026-05-15

### Added

- **Light theme.** `GraphViewer` now supports a `"light"` theme alongside the existing `"dark"` default (still dark unless `theme="light"` is passed). New props: `theme` (`"dark" | "light"`), `showThemeToggle` (defaults to `true` — renders a sun/moon button in the floating toolbar; set to `false` to hide it), and `onThemeChange` (fired on every theme change).

### Fixed

- **Standalone adapter silently swallowed malformed embedded JSON.** `readJsonScript()` in `src/standalone/adapter.ts` parses the `pipelex-graphspec` and `pipelex-config` `<script type="application/json">` tags that pipelex emits into the standalone HTML viewer. Its `catch` block returned `null` on any `JSON.parse` failure, making a malformed tag indistinguishable from a legitimately absent one — so if the upstream HTML generator ever emitted broken JSON, the viewer rendered an empty graph with no error reported anywhere. The catch now re-throws an `Error` naming the offending `<script>` tag and the underlying parse message; the throw lands in the post-mount data-load tick, so it surfaces in DevTools / `window.onerror` without white-screening the already-mounted viewer. The legitimate "tag absent or empty → `null`" path is unchanged.

## [v0.6.4] - 2026-05-13

### Fixed

- **Folded fold mode now forces `showControllers` on at initialization.** When `initialFoldMode` (or `config.foldMode`) was `"folded"` but the host left `showControllers` off, the GraphViewer rendered folded controllers as pipe cards but hid the toolbar's expand-all button — the user had no global path to unfold the graph and had to click each folded card individually. `GraphViewer` now overrides `initialShowControllers` to `true` whenever the effective fold mode is `"folded"`, so the toolbar always exposes the expand-all action on a folded-on-startup graph. Hosts can still toggle `showControllers` off interactively after the initial render.

## [v0.6.3] - 2026-05-13

### Fixed

- **Standalone bundle was missing from the published npm tarball.** Releases v0.4.0–v0.6.2 ran only `npm run build` (tsup) before `npm publish`, which produces `dist/index.js`, `dist/graph/`, and `dist/shiki/` but not the standalone IIFE bundle (`scripts/build-standalone.mjs` writes to `dist/standalone/`). Downstream consumers that load the bundle from a CDN (jsDelivr / unpkg) hit a 404 — the bundle existed only in maintainers' local checkouts. Coupling `build:standalone` to `build` via a `postbuild` hook (plus pointing `prepare` at `npm run build` so the `npm publish` lifecycle doesn't run a bare `tsup` and clobber `dist/standalone/`) fixes this, and a new release-workflow guard fails CI if the standalone files are missing before publish.

### Changed

- **LR pipe-card header now puts `pipe_code` on its own line below `pipe_type`.** In horizontal (LR) layout the narrow pipe cards previously crammed badge + code + status onto one row; long codes were cut off by ellipsis. The header now wraps onto two rows for LR (badge/status on top, code below) and stays single-row for TB. Card height estimation in `elkGraphBuilder` was split into per-direction constants (`PIPE_CARD_HEADER_HEIGHT_LR` / `_TB`) so the layout reserves the right vertical space.

## [v0.6.2] - 2026-05-12

### Fixed

- **Standalone bundle: `foldMode` was not forwarded to `GraphViewer`.** The `foldMode` field on `GraphConfig` and the `initialFoldMode` prop on `GraphViewer` shipped in v0.6.0, but `src/standalone/adapter.ts` picked config keys out of the embedded `pipelex-config` JSON explicitly and silently dropped `foldMode`. Hosts of the IIFE bundle (`graph-viewer.{js,css}`, including pipelex's reactflow HTML output) couldn't seed the initial fold state — controllers always started fully expanded regardless of what the embedded config said. The adapter now validates `foldMode` against the `FOLD_MODE` constants (`"folded"` / `"expanded"` / `"auto"`), falls back to `"expanded"` on missing or invalid values, and forwards it to `GraphViewer` as both `initialFoldMode` and inside `config`. Config parsing was extracted into a new pure module `src/standalone/viewerProps.ts` (with `buildViewerProps()`) so the wire-through is now unit-tested. Third standalone-bundle wire-through gap in the v0.4–v0.6 window after the v0.4.1 / v0.6.1 missing-CSS fixes — consumers of the npm package were unaffected because they pass `foldMode` to `GraphViewer` directly.

### Internal

- **Automated regression guards against standalone-bundle drift.** Two CI-enforced parity tests close the gap that produced the v0.4.1 / v0.6.1 / v0.6.2 fixes. First: `buildViewerProps` was refactored to spread the embedded config blob (`...cfg`) and then override only validated fields (`foldMode`, `direction`, `showControllers`) — any future `GraphConfig` key now flows through automatically, eliminating the v0.6.2-shape bug class. A new `viewerProps.test.ts` parity test asserts every key in `DEFAULT_GRAPH_CONFIG` reaches the output, catching the case where someone reverts to cherry-picking. Second: the hand-maintained `cssFiles` allow-list in `scripts/build-standalone.mjs` was extracted into `scripts/standaloneCssFiles.mjs` (shared by the build and the test), and a new `cssManifest.test.ts` walks `src/**/*.{ts,tsx}` for relative `.css` imports and asserts every resolved path is present in the manifest. Together these prevent the next "wire-through silently dropped" regression from reaching a release.

## [v0.6.1] - 2026-05-12

### Fixed

- **Standalone bundle: `GraphToolbar.css` was missing.** `scripts/build-standalone.mjs` concatenates CSS files into the standalone bundle via an explicit allow-list (the JS build uses `loader: { ".css": "empty" }`, so side-effect CSS imports from React components are stripped on purpose). The toolbar stylesheet `src/graph/react/viewer/GraphToolbar.css` — introduced in v0.4.0 alongside the floating `GraphToolbar` component — was never added to that list, so every consumer of the standalone IIFE bundle (`graph-viewer.{js,css}`, including mthds-ui's own `graph-standalone.html` demo) rendered the toolbar in the DOM but with no styling (no `position: absolute`, no backdrop, no button visuals) — effectively invisible. Consumers of the npm package were unaffected because their bundler (e.g. Next.js, esbuild with proper CSS loader) picks up the side-effect import from `GraphToolbar.tsx` directly. The CSS file is now in the allow-list and ships in `graph-viewer.css`.

## [v0.6.0] - 2026-05-12

### Added

- **Foldable pipe controllers.** Each `PipeSequence` / `PipeParallel` / `PipeCondition` / `PipeBatch` controller group now has a fold toggle (`⤡`) in its header bar. Folded → the group collapses to a single pipe card with the controller's badge, IO, and status; expanded (default) → renders as today. Edges into/out of the controller are reattached to the folded card; internal-only edges are dropped; batch labels collapse to `[N]`. A new pure transform `applyFolds()` (`src/graph/graphFolds.ts`) drives the rewrite; `PipeCardBase` renders an `⤢` expand button on folded cards. Per-instance state — fold/unfold independently across nodes.
- **Cousin folding.** A normal click on a controller's fold/expand button mirrors the action to every other controller that shares the same `pipe_code` (its "cousins" — e.g. three `route_by_match` controllers in a batched pipeline fold together). Hold `alt`/`option` to fold or expand only the clicked controller. Exposed as `FoldToggleOptions { soloMode?: boolean }` and `findCousinControllers()` for downstream consumers.
- **"Fold all" / "Expand all" toolbar buttons.** Built-in toolbar gains two buttons that fold or expand every controller in the current graph. Hidden when `showControllers` is off or no controllers exist; each button disables itself when its action would be a no-op (with a `(nothing to fold)` / `(nothing to expand)` tooltip suffix). Wired through new optional `GraphToolbar` props (`onFoldAll`, `onExpandAll`, `foldAllDisabled`, `expandAllDisabled`).
- **`initialFoldMode` prop on `GraphViewer` + `foldMode` field on `GraphConfig`.** Hosts can now seed the controller fold state when a graph first opens, instead of always starting fully expanded. Three values are accepted via the new `FOLD_MODE` constant: `"folded"` collapses every controller into a single pipe card on the first layout pass, `"expanded"` leaves them as group wrappers (previous behavior), and `"auto"` is a pass-through reserved for renderer-defined heuristics — it currently behaves the same as `"expanded"`. The seed is applied once per graphspec; users can still fold/unfold individually via the toolbar afterwards. `DEFAULT_GRAPH_CONFIG.foldMode` defaults to `"expanded"` so existing consumers see no change.
- **`buildPipeCardPayload()` exported helper** (`src/graph/pipeCardPayload.ts`) for building a `PipeCardPayload` from a `GraphSpecNode` + `GraphSpec` + `DataflowAnalysis`. Used internally by `buildDataflowGraph` and `applyFolds`; available for consumers that want to render pipe cards outside the standard pipeline.

### Changed

- **BREAKING: `GraphSpecNode.pipe_type` is now required (was optional).** The runtime always needs a pipe type to pick the right card layout, badge, and operator/controller classification; allowing it to be missing forced a silent `"PipeFunc"` fallback in `buildDataflowGraph` that masked malformed inputs. Consumers building `GraphSpec` values by hand must set `pipe_type` on every node — pipelex CLI output already does so. The operator/controller distinction inside `buildPipeCardPayload` now reads `analysis.controllerNodeIds` rather than string-matching against `pipe_type`.
- **Keyboard focus rings on graph control buttons** (`.controller-group-fold`, `.controller-group-collapse`, `.pipe-card-expand`, `.pipe-card-io-more`). The previous `all: unset` reset removed the native `:focus-visible` outline; an explicit ring is now drawn so keyboard users can see what's focused.

### Fixed

- **Folded controller hiding its declared output stuff node.** When the outermost folded controller declared a stuff as one of its outputs (e.g. `match_analyses` on the `batch_analyze_cvs_for_job_offer` PipeSequence in `cv_batch_screening`), the stuff lived inside the controller via `buildChildToControllerMap`'s "stuff produced by controllers themselves → assign to parent controller" step. Folding the controller hid the stuff with the rest of the internals and collapsed its incoming `batch_aggregate` edges into self-loops, so the final output disappeared from the graph. `applyFolds` now promotes such stuff nodes out of their outermost folded declarer to that declarer's parent context, so the folded pipe-card stays connected to its external output (the surviving batch edge keeps its dashed style and is relabeled `[N]`).

## [v0.5.2] - 2026-05-12

### Fixed

- **Spacebar input swallowed in editors mounted next to `GraphViewer`.** ReactFlow's default `panActivationKeyCode='Space'` attaches a `window`-level keydown listener that can call `preventDefault()` on the spacebar, blocking text input in adjacent editors (e.g. Monaco). `GraphViewer` now sets `panActivationKeyCode={null}` on its `<ReactFlow>` so the space key is never intercepted at the window level.

## [v0.5.1] - 2026-05-05

### Added

- **New exported type `FieldResolution`** (`{ method: "from_var" | "fixed" | "template" | "nested"; rendered?: string }`).
- **`canEmbedPdf` and `onOpenExternally` props on `StuffViewer`, `ConceptDetailPanel`, and `GraphViewer`.** Hosts that can't render `<embed type="application/pdf">` (e.g. VS Code webviews, which run inside Electron without the Chromium PDFium plugin) can now set `canEmbedPdf={false}` to fall back to a clickable tile that triggers `onOpenExternally` (or `window.open` if not provided). `onOpenExternally` also overrides the default `window.open` behavior of the StuffViewer toolbar's "open externally" button — wire it to the host's external-open mechanism (e.g. `vscode.env.openExternal` via postMessage). Both props are forwarded through `GraphViewer` → `ConceptDetailPanel` → `StuffViewer` so consumers only have to pass them once at the top level.
- **`PDFContentEmbedDisabled` Storybook story** demonstrating the embed-disabled fallback tile.

### Changed

- **PipeCompose `execution_data.resolved_fields` → `execution_data.fields`.** Per-field resolution record `{ method, rendered? }` keyed by field name; `rendered` is set only for `template` fields. The detail panel reads `rendered` for templates and ignores other methods (their contract lives in the blueprint).

### Internal

- Prettier reformat across detail panel files, `GraphToolbar`, `GraphViewer`, and `StuffViewer`.

## [v0.5.0] - 2026-05-04

### Added

- **First publish to the npm registry as `@pipelex/mthds-ui`.** Adds `publishConfig` (`access: public`, `provenance: true`) so the scoped package publishes as public with npm provenance attestations. The `release.yml` workflow now builds, runs tests, and publishes to npm on every push to `main` when the `package.json` version isn't already on the registry, then tags the commit and creates a GitHub release with notes pulled from this changelog.
- **`./graph/react/viewer/GraphToolbar.css` subpath export.** The toolbar stylesheet was already copied to `dist/` by `tsup` but wasn't reachable through the package's `exports` map, forcing consumers to import it via deep paths. It's now a first-class export alongside the other component stylesheets.

## [v0.4.1] - 2026-04-16

### Fixed

- **`GraphToolbar` rendered without styles in the published package.** The v0.4.0 toolbar shipped as invisible/unstyled for every consumer because `tsup.config.ts` didn't register `GraphToolbar.css` — tsup silently dropped the `import "./GraphToolbar.css"` from the built JS and never copied the file to `dist/`. The CSS file is now externalized and copied to `dist/graph/react/viewer/GraphToolbar.css` alongside the other component stylesheets. Added a `CSS Packaging` section to `CLAUDE.md` documenting the two-step registration required whenever a new `.css` file is added.

## [v0.4.0] - 2026-04-16

### Added

- **Built-in floating toolbar on `GraphViewer`** with five controls, grouped left-to-right: toggle layout direction (LR ↔ TB), toggle pipe-controller grouping, then a separator followed by `−` zoom out, `+` zoom in, and fit-view. Zoom/fit buttons delegate to xyflow's own `zoomIn()` / `zoomOut()` / `fitView()` on the ReactFlow instance — no custom zoom math — but share the dark translucent chrome of the direction/controllers buttons so the whole cluster reads as one toolbar. The toolbar now lives inside mthds-ui so every consumer gets the same UI — no need to re-implement it per app. Positioned absolutely at the top-right of the graph background; when the detail panel is open, the toolbar shifts left by the panel's width so it stays on the graph background (never over the panel) and remains visible at any panel size. New `hideToolbar` prop disables it for consumers that want to provide their own controls. (`<Controls />` from `@xyflow/react` was considered but rejected: its light-theme chrome clashed with the dark toolbar and its built-in positioning can't shift with the detail panel.)
- **`pipelex-storage://` URI resolution in `StuffViewer`** via a new `resolveStorageUrl?: ResolveStorageUrl` prop. Internal pipelex-storage URIs aren't browser-fetchable; the viewer now calls the consumer-supplied resolver to exchange them for short-lived, browser-fetchable URLs (e.g. presigned S3) before rendering images/PDFs inline. If the stuff data already has an `http(s)://` URL, that's preferred and the resolver is skipped. Resolution is async, cancellation-safe on unmount/stuff-change, and falls back to the "no preview" placeholder if the resolver returns `null`. The resolver is threaded through `ConceptDetailPanel` and `GraphViewer`'s built-in stuff detail panel so consumers only have to pass it once at the top level.
- **Smarter MIME detection via `resolveMimeType`** (new utility in `stuffViewerUtils`). Previously, PDF/image preview decisions were made from `stuff.contentType` — but `contentType` is often the concept tag (e.g. `"document"`), not a MIME type. The resolver now checks in order: (1) `contentType` when it already looks like a MIME, (2) `data.mime_type` (Document content carries this), (3) the file extension in `filename` or in the URL/URI. Supports `pdf`, `png`, `jpg`/`jpeg`, `gif`, `webp`, `svg`, `bmp`. This makes storage-resolved PDFs and images actually render as previews instead of falling back to raw JSON.
- **New public exports** from `@pipelex/mthds-ui/graph/react`: `ResolveStorageUrl` type, `extractStorageUri(data)`, and `resolveMimeType(data, contentType, url)` — consumers can reuse them when building custom viewers or precomputing preview state.
- **`GRAPH_DIRECTION` constant** exported from `@graph/types` (mirrors the existing `EDGE_TYPE` pattern). `GraphDirection` type is now derived from it. Use `GRAPH_DIRECTION.TB` / `LR` / `RL` / `BT` instead of string literals so the compiler enforces exhaustiveness.

### Changed

- **BREAKING: `GraphViewer` props `direction` and `showControllers` renamed to `initialDirection` and `initialShowControllers`.** They are now initial values for internal state (the built-in toolbar drives user-facing toggling). Consumers that previously passed these as controlled values should either rely on the new toolbar or set `hideToolbar` and manage state externally via their own UI.
- **`getHtmlTabLabel` now accepts `string | null | undefined`** (was `string | undefined`) to match the new `effectiveMime` nullability inside `StuffViewer`.
- **Standalone HTML shell: removed the redundant external toolbar** (direction toggle, controllers toggle, zoom in/out/fit). Those now live inside `GraphViewer` itself, and the external buttons stopped driving viewer state once `direction`/`showControllers` became mount-only initial props. Title/logo and theme toggle remain. DOM ids `direction-toggle`, `controllers-toggle`, `zoom-in`, `zoom-out`, `zoom-fit` no longer exist.
- **Direction toggle now handles all four axes.** Previously, clicking the toggle while `direction` was `RL` or `BT` collapsed the graph to `TB`. The toggle now treats `TB`/`BT` as vertical and `LR`/`RL` as horizontal, flipping between the two canonical forms so label, icon, and click behavior stay consistent. (Flagged in PR review: cubic-dev-ai.)

### Fixed

- **Storage URL resolver output is now scheme-validated** through the same `isInlineRenderableUrl` guard used by every other URL path in `StuffViewer` — a faulty or compromised resolver can't slip `javascript:` / `data:` / `vbscript:` URLs into `<img>` / `<iframe>`. (Flagged in PR review: cubic-dev-ai.)
- **Stale resolved storage URL** when switching between two `pipelex-storage://` stuff items: the viewer now clears the previously resolved URL synchronously before kicking off the new async resolution, so the new item never briefly renders the old one's image/PDF during the in-flight window. (Flagged in PR review: cubic-dev-ai, greptile-apps.)
- **`ResolveStorageUrl` JSDoc** now documents the stable-reference requirement (wrap in `useCallback` or define outside the component), since the resolver is in `StuffViewer`'s `useEffect` deps and a fresh arrow on every parent render re-triggers the presigned-URL fetch. (Flagged in PR review: greptile-apps.)

## [v0.3.4] - 2026-04-10

### Fixed

- **PipeCompose detail panel was surfacing input data as if the pipe had produced it**. The panel was reading `execution_data.resolved_fields` for every construct field method, which made `from_var` fields display the actual value pulled from working memory (e.g. `score = 2`, `candidate_name = "John Doe"`). That value isn't authored by the pipe — it lives in the input stuff node — so showing it on the pipe was misleading. The panel now follows a strict design rule: it shows the **field contract**, not runtime data. `from_var` displays as `← match_assessment.score` (the path), `fixed` as `= "no_match"` (the literal), `nested` recurses, and `template` is the only method that still shows the rendered output (since template is the only construct method where the pipe actually computes something new).
- **PipeCompose detail panel: long resolved field values broke the KV row layout**: when `execution_data.resolved_fields` contained a long value (e.g. an LLM-generated `rationale` of 800+ chars), the value wrapped across many lines inside a flex row designed for one-line content. The label drifted to the vertical center of the wrapped block. Long values (>60 chars or containing newlines) now render as a labeled `FieldBlock` (bordered scrollable text box, max-height 240px) instead of a KV row. The KV row CSS was also hardened (`align-items: flex-start`, `flex: 1 1 0`, `word-break`, `overflow-wrap`) as defense-in-depth.

### Added

- **Recursive nested construct rendering in the PipeCompose detail panel**. Previously, `nested` fields rendered as a flat `(nested construct)` placeholder, hiding everything inside. The panel now walks the construct tree recursively: each nested sub-construct renders its own header (`name · nested · N fields`) followed by its sub-fields, indented 12px per depth level, with a green left border connecting the sub-section to its parent. Deep structures (4+ levels) are fully visible by default — no clicking, no tooltips, just scroll. Implementation lives in a new `ConstructFieldsBlock` component in `PipeComposeDetail.tsx`.
- **Reorganized detail panel storybook layout** under `src/graph/react/detail/__stories__/`:
  - `Stuff/` for stuff/concept stories (`ConceptDetail.stories.tsx`)
  - `Resizable/` for the resizable panel stories
  - `Pipes/` with one subfolder per pipe type (`PipeLLM/`, `PipeExtract/`, `PipeImgGen/`, `PipeSearch/`, `PipeSequence/`, `PipeParallel/`, `PipeCompose/`)
  - Inside `Pipes/PipeCompose/`, dedicated edge-case files: `TemplateMode`, `ConstructFixed`, `ConstructFromVar`, `ConstructTemplate`, `ConstructNested`, `ConstructMixed`, `ConstructRenderedTemplates`, `EmptyTemplateField`
  - Shared helpers (`detailPanelDecorator`, `PipeStory` wrapper, `makeComposeBlueprint`, sample text fixtures) extracted into `_shared.tsx`
- **HUGE-content stress-test variants for every PipeCompose construct story**. Each construct edge-case file now has a `Huge*` story exercising the renderer at scale: ~3000-char rationale paragraph, ~4000-char multi-paragraph email template, 25-question interview bank, deeply-structured pipeline config object, 14-field deeply-nested `from_var` paths, 4-level deeply-nested sub-constructs. Stress-tests `FieldBlock` rendering, panel scroll behavior, and the recursive nested renderer.

### Changed

- **`PipeComposeConstructField.method` is a closed union** (`"from_var" | "fixed" | "template" | "nested"`). Previously included a trailing `| string` escape hatch that absorbed the literal cases and killed exhaustiveness checking on switches. The construct field formatter is now exhaustive — any new method added to the union will fail to compile until it's handled. (carried forward from v0.3.3 work, finalized here)
- **`PipeComposeConstructField.nested`** now typed as recursive `PipeComposeConstructBlueprint | null` instead of `Record<string, unknown> | null`. Enables the recursive renderer to drill into sub-constructs with full type safety.

## [v0.3.3] - 2026-04-10

### Fixed

- **PipeCompose detail panel empty for field-level construct form**: `PipeComposeDetail.tsx` only read the legacy monolithic `blueprint.template` field, which is `null` when a pipe uses `[pipe.X.construct]` (the field-level form where each output field has its own method — `from_var`, `fixed`, `template`, `nested`). The panel now renders the `construct_blueprint.fields` map: non-template fields appear as a FIELDS section with KV rows, and each template field gets its own `PromptToggle` labeled `Template — <field_name>`.
- **Runtime-resolved construct values now rendered**: when the graph tracer emits `execution_data.resolved_fields` (new in pipelex worker), the panel shows the runtime value instead of the static blueprint summary. Template fields display the Jinja-rendered text (with `$var` substitutions applied), and `from_var`/`fixed` fields show the concrete value pulled from working memory. **(Note: this behavior was reversed in v0.3.4 — see the v0.3.4 entry for the rationale.)**
- **PipeCompose template-field routing bug**: fields with `method === "template"` but an empty/null `template` string were misrouted to the non-template KV section and rendered as `(template)`. Routing now depends on `method` alone — `PromptToggle` already returns null when both `templateText` and `renderedText` are falsy, so empty templates are handled gracefully. (PR #23 review)
- **Pipe card description clipping in LR and TB**: description was hardcoded to `-webkit-line-clamp: 2` for both directions, which didn't match the card shapes. LR cards (narrow/tall) are now 3-line clamped vertically; TB cards (wide/short) are 1-line with horizontal ellipsis. Both truncate cleanly with `...`.
- **Pipe card height undercounted for wrapping pills in TB**: the height estimator assumed 3 pills per row regardless of pill width, so long input names caused outputs to overflow the card and get clipped. The estimator now bin-packs pills against the available area width (accounting for label column + padding) and reserves accurate height per wrapping row. The description height also now scales with actual line count instead of a fixed 24px reserve.
- **Stuff nodes wider than pipe cards in LR**: stuff nodes were capped at 400px regardless of direction, while LR pipe cards max out at 240px — producing visually lopsided graphs. Stuff node width now tracks the pipe card max for the current direction (240 in LR, 400 in TB).
- **Stuff/pipe node labels overflowed their container**: `renderLabel.tsx` set no max-width or truncation on label/concept spans, so long identifiers bled past the node edges. Both spans now truncate with `text-overflow: ellipsis` + `white-space: nowrap` and surface the full text via a native `title` tooltip on hover.

### Changed

- **`PipeComposeBlueprint.template` is now `string | null`** (was `string`). Reflects reality: the field is null when `construct_blueprint` is used instead.
- **New types: `PipeComposeConstructField`, `PipeComposeConstructBlueprint`**. Strongly typed replacement for the previous `construct_blueprint: Record<string, unknown> | null`. Consumers can now introspect field methods, from paths, templates, and fixed values with full type safety.
- **`PipeComposeConstructField.method` is a closed union** (`"from_var" | "fixed" | "template" | "nested"`). Previously included a trailing `| string` escape hatch that absorbed the literal cases and killed exhaustiveness checking on switches. `formatConstructField`'s switch is now exhaustive — any new method added to the union will fail to compile until it's handled. (PR #23 review)
- **Pipe card layout constants extracted** in `elkGraphBuilder.ts`. The height estimator was a pile of magic numbers; it's now a set of named `PIPE_CARD_*` constants with comments pointing at the matching CSS rules, plus two pure helpers (`estimateDescriptionLines`, `countTbPillRows`) that are individually reviewable. The `320px` height cap is preserved.

## [v0.3.2] - 2026-04-10

### Fixed

- **Detail panel CSS not loading in consumers**: `DetailPanel.css` and `StuffViewer.css` were extracted into `index.css` by tsup but never imported by the built JS. Externalized both CSS files in `tsup.config.ts` so their imports are preserved in the output, matching the existing `graph-core.css` pattern.
- **PromptToggle showing empty when only template available**: When `renderedText` (from execution_data) was undefined, the component showed blank instead of falling back to `templateText`. Now shows whichever text is available, defaulting to rendered when both exist.

### Added

- `renderDetailExtra` prop on `GraphViewer`: render function that injects custom content below the built-in detail panel for the selected node. Enables consumers to add app-specific UI (e.g., input forms) without reimplementing the panel.
- `DetailPanel.css` export in `package.json` (`./graph/react/detail/DetailPanel.css`)

## [v0.3.1] - 2026-04-09

### Fixed

- Edge type `"bezier"` renamed to `"default"` to match ReactFlow v12 (fixes console spam)
- `useState` hooks moved before early return in `PromptToggle` (React rules of hooks violation)
- Guard `navigator.clipboard` before `writeText` call (prevents error when Clipboard API unavailable)

### Changed

- `EDGE_TYPE` constant object for ReactFlow edge types (replaces string literals)

## [v0.3.0] - 2026-04-09

### Fixed

- Close button z-index fixed to stay above sticky header

### Added

- Resizable detail panel: drag the left edge to resize between 280px and 800px, width persists during session
- Escape key closes the detail panel (controllable via `closeOnEscape` prop)
- Sticky header in pipe detail panel: pipe info, status, inputs, outputs stay pinned at top while scrolling
- Prompt expand/collapse toggle button: collapsed shows 300px with scroll, expanded shows full content
- Copy button on prompt blocks (system prompt, user prompt, template)
- PipeLLM and PipeCompose: prompts moved to bottom of the detail section
- `useResizable` hook for horizontal panel resize (pure React, no dependencies)
- Storybook stories: resizable panel (default/min/max width), local image/PDF fixtures
- Pipeline 30: CV Analyzer with concept refinement (`DetailedMatchResult` refines `MatchResult`), dry + live runs
- Pipeline 31: RFP Qualifier with structured concepts, dry + live runs
- Concept detail panel stories: parent concept (`Evaluation`) and refined concept (`TechnicalEvaluation`)
- `/add-pipeline-story` skill for adding new pipeline examples from `.mthds` bundles
- Storybook static file serving (`staticDirs`) for local fixture files
- `.npmignore` to exclude dev files from git installs
- CLA document

### Changed

- Detail panel resize handle hit area widened to 12px (visible bar stays 2px)

## [v0.2.6] - 2026-04-08

### Fixed

- StuffViewer now renders images and PDFs inline with both local URLs (`file://`) and remote URLs (`http://`, `https://`)
- `pipelex-storage://` URLs (internal, non-browser-renderable) show a clean fallback card with filename instead of a blank embed or generic placeholder
- PDF embed hides the browser sidebar by default (`#pagemode=none`)
- PDF Storybook story now uses a real, loadable PDF URL

### Added

- `isInlineRenderableUrl` and `extractInlineUrl` utilities for separating inline-renderable URLs from link-safe URLs
- `extractFilename` utility for extracting filename metadata from stuff data
- `InternalStorageImage` Storybook story demonstrating the fallback for non-renderable URLs
- GitHub Actions workflows: guard-branches, version-check, changelog-check, quality-checks, release (tag + GitHub Release), CLA
- README install instructions updated for git tag references (`github:Pipelex/mthds-ui#vX.Y.Z`)

## [v0.2.5] - 2026-04-07

### Changed

- elkjs loaded via CDN — use shim that reads `window.ELK` instead of bundling elkjs

## [v0.2.4] - 2026-04-07

### Added

- Standalone build: esbuild IIFE bundle (`dist/standalone/graph-standalone.html`) for embedding GraphViewer in single HTML files without a bundler
- Standalone adapter, CSS, and HTML template with sentinel-based data injection
- `build:standalone` npm script

## [v0.2.3] - 2026-04-06

### Added

- Built-in detail panel in GraphViewer: click any pipe or stuff node to inspect
- Per-pipe-type detail sections: PipeLLM, PipeImgGen, PipeExtract, PipeSearch, PipeCompose, PipeCondition, PipeSequence, PipeParallel, PipeBatch
- Prompt toggle: switch between template and rendered prompt (default: rendered)
- Concept detail panel: schema table, refinement chain, live data via StuffViewer
- Execution data display: resolved models, rendered prompts, structuring paths, expression results
- TypeScript types for GraphSpec enrichment: pipe_registry, concept_registry, execution_data, ConceptInfo, PipeBlueprintUnion with per-type interfaces
- Registry lookup helpers: getPipeBlueprint, getConceptInfo, resolveConceptRef

### Changed

- GraphViewer now manages its own detail panel state (no external wrapper needed)
- Reduced StuffViewer font sizes (JSON, Pretty, HTML tabs) to 11px

## [v0.2.2] - 2026-04-02

### Fixed

- Reset list styles (ul only) in StuffViewer HTML content to prevent browser defaults

### Added

- PageList Storybook story for StuffViewer with multi-page data

## [v0.2.1] - 2026-04-02

### Added

- StuffViewer component for stuff content inspection
