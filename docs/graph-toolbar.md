# The graph toolbar

`GraphViewer` draws a floating toolbar over the graph. It is meant to be complete enough for a host to use as its own rather than hiding it and drawing another: the host chooses which buttons show, passes every label in its own language, and gets the Automatic direction, the stage bands, Download as image and Full screen built in, with the toolbar's actions also callable from outside it through the viewer's handle. Where the bar sits, and how every fit leaves room for it, is [toolbar-position.md](toolbar-position.md); the style menu is [graph-styles.md](graph-styles.md).

## The buttons

The buttons come in groups, always in this order, with a separator between two groups that show:

1. **Validation** (`validation`), the widget a host drives with `validationState` ([validation-widget.md](validation-widget.md)).
2. **Style** (`style`), the style menu a host offers with `styleMenu`.
3. **How the graph is drawn**: the controller frames (`controllers`) in a style that has them, the **stage bands** (`stageBands`) in a style that draws them, and the **Direction** (`direction`), a menu.
4. **The folds**: fold every group (`foldAll`), open every group (`expandAll`) and go back to the suggested folds (`resetFolds`); the one that would change nothing is greyed out.
5. **Download as image** (`download`).
6. **Zoom out** (`zoomOut`), **Zoom in** (`zoomIn`) and **Fit view** (`fit`), whose icon is the chart in a frame: four corner brackets around a small box.
7. **Full screen** (`fullScreen`), two arrows pulling opposite corners apart, and a cross while the viewer is full screen.
8. **The theme** (`theme`), unless `showThemeToggle` is `false`.

## Choosing the buttons

`toolbarButtons` lists the buttons the host lets show, by the names above (the `TOOLBAR_BUTTON` constant, the `ToolbarButton` type). Every button shows by default (`TOOLBAR_BUTTONS`). A listed button still shows only where it applies: the stage bands in a style that draws them and once the graph has some, the style menu when the host offers one, the validation widget when the host sets its state, the fold buttons when the graph has groups. The host cannot reorder the buttons or add its own, and a toolbar with no button left draws nothing, so every fit then uses the plain padding. The prop is reactive.

```tsx
import { GraphViewer } from "@pipelex/mthds-ui/graph/react";
import { TOOLBAR_BUTTON } from "@pipelex/mthds-ui";

<GraphViewer
  graph={graph}
  graphStyle="simple"
  styleMenu={["simple", "detailed"]}
  toolbarButtons={[
    TOOLBAR_BUTTON.STYLE,
    TOOLBAR_BUTTON.STAGE_BANDS,
    TOOLBAR_BUTTON.DIRECTION,
    TOOLBAR_BUTTON.FOLD_ALL,
    TOOLBAR_BUTTON.EXPAND_ALL,
    TOOLBAR_BUTTON.DOWNLOAD,
    TOOLBAR_BUTTON.ZOOM_OUT,
    TOOLBAR_BUTTON.ZOOM_IN,
    TOOLBAR_BUTTON.FULL_SCREEN,
  ]}
/>;
```

## Labels

Every button's label is both its tooltip and its accessible name. They are English by default (`DEFAULT_TOOLBAR_LABELS`), and a host passes any of them translated with `toolbarLabels` (`GraphToolbarLabelOverrides`); whatever it leaves out keeps its English. The labels that name a state are functions: the theme's `theme(current, next)`, the style menu's `styleButton(styleName)`, the direction menu's `directionButton(directionName)` and `directionAutomaticDrawn(directionName)`, and the validation widget's `validation(state, issueCount)`. The names they are given come from tables, `directionNames`, `directionDescriptions`, `styleNames`, `styleDescriptions` and `themeNames`, each merged key by key, so a host may translate one entry and leave the others. `styleMenu` and `directionMenu` name the two menus. A greyed-out fold button has its own label (`foldAllDone`, `expandAllDone`, `resetFoldsDone`). The validation widget's panel takes its accessible name (`validationPanel`), its text when it lists no issue (`validationEmpty(state)`) and the words before a suggested fix (`validationFix`) from the labels too. `toolbar` names the bar itself, which is a `role="toolbar"`. `resolveToolbarLabels` is the merge, exported for a host that wants the result.

