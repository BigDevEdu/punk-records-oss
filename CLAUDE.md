# Commands
- Testes Python: `.venv/bin/python -m pytest` (um só: `.venv/bin/python -m pytest tests/test_graph.py -k nome`)
- Painel (em `web/`): `npm test` (um só: `npx vitest run src/api.test.ts`), `npm run build` (typecheck + build)
- Ver o painel sem backend: `npm run dev:mock` em `web/` (não encerra sozinho; rodar em background)
- Não há lint configurado.

# Conventions
- Painel: componentes Astryx e tokens; regras em `web/.claude/CLAUDE.md`.
- Cores dos projetos: fonte única `PALETTE` em `web/src/api.ts`.
- Textos da interface e commits em pt-BR; commits sem assinatura de IA.

# Gotchas
- O WebGL (3D) não entende `var(--x)`: resolver com `token()` de `web/src/components/Graph3D.tsx`. O Atlas é SVG e usa as variáveis direto.
- macOS não diferencia maiúsculas: não criar `atlas.ts` ao lado de `Atlas.tsx`.
- O grafo não recarrega sozinho: recarregar reorganiza o layout.
- A vista em lista (`?view=lista`) é a alternativa acessível ao grafo; manter.
