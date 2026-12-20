import { describe, it, expect } from "vitest";
import { getLayoutedElements } from "../graphLayout";
import type { GraphNode, GraphEdge, PipeCardPayload } from "../types";

function makeNode(id: string, overrides?: Partial<GraphNode>): GraphNode {
  return {
    id,
    type: "default",
    data: { isPipe: true, isStuff: false, labelText: id },
    position: { x: 0, y: 0 },
    ...overrides,
  };
}

function makeEdge(id: string, source: string, target: string): GraphEdge {
  return { id, source, target, type: "bezier" };
}

describe("getLayoutedElements", () => {
  it("uses TB direction by default", async () => {
    const nodes = [makeNode("a"), makeNode("b")];
    const edges = [makeEdge("e1", "a", "b")];
    const result = await getLayoutedElements(nodes, edges, "TB");

    // In TB layout, first node should be above second
    const nodeA = result.nodes.find((n) => n.id === "a")!;
    const nodeB = result.nodes.find((n) => n.id === "b")!;
    expect(nodeA.position.y).toBeLessThan(nodeB.position.y);
  });

  it("handles LR direction", async () => {
    const nodes = [makeNode("a"), makeNode("b")];
    const edges = [makeEdge("e1", "a", "b")];
    const result = await getLayoutedElements(nodes, edges, "LR");

    const nodeA = result.nodes.find((n) => n.id === "a")!;
    const nodeB = result.nodes.find((n) => n.id === "b")!;
    expect(nodeA.position.x).toBeLessThan(nodeB.position.x);
  });

  it("handles empty graph", async () => {
    const result = await getLayoutedElements([], [], "TB");
    expect(result.nodes).toHaveLength(0);
    expect(result.edges).toHaveLength(0);
  });

  it("handles edges-only graph by passing through edges", async () => {
    const edges = [makeEdge("e1", "a", "b")];
    const result = await getLayoutedElements([], edges, "TB");
    expect(result.edges).toHaveLength(1);
  });

  it("uses custom nodesep and ranksep", async () => {
    const nodes = [makeNode("a"), makeNode("b")];
    const edges = [makeEdge("e1", "a", "b")];

    const tight = await getLayoutedElements(nodes, edges, "TB", { nodesep: 10, ranksep: 10 });
    const wide = await getLayoutedElements(nodes, edges, "TB", { nodesep: 200, ranksep: 200 });

    const tightA = tight.nodes.find((n) => n.id === "a")!;
    const tightB = tight.nodes.find((n) => n.id === "b")!;
    const wideA = wide.nodes.find((n) => n.id === "a")!;
    const wideB = wide.nodes.find((n) => n.id === "b")!;

    const tightGap = tightB.position.y - tightA.position.y;
    const wideGap = wideB.position.y - wideA.position.y;
    expect(wideGap).toBeGreaterThan(tightGap);
  });
});

// ─── getLayoutedElements — direction injection ──────────────────────────────

describe("getLayoutedElements — direction and position injection", () => {
  it.each(["LR", "TB"] as const)("injects %s direction into pipeCardData", async (direction) => {
    const nodes: GraphNode[] = [
      makeNode("a", {
        type: "pipeCard",
        data: {
          isPipe: true,
          isStuff: false,
          labelText: "a",
          pipeCardData: {
            pipeCode: "a",
            pipeType: "PipeFunc",
            description: "",
            status: "scheduled",
            inputs: [],
            outputs: [],
          },
        },
      }),
    ];
    const result = await getLayoutedElements(nodes, [], direction);
    expect(result.nodes[0].data.pipeCardData?.direction).toBe(direction);
  });

  it.each([
    ["LR", "right", "left"],
    ["TB", "bottom", "top"],
    ["RL", "left", "right"],
    ["BT", "top", "bottom"],
  ] as const)(
    "for %s, sets sourcePosition=%s and targetPosition=%s",
    async (direction, source, target) => {
      const nodes = [makeNode("a"), makeNode("b")];
      const edges = [makeEdge("e1", "a", "b")];
      const result = await getLayoutedElements(nodes, edges, direction);
      expect(result.nodes[0].sourcePosition).toBe(source);
      expect(result.nodes[0].targetPosition).toBe(target);
    },
  );

  it("BT layout places source node below target node", async () => {
    const nodes = [makeNode("a"), makeNode("b")];
    const edges = [makeEdge("e1", "a", "b")];
    const result = await getLayoutedElements(nodes, edges, "BT");
    const nodeA = result.nodes.find((n) => n.id === "a")!;
    const nodeB = result.nodes.find((n) => n.id === "b")!;
    expect(nodeA.position.y).toBeGreaterThan(nodeB.position.y);
  });

  it("RL layout places source node to the right of target node", async () => {
    const nodes = [makeNode("a"), makeNode("b")];
    const edges = [makeEdge("e1", "a", "b")];
    const result = await getLayoutedElements(nodes, edges, "RL");
    const nodeA = result.nodes.find((n) => n.id === "a")!;
    const nodeB = result.nodes.find((n) => n.id === "b")!;
    expect(nodeA.position.x).toBeGreaterThan(nodeB.position.x);
  });
});

// ─── getLayoutedElements — sizing ───────────────────────────────────────────

