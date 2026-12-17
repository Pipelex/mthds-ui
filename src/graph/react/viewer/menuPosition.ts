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
 * The room a menu may take: the part of the viewer on screen, less a margin.
 * An open detail panel covers the viewer's right side, so the menu keeps clear
 * of it where the rest of the viewer holds a menu, and lies over the panel
 * where it does not.
 */
export function menuRoom(
  viewer: MenuBox,
  screen: { width: number; height: number },
  detailPanelWidth: number,
): MenuBox {
  const left = Math.max(viewer.left, 0) + MENU_MARGIN;
  const top = Math.max(viewer.top, 0) + MENU_MARGIN;
  const right = Math.min(viewer.right, screen.width) - MENU_MARGIN;
  const bottom = Math.min(viewer.bottom, screen.height) - MENU_MARGIN;
  const besidePanel = Math.min(right, viewer.right - detailPanelWidth - MENU_MARGIN);
  return {
    left,
    top,
    right: Math.max(left, besidePanel - left >= MENU_MIN_WIDTH ? besidePanel : right),
    bottom: Math.max(top, bottom),
  };
}

/** `start` held so that a span of `size` from it stays between `min` and `max`. */
function held(start: number, size: number, min: number, max: number): number {
  return Math.max(min, Math.min(start, max - size));
}

/**
 * The menu's top left corner, for a menu no larger than `room`. It opens on the
 * side of its button that `placement` names; a menu under or over its button
 * takes the other side when only that one holds it. It is then moved back into
 * the room by as much as it would leave it.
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
      top = button.top;
      break;
    case "side-start":
      left = button.left - MENU_GAP - menu.width;
      top = button.top;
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
