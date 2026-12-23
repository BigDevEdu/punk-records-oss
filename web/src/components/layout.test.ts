import { describe, expect, it } from "vitest";
import { atlasLayout, sectorsOf, treeLayout } from "./layout";

const node = (id: string, project: string, degree = 0) =>
  ({ id, project, degree, text: id, agent_id: "a", memory_type: "general", created_at: 0, updated_at: 0 });
const nodes = [node("a1", "a", 3), node("a2", "a"), node("b1", "b", 1), node("b2", "b")];
const clusters = [{ id: "c0", label: "mistura", node_ids: ["a1", "b1", "fantasma"] }];
const span = (s: { start: number; end: number }) => s.end - s.start;

describe("sectorsOf", () => {
  it("um setor por projeto; grupo que atravessa projetos é dividido; soltas em 'sem grupo'", () => {
    const s = sectorsOf(nodes, clusters);
    expect(s.map((x) => x.project)).toEqual(["a", "b"]);
    expect(s[0].groups.map((g) => [g.label, g.ids])).toEqual([["mistura", ["a1"]], ["sem grupo", ["a2"]]]);
  });
  it("com um projeto só, um setor por grupo", () => {
    const s = sectorsOf(nodes.slice(0, 2), clusters);
    expect(s.map((x) => x.label)).toEqual(["mistura", "sem grupo"]);
  });
});

describe("atlasLayout", () => {
  it("uma memória sem ligações não gera NaN", () => {
    const t = atlasLayout([node("x", "a")], [], [], null).ticks.get("x")!;
    expect(Number.isFinite(t.angle) && Number.isFinite(t.length)).toBe(true);
    expect(t.hub).toBe(false);
  });
  it("setor focado ocupa metade do anel; foco que sumiu é ignorado", () => {
    const three = [...nodes, node("c1", "c")];
    const s = atlasLayout(three, [], [], "b").sectors;
    expect(span(s[1])).toBeGreaterThan(span(s[0]) + span(s[2]));
    expect(atlasLayout(three, [], [], "zz").sectors).toEqual(atlasLayout(three, [], [], null).sectors);
  });
  it("comprimento cresce com o degree e a ordem não depende da ordem de chegada", () => {
    const l = atlasLayout(nodes, [], clusters, null);
    expect(l.ticks.get("a1")!.length).toBeGreaterThan(l.ticks.get("a2")!.length);
    expect(atlasLayout([...nodes].reverse(), [], clusters, null)).toEqual(l);
  });
});

describe("treeLayout", () => {
  it("raiz → projeto → grupo → memória, posições finitas, ligações válidas", () => {
    const edges = [{ source: "a1", target: "b1", sim: 0.8 }, { source: "a1", target: "fantasma", sim: 0.9 }];
    const t = treeLayout(nodes, edges, clusters);
    const ids = new Set(t.nodes.map((n) => n.id));
    expect(t.nodes.filter((n) => n.kind === "memory")).toHaveLength(4);
    expect(t.nodes.filter((n) => n.kind === "project")).toHaveLength(2);
    expect(t.nodes.every((n) => [n.fx, n.fy, n.fz].every(Number.isFinite))).toBe(true);
    expect(t.links.every((l) => ids.has(l.source) && ids.has(l.target))).toBe(true);
    expect(t.links.filter((l) => l.kind === "cross")).toHaveLength(1);
  });
});
