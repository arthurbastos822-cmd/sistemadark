---
version: 1
slug: "app-page-js"
primary_target: "app/page.js"
related_targets: ["app/analytics/page.js","app/canais/page.js","app/ideias/page.js","app/nichos/page.js","app/agentes/page.js","app/edicao-video/page.js","app/videos/agendar/page.js","app/videos/postar/page.js","app/text-to-speech/page.js","app/audio/page.js","app/login/page.js","components/Shell.js"]
---

# Surface brief — Staghorn redesign · Night Program

Mode: Operate
Scope: redesign visual completo do shell e de todas as rotas; produto, conteúdo, rotas, APIs e dados preservados.

## Audience and job

Operador de conteúdo solo, trabalhando à noite em vários canais. Ele precisa ver o que está travado, decidir o próximo movimento e empurrar o trabalho sem perder o fio entre ideias, agentes, mídia, canais e publicação. Sucesso: entender o estado em segundos e agir com um clique.

## Chosen direction

Night Program: o produto como a programação impressa de um festival noturno. Papel preto, tinta osso, duas cores spot (vermelhão de ação/atenção e chartreuse de "agora"). A grade dia-a-dia é a superfície de trabalho: canais são venues, vídeos são sessões com horário, trilha e estado. Momento memorável: a faixa "agora" atravessando a grade e o vermelho aparecendo só onde há ação ou bloqueio.

## Direction contract

THESIS: O trabalho é uma programação viva, não uma pilha de cards — cada tela é uma página de programa onde o estado e o próximo movimento são legíveis de imediato, recusando a grade de cards genérica e o sidebar-accent padrão.

OWN-WORLD: Papel preto (#0B0B09), osso (#ECE4D4), vermelhão (#F04A2B) e chartreuse (#D6FF3F); tinta spot, bordas de fio, tipografia condensada de listagem e códigos monoespaçados; superfícies planas com hierarquia por regra e espaçamento, sem vidro, glow ou gradiente decorativo.

STORY: O operador entende o que está em cartaz hoje, vê o que está travado e o que vem a seguir, e move um item de etapa com uma ação nomeada. Toda ação prometida tem um elemento funcional correspondente.

FIRST VIEWPORT: Masthead compacto (nome + dia/semana) no topo, trilho de canais/venues à esquerda, grade de horários ocupando a maior área com sessões por canal/etapa e a faixa "agora", e um painel "hoje" à direita com a próxima ação e os bloqueios. A ação primária "Nova ideia" fica no cabeçalho, e o vermelhão só toca itens acionáveis ou travados.

FORM: Night Program, posição 4 de 7 direções fundamentadas; seed:e85cab20c57c801c.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Constraints

- Manter a fundação dark e não alterar APIs, Prisma, rotas ou comportamento.
- Preservar loading, empty, error, disabled e interação em todas as telas.
- 390px, teclado, foco visível e prefers-reduced-motion como casos de primeira classe.
- Consolidar os CSS existentes em vez de empilhar um novo sistema.

## Unresolved

- Checkpoint do trabalho não commitado antes de editar (Fase 0).
- Escolha tipográfica exata em tempo de build (caráter: display condensado + grotesca de trabalho + mono para códigos/horários).
