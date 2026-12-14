"use client";

import * as React from "react";
import {
  computeReadiness,
  fieldsForContract,
  isFilled,
  sameRunValues,
  setValueAtPath,
  type FormExample,
  type LoadText,
  type PipeInputFormDescriptor,
  type PipeIOContract,
  type RunField,
} from "@pipelex/mthds-form";
import {
  FieldDomIdProvider,
  FieldRenderer,
  FillWithExample,
  OptionalToggle,
  type ExamplePickerSource,
  type FieldEnv,
  type FilePickerSource,
  type UploadedFile,
} from "@pipelex/mthds-form/react";
import { getPaletteForTheme } from "@graph/graphConfig";
import { GRAPH_THEME, type GraphTheme } from "@graph/types";
import { readinessLine, runSubmitGate, type RunPanelTranslate } from "@form/runGate";
import { panelReportSeam, type FieldReportSeam } from "./panelReports";
import { runPanelUpload, type StoredFile } from "./panelUpload";
import "./RunPanel.css";

export interface RunPanelProps {
  /**
   * The pipe's IO contract — the kernel's type, supplied by the host.
   *
   * Hosts that can actually run a method already hold `pipe_io_contracts` from
   * the same `/validate` call that produced their graph spec; look an entry up
   * with the kernel's `getPipeIOContract(contracts, domain, pipeCode)`. The
   * panel deliberately does NOT accept a `GraphSpec` and derive a contract from
   * it — deriving field meaning locally is precisely what this component exists
   * not to do.
   */
  contract: PipeIOContract;
  /**
   * The pipe's input-form descriptor — the contract's sibling artifact, and
   * what now decides how every field renders.
   *
   * Since kernel `0.5.0` the descriptor IS the derivation: `buildRunFields`
   * maps this tree structurally, and the concept-name and schema-shape
   * heuristics that used to guess a field's kind are deleted rather than left
   * unreached. The contract is still required beside it — the two are
   * co-walked for the facts the descriptor deliberately omits (a scalar's
   * wrapper property, a nested array's bounds) — so neither artifact renders a
   * form on its own.
   *
   * It arrives the same way the contract does: the `/validate` call that
   * produced the graph spec returns `input_form` beside `pipe_io_contracts`
   * when asked for both views (`views: ["pipe_io_contracts", "input_form"]`),
   * and the kernel's `getPipeInputForm(inputForm, domain, pipeCode)` is
   * `getPipeIOContract`'s twin for looking an entry up.
   *
   * Required rather than optional, because the alternative is silent: the
   * kernel's `fieldsForContract` returns `[]` unless both artifacts are
   * present, so a host that omitted this would render a panel with no fields
   * and no error — a working form and an empty one look identical from here.
   */
  descriptor: PipeInputFormDescriptor;
  /** Fully controlled field values, host-owned — the kernel's philosophy. */
  values: Record<string, unknown>;
  onValuesChange: (values: Record<string, unknown>) => void;
  /** Fires only after the kernel's run gate passes, with the wire-ready payload. */
  onRun: (apiInputs: Record<string, unknown>) => void;
  /**
   * A run is in flight: the fields and the Run button go inert.
   *
   * **Set it synchronously inside `onRun`, before any `await`.** Across anything
   * longer than one task it is the only thing standing between a second submit
   * and a duplicate execution, and the panel cannot supply that itself: it never
   * learns that a run finished, so a lock held for a run's lifetime would have
   * no release. A host that flips this only once the server answers leaves the
   * button live for the whole round trip, and a second click there starts a
   * second run that nothing undoes.
   *
   * Synchronous re-entry within a single task is the panel's own problem and is
   * handled — see `justSubmittedRef` beside `handleSubmit`. That guard does not
   * reduce what this prop is for; it closes a window this prop cannot reach,
   * because React has not re-rendered inside it.
   */
  running?: boolean;
  /**
   * Ambient field state, passed to every control.
   *
   * For `disabled`, `onDropFile`, `fileSource`, `loadText` and `resolveUrl`
   * the host's value wins PER KEY: the panel fills in only what the host left
   * undefined — `disabled` from `running`, `onDropFile` from its own upload
   * tracking when `uploadFile` is supplied, `fileSource` and `loadText` from
   * the props of those names. Every other key reaches the controls as the host
   * gave it, the result view's file settings `loadBytes`, `pdfWorker` and
   * `openExternal` among them: with `pdfWorker` a file field draws a PDF's
   * pages, from the dropped file's bytes or, for a stored one, from
   * `loadBytes`, and without it shows a compact card.
   *
   * `uploadingIds` is the exception, and deliberately so: it is the UNION of
   * your set and the panel's, never a replacement. Because the keys default
   * independently, a host can supply `uploadFile` — leaving the panel to own
   * the drop and mark the field in its own set — while also passing a tracker
   * of its own; letting yours win outright there would hide an upload the
   * panel itself started and leave Run live through it. A host that owns the
   * whole loop supplies `onDropFile` too, so the panel's set is empty and the
   * union is exactly your set.
   *
   * `onPreparingFile` joins the same way. The panel always supplies its own,
   * so a file the kernel's camera is still making holds Run as an upload in
   * flight does, and calls yours beside it when you pass one: your report
   * starts with the panel's, and the release the field calls ends both.
   * `onUnwritableInput` joins the same way: an entry a control cannot write as
   * a value (a date-time at a local time the clocks skip) holds Run while the
   * control shows it, an optional input's included.
   *
   * A host owning the whole loop answers the field as the panel does: its
   * `onDropFile` returns its upload, a promise of what it stored that resolves
   * to the file it wrote and rejects when it wrote nothing. One that returns
   * nothing must write the value in the same render as it takes the id out of
   * `uploadingIds`, because the kernel reads a value written a render earlier
   * as another writer's file, and one written a render later as an upload that
   * stopped with nothing, and either way the field lets go of the preview.
   */
  env?: FieldEnv;
  /**
   * Stores a dropped file and returns its URL, or its URL and a display name:
   * the kernel's `UploadedFile`, the type its own `MethodForm` takes. The host
   * performs the upload — this library never touches an API client — while
   * the panel owns the bookkeeping around it: marking the field busy, writing
   * the result back at the field's dotted path (named after the dropped file
   * when the host gave no name), and answering the field with the file it
   * wrote, so the dropped file's preview stays whichever render your values
   * reach the screen in.
   */
  uploadFile?: (file: File, fieldId: string) => Promise<UploadedFile>;
  /**
   * Where a file field can take a file the host already stores: the first of
   * the kernel's two host seams beside the upload, its shape the one the
   * kernel's controls take, `FilePickerSource`: the host's own picker, drawn
   * by its `renderPicker` while the kernel has it open. Given one, every empty
   * file field offers "Choose from your team's files", and a list of files
   * offers it for several at once; the host's picker shows its files and hands
   * the choice back through the request's `onUse`. A chosen file is written as `{ url, filename }`
   * through the field's own change, exactly as an upload's result is, so it is
   * the person's own work like anything else they enter.
   *
   * The panel hands it to every control as `FieldEnv.fileSource`, which is all
   * this prop does: an `env.fileSource` of the host's own wins over it, per
   * key, as `env.onDropFile` wins over `uploadFile`. Left unset, no file field
   * offers anything it did not offer before.
   */
  fileSource?: FilePickerSource;
  /**
   * Where the form can take a saved example of the method: the second of the
   * kernel's two host seams beside the upload, its shape the one the kernel's
   * control takes, `ExamplePickerSource`: an `ExampleSource`, so every example
   * source is one, with an optional `renderDetail` drawing a line under each
   * row's name. Given one, the panel offers "Fill with an example" above the
   * fields, which sets every value at once through `onValuesChange` and never
   * starts a run. The source's `open`, given, hands a row's example to the
   * host's own surface with a `fill` that fills exactly as choosing the row
   * does, through everything below.
   *
   * A form holding work of the person's own is asked "Replace what you
   * entered?" first. The panel counts as such work a value that would send a
   * different run from the one the form held before the person's first edit
   * in this panel (or since the last fill), and a file still arriving. A value
   * the host sets from outside before that first edit (a draft it restores, a
   * past run's inputs) is the form it was given, not the person's work.
   *
   * Filling is a reset to the example's values, as the kernel's own form does
   * it: a rejected submit's summary goes, every field is remounted so no
   * control keeps what it held for the values replaced, and an upload the
   * panel has in flight is abandoned, its result discarded when it lands, as
   * on a pipe switch. An upload the host runs itself through `env.onDropFile`
   * is the host's to abandon, from `onFill`. Left unset, nothing is offered.
   */
  exampleSource?: ExamplePickerSource;
  /**
   * Reads a stored text: the kernel's `LoadText`, the loader its own
   * `MethodForm` takes. A runtime stores a large text input when a run starts,
   * so a host that hands a past run's inputs back to the form hands back the
   * reference, `{url, size, mime_type, preview}`, in its place. The field
   * shows the text's start and size, and the reference is a value the runtime
   * takes, so it fills the input and goes back as it came. Given a loader, the
   * field also offers "Edit the text", which calls it with the reference's
   * `url` and puts the whole text in the field's own control, to be edited and
   * sent inline; a text it cannot read leaves the reference in place.
   *
   * The panel hands it to every control as `FieldEnv.loadText`, which is all
   * this prop does: an `env.loadText` of the host's own wins over it. Left
   * unset, a stored text can only be replaced.
   */
  loadText?: LoadText;
  /**
   * Called once an example has filled the form, after `onValuesChange` has
   * been handed the example's values, with those values and the example.
   *
   * A fill reaches the host's state as an ordinary `onValuesChange`, so this is
   * the host's one signal that the form was reset rather than edited. The panel
   * abandons the uploads it runs itself; a host running its own through
   * `env.onDropFile` abandons them here, and clears their ids from
   * `env.uploadingIds`, or the field stays marked busy and a late result lands
   * over the example's value. A host may also use it to remember which example
   * the form now holds.
   */
  onFill?: (values: Record<string, unknown>, example: FormExample) => void;
  /** Panel header. The host names the pipe; there is no default heading. */
  title?: string;
  /**
   * The resolved theme, which drives the kernel's `.dark` class on the panel
   * container alongside this library's own palette variables. Defaults to
   * `light`. Pair it with `GraphViewer`'s `onThemeChange`, whose second
   * argument is exactly this resolved value.
   */
  theme?: GraphTheme;
  /**
   * Sparse overrides of the palette, merged per key over `theme`'s, as
   * `GraphViewer`'s `config.paletteColors` and `RunTimeline`'s `paletteColors`:
   * `{ "--surface-panel": "var(--surface)" }`. The palette is set inline on the
   * panel's `<form>`, so this is how a host gives the panel's chrome (its
   * container, header, footer, focus ring and error summary) its own colours: a
   * `--surface-*`, `--text-*`, `--border-*` or `--color-error-*` declared on
   * `.mthds-run-panel` in a stylesheet loses to the inline value. The Run
   * button's background and label are literal colours, though its focus outline
   * reads `--focus-ring` and its face `--font-sans`; the kernel's controls read
   * the shadcn tokens (see "The theme bridge" in docs/run-form-panel.md).
   */
  paletteColors?: Record<string, string>;
  /**
   * Renders the whole error summary in the host's language. English by default.
   *
   * It covers the panel's own lines (`runPanel.*`) as well as the kernel's
   * per-error ones, because which of them a rejected run produces is the
   * kernel's decision and not something a host can predict.
   */
  translate?: RunPanelTranslate;
  /**
   * Makes this panel's control DOM ids predictable: a control at value path
   * `cv` gets `id="<idPrefix>-cv"`, and `""` writes the path unprefixed.
   *
   * Ids are namespaced whether or not you pass this. A control's `id` must be
   * unique in the DOCUMENT while a value path is unique only within one form,
   * so two panels each declaring an input named `text` would otherwise emit two
   * `id="text"` — and a `<label for>` binds the first match in tree order,
   * which hands the second panel's label to the first panel's control and
   * leaves the second input with no accessible name. Left unset, the prefix
   * comes from `useId`: unique per panel and hydration-stable, but opaque, so
   * nothing outside can predict it.
   *
   * Pass one when something must ADDRESS a control — `getElementById`, a
   * deep-link that focuses a field, an end-to-end selector. Doing so moves the
   * uniqueness obligation to you: the prefix scopes this whole panel, so it
   * must be unique in the document, and `""` restores the ids this panel emitted
   * before the kernel's fix along with the collision they had.
   */
  idPrefix?: string;
  /** Appended to the panel container's class list. */
  className?: string;
}

