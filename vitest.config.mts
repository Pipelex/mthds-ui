import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
const dirname =
  typeof __dirname !== "undefined" ? __dirname : path.dirname(fileURLToPath(import.meta.url));

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  resolve: {
    alias: {
      "@graph": path.resolve(dirname, "src/graph"),
      "@static-graph": path.resolve(dirname, "src/static-graph"),
      "@form": path.resolve(dirname, "src/form"),
      "@timeline": path.resolve(dirname, "src/timeline"),
    },
  },
  test: {
    coverage: {
      provider: "v8",
      include: [
        "src/graph/types.ts",
        "src/graph/graphAnalysis.ts",
        "src/graph/graphBuilders.ts",
        "src/graph/graphLayout.ts",
        "src/graph/graphControllers.ts",
        "src/graph/graphConfig.ts",
        "src/graph/graphFolds.ts",
        "src/graph/pipeCardPayload.ts",
        "src/graph/react/rfTypes.ts",
        "src/graph/react/viewer/stillViewport.ts",
        "src/graph/edgeRoutes.ts",
        "src/graph/styles/graphStyles.ts",
        "src/graph/styles/humanize.ts",
        "src/graph/styles/textMetrics.ts",
        "src/graph/styles/simpleStyle.ts",
        "src/graph/styles/flowLength.ts",
        "src/graph/styles/stylePipelines.ts",
        "src/graph/styles/styleMetrics.ts",
        "src/form/runGate.ts",
        "src/static-graph/types.ts",
        "src/static-graph/conceptRefs.ts",
        "src/static-graph/normalizePipe.ts",
        "src/static-graph/bindingWalk.ts",
        "src/static-graph/parseMthdsBundle.ts",
        "src/static-graph/mergeBundles.ts",
        "src/static-graph/sourceOrder.ts",
        "src/timeline/progressSnapshot.ts",
        "src/timeline/invocationPath.ts",
        "src/timeline/snapshotFreshness.ts",
        "src/timeline/timelineRows.ts",
        "src/timeline/timelineTime.ts",
        "src/timeline/invocationTree.ts",
        "src/timeline/styles/timelineStyles.ts",
        "src/timeline/styles/registryJoin.ts",
        "src/timeline/styles/simpleProgress.ts",
      ],
      thresholds: {
        statements: 90,
        branches: 85,
        functions: 90,
        lines: 90,
      },
      reporter: ["text", "lcov", "html"],
      reportsDirectory: "./coverage",
    },
    projects: [
      {
        extends: true,
        test: {
          include: ["src/**/*.test.ts", "src/**/*.test.tsx", "src/**/*.test.mts"],
          exclude: ["node_modules/**"],
          environment: "node",
        },
      },
      {
        extends: true,
        plugins: [
          // The plugin will run tests for the stories defined in your Storybook config
          // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
          storybookTest({
            configDir: path.join(dirname, ".storybook"),
          }),
        ],
        test: {
          name: "storybook",
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [
              {
                browser: "chromium",
              },
            ],
          },
        },
      },
    ],
  },
});
