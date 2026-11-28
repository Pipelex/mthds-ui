/**
 * How the run panel keeps a field's reports: the file its camera is still
 * making (`FieldEnv.onPreparingFile`, kernel 0.38.0) and the entry it cannot
 * write as a value (`FieldEnv.onUnwritableInput`, kernel 0.44.0). Either holds
 * Run while it stands, and the host's own seam of the same name is called
 * beside the panel's.
 *
 * The seam goes to the kernel's controls and to nothing a story can hold, and
 * an unwritable entry needs a local time the clocks skip in the browser's own
 * zone, which no story can arrange on every machine; so the bookkeeping is
 * pinned here, and the RunPanel stories pin the camera's end to end.
 */
import { describe, expect, it, vi } from "vitest";
import { panelReportSeam, type PanelReports } from "@form/react/panelReports";

/** A report book over a plain set, the way the panel's state holds its tokens. */
function book() {
  const tokens = new Set<number>();
  const reports: PanelReports = {
    open: (token) => tokens.add(token),
    close: (token) => tokens.delete(token),
  };
  return { tokens, reports };
}

describe("panelReportSeam", () => {
  it("holds a report from the field's call until its release", () => {
    const { tokens, reports } = book();
    const seam = panelReportSeam(reports, () => undefined);

    const release = seam("starts_at");
    expect(tokens.size).toBe(1);

    release();
    expect(tokens.size).toBe(0);
  });

  it("keeps one report per call, so two fields at one id each end only their own", () => {
    // A report outlives its id: a list's row moved while its file is made
    // changes the id, so the panel never keys a report by it.
    const { tokens, reports } = book();
    const seam = panelReportSeam(reports, () => undefined);

    const first = seam("cvs.0");
    const second = seam("cvs.0");
    expect(tokens.size).toBe(2);

    first();
    expect(tokens.size).toBe(1);
    second();
    expect(tokens.size).toBe(0);
  });

  it("ends a report once, however often its release is called", () => {
    const { tokens, reports } = book();
    const hostRelease = vi.fn();
    const seam = panelReportSeam(reports, () => () => hostRelease);

    const stale = seam("starts_at");
    stale();
    const current = seam("starts_at");
    stale();

    expect(tokens.size).toBe(1);
    expect(hostRelease).toHaveBeenCalledTimes(1);
    current();
    expect(tokens.size).toBe(0);
    expect(hostRelease).toHaveBeenCalledTimes(2);
  });

  it("calls the host's own seam beside its own, and ends the host's report with its own", () => {
    const { tokens, reports } = book();
    const hostRelease = vi.fn();
    const host = vi.fn((_id: string) => hostRelease);
    const seam = panelReportSeam(reports, () => host);

    const release = seam("starts_at");
    expect(host).toHaveBeenCalledWith("starts_at");
    expect(tokens.size).toBe(1);
    expect(hostRelease).not.toHaveBeenCalled();

    release();
    expect(hostRelease).toHaveBeenCalledTimes(1);
    expect(tokens.size).toBe(0);
  });

  it("reads the host's seam when the field reports, so a host building its env inline is followed", () => {
    const { reports } = book();
    const before = vi.fn((_id: string) => () => {});
    const after = vi.fn((_id: string) => () => {});
    let current: ((id: string) => () => void) | undefined = before;
    const seam = panelReportSeam(reports, () => current);

    current = after;
    seam("starts_at");

    expect(before).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledWith("starts_at");
  });

  it("holds Run on its own when the host supplies no seam", () => {
    const { tokens, reports } = book();
    const seam = panelReportSeam(reports, () => undefined);

    const release = seam("starts_at");
    expect(tokens.size).toBe(1);
    expect(release).not.toThrow();
    expect(tokens.size).toBe(0);
  });
});