const EMPTY_IDS: ReadonlySet<string> = new Set<string>();
const NO_REPORTS: ReadonlySet<number> = new Set<number>();
const NOTHING_REVEALED: ReadonlySet<string> = new Set<string>();

/**
 * One of the panel's report seams (`panelReports.ts`) and how many of its
 * reports stand. The host's seam is read off a ref, so the panel's keeps its
 * identity when a host builds `env` inline.
 */
function usePanelReportSeam(
  hostSeam: FieldReportSeam | undefined,
): readonly [number, FieldReportSeam] {
  const [reports, setReports] = React.useState<ReadonlySet<number>>(NO_REPORTS);
  const hostRef = React.useRef(hostSeam);
  React.useLayoutEffect(() => {
    hostRef.current = hostSeam;
  }, [hostSeam]);
  const [seam] = React.useState(() =>
    panelReportSeam(
      {
        open: (token) => setReports((previous) => new Set(previous).add(token)),
        close: (token) =>
          setReports((previous) => {
            if (!previous.has(token)) return previous;
            const next = new Set(previous);
            next.delete(token);
            return next;
          }),
      },
      () => hostRef.current,
    ),
  );
  return [reports.size, seam] as const;
}

/**
 * A pipe's input form: fields, readiness, and the run gate, composed.
 *
 * Every question of meaning is the form kernel's — `fieldsForContract` decides
 * what each input IS, `computeReadiness` decides whether the form MAY run, and
 * `runSubmitGate` (over the kernel's four steps) decides what goes on the wire.
 * What lives here is layout: which fields are visible, where the toggle and the
 * button sit, and how a rejected verdict is shown. The panel never reads
 * `json_schema` to make a rendering decision and never sniffs a value's shape,
 * since meaning is the kernel's — which is what keeps a change to the kernel's
 * derivation invisible to this repo.
 */