```tsx
<GraphViewer
  graph={graph}
  toolbarLabels={{
    toolbar: "Outils du flux",
    showStageBands: "Afficher les bandes d’étapes",
    hideStageBands: "Masquer les bandes d’étapes",
    directionMenu: "Sens",
    directionButton: (direction) => `Sens : ${direction}`,
    directionNames: { auto: "Automatique", TB: "De haut en bas", LR: "De gauche à droite" },
    directionDescriptions: {
      auto: "Le sens qui dessine le flux en plus grand",
      TB: "Le flux se lit de haut en bas",
      LR: "Le flux se lit de gauche à droite",
    },
    directionAutomaticDrawn: (direction) => `Sens actuel : ${direction}`,
    download: "Télécharger en image",
    fullScreen: "Plein écran",
    closeFullScreen: "Quitter le plein écran",
  }}
/>
```

## Direction

The Direction button opens a menu, the same one as the style menu's ([The menus](#the-menus)), of three choices: **Automatic**, **Top-down** and **Left-right**, each with a line saying what it does, the current one checked. While Automatic is the choice, its line says which way the graph is drawn, "Drawn now: Top-down" (the `directionAutomaticDrawn` label). The button's icon shows the current choice: two arrows from one corner for Automatic, one arrow along the direction otherwise. The button carries `data-direction`, the choice, and `data-drawn-direction`, the direction the graph is drawn in now. Choosing the checked entry closes the menu and changes nothing.

**Automatic** is the default. When it first draws a graph, the viewer lays it out both top to bottom and left to right and keeps the direction whose fit to the canvas draws the nodes larger: a wide method in a narrow canvas comes out top to bottom, a long one in a wide canvas left to right. The fit is the one the viewer makes itself, in the part of the canvas the reader sees, with the toolbar's room left and the stage bands drawn or not as they are, and held between the canvas's zoom floor and ceiling. Two fits less than one percent apart are a tie (`AUTO_DIRECTION_TIE_TOLERANCE`), and a tie keeps left to right, so a small graph that reaches the zoom ceiling both ways opens left to right. The rule is the pure `chooseAutoDirection` and `fittedZoom` in `src/graph/react/viewer/autoDirection.ts`.

