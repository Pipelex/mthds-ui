import React from "react";
import type { ValidationPanelPlacement } from "./ValidationPanel";
import { menuPosition, menuRoom } from "./menuPosition";
import { usePopoverDismiss } from "./usePopoverDismiss";

const CHECK_ICON = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

/** What a menu shows of one choice: its name, its one-line description and its icon. */
export interface ToolbarMenuEntry {
  name: string;
  description: string;
  icon: React.ReactElement;
}

export interface ToolbarMenuProps<Id extends string> {
  /** Whether the list is open. The toolbar holds it, so one menu is open at a time. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The current choice, shown on the button and checked in the list. */
  value: Id;
  /** The choices offered, in order. */
  options: readonly Id[];
  /** Called with the choice picked, when it is not the current one. */
  onChange: (choice: Id) => void;
  /** The side of the button the list opens on, in the validation dropdown's vocabulary. */
  placement: ValidationPanelPlacement;
  /** Each offered choice's name, description and icon. */
  entries: Readonly<Record<Id, ToolbarMenuEntry>>;
  /** The menu's accessible name: "Graph style". */
  menuLabel: string;
  /** The button's accessible label and tooltip. */
  buttonLabel: string;
  /** `data-*` attributes for the button. */
  buttonData?: Readonly<Record<`data-${string}`, string>>;
}

/**
 * Put an open menu beside its button and inside the viewer (`menuPosition`).
 * The menu is fixed to the window, so it is measured where the browser drew it
 * and moved from there, which holds in a host that transforms the viewer's box.
 */
function placeMenu(
  button: HTMLElement,
  menu: HTMLElement,
  placement: ValidationPanelPlacement,
): void {
  const viewer = button.closest<HTMLElement>(".react-flow-container");
  const panel = viewer?.querySelector<HTMLElement>(".detail-panel:not(.detail-panel--closed)");
  const screen = {
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  };
  const room = menuRoom(
    viewer?.getBoundingClientRect() ?? {
      left: 0,
      top: 0,
      right: screen.width,
      bottom: screen.height,
    },
    screen,
    // Zero when the host hides the panel.
    panel?.offsetWidth ?? 0,
  );
  menu.style.left = "0px";
  menu.style.top = "0px";
  const scale = menu.getBoundingClientRect().width / menu.offsetWidth || 1;
  menu.style.setProperty("--graph-toolbar-menu-room", `${(room.right - room.left) / scale}px`);
  menu.style.maxHeight = `${(room.bottom - room.top) / scale}px`;
  const drawn = menu.getBoundingClientRect();
  const { left, top } = menuPosition(button.getBoundingClientRect(), drawn, room, placement);
  menu.style.left = `${(left - drawn.left) / scale}px`;
  menu.style.top = `${(top - drawn.top) / scale}px`;
}

/**
 * A toolbar menu: a button showing the current choice's icon, opening a list of
 * radio items, each with its icon, name and one-line description, and a check
 * on the current one. The style menu and the direction menu are both this one.
 * Keyboard: arrows, Home and End move, Enter or Space choose, Escape closes and
 * returns to the button. The list stays inside the viewer wherever its button
 * is, and lies in the browser's top layer where the browser has the Popover
 * API, so an open detail panel does not cover it.
 */
export function ToolbarMenu<Id extends string>({
  open,
  onOpenChange,
  value,
  options,
  onChange,
  placement,
  entries,
  menuLabel,
  buttonLabel,
  buttonData,
}: ToolbarMenuProps<Id>) {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const buttonRef = React.useRef<HTMLButtonElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const itemRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  // useId, not a constant: several viewers can coexist on one page.
  const menuId = React.useId();

  usePopoverDismiss(open, wrapperRef, (reason) => {
    onOpenChange(false);
    if (reason === "escape") buttonRef.current?.focus();
  });

  // A menu that leaves the toolbar while open does not come back open.
  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  React.useEffect(() => () => onOpenChangeRef.current(false), []);

  React.useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!open || !menu || typeof menu.showPopover !== "function") return;
    menu.setAttribute("popover", "manual");
    if (!menu.matches(":popover-open")) menu.showPopover();
  }, [open]);

  // Placed again on every render while open, since a label, the toolbar's
  // anchor or the detail panel may have changed, and whenever the viewer is
  // resized or the page scrolls under it.
  const place = () => {
    if (buttonRef.current && menuRef.current) {
      placeMenu(buttonRef.current, menuRef.current, placement);
    }
  };
  const placeRef = React.useRef(place);
  placeRef.current = place;
  React.useLayoutEffect(() => {
    if (open) placeRef.current();
  });
  React.useEffect(() => {
    if (!open) return;
    const replace = () => placeRef.current();
    const resized = new ResizeObserver(replace);
    const viewer = buttonRef.current?.closest(".react-flow-container");
    if (viewer) resized.observe(viewer);
    window.addEventListener("resize", replace);
    window.addEventListener("scroll", replace, true);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", replace);
      window.removeEventListener("scroll", replace, true);
    };
  }, [open]);

  // Opening moves focus to the checked item, as a radio menu does.
  React.useEffect(() => {
    if (!open) return;
    const index = Math.max(0, options.indexOf(value));
    setActiveIndex(index);
    itemRefs.current[index]?.focus();
    // Only on opening: choosing closes the menu anyway.
  }, [open]);

  const focusItem = (index: number) => {
    const count = options.length;
    const next = ((index % count) + count) % count;
    setActiveIndex(next);
    itemRefs.current[next]?.focus();
  };

  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusItem(activeIndex + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusItem(activeIndex - 1);
        break;
      case "Home":
        event.preventDefault();
        focusItem(0);
        break;
      case "End":
        event.preventDefault();
        focusItem(options.length - 1);
        break;
      case "Tab":
        onOpenChange(false);
        break;
      default:
        break;
    }
  };

  const choose = (choice: Id) => {
    onOpenChange(false);
    buttonRef.current?.focus();
    if (choice !== value) onChange(choice);
  };

  return (
    <div className="graph-toolbar-menu-anchor" ref={wrapperRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`graph-toolbar-btn${open ? " graph-toolbar-btn--open" : ""}`}
        onClick={() => onOpenChange(!open)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            onOpenChange(true);
          }
        }}
        title={buttonLabel}
        aria-label={buttonLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        {...buttonData}
      >
        {entries[value].icon}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={menuLabel}
          className="graph-toolbar-menu"
          onKeyDown={onMenuKeyDown}
        >
          {options.map((choice, index) => {
            const entry = entries[choice];
            const checked = choice === value;
            return (
              <button
                key={choice}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={index === activeIndex ? 0 : -1}
                className={`graph-toolbar-menu-item${checked ? " graph-toolbar-menu-item--checked" : ""}`}
                onClick={() => choose(choice)}
              >
                <span className="graph-toolbar-menu-icon" aria-hidden="true">
                  {entry.icon}
                </span>
                <span className="graph-toolbar-menu-text">
                  <span className="graph-toolbar-menu-name">{entry.name}</span>
                  <span className="graph-toolbar-menu-description">{entry.description}</span>
                </span>
                <span className="graph-toolbar-menu-check" aria-hidden="true">
                  {checked ? CHECK_ICON : null}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
