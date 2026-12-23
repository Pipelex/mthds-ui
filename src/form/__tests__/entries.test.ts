/**
 * What the two form entries carry of the kernel's file and example sources.
 *
 * `./form` and `./form/react` re-export the kernel wholesale, so a host reaches
 * the sources' shapes, the rules that write a chosen file into a value, the
 * controls and their strings through this package and never names the kernel
 * itself, which is the rule that keeps one copy of it in a host's tree. These
 * assertions are what notice an entry that stops carrying them: a re-export
 * narrowed to a list, or a kernel range from before the sources existed. The
 * sources' behaviour is the kernel's and is tested there; what `RunPanel` does
 * with them is pinned by its stories.
 */
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, expectTypeOf, it } from "vitest";
import * as form from "@form/index";
import type {
  ExampleSource as CoreExampleSource,
  ExampleSourcePage,
  ExampleSourceQuery,
  FileFormatToken,
  FormExample,
  GateRefusal,
  IntentWord,
  PatternBreach,
  LoadText as CoreLoadText,
  RunField,
  SearchResultContentView,
  SearchSourceView,
  SourceFile,
  TranscriptContentView,
  ValueProblem,
} from "@form/index";
import * as formReact from "@form/react/index";
import type {
  AllowUrl,
  AskAudioCopy,
  AskDocumentPdf,
  AudioCopyAnswer,
  AudioCopyAsk,
  AudioCopyRequest,
  AudioPlayerHandle,
  AudioPlayerProps,
  BytesRequest,
  DocumentPdfAnswer,
  DocumentPdfRequest,
  ExamplePickerSource,
  ExampleSource,
  FieldEnv,
  FieldStrings,
  FileKind,
  FillWithExampleProps,
  FilePickerProps,
  FilePickerRequest,
  FilePickerSource,
  FormResolveUrl,
  LoadBytes,
  LoadFileSize,
  LoadText,
  MarkdownCitation,
  MethodFormController,
  MethodFormProps,
  MarkdownProps,
  OpenExternal,
  PdfWorkerConfig,
  PdfWorkerSource,
  PictureOrigins,
  RenditionRequest,
  ResolveAudioCopy,
  ResolveDocumentPdf,
  ResolveRendition,
  ResolveUrl,
  RunPanelProps,
  TranscriptRecording,
  TranscriptRecordingFor,
  TranscriptViewProps,
  UploadedFile,
  UseMethodFormOptions,
} from "@form/react/index";
import * as kernel from "@pipelex/mthds-form";
import * as kernelReact from "@pipelex/mthds-form/react";
import type { UploadedFile as KernelUploadedFile } from "@pipelex/mthds-form/react";

/**
 * The strings a host supplying a complete `FieldStrings`, rather than a partial
 * override, adds for each group of controls, by the kernel that brought them.
 */
const STRING_GROUPS: [string, readonly (keyof FieldStrings)[]][] = [
  [
    "a PDF the browser cannot show and the picture viewer (kernel 0.26.0)",
    [
      "pdfViewerUnavailable",
      "openInNewTab",
      "viewImage",
      "imagePosition",
      "previousImage",
      "nextImage",
      "openOriginal",
    ],
  ],
  [
    "the camera (kernel 0.38.0)",
    [
      "takePhoto",
      "takePhotoAria",
      "addPage",
      "photoPage",
      "photoImage",
      "photoDocument",
      "retakePhoto",
      "removePhoto",
      "readingPhoto",
      "photoUndecodable",
      "photoNotKept",
      "photoPagesChip",
      "photoChip",
    ],
  ],
  [
    "the controls drawn from a method's meaning (kernel 0.44.0)",
    [
      "numberLocale",
      "problemBelowMinimum",
      "problemAboveMaximum",
      "problemNotAbove",
      "problemNotBelow",
      "problemNotInteger",
      "problemNotFinite",
      "problemTooShort",
      "problemTooLong",
      "problemPattern",
      "problemFormat",
      "problemNonexistentTime",
      "problemInItem",
      "lengthCounter",
      "lengthCounterAria",
      "examplesLabel",
      "useExampleAria",
      "formatPlaceholder",
      "questionPlaceholder",
      "scaleStepAria",
      "foldedGroupShow",
      "foldedGroupHide",
      "pasteScreenshot",
      "pasteNoImage",
      "pasteUnavailable",
      "scanPages",
      "scanPagesAria",
      "aggregateSum",
      "aggregateAverage",
      "verdictCountsAria",
      "recordDetails",
      "meterValueText",
      "sliderUnset",
      "runWaitsToFix",
    ],
  ],
  [
    "the app drop zone's headline and the link row beside an upload (kernel 0.58.0)",
    [
      "dropZoneLine",
      "orPasteALink",
      "givenLinkPlaceholder",
      "linkRefused",
      "cancelLink",
      "pasteALink",
      "linkFetchedAtRun",
      "linkReadFromStorage",
    ],
  ],
  ["a held PDF's page count in the app presentation (kernel 0.59.0)", ["pageCount"]],
];

