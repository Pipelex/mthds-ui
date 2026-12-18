/**
 * Standalone adapter for embedding GraphViewer in a single HTML file: the
 * standalone bundle's entry point.
 *
 * It waits for the document to load, then mounts once on `#root` through
 * `./mount`, which reads the page's embeds before its first render. The embeds
 * are turned into props by `./loadEmbeds` (config parsing in `./viewerProps`),
 * so the whole load can be unit-tested without a DOM. A page embeds a GraphSpec
 * (`pipelex-graphspec`), the method's `.mthds` files (`mthds-sources`), from
 * which the static graph is built in the browser, or both: the GraphSpec is
 * then the graph, and the files give it the method's default readings. Beside
 * a graph it may embed what describes its data (`mthds-pipe-io-artifacts`),
 * from which a data node shows its recorded value.
 */
import { createRoot } from "react-dom/client";
import { mountStandalone } from "./mount";

function mount(): void {
  const rootEl = document.getElementById("root");
  if (!rootEl) return;
  mountStandalone(createRoot(rootEl), document);
}

// By `DOMContentLoaded` the parser has read the whole body, so every embed is
// in the document whether the page placed it before or after this script.
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mount);
} else {
  mount();
}
