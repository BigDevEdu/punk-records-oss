import type { Cluster, GraphEdge, GraphNode } from "../api";

export type Group = { id: string; label: string; ids: string[] };
export type Sector = { id: string; label: string; project: string; groups: Group[] };
export type Tick = { angle: number; length: number; hub: boolean; hit: number };
export type TreeNode = {
  id: string; kind: "root" | "project" | "group" | "memory"; project: string; label: string;
  degree: number; fx: number; fy: number; fz: number;
};
export type TreeLink = { source: string; target: string; kind: "branch" | "similar" | "cross" };

const GAP = 0.04; // radianos entre setores
const TAU = 2 * Math.PI;
export const TICK = 205; // raio onde começam os riscos do atlas
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// projeto → grupos de assunto (o grupo que atravessa projetos aparece em cada um); tudo em ordem estável
function byProject(nodes: GraphNode[], clusters: Cluster[]): Sector[] {
  const projects = [...new Set(nodes.map((n) => n.project))].sort(byText);
  return projects.map((project) => {
    const mine = new Set(nodes.filter((n) => n.project === project).map((n) => n.id));
    const groups: Group[] = [];
    const used = new Set<string>();
    for (const c of clusters) {
      const ids = c.node_ids.filter((i) => mine.has(i)).sort(byText);
      if (!ids.length) continue;
      ids.forEach((i) => used.add(i));
      // id pelo conteúdo: a posição do cluster (c0, c1…) muda a cada recarga
      groups.push({ id: `${project}/${ids[0]}`, label: c.label, ids });
    }
    const rest = [...mine].filter((i) => !used.has(i)).sort(byText);
    if (rest.length) groups.push({ id: `${project}/_`, label: "sem grupo", ids: rest });
    return { id: project, label: project, project, groups };
  });
}

export function sectorsOf(nodes: GraphNode[], clusters: Cluster[]): Sector[] {
  const all = byProject(nodes, clusters);
  if (all.length !== 1) return all;
  return all[0].groups.map((g) => ({ id: g.id, label: g.label, project: all[0].project, groups: [g] }));
}

/** 0 = topo, sentido horário */
export const polar = (angle: number, r: number): [number, number] => [r * Math.sin(angle), -r * Math.cos(angle)];

export function atlasLayout(nodes: GraphNode[], edges: GraphEdge[], clusters: Cluster[], focus: string | null) {
  const base = sectorsOf(nodes, clusters);
  const count = (s: Sector) => s.groups.reduce((n, g) => n + g.ids.length, 0);
  const focused = base.length > 1 ? base.find((s) => s.id === focus) : undefined;
  const others = nodes.length - (focused ? count(focused) : 0);
  const gap = Math.min(GAP, TAU / base.length / 2);
  const free = TAU - gap * base.length;
  const span = (s: Sector) =>
    !focused ? free * (count(s) / nodes.length) : s === focused ? free / 2 : (free / 2) * (count(s) / others);

  const degree = new Map(nodes.map((n) => [n.id, n.degree]));
  const sorted = nodes.map((n) => n.degree).sort((a, b) => a - b);
  const max = sorted.at(-1) || 1;
  const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0;

  const ticks = new Map<string, Tick>();
  let at = 0;
  const sectors = base.map((s) => {
    const start = at + gap / 2, width = span(s), step = width / count(s);
    s.groups.flatMap((g) => g.ids).forEach((id, i) => {
      const d = degree.get(id)!;
      ticks.set(id, { angle: start + step * (i + 0.5), length: 8 + (32 * d) / max, hub: d > 0 && d >= p90, hit: Math.min(9, step * TICK) });
    });
    at += width + gap;
    return { ...s, start, end: start + width };
  });
  return { sectors, ticks };
}

/** o que fica aceso (null = tudo): a memória sob o mouse, senão a busca, senão a selecionada */
export function litIds(hover: string | null, highlight: Set<string> | null, selected: string | null, edges: GraphEdge[]) {
  const id = hover ?? (highlight ? null : selected);
  if (!id) return highlight;
  const s = new Set([id]);
  for (const e of edges) {
    if (e.source === id) s.add(e.target);
    if (e.target === id) s.add(e.source);
  }
  return s;
}

// ângulo áureo: espalha n pontos num disco sem sortear nada
const spread = (i: number, r: number): [number, number] => [r * Math.cos(i * 2.39996), r * Math.sin(i * 2.39996)];

export function treeLayout(nodes: GraphNode[], edges: GraphEdge[], clusters: Cluster[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: TreeNode[] = [{ id: "~raiz", kind: "root", project: "", label: "memórias", degree: 0, fx: 0, fy: -160, fz: 0 }];
  const links: TreeLink[] = [];
  const projects = byProject(nodes, clusters);
  projects.forEach((p, i) => {
    const a = ((i + 0.25) / projects.length) * TAU; // o quarto de passo evita um projeto atrás do outro
    const px = 110 * Math.cos(a), pz = 110 * Math.sin(a);
    const pid = `~p/${p.project}`;
    out.push({ id: pid, kind: "project", project: p.project, label: p.project, degree: 0, fx: px, fy: -30, fz: pz });
    links.push({ source: "~raiz", target: pid, kind: "branch" });
    p.groups.forEach((g, j) => {
      const [dx, dz] = spread(j, 40 * Math.sqrt(j + 0.5));
      const gx = px * 1.5 + dx, gz = pz * 1.5 + dz, gid = `~g/${g.id}`;
      out.push({ id: gid, kind: "group", project: p.project, label: g.label, degree: 0, fx: gx, fy: 70, fz: gz });
      links.push({ source: pid, target: gid, kind: "branch" });
      g.ids.forEach((id, k) => {
        const n = byId.get(id)!;
        const [mx, mz] = spread(k, 7 * Math.sqrt(k + 0.5));
        out.push({
          id, kind: "memory", project: n.project, label: n.text, degree: n.degree,
          fx: gx + mx, fy: 130 + (k % 5) * 8, fz: gz + mz,
        });
        links.push({ source: gid, target: id, kind: "branch" });
      });
    });
  });
  for (const e of edges) {
    const a = byId.get(e.source), b = byId.get(e.target);
    if (a && b) links.push({ source: e.source, target: e.target, kind: a.project === b.project ? "similar" : "cross" });
  }
  return { nodes: out, links };
}
