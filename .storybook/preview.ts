import type { Preview } from "@storybook/react-vite";
import { sb } from "storybook/test";

// The graph's data panel, SPIED rather than replaced: every story draws the
// real panel, and a play function can read the props `GraphViewer` handed it.
// A hand-off that changes nothing a fixture draws is observable only there
// (`HostKeepsCopiesOfPictures` in `GraphWithResultPanel.stories.tsx`). The path
// carries its extension because Storybook resolves it the way Node does, and is
// a string rather than an `import()` because the screenshot tests typecheck
// this file, where TypeScript refuses a `.tsx` specifier.
sb.mock("../src/graph/react/detail/StuffResultPanel.tsx", { spy: true });

// The graph's stylesheets, in the order the `./graph/react` entry imports them:
// only that entry imports them, never the components, so a story gets them here.
import "../src/graph/react/graph-core.css";
import "../src/graph/react/detail/DetailPanel.css";
import "../src/graph/react/viewer/GraphToolbar.css";
import "../src/graph/react/viewer/StyleMenu.css";
import "../src/graph/react/styles/simple/SimpleStyle.css";
import "../src/graph/react/styles/experimental/ExperimentalStyle.css";
import "../src/graph/react/styles/simple/SimpleDetailPanel.css";
// The run timeline's stylesheet, which only the `./timeline/react` entry imports.
import "../src/timeline/react/RunTimeline.css";
import "../src/timeline/react/styles/simple/SimpleProgress.css";
// Storybook is a host WITHOUT Tailwind (this repo runs none of its own, design
// Decision D), so it styles the form kernel's controls the way such a host does.
//
// The kernel's shadcn TOKENS — stock neutral values for `--background`,
// `--border`, `--primary`, … The package ships no `theme.css`, since those
// tokens belong to the host; Storybook is the host here, so it supplies them.
//
// The kernel's UTILITIES come through `src/styles/form-kernel.css`, the file a
// host without Tailwind imports as `@pipelex/mthds-ui/form-kernel.css`: the
// kernel's sheet under a cascade layer. No React entry imports it; the host
// does, and this is the host doing it. Never import
// `@pipelex/mthds-form/styles.css` directly here: that is the raw, unlayered
// sheet, which is not the lane a consumer takes.
import "@pipelex/mthds-form/theme.css";
import "../src/styles/form-kernel.css";

const preview: Preview = {
  parameters: {
    backgrounds: {
      default: "dark",
      values: [
        { name: "dark", value: "#0a0a0a" },
        { name: "light", value: "#ffffff" },
      ],
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      test: "todo",
    },
  },
};

export default preview;