export function RunPanel({
  contract,
  descriptor,
  values,
  onValuesChange,
  onRun,
  running = false,
  env,
  uploadFile,
  fileSource,
  exampleSource,
  loadText,
  onFill,
  title,
  theme = GRAPH_THEME.LIGHT,
  paletteColors,
  translate,
  idPrefix,
  className,
}: RunPanelProps) {
  const [showOptional, setShowOptional] = React.useState(false);
  const [uploadingIds, setUploadingIds] = React.useState<ReadonlySet<string>>(EMPTY_IDS);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  // What the person's own work is measured against, for "Fill with an example":
  // the values the form held just before their first edit in this panel, or the
  // example's values after a fill. `null` until then, while the values are
  // still entirely the host's — a draft it restores after mounting, a past
  // run's inputs — and nothing on screen is the person's yet. It is the kernel's
  // `touched` rule (`useMethodForm`), which cannot be read off the host's state
  // here: the values are the host's, and only the panel sees which changes came
  // through its own controls.
  const [given, setGiven] = React.useState<Record<string, unknown> | null>(null);
  // How many times an example has filled the form. The fields are keyed by it,
  // so a fill remounts them, as the kernel's own form does on a reset.
  const [fills, setFills] = React.useState(0);
  const readinessHintId = React.useId();
  const fallbackPrefix = React.useId();

  const fields = React.useMemo(
    () => fieldsForContract(contract, descriptor),
    [contract, descriptor],
  );
  const readiness = React.useMemo(() => computeReadiness(fields, values), [fields, values]);

  /**
   * Writes an edit of the person's own: a control's change, or an upload the
   * panel ran landing. `before` is the values the edit was made over, which the
   * first edit fixes as the measure of the person's work (`given` above).
   */
  const commitValues = React.useCallback(
    (next: Record<string, unknown>, before: Record<string, unknown>) => {
      // A summary describes the values that produced it; the moment they move
      // it is stale, and a stale complaint about a field just corrected is
      // worse than none.
      setSubmitError(null);
      setGiven((previous) => previous ?? before);
      onValuesChange(next);
    },
    [onValuesChange],
  );

  // An upload resolves long after the render that started it, so the write-back
  // must not target the values THAT render captured — the user may well have
  // typed elsewhere while waiting. This mirror holds the latest ones. Every path
  // that writes values reads it and moves it forward (a control's change, the
  // upload write-back, a fill), because the write-back lands outside a React
  // event: a control's change dispatched before the host re-renders would
  // otherwise build on values that no longer hold the file. It assumes what the
  // panel's contract says, that the host keeps the values it is handed: a host
  // refusing an edit by keeping its old `values` leaves the mirror ahead until
  // its values next change.
  // Layout, not passive, for the reason spelled out on the contract marker
  // below: a mirror that lags the commit is read by continuations landing in
  // exactly that lag, and here the cost is the host's newer edits overwritten.
  const valuesRef = React.useRef(values);
  React.useLayoutEffect(() => {
    valuesRef.current = values;
  }, [values]);

  // Switching pipes makes an upload started under the old one irrelevant — and
  // worse than irrelevant when both pipes declare the same input name, which
  // happens within a single method: `recruitment.cv_screening` and
  // `recruitment.extract_cv` both take a required `cv` document. A file chosen
  // for one would land in the other looking like a deliberate answer, gating
  // satisfied, ready to run. So a drop remembers the generation it happened
  // under, and a result arriving under a later one is dropped. This makes
  // `contract` referentially significant — a host that rebuilds it every render
  // loses its uploads (and is already rebuilding every field, since `fields`
  // memoizes on it).
  //
  // The marker COUNTS rather than naming the contract, because identity answers
  // a subtly different question. A host can leave pipe A and come back to the
  // very same contract object while A's upload is still in flight, and an
  // identity check then says "same pipe, accept it" — ABA, and it is not the
  // same form: switching away emptied `uploadingIds`, so that upload stopped
  // gating Run and its dropzone re-opened. Accepting it lands a file in a form
  // that never marked it — Run was live throughout, and for a non-gating input
  // the run may already have gone out without it — and, if the user re-dropped
  // on the way back, overwrites the fresh result while un-marking an upload
  // still in progress. Counting makes the predicate "has the form moved on
  // since this drop", which is what the guard always meant.
  //
  // A LAYOUT effect, deliberately. The marker answers "which form is on
  // screen", and it has to answer that as of the last COMMIT. A passive effect
  // answers later: React schedules those on a task, while an upload settling is
  // a promise continuation — a microtask, which runs first. In that window the
  // switched form is already rendered and the marker still counts the pipe the
  // user left, so the guard compares the departed generation against itself and
  // lets through precisely the write it exists to reject. Bumping during render
  // would close the window too, and is worse: a concurrent render React
  // abandons would advance past a contract that never commits, and an upload
  // belonging to the pipe still on screen would be thrown away instead. Layout
  // effects run inside the commit, and only for renders that commit.
  //
  // The bump lives in the CLEANUP, which is the one place BOTH ways of leaving a
  // form pass through. Changing `contract` is only one of them: a host that
  // writes `<RunPanel key={pipeRef} …>` — the ordinary React idiom for "reset
  // this child when the entity changes" — never changes the prop at all, it
  // unmounts this instance and mounts another. The effect body would then never
  // re-run, the marker would still equal the departed upload's `startedAt`, and
  // that upload's continuation would call `onValuesChange`, which is the HOST's
  // setter and very much still alive. The abandoned file would land in the
  // replacement panel's `cv` exactly as if it had been chosen there. Bumping on
  // cleanup makes the predicate mean what it says — this form instance has
  // stopped being the one on screen — however it stopped.
  //
  // A fill from an example is the third way the form moves on, and it bumps the
  // marker in its own handler (`handleFill`): an upload started before it was
  // for values the example has replaced, and landing afterwards it would put
  // back a file the person no longer sees chosen.
  const generationRef = React.useRef(0);
  React.useLayoutEffect(() => {
    // Whatever was in flight belonged to the previous pipe; it must not go on
    // gating this form's Run button until it happens to settle.
    setUploadingIds(EMPTY_IDS);
    // Nor may a complaint about the previous pipe's inputs stand over this
    // pipe's form: it names fields that are no longer on screen.
    setSubmitError(null);
    // And the measure of the person's work was taken over the previous pipe's
    // fields: this form has not been edited yet.
    setGiven(null);
    return () => {
      generationRef.current += 1;
    };
  }, [contract]);

  // The field's `onDropFile`. It returns the upload, the answer the kernel's
  // field matches to the value so the dropped file keeps its preview whichever
  // render the host's values land in: resolved to the file written, rejected
  // when nothing was (`panelUpload.ts` says why, and how a write-back bug stays
  // visible now that the field handles the rejection).
  const handleDropFile = React.useCallback(
    (id: string, file: File): Promise<StoredFile> | undefined => {
      if (!uploadFile) return undefined;
      const startedAt = generationRef.current;
      setUploadingIds((previous) => new Set(previous).add(id));
      return runPanelUpload({
        id,
        start: () => uploadFile(file, id),
        isCurrent: () => generationRef.current === startedAt,
        write: (uploaded) => {
          const before = valuesRef.current;
          const written = { url: uploaded.url, filename: uploaded.filename ?? file.name };
          const next = setValueAtPath(before, id.split("."), written);
          // Advance the mirror here rather than waiting for the effect. Two
          // uploads finishing in the same React batch both run before any
          // re-render, so both would otherwise read the same snapshot and the
          // second write would drop the first — a pipe with two file inputs is
          // ordinary (`candidate_screening.screen_candidate` takes a `cv` and a
          // `job_offer`), and the loss is silent: both fields look settled
          // while one value is gone. The effect still owns syncing FROM the
          // host, so the mirror converges on whatever the host actually kept.
          valuesRef.current = next;
          commitValues(next, before);
          return written;
        },
        endFlight: () =>
          setUploadingIds((previous) => {
            const next = new Set(previous);
            next.delete(id);
            return next;
          }),
      });
    },
    // `contract` is no longer a dependency: the generation is read off the ref
    // at drop time, so this callback does not need rebuilding per pipe.
    [uploadFile, commitValues],
  );

  // The field's `onPreparingFile`. Since kernel 0.38.0 a file field offers a
  // camera wherever the panel stores files, and makes a document's PDF in the
  // browser before it hands the file to `onDropFile`: until then the value is
  // about to change, and a run started meanwhile would send the file the field
  // held before the last photo, or none. So a file being made holds Run exactly
  // as an upload in flight does. Without this seam the kernel empties the value
  // instead, which a list of files or an optional file input does not gate on,
  // so the method would run with the photographed file simply absent.
  //
  // Each report is a token, never an id: the kernel ends a report by calling
  // the release it was handed, and a report outlives its id (a list's row moved
  // or removed while its file is made). Only the count matters to Run, so the
  // panel keeps the tokens alone. It never clears them on a pipe switch or a
  // fill, as it does its uploads: the field always ends its report, at the
  // hand-off, when it gives up, or when it unmounts, and a fill and a pipe
  // switch both remount every field (the fields' key, below). The switch has to
  // remount them for this seam's sake too: an upload belongs to the form
  // generation current when the field hands its file over, and a camera's file
  // is handed over only once it is made, possibly after the switch. A field of
  // the same name in both pipes that survived the switch would store a photo
  // taken for the pipe the person left as the new pipe's input.
  //
  // The host's own `env.onPreparingFile` is called beside it, the union rule
  // `uploadingIds` follows: a host that tracks the camera itself still has Run
  // held by the panel. Read off a ref so the seam keeps its identity when a
  // host builds `env` inline.
  const [preparing, handlePreparingFile] = usePanelReportSeam(env?.onPreparingFile);

  // The field's `onUnwritableInput`, the same seam in the same shape. Since
  // kernel 0.44.0 a date-time typed at a local time the clocks skip that day is
  // shown with its own problem while its value stays empty. Without this seam
  // an optional input, which readiness does not gate on, would be omitted from
  // the run the person sees it holding, and a required one would read as
  // merely missing. So an entry the control cannot write holds Run, and the
  // host's own `env.onUnwritableInput` is called beside the panel's.
  const [unwritable, handleUnwritableInput] = usePanelReportSeam(env?.onUnwritableInput);

  const fieldEnv = React.useMemo<FieldEnv>(
    () => ({
      ...env,
      disabled: env?.disabled ?? running,
      onDropFile: env?.onDropFile ?? (uploadFile ? handleDropFile : undefined),
      // Passed through and nothing more: the kernel's sheet asks the host for
      // pages and writes the chosen file through the field's own `onChange`,
      // which is `commitValues` like any other edit.
      fileSource: env?.fileSource ?? fileSource,
      // Passed through as well: the kernel's stored-text field calls it when
      // the person asks to edit the text, and writes what it loads through
      // the field's own `onChange`.
      loadText: env?.loadText ?? loadText,
      // The UNION, not the host's set winning outright: `onDropFile` and
      // `uploadingIds` default independently per key, so a host may hand us
      // `uploadFile` (leaving the panel to own the drop, and to mark the field
      // in its own set) while also passing a tracker of its own. Letting the
      // host's set replace ours would hide an upload the panel itself started,
      // and Run would stay live through it. A host that owns the whole loop
      // supplies `onDropFile` too, so our set is empty and the union is exactly
      // its set — "yours win" still holds where that clause applies.
      uploadingIds: new Set([...(env?.uploadingIds ?? EMPTY_IDS), ...uploadingIds]),
      // Always the panel's, which call the host's beside them (above).
      onPreparingFile: handlePreparingFile,
      onUnwritableInput: handleUnwritableInput,
    }),
    [
      env,
      running,
      uploadFile,
      handleDropFile,
      fileSource,
      loadText,
      uploadingIds,
      handlePreparingFile,
      handleUnwritableInput,
    ],
  );

  // Readiness alone would let a run go out while a file is still uploading: a
  // non-gating file input (optional, or plural — `mustBeFilled` excludes lists)
  // never counts toward readiness, so Run stays live through its upload and the
  // method would run with the file simply absent. Read off `fieldEnv` rather
  // than the raw state, so a host driving its own loop through
  // `env.uploadingIds` gets the same gate. A file the camera is still making
  // counts too: it is an upload that has not started yet.
  const uploading = (fieldEnv.uploadingIds?.size ?? 0) > 0 || preparing > 0;
  const notReady = readiness.missing.length > 0;
  // A field showing an entry its value does not hold (`handleUnwritableInput`).
  // Its own term rather than a part of `notReady`, because readiness counts
  // such an input as filled or as missing by its EMPTY value, and the line
  // under Run has to say which of the two holds it.
  const unwritableEntry = unwritable > 0;
  const readinessText = readinessLine(fields, values, unwritableEntry);

  // ONE expression, read by the button and by the submit path, because they are
  // the same question asked twice and any gap between them is reachable: the
  // panel puts a real `<form>` in the host's DOM under a class name the docs
  // offer as a hook, and `form.requestSubmit()` ignores the submitter entirely,
  // so a disabled button stops nothing there. (The keyboard it does stop: Run is
  // this form's only submit button — every control the kernel renders carries
  // `type="button"` — hence the default button, and implicit submission on a
  // disabled default button does nothing. Measured, not assumed.)
  //
  // Each term has to be here on its own merit, and none is redundant with the
  // kernel gate that runs afterwards. `uploading`: a non-gating file input
  // (optional, or plural — `mustBeFilled` excludes lists) never counts toward
  // readiness, so without this the method runs with the file simply absent.
  // `notReady`: an empty REQUIRED text input reaches the schema validator as `{ text: "" }`, a
  // perfectly valid string, so the gate passes it and only readiness notices —
  // that is pinned in `runGate.test.ts` and is exactly why the button gates on
  // readiness at all. `running`: a second run started over the first is a
  // duplicate execution, which nothing downstream would undo — and this term is
  // only ever as timely as the host makes it, which is why the prop's own doc
  // asks for it synchronously. `env.disabled`: the panel already treats the
  // host's flag and `running` as ONE concept where the fields are concerned
  // (`fieldEnv.disabled` falls back from one to the other), so gating the
  // button on only one of the two sources was the same asymmetry rounds 4 and 9
  // turned up — a host freezing the form got every input inert and a live Run
  // button beside them, and a click there starts a run from a form the user
  // cannot edit. It is read off the prop rather than off `fieldEnv.disabled`
  // because those differ exactly when the host passes `disabled: false` while
  // `running` is true, and there the button must still be held.
  // `unwritableEntry`: an optional input never gates readiness, so a date-time
  // its control cannot write would otherwise go out omitted while the person
  // sees it filled.
  const blocked = running || notReady || unwritableEntry || uploading || (env?.disabled ?? false);

  // Optional inputs that are still empty stay folded, so the form opens at its
  // simplest shape and grows on demand. Required or already-filled always show.
  //
  // Which optionals are revealed is LATCHED rather than re-derived from the
  // current value, and that is the whole point. Deriving it live means an
  // optional the user empties disappears from under the cursor: clearing the
  // last character flips `isFilled`, the field drops out of `visibleFields`,
  // and React unmounts the very input being typed into — focus lost, every
  // keystroke after it going nowhere. It needs no host pre-fill to reach:
  // expand the fold, fill an optional, collapse it (it stays on screen because
  // it is filled), then clear it.
  //
  // So between fold transitions the form's shape only ever GROWS. The latch is
  // cleared by the toggle's own handler, by a contract change and by a fill from
  // an example, which are the moments nobody is mid-edit; each is followed by
  // the grow pass below re-adding every optional that still holds a value, so an
  // emptied one folds back. Nothing about readiness or the wire depends on this —
  // an emptied optional is omitted from the payload whether or not its input is
  // on screen.
  //
  // The latch is STATE adjusted during render, not a ref mutated during render,
  // and in a library component that distinction is load-bearing. A ref written
  // during render survives a render that never commits, so a host rendering the
  // panel inside a transition — which App Router navigation does by default —
  // can have an abandoned render for contract B wipe the set that the committed
  // contract A is still displaying from, and an optional the user revealed,
  // collapsed and emptied vanishes on A's next render. That is the very defect
  // this latch exists to prevent, re-entering by another door. React discards a
  // state update from an abandoned render, so the two-`useState` form below is
  // the one that actually holds. It is React's documented shape for adjusting
  // state when a prop changes, and it converges: after the update lands, the
  // reset branch and `newlyRevealed` are both empty on the following pass.
  const [revealed, setRevealed] = React.useState<ReadonlySet<string>>(NOTHING_REVEALED);
  const [latchedFor, setLatchedFor] = React.useState(contract);
  // How many contracts this panel has shown, moved in the same render-phase
  // adjustment as the latch and for the same reason. "Fill with an example" is
  // keyed by it: the kernel's control keeps what it learned about one method's
  // examples (whether there are any, under `hideWhenEmpty`, read once as it
  // mounts) and reads again only on a remount, as the kernel's own form expects
  // a new key for a new method. Without it, a pipe whose method has no example
  // would hide the control from the next pipe's examples for good. It counts
  // contracts rather than keying on the source object, which a host may build
  // inline on every render: that would remount the control on each one, read
  // the list each time and close a sheet the person has open. The fields are
  // keyed by it too, so a switch remounts every field even where both pipes
  // declare an input of the same name: a field's work for the pipe the person
  // left, a photo still being made into a file, is dropped with it rather than
  // handed over to the new pipe's upload.
  const [contractTurns, setContractTurns] = React.useState(0);
  // Read this render off the local value, never off `revealed`: a state update
  // made during render is not visible until the re-render it schedules, and the
  // output computed below has to already reflect it.
  let revealedNow = revealed;
  let contractTurnsNow = contractTurns;
  if (latchedFor !== contract) {
    revealedNow = NOTHING_REVEALED;
    contractTurnsNow = contractTurns + 1;
    setLatchedFor(contract);
    setRevealed(revealedNow);
    setContractTurns(contractTurnsNow);
  }
  const newlyRevealed = fields.filter(
    (field) => !field.required && isFilled(values[field.name]) && !revealedNow.has(field.name),
  );
  if (newlyRevealed.length > 0) {
    revealedNow = new Set([...revealedNow, ...newlyRevealed.map((field) => field.name)]);
    setRevealed(revealedNow);
  }
  const isFolded = React.useCallback(
    (field: RunField) => !field.required && !revealedNow.has(field.name),
    [revealedNow],
  );
  // What a collapse would hide — every EMPTY optional — rather than what is
  // hidden right now. The two differ only for an optional that was revealed and
  // then emptied, and that difference is the whole affordance: counting the
  // latched-visible ones leaves the count at zero there, the toggle unrendered,
  // and the empty input stuck on screen with no control that would fold it. The
  // latch keeps deciding what renders; it just stops deciding whether the user
  // is offered a way out of it.
  const foldableCount = fields.filter(
    (field) => !field.required && !isFilled(values[field.name]),
  ).length;
  const visibleFields = showOptional ? fields : fields.filter((field) => !isFolded(field));

  // Whether "Fill with an example" asks before it replaces the values: the
  // kernel's `touched`, measured against `given` by the run the values would
  // send (`sameRunValues`), so a value typed and erased again, which sends the
  // same run, does not count. A file still arriving does, the host's included.
  // Only read with an example source, so a panel given none does no extra work.
  const hasExampleSource = exampleSource !== undefined;
  const touched = React.useMemo(
    () =>
      hasExampleSource && (uploading || (given !== null && !sameRunValues(values, given, fields))),
    [hasExampleSource, uploading, given, values, fields],
  );

  // A fill is a reset to the example's values, the kernel's own form's answer
  // (`useMethodForm`'s `reset`), made here over values the host owns. It runs
  // from the examples' list, a click away from any field, so nobody is mid-edit.
  const handleFill = React.useCallback(
    (next: Record<string, unknown>, example: FormExample) => {
      // An upload started before the fill was for values the example replaced:
      // its result is discarded when it lands, and it no longer holds Run.
      generationRef.current += 1;
      setUploadingIds(EMPTY_IDS);
      setSubmitError(null);
      // The example's values are what the person's next edits are measured
      // against, so a fill followed by a second fill does not ask.
      setGiven(next);
      // The form takes the example's shape: the optionals it fills are revealed
      // by the grow pass, and while the fold is collapsed those it leaves empty
      // fold away. An expanded fold stays expanded, as the kernel's own form
      // leaves its disclosure alone on a reset: the person opened it.
      setRevealed(NOTHING_REVEALED);
      // Remounted, so no control keeps what it held for the replaced values:
      // the preview of a file still arriving, a refused drop.
      setFills((count) => count + 1);
      // Advanced at once for the reason the upload write-back advances it: a
      // continuation landing before the host's re-render reads the mirror.
      valuesRef.current = next;
      onValuesChange(next);
      // Last, so a host reading its own state here already has the example's
      // values on their way.
      onFill?.(next, example);
    },
    [onValuesChange, onFill],
  );

  // A submit that has passed the gate latches until the end of the current task.
  //
  // `blocked` is computed during render, so two `requestSubmit()` calls made in
  // ONE synchronous host callback both close over the same render and both pass
  // it — even when the host sets `running` synchronously inside `onRun`, exactly
  // as that prop's doc demands, because React has not re-rendered in between.
  // Two real clicks are two separate tasks with a commit between them and were
  // never affected; this closes the programmatic path, which is a surface this
  // component documents and pins a story against.
  //
  // The release is a microtask, and that is the whole reason this is safe rather
  // than the lock this component deliberately does NOT take. A lock held for the
  // lifetime of a run would have no release — the panel is told when a run
  // starts and never that one finished — so a host that never passes `running`
  // would be wedged after its first run. This latch outlives nothing: the
  // microtask is queued unconditionally and always runs, so it cannot wedge, and
  // it holds no run state a later render could disagree with.
  const justSubmittedRef = React.useRef(false);

  // Both ways in, the Run button's click and the form's `submit`, end here, and
  // each cancels the browser's own submission, so a press starts one run.
  const handleSubmit = (event: React.SyntheticEvent) => {
    event.preventDefault();
    // The submit PATH owns the gate, not the button's `disabled` attribute —
    // see `blocked` above for why each term is there and why none is covered by
    // the kernel gate that runs next.
    if (blocked || justSubmittedRef.current) return;
    const outcome = runSubmitGate(contract, fields, values, translate);
    if (!outcome.ok) {
      setSubmitError(outcome.summary);
      return;
    }
    setSubmitError(null);
    // Latched BEFORE `onRun`, so a host that re-enters synchronously from inside
    // its own handler is held by the same guard.
    justSubmittedRef.current = true;
    queueMicrotask(() => {
      justSubmittedRef.current = false;
    });
    onRun(outcome.apiInputs);
  };

  // The theme's palette is the base; the host's `paletteColors` win per key, as on
  // `GraphViewer` and `RunTimeline`.
  const paletteStyle = React.useMemo(
    () => ({ ...getPaletteForTheme(theme), ...paletteColors }) as React.CSSProperties,
    [theme, paletteColors],
  );

  // One provider around the whole panel, which is exactly one form — the scope
  // the kernel's contract asks for. `fallbackPrefix` is this panel's own
  // `useId`, so an unset `idPrefix` keeps the kernel's default behaviour (unique
  // per instance) rather than turning the namespacing off.
  return (
    <FieldDomIdProvider prefix={idPrefix ?? fallbackPrefix}>
      <form
        className={["mthds-run-panel", theme === GRAPH_THEME.DARK && "dark", className]
          .filter(Boolean)
          .join(" ")}
        style={paletteStyle}
        // The panel's gate is the authority on whether a run may go out, and the
        // browser's must not stand in front of it. The kernel's controls carry
        // native constraints (a number's `min` and `max`, an `email` or `url`
        // input's type), and interactive validation aborts submission before
        // `onSubmit` runs at all: no gate, no `onRun`, no message from the
        // panel, only the browser's own words. Up to kernel 0.43.0 a decimal
        // number's `step` of 0.1 made it wrong as well as redundant (a valid
        // 87.25 was a `stepMismatch`); since 0.44.0 that step is `"any"`, and
        // the other constraints still need this. Turning it off is what makes
        // the documented `requestSubmit()` promise true, and costs nothing —
        // every constraint that should hold is checked by `runSubmitGate`.
        noValidate
        onSubmit={handleSubmit}
      >
        {title && <h2 className="mthds-run-panel-title">{title}</h2>}

        {fields.length > 0 ? (
          <div className="mthds-run-panel-fields">
            {exampleSource && (
              // Its own row, so the control keeps its width in the column, and
              // `:empty` takes the row out while the kernel holds the control
              // back (`hideWhenEmpty`, a method with no example yet).
              <div className="mthds-run-panel-examples">
                <FillWithExample
                  key={contractTurnsNow}
                  source={exampleSource}
                  fields={fields}
                  touched={touched}
                  onFill={handleFill}
                  // Held exactly when the fields are: filling is an edit of them.
                  disabled={fieldEnv.disabled}
                />
              </div>
            )}
            {visibleFields.map((field) => (
              <FieldRenderer
                key={`${field.name}:${fills}:${contractTurnsNow}`}
                field={field}
                value={values[field.name]}
                onChange={(value) => {
                  // Built on the mirror, not on this render's `values`, for the
                  // reason the upload write-back advances it: an upload landing
                  // calls `onValuesChange` outside a React event, so a keystroke
                  // or a file chosen from the host's files can arrive before the
                  // host re-renders, and building on the render's values would
                  // drop the file that just landed. The mirror moves forward
                  // here too, so two changes in one tick each build on the other.
                  const before = valuesRef.current;
                  const next = { ...before, [field.name]: value };
                  valuesRef.current = next;
                  commitValues(next, before);
                }}
                id={field.name}
                env={fieldEnv}
              />
            ))}
            {foldableCount > 0 && (
              <OptionalToggle
                count={foldableCount}
                expanded={showOptional}
                onToggle={() => {
                  setShowOptional((expanded) => !expanded);
                  // Clearing the latch here is what makes "the shape only grows"
                  // a temporary state rather than a permanent one. A fold
                  // transition is a click on this button, so nobody is mid-edit
                  // in a field, and the render below re-adds every optional that
                  // still holds a value — leaving exactly the emptied ones to
                  // fold away, which is what the user just asked for.
                  setRevealed(NOTHING_REVEALED);
                }}
                noun="input"
              />
            )}
          </div>
        ) : (
          <p className="mthds-run-panel-empty">This pipe takes no inputs.</p>
        )}

        {submitError && (
          <p className="mthds-run-panel-error" role="alert">
            {submitError}
          </p>
        )}

        <div className="mthds-run-panel-footer">
          {/*
          The readiness line is the only thing on screen that says WHY Run is
          disabled, so it has to be reachable by the people who cannot see it
          sitting next to the button — and a disabled button is out of the tab
          order, so they will not arrive at it by walking the controls either.
          `aria-describedby` is the association that makes a screen reader read
          the reason with the button instead of announcing a bare dimmed "Run".
          The id comes from `useId` because a host may put two panels on one
          page, and a hardcoded one would make the second panel describe the
          first panel's button.
        */}
          <button
            type="submit"
            className="mthds-run-panel-run"
            disabled={blocked}
            // The click starts the run itself rather than leaving it to the
            // form's `submit`: in a frame whose `sandbox` withholds
            // `allow-forms`, as Mistral Vibe's does around an MCP App's view,
            // the browser drops the submission before it fires `submit`, and Run
            // would do nothing. Enter in a single-line input comes here too, as
            // the browser clicks the default button, which is why the type stays
            // `submit`.
            onClick={handleSubmit}
            aria-describedby={readinessText ? readinessHintId : undefined}
          >
            {running ? "Running…" : "Run"}
          </button>
          {readinessText && (
            <span id={readinessHintId} className="mthds-run-panel-readiness">
              {readinessText}
            </span>
          )}
        </div>
      </form>
    </FieldDomIdProvider>
  );
}