The choice is made once per graph, on its first interactive draw, and not again when the canvas is resized or a group is folded or opened; a style switch keeps it too, and so does a switch to the still drawing. Three cases wait for a better moment rather than guessing: a canvas drawn out of sight, behind another view or in a closed panel, has no size to compare in, so the graph is drawn left to right and Automatic decides when the canvas first gets a size, giving the drawing the view it opens with (the host's `initialZoom` and pan to the top included); a still drawing (`interactive={false}`) that Automatic has not decided for yet is drawn left to right, since it has no canvas height to compare in, and Automatic decides when it becomes the interactive canvas; and picking Automatic again after another direction decides again, at the current folds and in the canvas as it stands. A pick made while a layout is under way, the first draw's or a fold's included, is the one drawn: the older layout draws nothing when it lands, and a pick that supersedes a graph's first draw gives it the view it opens with. A fold made while Automatic is deciding makes it decide again, on the folded drawing.

**Top-down** and **Left-right** redraw the graph that way. A pick holds for the graph on screen only: a new graph opens in the host's direction again, as it does with new folds. The host's direction is `initialDirection`, then `config.direction`, then `"auto"`, read again for every new graph; a host may also start a graph bottom-up (`BT`) or right to left (`RL`), which the menu then offers as a fourth entry, checked while the graph is drawn that way and kept after another pick, so the reader can come back to it (`directionMenuOptions`).

## The menus

The style menu and the direction menu are one component, `ToolbarMenu`, so they look and behave the same. The button shows the current choice's icon and opens a list of `menuitemradio` rows, each with an icon, a name and a one-line description, and a check on the current one. Opening moves the focus to the checked row; the arrow keys, Home and End move between rows, Enter or Space chooses, Escape closes the list and returns the focus to the button, and Tab or a press anywhere outside, the graph's canvas included, closes it. One menu is open at a time: opening one closes the other.

A menu stays inside the viewer wherever its button is, on a phone and at every toolbar position, with nothing for a host to style. It opens on the side of its button facing the graph, takes another side when it has no room there, and is moved back inside when it would pass an edge; it narrows, and then scrolls beside its button, in a viewer too small for it. Beside an open detail panel it keeps to the rest of the drawing where that holds a menu 240 pixels wide, and lies over the panel where it does not, which it can because an open menu is in the browser's top layer, through the Popover API where the browser has it. An open menu follows its button when the host scrolls or moves the viewer, and closes when the button leaves sight, which the top layer, out of reach of a host's scrolling pane, would not do for it. The rule is the pure `menuRoom` and `menuPosition` in `src/graph/react/viewer/menuPosition.ts`. The stylesheet is `ToolbarMenu.css`, and a menu's classes start with `graph-toolbar-menu`.

## Stage bands

In a style that draws stage bands (the simple style), the stage bands button shows or hides the bands that group the steps by stage. Its label says what a click does, "Hide the stage bands" while they show and "Show the stage bands" while they are hidden, and it is a toggle (`aria-pressed`). Hiding them draws nothing again: the bands are drawn after the layout. A style that draws no bands, such as the detailed style, has no such button, and neither has a graph whose drawing has no band, where it would do nothing: a method all in one stage, one whose first steps are already in its last stage, or one folded into a single card. The button shows once a drawing of the graph has bands, so it can appear when the reader opens a group, and then stays for that graph whatever the reader folds, whichever direction they pick, and while the bands are hidden; a style without bands hides it, and it is back with the style that draws them. A new graph starts over, and one opened while the bands are hidden still has its button when it has bands to show. The answer is read from the bands the drawing holds (`stageBands` in `src/graph/styles/simple/stageBands.ts`), which are there even while they are hidden.

## Download as image

Download as image saves the whole graph as a PNG, whatever part of it is on screen: drawn at the size it is laid out at, as its folds have it, on the viewer's own ground, with a margin of 32 pixels around it, at twice its size so its words read when the picture is put in a page, or smaller when that would take its longest side past 8192 pixels or the whole picture past 16,777,216 pixels, the most a browser draws reliably (iOS Safari's limit being the lowest). The light that runs along an arrow in the simple style is left out, since it would be caught mid-way as a mark on the arrow, and each arrow is kept whole past its box. The picture is drawn with [modern-screenshot](https://github.com/qq15725/modern-screenshot), a dependency of this package imported only when a picture is asked for. The rule is `src/graph/react/viewer/graphImage.ts`.

The host names the file with `imageFileName`, `.png` added when it lacks it; the default is `graph.png`. The name and the delivery are the ones the host gave when the button was pressed. A press while a new graph the host passed is still being laid out does nothing, since the canvas still shows the previous one, and a picture of a graph the host replaced while it was being made is not saved. A host whose `saveFiles` is set (one whose view runs in a sandboxed frame, which may not save by itself) gets the picture through it, as one file of kind `image` carrying a `data:` URL; otherwise the browser tab saves it. The button is greyed out while the picture is made. A failure is handed to `onImageDownloadError`, for the host to tell the reader, and only logged without it.

## Full screen

Full screen shows the same drawing over the whole screen, with its folds, its selection and its open detail panel kept, fitted to its new size; leaving it fits the drawing again. It uses the browser's Fullscreen API on the viewer's container, and where that is missing or refused, as on an iPhone, which lets only a video go full screen, or in a frame without `allowfullscreen`, the container lies over the page instead, fixed to the window. That overlay is put in the browser's top layer through the Popover API where the browser has it, so a host's CSS `transform`, clipping or stacking cannot hold it inside the host's box; it is the same element either way, so the drawing keeps its state. The button turns into **Close full screen**, a cross, which takes the focus as the full screen opens, and Escape leaves it either way, once nothing above it wants the key ([Escape in full screen](#escape-in-full-screen)). The container carries `react-flow-container--full-screen` while it is full screen, and `react-flow-container--overlay` as the overlay. A still drawing, an error state, or a host that hides the toolbar or takes the full-screen button out of `toolbarButtons` leaves the full screen, so a reader on a touch screen is never left without a way out.

### The host's own layers in full screen

While the viewer is full screen, everything outside it is behind it, so a host's panel, toast or choice list drawn elsewhere on the page is out of sight. `onFullScreenChange` hands the host the element to draw them in: it is called with the element (`.graph-full-screen-box`) once the viewer is full screen, and with `null` when it leaves the full screen or unmounts. It works the same in the browser's own full screen and in the overlay, and a React state setter is enough:

```tsx
const [box, setBox] = React.useState<HTMLElement | null>(null);
const panel = step ? <StepPanel step={step} onClose={() => setStep(null)} /> : null;
return (
  <>
    <GraphViewer
      graph={graph}
      hideDetailPanel
      onNodeSelect={setStep}
      onPaneClick={() => setStep(null)}
      onFullScreenChange={setBox}
    />
    {box ? createPortal(panel, box) : panel}
  </>
);
```

- **Where a layer lands.** The element covers the whole viewer and lies over everything the viewer draws except an open toolbar menu, which is in the browser's top layer where it has the Popover API. The host places its layers in it with its own CSS: `position: absolute` is relative to the viewer, `position: fixed` to the window. A layer that covers the toolbar covers the close button with it, so keep a panel clear of the toolbar, which wraps onto more rows on a phone, or move the bar with `toolbarPosition` meanwhile. The viewer does not move its toolbar or its fit aside for a host's layer.
- **What a layer hears.** It takes presses, the focus and the wheel like any other element, and the chart hears none of them, since the element is outside the flow. Where the host draws nothing, a press goes through to the chart. A wrapper that fills the element takes every press, so give such a wrapper `pointer-events: none` and its content `auto`.
- **What the move costs.** React mounts the panel again when it moves between the page and the element, so what it holds, such as typed text or a scroll position, is lost unless the host keeps it above the panel. A video or a document in a layer may go full screen itself: the viewer stays full screen beneath it.
- **What changes for the chart.** Nothing: it is the same drawing, not mounted again, with its folds, its selection and its zoom controls.
- **Overlays that take a container**, such as Radix's portals and what is built on them, or a toaster, take this element as theirs while it is there. The viewer's palette is declared on its container, so a host whose own tokens share a name with it (`--surface-panel`, `--text-primary`, `--positive`) reads the viewer's value inside, as it does in `renderDetailExtra`.

### Escape in full screen

Escape closes the topmost layer first: an open toolbar menu or the validation panel, then the detail panel, then the full screen. A host's layer takes part by **taking the key**: whatever closes on Escape calls `event.preventDefault()`, and the viewer, which listens last, on the window, then leaves its full screen alone. Radix's overlays already do this. A host's own panel listens on `document` and leaves a key that something above it took:

```tsx
const onKeyDown = (event: KeyboardEvent) => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  event.preventDefault();
  closePanel();
};
document.addEventListener("keydown", onKeyDown);
```

A layer the host opens over the viewer's own detail panel or over its own panel listens in the capture phase, as Radix does, so it hears the key before the panel beneath. A key pressed inside a dialog (`<dialog>`, `role="dialog"` or `role="alertdialog"`) that does not hold the viewer is left to that dialog. A layer that does not take the key stays open while Escape leaves the full screen.

In its own full screen a browser keeps Escape for itself unless the page asks for it, so the viewer asks: with the Keyboard Lock API in Chromium, and with the `keyboardLock` option of `requestFullscreen` in the browsers that have it. The browser then tells the reader to press and hold Escape to leave, and one press still does when nothing is open above. In a browser that gives neither, the first Escape leaves the full screen whatever is open, and the host's layer, cleared from the element, is back in the host's page.

## The host's handle

A host acts on the graph from outside the toolbar through `GraphViewer`'s `ref`, a `GraphViewerHandle`, rather than by pressing the toolbar's buttons. Its actions work whether or not their buttons show:

| Method      | What it does                                                                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fit()`     | Fits the whole graph in view, clear of the toolbar.                                                                                                      |
| `foldAll()` | Folds every group, showing the controller frames first in a style that draws them on request; nothing where the style offers no folds or all are folded. |
| `showAll()` | Opens every folded group; nothing where nothing is folded.                                                                                               |
| `zoomIn()`  | Zooms in, as the toolbar's button does.                                                                                                                  |
| `zoomOut()` | Zooms out, as the toolbar's button does.                                                                                                                 |

Its methods do nothing while there is no drawing to act on: with no graph, or while the error state is drawn in its place. `fit`, `zoomIn` and `zoomOut` also do nothing on the still drawing (`interactive={false}`), whose view is sized to its content.

```tsx
const viewer = React.useRef<GraphViewerHandle>(null);
// Fitted again whenever the host's layout resizes the canvas.
onCanvasResized(() => viewer.current?.fit());
return <GraphViewer graph={graph} ref={viewer} />;
```

## The stories

`Misc/Toolbar` (`src/graph/react/viewer/__stories__/GraphToolbar.stories.tsx`) shows each state and checks it: Automatic in a wide canvas and in a narrow one, the direction menu by pointer and by keyboard, a host's own direction, one outside the menu's three included, one menu open at a time, each menu on a phone, both at every toolbar position, beside an open detail panel and in a host's scrolling pane, a host's direction changed while a graph is on screen, the stage bands' toggle and its absence in the detailed style and on a graph without bands, a button that comes with the first bands a group's opening brings, a host's chosen buttons in French and a toolbar with none, Download as image handed to `saveFiles`, the full-screen overlay with Escape and the close button, and fold all, show all and fit called through the handle. `Misc/Host panel` (`HostPanel.stories.tsx`) shows a host's own panel of the picked step: with the viewer's off, followed into the overlay and into the browser's full screen, at the foot of the screen on a phone, and cleared when the host takes the viewer away. `ByHand` opens with nothing played, to try the browser's real full screen, which a script's click may not open.
