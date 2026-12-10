/**
 * Tests for the statusMap mechanism (Layer 2 execution state).
 *
 * The core logic is `applyStatusOverrides()` in GraphViewer.tsx, which maps
 * pipe_code → PipeStatus onto rendered AppNode[]. These tests exercise that
 * logic directly on pipeline output — the same data the component operates on.
 */
import { describe, it, expect } from "vitest";
import { applyStatusOverrides } from "@graph/react";
import { nodeRunStatus, shownRunStatus } from "@graph/react/viewer/GraphViewer";
import {
  makeBindingSpec,
  makeFailedRunSpec,
  makeMinimalSpec,
  makeNestedSpec,
  runFullPipeline,
} from "./testUtils";

// ─── Tests ──────────────────────────────────────────────────────────────────

describe("statusMap apply", () => {
  it("updates pipe node status via pipeCode lookup", async () => {
    const spec = makeMinimalSpec(3); // step_0, step_1, step_2
    const result = await runFullPipeline(spec);
    const nodes = result.appNodes;

    const pipeNodes = nodes.filter((n) => n.data.isPipe);
    expect(pipeNodes.length).toBe(3);

    const updated = applyStatusOverrides(nodes, { step_1: "running" });

    const step1 = updated.find((n) => n.data.pipeCode === "step_1");
    expect(step1?.data.pipeCardData?.status).toBe("running");
    expect(step1?.data.nodeData?.status).toBe("running");

    // Other nodes unchanged
    const step0 = updated.find((n) => n.data.pipeCode === "step_0");
    expect(step0?.data.pipeCardData?.status).toBe("scheduled");
  });

  it("updates multiple pipe statuses at once", async () => {
    const spec = makeMinimalSpec(3);
    const result = await runFullPipeline(spec);

    const updated = applyStatusOverrides(result.appNodes, {
      step_0: "succeeded",
      step_1: "running",
      step_2: "scheduled",
    });

    expect(updated.find((n) => n.data.pipeCode === "step_0")?.data.pipeCardData?.status).toBe(
      "succeeded",
    );
    expect(updated.find((n) => n.data.pipeCode === "step_1")?.data.pipeCardData?.status).toBe(
      "running",
    );
    expect(updated.find((n) => n.data.pipeCode === "step_2")?.data.pipeCardData?.status).toBe(
      "scheduled",
    );
  });

  it("ignores unknown pipe_codes", async () => {
    const spec = makeMinimalSpec(2);
    const result = await runFullPipeline(spec);
    const nodes = result.appNodes;

    const updated = applyStatusOverrides(nodes, { nonexistent_pipe: "running" });

    // All nodes should be the same reference (no update applied)
    for (let i = 0; i < nodes.length; i++) {
      expect(updated[i]).toBe(nodes[i]);
    }
  });

  it("skips unchanged statuses (same reference returned)", async () => {
    const spec = makeMinimalSpec(2);
    const result = await runFullPipeline(spec);
    const nodes = result.appNodes;

    // Apply "scheduled" which is already the default
    const updated = applyStatusOverrides(nodes, { step_0: "scheduled" });

    const step0Original = nodes.find((n) => n.data.pipeCode === "step_0");
    const step0Updated = updated.find((n) => n.data.pipeCode === "step_0");
    expect(step0Updated).toBe(step0Original); // Same reference — no unnecessary copy
  });

  it("leaves non-pipe nodes untouched", async () => {
    const spec = makeMinimalSpec(2);
    const result = await runFullPipeline(spec);
    const nodes = result.appNodes;

    const stuffNodes = nodes.filter((n) => n.data.isStuff);
    expect(stuffNodes.length).toBeGreaterThan(0);

    const updated = applyStatusOverrides(nodes, { step_0: "succeeded" });

    for (const stuffNode of stuffNodes) {
      const updatedVersion = updated.find((n) => n.id === stuffNode.id);
      expect(updatedVersion).toBe(stuffNode); // Same reference
    }
  });

  it("does not apply runtime status overlays to static graph nodes", async () => {
    const spec = makeMinimalSpec(2);
    spec.meta = { format: "mthds", mode: "static" };
    const result = await runFullPipeline(spec);
    const nodes = result.appNodes;

    const step0 = nodes.find((n) => n.data.pipeCode === "step_0");
    expect(step0?.data.pipeCardData?.graphMode).toBe("static");

    const updated = applyStatusOverrides(nodes, { step_0: "running" });

    const updatedStep0 = updated.find((n) => n.data.pipeCode === "step_0");
    expect(updatedStep0).toBe(step0);
    expect(updatedStep0?.data.pipeCardData?.status).toBe("scheduled");
    expect(updatedStep0?.data.nodeData?.status).toBe("scheduled");
  });
});

