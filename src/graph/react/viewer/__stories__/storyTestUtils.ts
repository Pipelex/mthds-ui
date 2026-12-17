import { waitFor } from "storybook/test";

/**
 * Wait for the ELK layout to finish and at least one ReactFlow node to mount.
 * Shared by the `GraphViewer` stories so the render-readiness signal (the
 * `.react-flow__node` selector) and the timeout live in one place instead of
 * being re-implemented per story file. `waitFor` retries the callback until it
 * stops throwing, so we throw (rather than assert) to keep this helper under
 * the repo's strict promise linting outside the stories-only rule relaxation.
 */
export async function waitForGraphRender(canvasElement: HTMLElement): Promise<void> {
  await waitFor(
    () => {
      const nodes = canvasElement.querySelectorAll(".react-flow__node");
      if (nodes.length === 0) throw new Error("waitForGraphRender: no ReactFlow nodes mounted yet");
    },
    { timeout: 5000 },
  );
}

/**
 * Hold that an open toolbar menu lies inside the viewer it belongs to, and that
 * a press on each of its rows reaches the row: nothing covers or clips it.
 * Throws, as `waitForGraphRender` does.
 */
export function expectMenuInsideViewer(menu: HTMLElement): void {
  const viewer = menu.closest<HTMLElement>(".react-flow-container");
  if (!viewer) throw new Error("the menu is in no viewer");
  const outer = viewer.getBoundingClientRect();
  const box = menu.getBoundingClientRect();
  if (
    box.width === 0 ||
    box.left < outer.left ||
    box.right > outer.right ||
    box.top < outer.top ||
    box.bottom > outer.bottom
  ) {
    throw new Error(
      `the menu leaves the viewer: ${JSON.stringify(box)} in ${JSON.stringify(outer)}`,
    );
  }
  const button = menu.parentElement?.querySelector("button")?.getBoundingClientRect();
  if (
    button &&
    box.left < button.right &&
    box.right > button.left &&
    box.top < button.bottom &&
    box.bottom > button.top
  ) {
    throw new Error("the menu covers its own button");
  }
  if (menu.scrollWidth > menu.clientWidth) throw new Error("the menu's rows are cut at its side");
  Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitemradio"]')).forEach((item) => {
    const row = item.getBoundingClientRect();
    [row.left + 2, row.right - 2].forEach((x) => {
      const hit = document.elementFromPoint(x, (row.top + row.bottom) / 2);
      if (!hit || !item.contains(hit)) {
        throw new Error(`a press at ${x} does not land on "${item.textContent}"`);
      }
    });
  });
}
