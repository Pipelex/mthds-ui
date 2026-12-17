// Where a toolbar menu opens, pure, so it is tested without a browser: beside
// its button, away from the edge the toolbar hugs, and always inside the
// viewer, whatever the viewer's width, the toolbar's anchor and the row of a
// wrapped bar the button is in. See docs/graph-toolbar.md, "The menus".

import type { ValidationPanelPlacement } from "./ValidationPanel";

/** The space between a menu and its button. */
export const MENU_GAP = 6;
/** The space kept between a menu and the edges of the viewer. */
export const MENU_MARGIN = 8;
/** A menu's width at least, where the viewer leaves it that much. */
export const MENU_MIN_WIDTH = 240;

/** A box in the window's coordinates, as `getBoundingClientRect` gives it. */
export interface MenuBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The part of `box` inside every one of `clips`: what the reader sees of it.
 * Empty (its right not past its left, or its bottom not past its top) when
 * they hide it whole.
 */
export function clippedBox(box: MenuBox, clips: readonly MenuBox[]): MenuBox {
  return {
    left: Math.max(box.left, ...clips.map((clip) => clip.left)),
    top: Math.max(box.top, ...clips.map((clip) => clip.top)),
    right: Math.min(box.right, ...clips.map((clip) => clip.right)),
    bottom: Math.min(box.bottom, ...clips.map((clip) => clip.bottom)),
  };
}

/**
 * The room a menu may take: the part of the viewer in sight, less a margin. An
 * open detail panel covers the viewer from `panelLeft` on, so the menu keeps
 * clear of it where the rest of the viewer holds a menu, and lies over the
 * panel where it does not.
 */
export function menuRoom(inSight: MenuBox, panelLeft = Infinity): MenuBox {
  const left = inSight.left + MENU_MARGIN;
  const top = inSight.top + MENU_MARGIN;
  const right = inSight.right - MENU_MARGIN;
  const besidePanel = Math.min(right, panelLeft - MENU_MARGIN);
  return {
    left,
    top,
    right: Math.max(left, besidePanel - left >= MENU_MIN_WIDTH ? besidePanel : right),
    bottom: Math.max(top, inSight.bottom - MENU_MARGIN),
  };
}

/** `start` held so that a span of `size` from it stays between `min` and `max`. */
function held(start: number, size: number, min: number, max: number): number {
  return Math.max(min, Math.min(start, max - size));
}

/**
 * The menu's top left corner, for a menu no larger than `room`. It opens on the
 * side of its button that `placement` names. A menu under or over its button
 * takes the other side when only that one holds it, and one beside its button,
 * in a room too narrow for it there, opens under or over it, so it leaves the
 * button in reach. It is then moved back into the room by as much as it would
 * leave it.
 */
export function menuPosition(
  button: MenuBox,
  menu: { width: number; height: number },
  room: MenuBox,
  placement: ValidationPanelPlacement,
): { left: number; top: number } {
  const under = button.bottom + MENU_GAP;
  const over = button.top - MENU_GAP - menu.height;
  const fitsUnder = under + menu.height <= room.bottom;
  const fitsOver = over >= room.top;
  const vertical = (wanted: "under" | "over") => {
    if (wanted === "under") return !fitsUnder && fitsOver ? over : under;
    return !fitsOver && fitsUnder ? under : over;
  };
  let left: number;
  let top: number;
  switch (placement) {
    case "down-start":
      left = button.left;
      top = vertical("under");
      break;
    case "down-end":
      left = button.right - menu.width;
      top = vertical("under");
      break;
    case "up-start":
      left = button.left;
      top = vertical("over");
      break;
    case "up-end":
      left = button.right - menu.width;
      top = vertical("over");
      break;
    case "side-end":
      left = button.right + MENU_GAP;
      top = left + menu.width <= room.right ? button.top : vertical("under");
      break;
    case "side-start":
      left = button.left - MENU_GAP - menu.width;
      top = left >= room.left ? button.top : vertical("under");
      break;
    default: {
      const _exhaustive: never = placement;
      return _exhaustive;
    }
  }
  return {
    left: held(left, menu.width, room.left, room.right),
    top: held(top, menu.height, room.top, room.bottom),
  };
}
