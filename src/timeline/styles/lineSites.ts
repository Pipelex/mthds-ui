/**
 * The steps a timeline draws, by site path (MTHDS, "Site Paths"): what joins a
 * line or a row to the flowchart's node for the same step when the reader
 * hovers either (`StepHover`).
 */
import { SIMPLE_LINE_KIND, type SimpleProgressLine } from "./simpleProgress";
import { readingSite } from "./methodReadings";

/**
 * The site of the step a line stands for: its path's, a batch's items all at
 * one site, and a "now" line's the step it names. `null` for the line that
 * folds a parallel's finished branches, which stands for no one step.
 */
export function siteOfLine(line: SimpleProgressLine): string | null {
  if (line.kind === SIMPLE_LINE_KIND.FINISHED) return null;
  if (line.kind === SIMPLE_LINE_KIND.NOW) {
    return line.invocation ? readingSite(line.invocation.path) : null;
  }
  return readingSite(line.key);
}

/** The sites of every line drawn: the lines, and what each open one holds. */
export function drawnLineSites(lines: readonly SimpleProgressLine[]): Set<string> {
  const sites = new Set<string>();
  const visit = (line: SimpleProgressLine) => {
    const site = siteOfLine(line);
    if (site !== null) sites.add(site);
    if (line.expanded) line.children.forEach(visit);
  };
  lines.forEach(visit);
  return sites;
}
