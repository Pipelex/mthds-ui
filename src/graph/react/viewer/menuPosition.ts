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
 * The room a menu may take: the part of the viewer inside the window, less a
 * margin. An open detail panel covers the viewer from `panelLeft` on, so the
 * menu keeps clear of it where the rest of the viewer holds a menu, and lies
 * over the panel where it does not.
 */
export function menuRoom(viewer: MenuBox, screen: MenuBox, panelLeft = Infinity): MenuBox {
  const left = Math.max(viewer.left, screen.left) + MENU_MARGIN;
  const top = Math.max(viewer.top, screen.top) + MENU_MARGIN;
  const right = Math.min(viewer.right, screen.right) - MENU_MARGIN;
  const bottom = Math.min(viewer.bottom, screen.bottom) - MENU_MARGIN;
  const besidePanel = Math.min(right, panelLeft - MENU_MARGIN);
  return {
    left,
    top,
    right: Math.max(left, besidePanel - left >= MENU_MIN_WIDTH ? besidePanel : right),
    bottom: Math.max(top, bottom),
  };
}

/** The least height, a row's, for a menu to scroll in beside its button; under it, it covers it. */
const MENU_MIN_HEIGHT = 60;

/** `start` held so that a span of `size` from it stays between `min` and `max`. */
function held(start: number, size: number, min: number, max: number): number {
  return Math.max(min, Math.min(start, max - size));
}

/**
 * The menu's top left corner, for a menu no larger than `room`, and the height
 * it takes there, scrolling when that is less than its own. It opens on the
 * side of its button that `placement` names. A menu under or over its button
 * takes the other side when only that one holds it, and the taller of the two
 * when neither does. One beside its button, in a room too narrow for it there,
 * opens under or over it. So the menu leaves its button in reach. It is then
 * moved back into the room by as much as it would leave it.
 */
export function menuPosition(
  button: MenuBox,
  menu: { width: number; height: number },
  room: MenuBox,
  placement: ValidationPanelPlacement,
): { left: number; top: number; height: number } {
  const spaceUnder = room.bottom - button.bottom - MENU_GAP;
  const spaceOver = button.top - MENU_GAP - room.top;
  let height = menu.height;
  const vertical = (wanted: "under" | "over") => {
    const wantedSpace = wanted === "under" ? spaceUnder : spaceOver;
    const otherSpace = wanted === "under" ? spaceOver : spaceUnder;
    const keeps = height <= wantedSpace || (height > otherSpace && wantedSpace >= otherSpace);
    const space = keeps ? wantedSpace : otherSpace;
    if (space >= MENU_MIN_HEIGHT) height = Math.min(height, space);
    return keeps === (wanted === "under")
      ? button.bottom + MENU_GAP
      : button.top - MENU_GAP - height;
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
    top: held(top, height, room.top, room.bottom),
    height,
  };
}
