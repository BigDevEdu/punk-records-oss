# Atlas de memórias Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** Trocar o grafo 2D por um Atlas radial e o 3D por uma árvore de memórias.
**Architecture:** Duas funções puras de layout (polar e árvore) sobre o `GraphResponse` atual; SVG no 2D, `ForceGraph3D` com posições fixas no 3D.
**Tech Stack:** React 19, TypeScript, vitest. **Spec:** `docs/superpowers/specs/2026-12-23-atlas-memorias-design.md`

## Global Constraints
- Sem dependência nova; sem mudança no backend.
- Cores só por tokens do tema e `PALETTE`; respeitar `prefers-reduced-motion`.
- Textos em pt-BR. Props das vistas: `{nodes, edges, clusters, color, highlight, selected, onSelect}`.

## Review Focus
- Uma única memória / zero ligações: nada de `NaN`.
- Ligação ou grupo citando id ausente: ignorado.
- Setor focado que sumiu após filtro ou recarga: layout volta ao normal.
- Grupo que atravessa projetos: dividido por projeto.
- Esc com setor focado: desfaz o foco antes de limpar busca/seleção.

### Task 1: layout puro
**Files:** Create `web/src/components/atlas.ts`, `web/src/components/atlas.test.ts`
**Produces:**
- `sectorsOf(nodes, clusters): Sector[]` com `Sector = {id, label, project, groups: {id, label, ids: string[]}[]}`
- `atlasLayout(nodes, edges, clusters, focus: string|null): {sectors: (Sector & {start,end})[], ticks: Map<string,{angle,length,hub}>}`
- `polar(angle, r): [x, y]` (0 = topo, horário)
- `treeLayout(nodes, edges, clusters): {nodes: TreeNode[], links: {source,target,kind:"branch"|"similar"|"cross"}[]}`
- [ ] Testes (os cinco itens de Review Focus menos Esc, um projeto só vira setores por grupo, setor focado ocupa metade do anel, ordem determinística); ver falhar
- [ ] Implementar; `npx vitest run src/components/atlas.test.ts` passa; commit

### Task 2: vista Atlas
**Files:** Create `Atlas.tsx`, `canvas.ts` (recebe `reduced`, `token`, `NO_INK`); Delete `Graph.tsx`; Modify `pages/Brain.tsx`, `styles.css`, `package.json` (tirar `react-force-graph-2d`)
- [ ] Arcos, riscos, curvas, balões (6 maiores grupos), foco por clique, Esc em captura, zoom/arrasto/centralizar
- [ ] `npm test && npm run build`; commit

### Task 3: árvore 3D
**Files:** Modify `Graph3D.tsx`
- [ ] Usar `treeLayout`; sintéticos não selecionáveis; partículas nas ligações `cross` (0 com reduced motion)
- [ ] `npm test && npm run build`; commit

### Task 4: verificação visual
**Files:** Modify `web/mock.ts` (mais memórias e grupos)
- [ ] `npm run dev:mock` em background; screenshots 2D e 3D, claro e escuro; commit