describe("the ./form entry", () => {
  it("re-exports the kernel's core entry wholesale", () => {
    expect(Object.keys(form).sort()).toEqual(Object.keys(kernel).sort());
  });

  // By name, since the comparison above stays green when the kernel itself drops one.
  it("carries the rules of the sources and the camera, and the helpers that compare two forms", () => {
    const helpers = [
      // What writes a chosen file into a value.
      "sourceFileValue",
      "addChosenFiles",
      "chosenFilesAdded",
      "roomForChosenFiles",
      // What reads an example back and compares two forms.
      "runValuesFromInputs",
      "sameRunValues",
      // Kernel 0.38.0: a document input accepting PDF and an image input
      // accepting JPEG are offered the camera on a touch screen.
      "takesPhotos",
    ] as const;
    for (const helper of helpers) expect(form[helper], helper).toBeTypeOf("function");
  });

  it("carries the sources' shapes, the same ones the react entry carries", () => {
    expectTypeOf<CoreExampleSource>().toEqualTypeOf<ExampleSource>();
    expectTypeOf<CoreExampleSource["list"]>().toEqualTypeOf<
      (query: ExampleSourceQuery) => Promise<ExampleSourcePage>
    >();
    expectTypeOf<ExampleSourcePage["examples"]>().toEqualTypeOf<readonly FormExample[]>();
  });

  it("carries the example source's open capability", () => {
    // Kernel 0.28.0: `open` hands a row's example to the host's own surface,
    // with `fill` the row's own choice of it.
    expectTypeOf<CoreExampleSource["open"]>().toEqualTypeOf<
      ((example: FormExample, fill: () => void) => void) | undefined
    >();
  });

  it("carries the readers of a stored text, for a host loading one before it draws", () => {
    // Kernel 0.37.0: a `Text`, `Markdown`, `Html` or `JSON` value a runtime
    // stored arrives as its reference, read by the value's concept.
    expect(form.storedValueKeyOf).toBeTypeOf("function");
    expect(form.isStoredValueNode).toBeTypeOf("function");
    expect(form.readStoredReference).toBeTypeOf("function");
    expect(form.inlineStoredValue).toBeTypeOf("function");
    expect(form.loadStoredValues).toBeTypeOf("function");
    expect(form.loadedRunValue).toBeTypeOf("function");
    expectTypeOf<CoreLoadText>().toEqualTypeOf<(url: string) => Promise<string>>();
    expectTypeOf<CoreLoadText>().toEqualTypeOf<LoadText>();
  });

  it("carries the readers of a transcript, for a host drawing or saving one its own way", () => {
    // The kernel's audio release: what the result view reads a `native.Transcript` with, and
    // what a host hands `TranscriptView` as its `transcript`.
    expect(form.NATIVE_TRANSCRIPT_CONCEPT_REF).toBe("native.Transcript");
    for (const helper of [
      form.isNativeTranscriptNode,
      form.readTranscriptContent,
      form.transcriptTurns,
      form.transcriptLineAt,
      form.transcriptPlainText,
      form.transcriptSubtitles,
    ]) {
      expect(helper).toBeTypeOf("function");
    }
    expectTypeOf(form.readTranscriptContent).returns.toEqualTypeOf<
      TranscriptContentView | undefined
    >();
    expectTypeOf<TranscriptViewProps["transcript"]>().toEqualTypeOf<TranscriptContentView>();
  });

  it("carries the readers of a search result, for a host drawing one its own way", () => {
    // Kernel 0.27.0: the readers the kernel's search arm draws with.
    expect(form.NATIVE_SEARCH_RESULT_CONCEPT_REF).toBe("native.SearchResult");
    expect(form.isNativeSearchResultNode).toBeTypeOf("function");
    expect(form.readSearchResultContent).toBeTypeOf("function");
    expect(form.citedSource).toBeTypeOf("function");
    expect(form.splitCitations).toBeTypeOf("function");
    expectTypeOf(form.readSearchResultContent).returns.toEqualTypeOf<
      SearchResultContentView | undefined
    >();
    expectTypeOf<SearchResultContentView["sources"][number]>().toEqualTypeOf<SearchSourceView>();
  });

  it("carries the checks of a value against its contract facts (kernel 0.44.0)", () => {
    // Readiness now refuses a filled value its bounds, lengths, pattern or
    // format refuse, and these are the checks a host's own form names it by.
    for (const helper of [
      form.valueProblem,
      form.firstValueProblem,
      form.refusedValue,
      form.codePointLength,
      form.patternBreaches,
      form.standingBreaches,
      form.breachWithin,
    ]) {
      expect(helper).toBeTypeOf("function");
    }
    // A host switching over the gate's refusal handles `invalid`.
    expectTypeOf<GateRefusal>().toEqualTypeOf<"required" | "incomplete" | "invalid">();
    // A host switching over a problem's code handles `not_finite`: a NaN or an
    // infinity, which JSON would otherwise have sent as `null`.
    expectTypeOf<Extract<ValueProblem, { code: "not_finite" }>>().toEqualTypeOf<{
      code: "not_finite";
    }>();
    const amount: RunField = { kind: "number", name: "amount", required: true, integer: false };
    expect(form.valueProblem(amount, Number.NaN)).toEqual({ code: "not_finite" });
    expect(form.valueProblem(amount, Number.POSITIVE_INFINITY)).toEqual({ code: "not_finite" });
    expect(form.valueProblem(amount, 2.5)).toBeUndefined();
  });

  it("carries the readers of a method's meaning (kernel 0.44.0)", () => {
    // A number in its unit, the hints, and the role layout's order.
    for (const helper of [
      form.formatFieldNumber,
      form.currencyAffix,
      form.isCurrencyUnit,
      form.unitSymbol,
      form.intentOf,
      form.roleOf,
      form.partOf,
      form.memberWithPart,
      form.optionTone,
      form.orderByRole,
      form.formGroupOf,
      form.effectiveRole,
    ]) {
      expect(helper).toBeTypeOf("function");
    }
    expect(form.isCurrencyUnit("EUR")).toBe(true);
  });

  it("writes a column of money as the result view does, and words a column's type (kernel 0.55.0)", () => {
    // A host drawing its own table asks whether the column keeps its cents. A
    // host supplying a complete `FieldStrings` adds the two strings that word a
    // column's type in its header's tooltip.
    expect(form.amountsHaveCents).toBeTypeOf("function");
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.typeName).toBeTypeOf("function");
      expect(strings.typeList).toBeTypeOf("function");
    }
  });

  it("types a field's intent as the client's own word, `webpage` included (kernel 0.50.0)", () => {
    // `intentOf` returns the `mthds` client's `IntentWord`, which this entry
    // re-exports, and since `mthds` 0.40.0 that word names `webpage`, so a host
    // switching over it exhaustively adds the arm.
    expectTypeOf(form.intentOf).returns.toEqualTypeOf<IntentWord | undefined>();
    expectTypeOf<"webpage">().toExtend<IntentWord>();
    expect(form.INTENT_WORDS).toContain("webpage");
  });

  it("carries the formats a file site takes from what its method states (kernel 0.52.0)", () => {
    // A site's `file_formats` are the `mthds` client's tokens, re-exported as
    // `FileFormatToken`; a site stating Markdown takes it although the
    // document kind's default table does not, and one stating nothing keeps
    // that table.
    expectTypeOf<"md">().toExtend<FileFormatToken>();
    expect(form.formatsForSite("document", ["md"]).map((row) => row.token)).toEqual(["md"]);
    expect(form.everyFormatForKind("image").map((row) => row.token)).toContain("svg");
    expect(form.formatsForSite("document", undefined)).toEqual(form.formatsForKind("document"));
  });
});

