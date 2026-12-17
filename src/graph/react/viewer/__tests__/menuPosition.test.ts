import { describe, expect, it } from "vitest";
import { TOOLBAR_POSITION } from "@graph/types";
import {
  clippedBox,
  MENU_GAP,
  MENU_MARGIN,
  menuPosition,
  menuRoom,
  type MenuBox,
} from "../menuPosition";
import { validationPanelPlacement } from "../ValidationPanel";

const box = (left: number, top: number, width: number, height: number): MenuBox => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe("clippedBox", () => {
  it("is the part of the viewer the window and a host's pane leave in sight", () => {
    const screen = box(0, 0, 1280, 800);
    const pane = box(100, 0, 600, 250);
    expect(clippedBox(box(50, -200, 2000, 2000), [screen, pane])).toEqual(pane);
  });
});

describe("menuRoom", () => {
  it("is the viewer less a margin", () => {
    expect(menuRoom(box(100, 50, 600, 400))).toEqual(
      box(100 + MENU_MARGIN, 50 + MENU_MARGIN, 600 - 2 * MENU_MARGIN, 400 - 2 * MENU_MARGIN),
    );
  });

  it("keeps clear of an open detail panel where the rest holds a menu", () => {
    expect(menuRoom(box(0, 0, 1000, 600), 620).right).toBe(620 - MENU_MARGIN);
  });

  it("takes the whole viewer where the panel leaves too little", () => {
    expect(menuRoom(box(0, 0, 500, 600), 120).right).toBe(500 - MENU_MARGIN);
    expect(menuRoom(box(0, 0, 375, 600), -5).right).toBe(375 - MENU_MARGIN);
  });
});

describe("menuPosition", () => {
  const room = menuRoom(box(0, 0, 1000, 600));
  const menu = { width: 300, height: 150 };

  it("opens on the side its placement names, aligned on its button", () => {
    const button = box(500, 300, 28, 28);
    const under = 328 + MENU_GAP;
    const over = 300 - MENU_GAP - menu.height;
    expect(menuPosition(button, menu, room, "down-start")).toEqual({ left: 500, top: under });
    expect(menuPosition(button, menu, room, "down-end")).toEqual({ left: 228, top: under });
    expect(menuPosition(button, menu, room, "up-start")).toEqual({ left: 500, top: over });
    expect(menuPosition(button, menu, room, "up-end")).toEqual({ left: 228, top: over });
    expect(menuPosition(button, menu, room, "side-end")).toEqual({
      left: 528 + MENU_GAP,
      top: 300,
    });
    expect(menuPosition(button, menu, room, "side-start")).toEqual({
      left: 500 - MENU_GAP - menu.width,
      top: 300,
    });
  });

  it("is moved back inside the viewer, from a phone's first button", () => {
    const phone = menuRoom(box(0, 0, 375, 600));
    const button = box(68, 15, 44, 44);
    expect(menuPosition(button, menu, phone, "down-end")).toEqual({
      left: MENU_MARGIN,
      top: 59 + MENU_GAP,
    });
  });

  it("takes the other side when only that one holds it", () => {
    const low = box(500, 550, 28, 28);
    expect(menuPosition(low, menu, room, "down-start").top).toBe(550 - MENU_GAP - menu.height);
    const high = box(500, 20, 28, 28);
    expect(menuPosition(high, menu, room, "up-start").top).toBe(48 + MENU_GAP);
  });

  it("leaves a side bar's button in reach where the menu has no room beside it", () => {
    const narrow = menuRoom(box(0, 0, 240, 400));
    const button = box(15, 100, 28, 28);
    const size = { width: 224, height: 150 };
    expect(menuPosition(button, size, narrow, "side-end").top).toBe(128 + MENU_GAP);
    expect(menuPosition(box(197, 100, 28, 28), size, narrow, "side-start").top).toBe(
      128 + MENU_GAP,
    );
  });

  it("stays inside a small viewer at every toolbar position, from any button", () => {
    const viewer = box(40, 30, 340, 260);
    const small = menuRoom(viewer);
    const size = { width: 300, height: 200 };
    for (const position of Object.values(TOOLBAR_POSITION)) {
      for (let x = 40; x <= 340; x += 50) {
        for (let y = 30; y <= 250; y += 55) {
          const at = menuPosition(
            box(x, y, 44, 44),
            size,
            small,
            validationPanelPlacement(position),
          );
          expect(at.left).toBeGreaterThanOrEqual(small.left);
          expect(at.top).toBeGreaterThanOrEqual(small.top);
          expect(at.left + size.width).toBeLessThanOrEqual(small.right);
          expect(at.top + size.height).toBeLessThanOrEqual(small.bottom);
        }
      }
    }
  });
});
