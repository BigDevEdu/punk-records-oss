import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph3D, { ForceGraphMethods } from "react-force-graph-3d";
import { VStack } from "@astryxdesign/core/VStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Maximize, Minus, Plus } from "lucide-react";
import { escapeHtml } from "../escape";
import { useTheme } from "../prefs";
import type { ViewProps } from "./Atlas";
import { TreeLink, TreeNode, treeLayout } from "./layout";

// Árvore raiz → projeto → grupo → memória, com posições fixas.
// Mesmo contrato do Atlas; carregado sob demanda (three.js é pesado) só quando a vista 3D é escolhida.
type N = TreeNode & { x?: number; y?: number; z?: number };

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// o WebGL não entende var(--x) nem light-dark(): resolve o token do tema numa sonda dentro do grafo
function token(host: HTMLElement, name: string) {
  const probe = document.createElement("i");
  probe.style.color = `var(${name})`;
  host.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}
const NO_INK = { bg: "transparent", link: "gray", ring: "gray" };
const SIZE = { root: 12, project: 8, group: 3, memory: 0 };
const FLY = 900;   // ms do voo da câmera
const NEAR = 180;  // distância da câmera ao nó escolhido: perto o bastante para ler os vizinhos

export default function Graph3D({ nodes, edges, clusters, color, highlight, selected, onSelect }: ViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const fg = useRef<ForceGraphMethods>(undefined);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // a biblioteca muta os objetos (x, y, z, source/target): o layout devolve objetos novos a cada vez
  // y cresce para cima: a raiz fica embaixo, como o tronco
  const data = useMemo(() => treeLayout(nodes, edges, clusters), [nodes, edges, clusters]);
  const byId = useMemo(() => new Map((data.nodes as N[]).map((n) => [n.id, n])), [data]);
  const fitted = useRef(false);
  useEffect(() => { fitted.current = false; }, [data]);

  const ms = (t: number) => (reduced() ? 0 : t);
  const fit = () => fg.current?.zoomToFit(ms(600), 60);

  // memória escolhida (no grafo, na lista de parecidas ou na busca): a câmera voa até ela
  function show() {
    const n = selected ? byId.get(selected) : undefined;
    if (!n) return fit();
    const k = 1 + NEAR / (Math.hypot(n.fx, n.fy, n.fz) || 1);
    fg.current?.cameraPosition({ x: n.fx * k, y: n.fy * k, z: n.fz * k }, { x: n.fx, y: n.fy, z: n.fz }, ms(FLY));
  }
  useEffect(() => {
    if (selected || fitted.current) show();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, size.w, size.h, byId]);

  const theme = useTheme();
  const [ink, setInk] = useState(NO_INK);
  useEffect(() => {
    const el = box.current!;
    setInk({
      bg: token(el, "--color-background-body"), link: token(el, "--color-border-emphasized"),
      ring: token(el, "--color-text-primary"),
    });
  }, [theme]);

  // a busca apaga o que não bateu: em 3D a cor vira a das ligações, já que o nó não tem transparência própria
  const nodeColor = (n: N) =>
    n.kind === "root" ? ink.ring : n.kind === "memory" && highlight && !highlight.has(n.id) ? ink.link : color(n.project);
  // a biblioteca troca o id pelo objeto depois de montar; na primeira pintura ainda é o id
  const projectOf = (end: string | N) => (typeof end === "string" ? byId.get(end)?.project ?? "" : end.project);
  const linkColor = (l: TreeLink) =>
    l.kind === "cross" ? ink.ring : l.kind === "branch" ? color(projectOf(l.target)) : ink.link;

  // nomes da raiz e dos projetos em HTML, acompanhando a câmera
  const labelled = useMemo(() => data.nodes.filter((n) => n.kind === "root" || n.kind === "project"), [data]);
  const labels = useRef(new Map<string, HTMLSpanElement>());
  useEffect(() => {
    let frame = requestAnimationFrame(function place() {
      for (const n of labelled) {
        const el = labels.current.get(n.id);
        const p = fg.current?.graph2ScreenCoords(n.fx, n.fy, n.fz);
        if (el && p) el.style.transform = `translate(${p.x}px, ${p.y - 18}px) translate(-50%, -50%)`;
      }
      frame = requestAnimationFrame(place);
    });
    return () => cancelAnimationFrame(frame);
  }, [labelled]);

  function zoom(factor: number) {
    const c = fg.current?.camera().position;
    if (c) fg.current?.cameraPosition({ x: c.x * factor, y: c.y * factor, z: c.z * factor }, undefined, ms(300));
  }

  return (
    <div ref={box} className="graph" role="img" aria-label={`Grafo 3D com ${nodes.length} memórias`}>
      {size.w > 0 && (
        <ForceGraph3D
          ref={fg}
          width={size.w} height={size.h}
          graphData={data}
          backgroundColor={ink.bg}
          showNavInfo={false}
          cooldownTicks={20} /* posições fixas: nada para simular */
          nodeRelSize={3}
          nodeVal={(n) => SIZE[(n as N).kind] || ((n as N).id === selected ? 2.5 : 1) * ((n as N).degree + 1)}
          nodeColor={(n) => nodeColor(n as N)}
          nodeOpacity={0.95}
          nodeResolution={16}
          nodeLabel={(n) => escapeHtml((n as N).label.slice(0, 120))}
          linkColor={(l) => linkColor(l as unknown as TreeLink)}
          linkOpacity={0.4}
          linkWidth={(l) => ((l as unknown as TreeLink).kind === "branch" ? 0.6 : 0)}
          linkCurvature={(l) => ((l as unknown as TreeLink).kind === "branch" ? 0 : 0.25)}
          linkDirectionalParticles={(l) => (!reduced() && (l as unknown as TreeLink).kind === "cross" ? 3 : 0)}
          linkDirectionalParticleWidth={2}
          onNodeClick={(n) => { if ((n as N).kind === "memory") onSelect((n as N).id); }}
          onEngineStop={() => {
            if (fitted.current) return;
            fitted.current = true;
            show();
          }}
        />
      )}
      {labelled.map((n) => (
        <span key={n.id} className="graph-label" aria-hidden="true"
          ref={(el) => { if (el) labels.current.set(n.id, el); else labels.current.delete(n.id); }}>
          {n.label}
        </span>
      ))}
      <VStack gap={1} className="graph-zoom">
        <IconButton label="Aproximar" tooltip="Aproximar" size="sm" icon={<Icon icon={Plus} size="sm" />} onClick={() => zoom(0.7)} />
        <IconButton label="Afastar" tooltip="Afastar" size="sm" icon={<Icon icon={Minus} size="sm" />} onClick={() => zoom(1.4)} />
        <IconButton label="Centralizar" tooltip="Centralizar" size="sm" icon={<Icon icon={Maximize} size="sm" />} onClick={fit} />
      </VStack>
    </div>
  );
}