describe("the ./form/react entry", () => {
  it("re-exports the kernel's react entry wholesale, beside the panel and its submit path", () => {
    expect(Object.keys(formReact).sort()).toEqual(
      [
        ...Object.keys(kernelReact),
        "RunPanel",
        "defaultValidationTranslate",
        "runSubmitGate",
        "summarizeVerdict",
      ].sort(),
    );
  });

  it("carries the sources' controls, for a host rendering its own form", () => {
    expect(formReact.FillWithExample).toBeTypeOf("function");
    expect(formReact.FilePicker).toBeTypeOf("function");
    expect(formReact.FilePickerEntry).toBeTypeOf("function");
    expectTypeOf<FillWithExampleProps["source"]>().toEqualTypeOf<ExamplePickerSource>();
    expectTypeOf<FilePickerProps["source"]>().toEqualTypeOf<FilePickerSource>();
  });

  it("carries the example source a row's second line is drawn from", () => {
    // An `ExamplePickerSource` is an `ExampleSource` with an optional
    // `renderDetail` (kernel 0.28.0), so every `ExampleSource` a host already
    // passes is one, and the kernel's own form takes it as the control does.
    expectTypeOf<ExampleSource>().toExtend<ExamplePickerSource>();
    expectTypeOf<ExamplePickerSource["renderDetail"]>().toEqualTypeOf<
      ((example: FormExample, fields: readonly RunField[]) => ReactNode) | undefined
    >();
    expectTypeOf<UseMethodFormOptions["exampleSource"]>().toEqualTypeOf<
      ExamplePickerSource | undefined
    >();
  });

  it("carries the field environment that hands a file source to every control", () => {
    // A `FilePickerSource` is the host's own picker, drawn by `renderPicker`
    // (kernel 0.46.0), which hands back the `SourceFile`s it chose.
    expectTypeOf<FieldEnv["fileSource"]>().toEqualTypeOf<FilePickerSource | undefined>();
    expectTypeOf<FilePickerSource["renderPicker"]>().toEqualTypeOf<
      (request: FilePickerRequest) => ReactNode
    >();
    expectTypeOf<Parameters<FilePickerRequest["onUse"]>[0]>().toEqualTypeOf<SourceFile[]>();
  });

  it("carries a recording's size and the picker's knowledge of recordings (kernel 0.54.0)", () => {
    // `FieldEnv.loadFileSize`, which `RunPanel`'s `env` passes through to every
    // control, answers the size of a stored recording the form holds by its
    // address alone, and `SourceFile.size` the size of one chosen in the host's
    // picker, whose request says whether the field takes recordings.
    expectTypeOf<FieldEnv["loadFileSize"]>().toEqualTypeOf<LoadFileSize | undefined>();
    expectTypeOf<MethodFormProps["loadFileSize"]>().toEqualTypeOf<LoadFileSize | undefined>();
    expectTypeOf<SourceFile["size"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<FilePickerRequest["recordings"]>().toEqualTypeOf<boolean>();
  });

  it("carries the seam by which a field reports a file its camera is still making", () => {
    // Kernel 0.38.0. A host rendering its own fields passes it as `MethodForm`
    // does, from the controller's `preparingFile`, and counts `preparingIds`
    // as uploads in flight.
    expectTypeOf<FieldEnv["onPreparingFile"]>().toEqualTypeOf<
      ((id: string) => () => void) | undefined
    >();
    expectTypeOf<MethodFormController["preparingFile"]>().toEqualTypeOf<
      (id: string) => () => void
    >();
    expectTypeOf<MethodFormController["preparingIds"]>().toEqualTypeOf<ReadonlySet<string>>();
  });

  it("carries the seam by which a control reports an entry it cannot write (kernel 0.44.0)", () => {
    // A date-time typed at a local time the clocks skip leaves its value empty
    // while the control shows the entry. A host rendering its own fields passes
    // the controller's `unwritableInput`, as `MethodForm` does, and starts no
    // run while `unwritableIds` is not empty; `RunPanel` supplies its own.
    expectTypeOf<FieldEnv["onUnwritableInput"]>().toEqualTypeOf<
      ((id: string) => () => void) | undefined
    >();
    expectTypeOf<MethodFormController["unwritableInput"]>().toEqualTypeOf<
      (id: string) => () => void
    >();
    expectTypeOf<MethodFormController["unwritableIds"]>().toEqualTypeOf<ReadonlySet<string>>();
    expectTypeOf<MethodFormController["patternBreaches"]>().toEqualTypeOf<
      readonly PatternBreach[]
    >();
  });

  it("types RunPanel's two source props as the kernel's controls take them, and its fill callback", () => {
    // The panel hands both sources to the kernel's controls as they are, so it
    // takes what they take: the host's picker and a row's second line reach them.
    expectTypeOf<RunPanelProps["fileSource"]>().toEqualTypeOf<FilePickerSource | undefined>();
    expectTypeOf<RunPanelProps["exampleSource"]>().toEqualTypeOf<ExamplePickerSource | undefined>();
    // Every core example source still fits, and so does a host's source typed
    // over its own rows, whose handlers the kernel declares as methods.
    expectTypeOf<ExampleSource>().toExtend<NonNullable<RunPanelProps["exampleSource"]>>();
    type HostExample = FormExample & { readonly savedBy: string };
    expectTypeOf<{
      list: ExampleSource["list"];
      open(example: HostExample, fill: () => void): void;
      renderDetail(example: HostExample, fields: readonly RunField[]): ReactNode;
    }>().toExtend<NonNullable<RunPanelProps["exampleSource"]>>();
    expectTypeOf<RunPanelProps["onFill"]>().toEqualTypeOf<
      ((values: Record<string, unknown>, example: FormExample) => void) | undefined
    >();
  });

  it("carries the kernel's upload result, the one RunPanel and MethodForm both take", () => {
    // The panel once exported an `UploadedFile` of its own, narrower than the
    // kernel's, which shadowed the kernel's in this entry: a host typing
    // `MethodForm`'s `uploadFile` through it got the panel's type instead.
    expectTypeOf<UploadedFile>().toEqualTypeOf<KernelUploadedFile>();
    expectTypeOf<UploadedFile>().toEqualTypeOf<string | { url: string; filename?: string }>();
    expectTypeOf<NonNullable<RunPanelProps["uploadFile"]>>().returns.toEqualTypeOf<
      Promise<UploadedFile>
    >();
  });

  it("carries the strings the sources' controls speak, in every supplied language", () => {
    expectTypeOf<FieldStrings>().toHaveProperty("chooseFromSource");
    expectTypeOf<FieldStrings>().toHaveProperty("fillWithExample");
    expectTypeOf<FieldStrings>().toHaveProperty("replaceEnteredTitle");
    // Kernel 0.28.0: the row menu's Open. A host supplying a complete
    // `FieldStrings` adds it.
    expectTypeOf<FieldStrings>().toHaveProperty("openExample");
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.chooseFromSource).toBeTypeOf("string");
      expect(strings.fillWithExample).toBeTypeOf("string");
      expect(strings.replaceEnteredTitle).toBeTypeOf("string");
      expect(strings.openExample).toBeTypeOf("string");
    }
  });

  it("carries the result provider's seam for a host's smaller copies of its pictures", () => {
    // Kernel 0.26.0. A host rendering the result view itself mounts the
    // re-exported `ResultEnvProvider` and passes `resolveRendition` there.
    expect(formReact.useResolveRendition).toBeTypeOf("function");
    expectTypeOf<RenditionRequest>().toEqualTypeOf<{ width: number }>();
    expectTypeOf<ResolveRendition>().toEqualTypeOf<
      (url: string, request: RenditionRequest) => string | undefined
    >();
    expectTypeOf<
      ComponentProps<typeof formReact.ResultEnvProvider>["resolveRendition"]
    >().toEqualTypeOf<ResolveRendition | undefined>();
  });

  it("carries the result provider's seam for a host's PDF of a document the browser cannot render", () => {
    // A host rendering the result view itself mounts the re-exported
    // `ResultEnvProvider` and passes `resolveDocumentPdf` there. A host
    // supplying a complete `FieldStrings` adds the preview's three strings.
    expect(formReact.useResolveDocumentPdf).toBeTypeOf("function");
    expectTypeOf<DocumentPdfRequest>().toEqualTypeOf<{ filename?: string; mimeType?: string }>();
    expectTypeOf<AskDocumentPdf>().toEqualTypeOf<() => Promise<DocumentPdfAnswer>>();
    // Kernel 0.42.3: a host that knows asking again cannot help answers a
    // final failure, which the preview shows with no Try again.
    expectTypeOf<Extract<DocumentPdfAnswer, { state: "failed" }>>().toEqualTypeOf<{
      state: "failed";
      message?: string;
      final?: boolean;
    }>();
    expectTypeOf<ResolveDocumentPdf>().toEqualTypeOf<
      (url: string, request: DocumentPdfRequest) => AskDocumentPdf | undefined
    >();
    expectTypeOf<
      ComponentProps<typeof formReact.ResultEnvProvider>["resolveDocumentPdf"]
    >().toEqualTypeOf<ResolveDocumentPdf | undefined>();
    const keys = [
      "documentPdfPreparing",
      "documentPdfFailed",
      "documentPdfUnavailable",
    ] as const satisfies readonly (keyof FieldStrings)[];
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      for (const key of keys) expect(strings[key]).toBeTypeOf("string");
    }
  });

  it("carries the result provider's settings for a PDF the view draws from the host's bytes", () => {
    // Kernel 0.41.0. A host rendering the result view itself passes
    // `loadBytes`, `pdfWorker` and `openExternal` to the re-exported
    // `ResultEnvProvider`; `GraphViewer` and `StuffResultPanel` take them as
    // props. A host supplying a complete `FieldStrings` adds the two strings
    // the drawn pages speak.
    expect(formReact.useLoadBytes).toBeTypeOf("function");
    expect(formReact.usePdfWorker).toBeTypeOf("function");
    expect(formReact.useOpenExternal).toBeTypeOf("function");
    expect(formReact.PDF_PAGES_MAX_BYTES).toBe(32 * 1024 * 1024);
    expect(formReact.PDF_PAGES_MAX_PAGES).toBe(500);
    expect(formReact.PDF_PAGES_MAX_IMAGE_PIXELS).toBe(40_000_000);
    expectTypeOf<BytesRequest>().toEqualTypeOf<{ maxBytes: number; signal: AbortSignal }>();
    expectTypeOf<LoadBytes>().toEqualTypeOf<
      (url: string, request: BytesRequest) => Promise<Uint8Array | ArrayBuffer>
    >();
    expectTypeOf<OpenExternal>().toEqualTypeOf<(url: string) => void>();
    expectTypeOf<PdfWorkerConfig>().toExtend<PdfWorkerSource>();
    expectTypeOf<ComponentProps<typeof formReact.ResultEnvProvider>["loadBytes"]>().toEqualTypeOf<
      LoadBytes | undefined
    >();
    expectTypeOf<ComponentProps<typeof formReact.ResultEnvProvider>["pdfWorker"]>().toEqualTypeOf<
      PdfWorkerConfig | undefined
    >();
    expectTypeOf<
      ComponentProps<typeof formReact.ResultEnvProvider>["openExternal"]
    >().toEqualTypeOf<OpenExternal | undefined>();
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.pdfPageNotDrawn).toBeTypeOf("string");
      expect(strings.pdfPagesContinue).toBeTypeOf("function");
    }
  });

  it("carries the result view's file settings on the form, the panel's env and the file fields", () => {
    // Kernel 0.42.0. The form's file fields take the result view's own
    // `loadBytes`, `pdfWorker` and `openExternal`, so a host hands the form the
    // functions it hands `ResultEnvProvider`: on `FieldEnv`, which `RunPanel`'s
    // `env` passes through to every control, on `MethodForm`, and on
    // `DocumentField` and `ImageField`. `FieldEnv.resolveUrl` takes either shape
    // of resolver, the result view's synchronous `ResolveUrl` or an
    // asynchronous one. A host supplying a complete `FieldStrings` adds
    // `pageLeftFrame`.
    expectTypeOf<FormResolveUrl>().toEqualTypeOf<
      ResolveUrl | ((uri: string) => PromiseLike<string | null | undefined>)
    >();
    expectTypeOf<FieldEnv["resolveUrl"]>().toEqualTypeOf<FormResolveUrl | undefined>();
    expectTypeOf<FieldEnv["loadBytes"]>().toEqualTypeOf<LoadBytes | undefined>();
    expectTypeOf<FieldEnv["pdfWorker"]>().toEqualTypeOf<PdfWorkerConfig | undefined>();
    expectTypeOf<FieldEnv["openExternal"]>().toEqualTypeOf<OpenExternal | undefined>();
    expectTypeOf<NonNullable<RunPanelProps["env"]>>().toEqualTypeOf<FieldEnv>();
    expectTypeOf<MethodFormProps["loadBytes"]>().toEqualTypeOf<LoadBytes | undefined>();
    expectTypeOf<MethodFormProps["pdfWorker"]>().toEqualTypeOf<PdfWorkerConfig | undefined>();
    expectTypeOf<MethodFormProps["openExternal"]>().toEqualTypeOf<OpenExternal | undefined>();
    expectTypeOf<ComponentProps<typeof formReact.DocumentField>["loadBytes"]>().toEqualTypeOf<
      LoadBytes | undefined
    >();
    expectTypeOf<ComponentProps<typeof formReact.ImageField>["loadBytes"]>().toEqualTypeOf<
      LoadBytes | undefined
    >();
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.pageLeftFrame).toBeTypeOf("string");
    }
  });

  it("carries the file kinds a host offers the link on, and the web page input's strings", () => {
    // Kernel 0.50.0. `allowUrl` is `true`, `false` or the file kinds the link
    // is offered on, on `FieldEnv`, which `RunPanel`'s `env` passes through to
    // every control, and on `MethodForm`. A host supplying a complete
    // `FieldStrings` adds the two strings of the link-first web page input
    // (kernel 0.49.0).
    expectTypeOf<FileKind>().toEqualTypeOf<"image" | "document" | "audio">();
    expectTypeOf<AllowUrl>().toEqualTypeOf<boolean | readonly FileKind[]>();
    expectTypeOf<FieldEnv["allowUrl"]>().toEqualTypeOf<AllowUrl | undefined>();
    expectTypeOf<MethodFormProps["allowUrl"]>().toEqualTypeOf<AllowUrl | undefined>();
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.uploadFileInstead).toBeTypeOf("string");
      expect(strings.webpageUrlAria("Source")).toBeTypeOf("string");
    }
  });

  it("carries the origins a host lets a file field paint a picture from, and the list's link strings", () => {
    // Kernel 0.51.0. `pictureOrigins` names the web origins, beside the page's
    // own, a file field paints a picture from, on `FieldEnv`, which `RunPanel`'s
    // `env` passes through to every control, and on `MethodForm`. A host
    // supplying a complete `FieldStrings` adds the strings of the `app` list's
    // link input and of a picture shown as a link.
    expectTypeOf<PictureOrigins>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<FieldEnv["pictureOrigins"]>().toEqualTypeOf<PictureOrigins | undefined>();
    expectTypeOf<MethodFormProps["pictureOrigins"]>().toEqualTypeOf<PictureOrigins | undefined>();
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.openLink).toBeTypeOf("string");
      expect(strings.addLink).toBeTypeOf("string");
      expect(strings.listUrlAria("Sources")).toBeTypeOf("string");
    }
  });

  it("carries the loader of a stored text, on the result provider, the form and the panel", () => {
    // Kernel 0.37.0. A host rendering the result view itself passes `loadText`
    // to the re-exported `ResultEnvProvider`; the run form takes it as
    // `FieldEnv.loadText`, which `RunPanel` fills from its own `loadText`. A
    // host supplying a complete `FieldStrings` adds the stored text's strings.
    expect(formReact.useLoadText).toBeTypeOf("function");
    expectTypeOf<ComponentProps<typeof formReact.ResultEnvProvider>["loadText"]>().toEqualTypeOf<
      LoadText | undefined
    >();
    expectTypeOf<FieldEnv["loadText"]>().toEqualTypeOf<LoadText | undefined>();
    expectTypeOf<RunPanelProps["loadText"]>().toEqualTypeOf<LoadText | undefined>();
    const keys = [
      "storedTextLoading",
      "storedTextStart",
      "storedTextUnloaded",
      "storedTextHeld",
      "storedTextEdit",
      "storedTextReplace",
      "storedTextEditFailed",
      "storedTextsNotLoaded",
    ] as const satisfies readonly (keyof FieldStrings)[];
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      for (const key of keys) expect(strings[key], key).toBeDefined();
    }
  });

  it("carries the heading of a search result's sources, and where a citation leads", () => {
    // Kernel 0.27.0. A host supplying a complete `FieldStrings` adds
    // `searchSources`; a host typesetting its own text links citations through
    // the re-exported `Markdown`'s `citations`.
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.searchSources).toBeTypeOf("string");
    }
    expectTypeOf<MarkdownCitation>().toEqualTypeOf<{ href: string; label: string }>();
    expectTypeOf<MarkdownProps["citations"]>().toEqualTypeOf<
      ((citation: number) => MarkdownCitation | undefined) | undefined
    >();
  });

  it("carries the state of a form its host is filling", () => {
    // Kernel 0.56.0. `MethodForm` takes `filling`, and a host whose own layout
    // places the inputs mounts the provider around its `InputCard`s and marks
    // each one it filled.
    expect(formReact.InputsFillingProvider).toBe(kernelReact.InputsFillingProvider);
    expectTypeOf<
      ComponentProps<typeof formReact.InputsFillingProvider>["filling"]
    >().toEqualTypeOf<boolean>();
    expectTypeOf<MethodFormProps["filling"]>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<ComponentProps<typeof formReact.InputCard>["generated"]>().toEqualTypeOf<
      boolean | undefined
    >();
  });

  it("carries the kernel's audio player, the one the result view and the audio input draw", () => {
    // The kernel's audio release. The kernel's own component, not a copy: a host drawing a
    // recording elsewhere reaches it here, as it reaches `StuffViewer`.
    expect(formReact.AudioPlayer).toBe(kernelReact.AudioPlayer);
    expectTypeOf<AudioPlayerProps>().toEqualTypeOf<kernelReact.AudioPlayerProps>();
    expectTypeOf<AudioPlayerHandle>().toEqualTypeOf<kernelReact.AudioPlayerHandle>();
    expectTypeOf<AudioPlayerProps["src"]>().toEqualTypeOf<string>();
    // What a transcript follows: a seek to a moment, and where the player is.
    expectTypeOf<AudioPlayerHandle["seek"]>().toEqualTypeOf<
      (seconds: number, options?: { play?: boolean }) => void
    >();
    expectTypeOf<AudioPlayerHandle["currentTime"]>().toEqualTypeOf<() => number>();
  });

  it("carries the seam for another source of a recording the browser refuses", () => {
    // Kernel 0.56.0. A host rendering the result view itself passes
    // `resolveAudioCopy` to the re-exported `ResultEnvProvider`, and one
    // drawing `AudioPlayer` itself hands it an `askCopy`. A host supplying a
    // complete `FieldStrings` adds the three strings of the player's place.
    expect(formReact.useResolveAudioCopy).toBeTypeOf("function");
    expectTypeOf<AudioCopyRequest>().toEqualTypeOf<{ filename?: string; mimeType?: string }>();
    expectTypeOf<AudioCopyAsk>().toEqualTypeOf<{ refused: readonly string[] }>();
    expectTypeOf<AudioCopyAnswer>().toEqualTypeOf<
      | { state: "ready"; url: string }
      | { state: "preparing" }
      | { state: "failed"; message?: string; final?: boolean }
      | { state: "unavailable" }
    >();
    expectTypeOf<AskAudioCopy>().toEqualTypeOf<(ask: AudioCopyAsk) => Promise<AudioCopyAnswer>>();
    expectTypeOf<ResolveAudioCopy>().toEqualTypeOf<
      (url: string, request: AudioCopyRequest) => AskAudioCopy | undefined
    >();
    expectTypeOf<
      ComponentProps<typeof formReact.ResultEnvProvider>["resolveAudioCopy"]
    >().toEqualTypeOf<ResolveAudioCopy | undefined>();
    expectTypeOf<AudioPlayerProps["askCopy"]>().toEqualTypeOf<AskAudioCopy | undefined>();
    expectTypeOf<AudioPlayerProps["onSourceState"]>().toEqualTypeOf<
      ((state: AudioCopyAnswer["state"]) => void) | undefined
    >();
    const keys = [
      "audioCopyPreparing",
      "audioCopyFailed",
      "audioCopyUnavailable",
    ] as const satisfies readonly (keyof FieldStrings)[];
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      for (const key of keys) expect(strings[key], key).toBeTypeOf("string");
    }
  });

  it("carries the transcript view and the result provider's seam for its recording", () => {
    // The kernel's audio release. The result view draws a `native.Transcript` with
    // `TranscriptView`, playing the recording the host names through
    // `ResultEnvProvider`'s `transcriptRecording`; a host drawing a transcript
    // elsewhere mounts `TranscriptView` itself with that recording.
    expect(formReact.TranscriptView).toBe(kernelReact.TranscriptView);
    expectTypeOf<TranscriptViewProps>().toEqualTypeOf<kernelReact.TranscriptViewProps>();
    expectTypeOf<TranscriptViewProps["recording"]>().toEqualTypeOf<
      TranscriptRecording | undefined
    >();
    expectTypeOf<TranscriptRecording>().toEqualTypeOf<{
      src: string;
      name?: string;
      durationSeconds?: number;
    }>();
    expectTypeOf<TranscriptRecordingFor>().toEqualTypeOf<
      (path: readonly string[]) => TranscriptRecording | undefined
    >();
    expectTypeOf<
      ComponentProps<typeof formReact.ResultEnvProvider>["transcriptRecording"]
    >().toEqualTypeOf<TranscriptRecordingFor | undefined>();
  });

  it("carries the spoken result through StuffViewer, and the audio strings in every supplied language", () => {
    // The kernel's audio release. A spoken result has no component of its own: the result
    // view draws an `audio` result carrying `source_text` with the player, the
    // "Voice generated by AI" label and the folded text read aloud, so a host
    // reaches it through the kernel's `StuffViewer`. A host supplying a
    // complete `FieldStrings` adds the spoken result's, the transcript's and
    // the player's keys.
    expect(formReact.StuffViewer).toBe(kernelReact.StuffViewer);
    const keys = [
      "voiceGeneratedByAi",
      "textReadAloud",
      "copyTextReadAloud",
      "copiedTextReadAloud",
      "transcriptNoSpeech",
      "transcriptLanguage",
      "transcriptSpeakers",
      "transcriptCopy",
      "transcriptCopied",
      "transcriptCopyAria",
      "transcriptText",
      "transcriptSubtitles",
      "transcriptDownloadText",
      "transcriptDownloadSubtitles",
      "transcriptPlayFrom",
      "transcriptLabel",
      "playerFor",
      "playerForRecording",
      "play",
      "pause",
      "playerPosition",
      "playerPositionText",
      "playerSpeed",
      "playerSpeedOption",
    ] as const satisfies readonly (keyof FieldStrings)[];
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      for (const key of keys) expect(strings[key], key).toBeDefined();
      expect(strings.voiceGeneratedByAi).toBeTypeOf("string");
      expect(strings.textReadAloud).toBeTypeOf("string");
    }
  });

  it("carries the seam for a result drawn inside a host's own panel", () => {
    // Kernel 0.34.0: a table of records draws no outline of its own there.
    expectTypeOf<ComponentProps<typeof formReact.ResultEnvProvider>["framed"]>().toEqualTypeOf<
      boolean | undefined
    >();
    expectTypeOf<ComponentProps<typeof formReact.StuffViewer>["framed"]>().toEqualTypeOf<
      boolean | undefined
    >();
  });

  it("carries the line a composer's action row says it waits for", () => {
    // Kernel 0.34.0. A host supplying a complete `FieldStrings` adds it.
    expectTypeOf<FieldStrings["runWaitsFor"]>().toEqualTypeOf<
      (names: readonly string[], more: number) => string
    >();
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.runWaitsFor(["City"], 0)).toBeTypeOf("string");
    }
  });

  it.each(STRING_GROUPS)(
    "carries the strings of %s, in every supplied language",
    (_group, keys) => {
      for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
        for (const key of keys) expect(strings[key], key).toBeDefined();
      }
    },
  );

  it("carries the strings that word a value, in every supplied language", () => {
    expectTypeOf<FieldStrings["lengthCounterAria"]>().toEqualTypeOf<
      (count: number, max: number) => string
    >();
    expectTypeOf<FieldStrings["useExampleAria"]>().toEqualTypeOf<(example: string) => string>();
    // The count of other refused inputs is the third argument.
    expectTypeOf<FieldStrings["runWaitsToFix"]>().toEqualTypeOf<
      (name: string, problem: string, more: number) => string
    >();
    for (const strings of [formReact.EN_FIELD_STRINGS, formReact.FR_FIELD_STRINGS]) {
      expect(strings.photoPagesChip("Invoice", 2)).toBeTypeOf("string");
      expect(strings.lengthCounterAria(12, 10)).toBeTypeOf("string");
      expect(strings.useExampleAria("Paris")).toBeTypeOf("string");
      expect(strings.runWaitsToFix("Email", strings.problemFormat("email"), 2)).toBeTypeOf(
        "string",
      );
    }
  });
});
