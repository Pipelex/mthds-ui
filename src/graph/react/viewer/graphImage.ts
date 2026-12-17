// Download as image: the whole graph as a PNG, whatever part of it is on
// screen, drawn with modern-screenshot, which is imported only when a picture
// is asked for. See docs/graph-toolbar.md, "Download as image".

import type { SaveFiles } from "@pipelex/mthds-form";

import type { AppRFInstance } from "../rfTypes";

/** The room left around the drawing, in pixels. */
export const GRAPH_IMAGE_MARGIN_PX = 32;
/** Twice the size the graph is laid out at, so its words read when the picture is put in a page. */
export const GRAPH_IMAGE_SCALE = 2;
/** The longest side a browser draws a picture at without failing, in pixels. */
export const GRAPH_IMAGE_LONGEST_SIDE_PX = 8192;
/** The most pixels a browser draws one picture with, iOS Safari's canvas limit being the lowest. */
export const GRAPH_IMAGE_MAX_PIXELS = 16_777_216;
/** The file name a picture is saved under when the host names none. */
export const GRAPH_IMAGE_DEFAULT_NAME = "graph";

const PNG = "image/png";

/**
 * The scale a picture of a `width` by `height` drawing is made at: twice its
 * size, or less when that would take its longest side or its pixel count past
 * what a browser draws.
 */
export function graphImageScale(width: number, height: number): number {
  return Math.min(
    GRAPH_IMAGE_SCALE,
    GRAPH_IMAGE_LONGEST_SIDE_PX / Math.max(width, height),
    Math.sqrt(GRAPH_IMAGE_MAX_PIXELS / (width * height)),
  );
}

/** The file name a picture is saved under: the host's, ending in `.png`, or the default. */
export function graphImageFileName(name: string | undefined): string {
  const stem = (name ?? "").trim() || GRAPH_IMAGE_DEFAULT_NAME;
  return /\.png$/i.test(stem) ? stem : `${stem}.png`;
}

/**
 * The whole graph drawn in `container` (the viewer's own container) as a PNG:
 * at the size it is laid out at, as its folds have it, on the viewer's own
 * ground, twice as large or as large as the browser allows.
 */
export async function graphImage(container: HTMLElement, flow: AppRFInstance): Promise<Blob> {
  const drawing = container.querySelector<HTMLElement>(".react-flow__viewport");
  const bounds = flow.getNodesBounds(flow.getNodes().filter((node) => !node.hidden));
  if (drawing === null || bounds.width === 0 || bounds.height === 0) {
    throw new Error("There is no graph to picture.");
  }
  const width = Math.ceil(bounds.width + 2 * GRAPH_IMAGE_MARGIN_PX);
  const height = Math.ceil(bounds.height + 2 * GRAPH_IMAGE_MARGIN_PX);
  const { domToBlob } = await import("modern-screenshot");
  return domToBlob(drawing, {
    width,
    height,
    scale: graphImageScale(width, height),
    type: PNG,
    backgroundColor: getComputedStyle(container).backgroundColor,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${GRAPH_IMAGE_MARGIN_PX - bounds.x}px, ${GRAPH_IMAGE_MARGIN_PX - bounds.y}px) scale(1)`,
    },
    timeout: 15_000,
    // The light that runs along an arrow would be caught mid-way, as a mark on it.
    filter: (node) => !(node instanceof Element && node.classList.contains("simple-flow-pulse")),
    onCloneEachNode: keepArrowsWhole,
  });
}

/**
 * Each arrow is an `svg` of no size of its own, drawn past its box.
 * modern-screenshot leaves that `overflow` out, taking it for the element's
 * default, and a picture's `svg` then cuts the arrow away: it is said again on
 * the copy.
 */
function keepArrowsWhole(copy: Node): void {
  if (copy instanceof SVGSVGElement && copy.querySelector(".react-flow__edge") !== null) {
    copy.style.overflow = "visible";
  }
}

/** A picture as a `data:` URL, the form a host's `saveFiles` bridge can carry. */
function dataUrlOf(picture: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("The picture could not be read."));
    reader.onerror = () => reject(reader.error ?? new Error("The picture could not be read."));
    reader.readAsDataURL(picture);
  });
}

/**
 * Hands the picture to the reader under `fileName`: through the host's
 * `saveFiles`, as a `data:` URL, when it supplies one (a view in a sandboxed
 * frame, which may not save by itself), else in the browser tab, through an
 * object URL and a clicked link. Rejects when the file did not go out.
 */
export async function saveGraphImage(
  picture: Blob,
  fileName: string,
  saveFiles?: SaveFiles,
): Promise<void> {
  if (saveFiles) {
    const url = await dataUrlOf(picture);
    const result = await saveFiles([
      { name: fileName, mimeType: PNG, kind: "image", path: fileName, url },
    ]);
    if (result.failed.length > 0) throw new Error(`${fileName} could not be saved.`);
    return;
  }
  const url = URL.createObjectURL(picture);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // The click has started the download; the URL is dropped once it has.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