describe("statusMap on a dry run's graph", () => {
  it("marks the status an entry gives as a run's, so the card shows it", async () => {
    const spec = makeMinimalSpec(2);
    spec.meta = { format: "mthds", mode: "dry" };
    const result = await runFullPipeline(spec);

    const updated = applyStatusOverrides(result.appNodes, { step_0: "running" });

    const step0 = updated.find((n) => n.data.pipeCode === "step_0")?.data.pipeCardData;
    expect(step0?.status).toBe("running");
    expect(step0?.statusOverlaid).toBe(true);
    const step1 = updated.find((n) => n.data.pipeCode === "step_1")?.data.pipeCardData;
    expect(step1?.statusOverlaid).toBeUndefined();
  });

  it("marks an entry that repeats the mock's status, whose own status is hidden", async () => {
    const spec = makeMinimalSpec(2);
    spec.meta = { format: "mthds", mode: "dry" };
    const result = await runFullPipeline(spec);
    const step0 = result.appNodes.find((n) => n.data.pipeCode === "step_0");
    const mockStatus = step0?.data.pipeCardData?.status;
    if (!step0 || !mockStatus) throw new Error("no step_0 card");

    const updated = applyStatusOverrides(result.appNodes, { step_0: mockStatus });
    const after = updated.find((n) => n.data.pipeCode === "step_0");
    expect(after).not.toBe(step0);
    expect(after?.data.pipeCardData?.statusOverlaid).toBe(true);

    // Once marked, the same entry changes nothing.
    const again = applyStatusOverrides(updated, { step_0: mockStatus });
    expect(again.find((n) => n.data.pipeCode === "step_0")).toBe(after);
  });
});

describe("statusMap on an expanded controller group", () => {
  it("keeps the host's status on the group, which carries no status payload", async () => {
    const spec = makeNestedSpec(2);
    spec.meta = { format: "mthds", mode: "dry" };
    const result = await runFullPipeline(spec);
    const group = result.appNodes.find((n) => n.data.isController && !n.data.pipeCardData);
    const code = group?.data.pipeCode;
    if (!group || !code) throw new Error("no expanded controller group");

    const updated = applyStatusOverrides(result.appNodes, { [code]: "running" });
    const after = updated.find((n) => n.id === group.id);
    expect(after?.data.overlaidStatus).toBe("running");
    expect(nodeRunStatus(after!.data)).toBe("running");
    expect(shownRunStatus(after!.data)).toBe("running");

    // Once kept, the same entry changes nothing.
    const again = applyStatusOverrides(updated, { [code]: "running" });
    expect(again.find((n) => n.id === group.id)).toBe(after);
  });
});

