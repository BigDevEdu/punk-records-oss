# Atlas 2D e árvore 3D das memórias

## Intenção
O grafo do Cérebro passa a ter o visual do Atlas do archify (vídeo de referência, 0:16–0:24).

## Abordagens
1. **Recriar as duas vistas no painel (escolhida).** Sem dependência nova nem mudança no backend.
2. Só o Atlas 2D: menor, mas o 3D ficaria diferente.
3. Embutir o archify: descartada; gera HTML estático a partir de JSON escrito por agente.

A geometria é reproduzida a partir do vídeo; nenhum código do archify (Apache-2.0) é copiado.

## Atlas 2D (substitui o grafo 2D)
- Setor do anel = projeto, com os grupos de assunto contíguos dentro dele. Com um projeto só, setor = grupo de assunto, mais "sem grupo".
- Risco radial = memória; comprimento = `degree`; as mais conectadas ganham destaque.
- Curvas pelo centro = `edges`. Passar o mouse numa memória realça as ligações dela.
- Clicar no setor expande-o e comprime os outros (estado local, sem novo fetch); Esc desfaz.
- Balões: rótulos dos grupos de assunto.
- Ordem determinística: atualizar não embaralha o layout.
- SVG com layout polar em função pura, com teste.

## Árvore 3D (substitui o visual do 3D)
- Raiz → projetos → grupos de assunto → memórias ("sem grupo" para as soltas).
- `ForceGraph3D` com posições fixas; ligações entre projetos brilham.
- Nós sintéticos (raiz, projeto, grupo) não são selecionáveis nem contados.

## Não pode quebrar
Busca (`highlight`), seleção e painel de detalhe, "Ver como", similaridade mínima, zoom/centralizar,
redimensionamento, `prefers-reduced-motion`, carregamento sob demanda do three.js, vista em lista.
Cores vêm do tema (claro e escuro) e de `PALETTE`; nada de neon fixo.

## Fora deste escopo (próximos)
Foco com link compartilhável; saúde da memória (duplicatas, isoladas, antigas); rota entre duas memórias.

## A critério de quem implementa
Se o volume real passar de ~2 mil memórias, trocar o SVG por canvas.