describe("getLayoutedElements — adaptive sizing", () => {
  it("stuff nodes get 60px height estimate", async () => {
    const nodes: GraphNode[] = [
      makeNode("s1", { data: { isPipe: false, isStuff: true, labelText: "data" } }),
    ];
    const result = await getLayoutedElements(nodes, [], "TB");
    expect(result.nodes[0].data._estimatedHeight).toBe(60);
  });

  it("pipe cards with IO get adaptive height", async () => {
    const nodes: GraphNode[] = [
      makeNode("p1", {
        type: "pipeCard",
        data: {
          isPipe: true,
          isStuff: false,
          labelText: "proc",
          pipeCardData: {
            pipeCode: "proc",
            pipeType: "PipeFunc",
            description: "A description",
            status: "scheduled",
            inputs: [
              { name: "a", concept: "Text" },
              { name: "b", concept: "Text" },
            ],
            outputs: [{ name: "c", concept: "Text" }],
          },
        },
      }),
    ];
    const bare = structuredClone(nodes);
    Object.assign(bare[0].data.pipeCardData!, { inputs: [], outputs: [] });
    const heightOf = async (cards: GraphNode[]) =>
      (await getLayoutedElements(cards, [], "TB")).nodes[0].data._estimatedHeight as number;
    // A row of inputs and a row of outputs, 30 pixels or more each: one alone falls short.
    expect((await heightOf(nodes)) - (await heightOf(bare))).toBeGreaterThanOrEqual(60);
  });

  describe("left-to-right pipe card", () => {
    const cardHeight = async (overrides: Partial<PipeCardPayload>): Promise<number> => {
      const pipeCardData: PipeCardPayload = {
        pipeCode: "decide",
        pipeType: "PipeLLM",
        description: "Decide",
        status: "succeeded",
        inputs: [{ name: "invoice", concept: "Invoice" }],
        outputs: [{ name: "decision", concept: "Decision" }],
        ...overrides,
      };
      const node = makeNode("decide", {
        type: "pipeCard",
        data: { isPipe: true, isStuff: false, labelText: "decide", pipeCardData },
      });
      const result = await getLayoutedElements([node], [], "LR");
      return result.nodes[0].data._estimatedHeight as number;
    };

    it("has room for every line its description wraps to", async () => {
      const oneLine = await cardHeight({});
      // A browser puts "paid" on a second line of the 208px the card leaves its text.
      const twoLines = await cardHeight({ description: "Decide whether the invoice may be paid" });
      expect(twoLines - oneLine).toBeGreaterThanOrEqual(16);
      // Words wrap whole, so a text can need a line more than its length says.
      const threeLines = await cardHeight({
        description: "Internationalization, compartmentalization, industrialization",
      });
      expect(threeLines - twoLines).toBeGreaterThanOrEqual(16);
    });

    it("has room for a static graph's row of chips, and for a second one when they wrap", async () => {
      const none = await cardHeight({ graphMode: "static" });
      const outcome = await cardHeight({ graphMode: "static", tags: { outcome: "high" } });
      expect(outcome - none).toBeGreaterThanOrEqual(26);
      const wrapped = await cardHeight({
        graphMode: "static",
        tags: { outcome: "needs_a_second_look", batch_multiplicity: "variable" },
      });
      expect(wrapped - outcome).toBeGreaterThanOrEqual(22);
      // A run's card draws no chip, so it keeps its height.
      expect(await cardHeight({ graphMode: "live", tags: { outcome: "high" } })).toBe(none);
    });

    it("has room for the button that stands for the inputs it does not list", async () => {
      const inputs = Array.from({ length: 5 }, (_, i) => ({ name: `in_${i}`, concept: "Text" }));
      const listed = await cardHeight({ inputs: inputs.slice(0, 4) });
      expect((await cardHeight({ inputs })) - listed).toBeGreaterThanOrEqual(20);
    });

    it("has room for everything at once: chips, a long description, inputs and outputs", async () => {
      const pills = Array.from({ length: 5 }, (_, i) => ({ name: `io_${i}`, concept: "Text" }));
      const long = "Read the report and say what broke, for whom, since when, and how to repeat it";
      const bare = { graphMode: "static" as const, inputs: pills, outputs: pills };
      const without = await cardHeight(bare);
      const withBoth = await cardHeight({ ...bare, description: long, tags: { outcome: "crash" } });
      expect(withBoth - without).toBeGreaterThanOrEqual(26 + 2 * 16);
    });
  });

  it("draws an LR pipe card narrower than a TB one", async () => {
    const pipeNode = makeNode("p1", {
      type: "pipeCard",
      data: {
        isPipe: true,
        isStuff: false,
        labelText: "proc",
        pipeCardData: {
          pipeCode: "proc",
          pipeType: "PipeFunc",
          status: "scheduled",
          inputs: [],
          outputs: [],
        },
      },
    });
    const lrResult = await getLayoutedElements([{ ...pipeNode }], [], "LR");
    const tbResult = await getLayoutedElements([{ ...pipeNode }], [], "TB");

    expect(lrResult.nodes[0].data._estimatedWidth).toBe(240);
    expect(tbResult.nodes[0].data._estimatedWidth).toBe(400);
  });
});