describe("shownRunStatus, the status a click reports to a host", () => {
  it("reports no status for a dry run's card, whose status is a mock's", async () => {
    const spec = makeMinimalSpec(2);
    spec.meta = { format: "mthds", mode: "dry" };
    const result = await runFullPipeline(spec);
    const step0 = result.appNodes.find((n) => n.data.pipeCode === "step_0");
    expect(shownRunStatus(step0!.data)).toBeUndefined();

    const updated = applyStatusOverrides(result.appNodes, { step_0: "failed" });
    const after = updated.find((n) => n.data.pipeCode === "step_0");
    expect(shownRunStatus(after!.data)).toBe("failed");
  });

  it("reports a live or legacy card's own status", async () => {
    const result = await runFullPipeline(makeMinimalSpec(2));
    const step0 = result.appNodes.find((n) => n.data.pipeCode === "step_0");
    expect(shownRunStatus(step0!.data)).toBe("scheduled");
  });
});

describe("statusMap with undefined/empty", () => {
  it("returns nodes unchanged when statusMap is undefined", async () => {
    const spec = makeMinimalSpec(2);
    const result = await runFullPipeline(spec);
    const nodes = result.appNodes;

    const updated = applyStatusOverrides(nodes, undefined);
    expect(updated).toBe(nodes); // Same reference — early return
  });

  it("returns nodes unchanged when statusMap is empty", async () => {
    const spec = makeMinimalSpec(2);
    const result = await runFullPipeline(spec);
    const nodes = result.appNodes;

    const updated = applyStatusOverrides(nodes, {});
    expect(updated).toBe(nodes); // Same reference — early return
  });
});

describe("statusMap reset via rebuild", () => {
  it("rebuilding without statusMap restores original statuses", async () => {
    const spec = makeMinimalSpec(3);
    const result = await runFullPipeline(spec);
    const originalNodes = result.appNodes;

    // Apply status changes
    const modified = applyStatusOverrides(originalNodes, {
      step_0: "succeeded",
      step_1: "running",
    });

    const step0Modified = modified.find((n) => n.data.pipeCode === "step_0");
    expect(step0Modified?.data.pipeCardData?.status).toBe("succeeded");

    // "Reset" by rebuilding from original pipeline (same as what GraphViewer does
    // when statusMap becomes undefined — it rebuilds from layoutCacheRef)
    const reset = applyStatusOverrides(originalNodes, undefined);

    const step0Reset = reset.find((n) => n.data.pipeCode === "step_0");
    expect(step0Reset?.data.pipeCardData?.status).toBe("scheduled"); // Original status

    const step1Reset = reset.find((n) => n.data.pipeCode === "step_1");
    expect(step1Reset?.data.pipeCardData?.status).toBe("scheduled"); // Original status
  });
});

describe("statusMap and binding cards", () => {
  it("never sets a binding card's status from a pipe code its path spells", async () => {
    // The binding's pipeCode is its `from` path, `catalog.pages`; a status keyed
    // by that string is about a pipe, if anything, never about the binding.
    const result = await runFullPipeline(makeBindingSpec());
    const updated = applyStatusOverrides(result.appNodes, {
      "catalog.pages": "failed",
      write_index_line: "running",
    });
    expect(updated.find((n) => n.id === "bind")?.data.pipeCardData?.status).toBe("succeeded");
    expect(updated.find((n) => n.id === "compose")?.data.pipeCardData?.status).toBe("running");
  });
});

describe("statusMap and the failing pipe", () => {
  it("takes the failing-pipe ring off a card a status says no longer failed", async () => {
    const result = await runFullPipeline(makeFailedRunSpec());
    const before = result.appNodes.find((n) => n.id === "score");
    expect(before?.data.pipeCardData?.failingPipe).toBe(true);

    const updated = applyStatusOverrides(result.appNodes, { score_match: "running" });
    const after = updated.find((n) => n.id === "score");
    expect(after?.data.pipeCardData?.status).toBe("running");
    expect("failingPipe" in (after?.data.pipeCardData ?? {})).toBe(false);
  });

  it("keeps the ring where the status still says failed", async () => {
    const result = await runFullPipeline(makeFailedRunSpec());
    const updated = applyStatusOverrides(result.appNodes, { score_match: "failed" });
    expect(updated.find((n) => n.id === "score")?.data.pipeCardData?.failingPipe).toBe(true);
  });
});
