import { PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { VStack } from "@astryxdesign/core/VStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Maximize, Minus, Plus } from "lucide-react";
import { Cluster, GraphEdge, GraphNode } from "../api";
import { TICK, atlasLayout, litIds, polar } from "./layout";

export type ViewProps = {
  nodes: GraphNode[]; edges: GraphEdge[]; clusters: Cluster[];
  color: (project: string) => string;
  highlight: Set<string> | null; selected: string | null; onSelect: (id: string) => void;
};

const R = 200;       // raio das curvas
const ARC = 258;
const HALF = 345;    // metade do viewBox sem zoom
const CARDS = 6;     // balões: só os maiores grupos, para não encavalar
const HOME = { x: 0, y: 0, k: 1 };

const arc = (a: number, b: number, r: number) =>
  `M ${polar(a, r)} A ${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${polar(b, r)}`;
const anchor = (angle: number) => (Math.abs(Math.sin(angle)) < 0.2 ? "middle" : Math.sin(angle) > 0 ? "start" : "end");
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export default function Atlas({ nodes, edges, clusters, color, highlight, selected, onSelect }: ViewProps) {
  const [focus, setFocus] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState(HOME);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);

  const { sectors, ticks } = useMemo(() => atlasLayout(nodes, edges, clusters, focus), [nodes, edges, clusters, focus]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const focused = sectors.length > 1 && sectors.some((s) => s.id === focus);

  // Esc desfaz o foco antes de o Cérebro limpar busca e seleção (captura + preventDefault)
  useEffect(() => {
    if (!focused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open], :popover-open")) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      setFocus(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [focused]);

  // memória que sumiu (recarga) não pode apagar o atlas inteiro
  const known = (id: string | null) => (id && byId.has(id) ? id : null);
  const active = known(hover) ?? (highlight ? null : known(selected));
  const near = useMemo(() => litIds(known(hover), highlight, known(selected), edges), [hover, highlight, selected, edges, byId]);
  const lit = (id: string) => !near || near.has(id);

  const cards = useMemo(
    () => sectors
      .flatMap((s) => {
        let at = 0;
        const total = s.groups.reduce((n, g) => n + g.ids.length, 0);
        return s.groups.map((g) => {
          const angle = s.start + ((at + g.ids.length / 2) / total) * (s.end - s.start);
          at += g.ids.length;
          return { ...g, angle, project: s.project };
        });
      })
      .filter((g) => g.label && g.label !== "sem grupo" && sectors.every((s) => s.label !== g.label))
      .sort((a, b) => b.ids.length - a.ids.length)
      .slice(0, CARDS),
    [sectors],
  );

  const zoom = (f: number) => setView((v) => ({ ...v, k: Math.min(4, Math.max(0.5, v.k * f)) }));
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = svg.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault(); // senão a pinça do trackpad amplia a página junto
      if (e.deltaY) zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  // um ponteiro por vez; soltar fora do svg também encerra (moved fica para o click que vem depois)
  useEffect(() => {
    const up = (e: globalThis.PointerEvent) => { if (drag.current?.id === e.pointerId) drag.current.id = -1; };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, []);
  const down = (e: PointerEvent) => {
    if (e.isPrimary) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  };
  function move(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || e.buttons !== 1) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    const box = e.currentTarget.getBoundingClientRect();
    const unit = (2 * HALF) / view.k / Math.min(box.width, box.height);
    drag.current = { ...d, x: e.clientX, y: e.clientY, moved: true };
    setView((v) => ({ ...v, x: v.x - dx * unit, y: v.y - dy * unit }));
  }
  const click = (fn: () => void) => () => { if (!drag.current?.moved) fn(); };
  const half = HALF / view.k;

  return (
    <div className="graph">
      <svg
        ref={svg} className="atlas" role="img" aria-label={`Atlas com ${nodes.length} memórias`}
        viewBox={`${view.x - half} ${view.y - half} ${2 * half} ${2 * half}`}
        onPointerDown={down} onPointerMove={move}
      >
        <circle r={R} className="atlas-ring" />
        <circle r={ARC + 24} className="atlas-ring dashed" />

        {edges.map((e) => {
          const a = ticks.get(e.source), b = ticks.get(e.target);
          if (!a || !b) return null;
          const p = polar(a.angle, R), q = polar(b.angle, R);
          const on = active ? e.source === active || e.target === active : lit(e.source) && lit(e.target);
          return (
            <path key={`${e.source}-${e.target}`} className="atlas-chord"
              d={`M ${p} Q ${(p[0] + q[0]) * 0.08} ${(p[1] + q[1]) * 0.08} ${q}`}
              stroke={color(byId.get(e.source)!.project)}
              strokeOpacity={on ? (active ? 0.9 : 0.35) : 0.05} strokeWidth={active && on ? 1.6 : 0.8} />
          );
        })}

        {sectors.map((s) => {
          const mid = (s.start + s.end) / 2;
          const [x, y] = polar(mid, ARC + 14);
          const many = sectors.length > 1;
          return (
            <g key={s.id} className={many ? "atlas-sector" : undefined}
              onClick={click(() => many && setFocus((f) => (f === s.id ? null : s.id)))}>
              <path d={arc(s.start, s.end, ARC)} className="atlas-arc" stroke={color(s.project)}
                strokeWidth={s.id === focus && many ? 7 : 4} />
              <path d={arc(s.start, s.end, ARC)} className="atlas-hit" />
              <text x={x} y={y} textAnchor={anchor(mid)} dominantBaseline="middle" className="atlas-label">
                {cut(s.label, 28)}
              </text>
              {many && <title>{s.id === focus ? "Recolher" : "Expandir"} {s.label}</title>}
            </g>
          );
        })}

        {nodes.map((n) => {
          const t = ticks.get(n.id)!;
          const a = polar(t.angle, TICK), b = polar(t.angle, TICK + t.length);
          return (
            <g key={n.id} className="atlas-tick" opacity={lit(n.id) ? 1 : 0.15}
              onPointerEnter={() => setHover(n.id)} onPointerLeave={() => setHover(null)}
              onClick={click(() => onSelect(n.id))}>
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="atlas-hit" style={{ strokeWidth: t.hit }} />
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color(n.project)}
                strokeWidth={n.id === selected ? 5 : t.hub ? 3.5 : 2} strokeLinecap="round" />
              {t.hub && <circle cx={b[0]} cy={b[1]} r={3} fill={color(n.project)} />}
              {n.id === selected && <circle cx={b[0]} cy={b[1]} r={6} className="atlas-selected" />}
              <title>{n.text.slice(0, 120)}</title>
            </g>
          );
        })}

        {cards.map((g) => {
          const from = polar(g.angle, ARC + 4), to = polar(g.angle, ARC + 50);
          return (
            <g key={g.id} className="atlas-card">
              <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={color(g.project)} />
              <circle cx={from[0]} cy={from[1]} r={3} fill={color(g.project)} />
              <text x={to[0]} y={to[1]} textAnchor={anchor(g.angle)} dominantBaseline="middle">
                {cut(g.label, 32)} · {g.ids.length}
              </text>
            </g>
          );
        })}
      </svg>
      <VStack gap={1} className="graph-zoom">
        <IconButton label="Aproximar" tooltip="Aproximar" size="sm" icon={<Icon icon={Plus} size="sm" />} onClick={() => zoom(1.4)} />
        <IconButton label="Afastar" tooltip="Afastar" size="sm" icon={<Icon icon={Minus} size="sm" />} onClick={() => zoom(1 / 1.4)} />
        <IconButton label="Centralizar" tooltip="Centralizar" size="sm" icon={<Icon icon={Maximize} size="sm" />}
          onClick={() => { setView(HOME); setFocus(null); }} />
      </VStack>
    </div>
  );
}
