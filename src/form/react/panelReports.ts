/**
 * The run panel's side of a field's reports: a field says it holds something
 * its value does not reflect yet, and ends the report by calling the release it
 * was handed. Two seams of the kernel's `FieldEnv` take this shape, and each
 * holds Run while a report of its stands:
 *
 * - `onPreparingFile` (kernel `0.38.0`): a file the camera is still making,
 *   which a run started meanwhile would send without, or with the file the
 *   field held before the last photo.
 * - `onUnwritableInput` (kernel `0.44.0`): an entry the control cannot write as
 *   a value, such as a date-time typed at a local time the clocks skip that
 *   day. The value stays empty while the control shows the entry, so a run
 *   started meanwhile would omit an optional input the person sees filled.
 *
 * Each report is a token, never an id: the kernel ends a report by calling its
 * release, and a report outlives its id (a list's row moved or removed while it
 * stands). Only the count matters to Run, so the panel keeps the tokens alone.
 *
 * The host's own seam of the same name is called beside the panel's, the union
 * rule `uploadingIds` follows, and its release is called with the panel's. It
 * is read when the field reports, so a host building its `env` inline is
 * followed without the seam changing identity.
 *
 * React-free, so the bookkeeping is tested on its own: the seam goes to the
 * kernel's controls and to nothing a story can hold.
 */

/** A field's report seam, as the kernel's `FieldEnv` declares both. */
export type FieldReportSeam = (id: string) => () => void;

/** Where the panel keeps its open reports: its React state, in the component. */
export interface PanelReports {
  /** A report starts. */
  open: (token: number) => void;
  /** A report ends; called once per token. */
  close: (token: number) => void;
}

/**
 * The seam the panel hands its fields: opens a report per call, calls the
 * host's seam beside it, and returns the release that ends both, once.
 */
export function panelReportSeam(
  reports: PanelReports,
  hostSeam: () => FieldReportSeam | undefined,
): FieldReportSeam {
  let counter = 0;
  return (id) => {
    counter += 1;
    const token = counter;
    reports.open(token);
    const releaseHost = hostSeam()?.(id);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      reports.close(token);
      releaseHost?.();
    };
  };
}
