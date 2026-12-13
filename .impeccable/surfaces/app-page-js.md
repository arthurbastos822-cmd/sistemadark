---
version: 1
slug: "app-page-js"
primary_target: "app/page.js"
related_targets: ["app/analytics/page.js","app/canais/page.js","app/ideias/page.js","app/nichos/page.js","app/agentes/page.js","app/edicao-video/page.js","app/videos/agendar/page.js","app/videos/postar/page.js","app/text-to-speech/page.js","app/audio/page.js","app/login/page.js","components/Shell.js"]
---

# Surface brief — Staghorn workspace · Content OS

Mode: Operate
Scope: shell global + dashboard; produto, conteúdo, rotas, APIs e dados preservados. As rotas de produção continuam no vocabulário editorial Night Program.

## Audience and job

Operador de conteúdo solo, trabalhando à noite em vários canais. Ele precisa ver o que está travado, decidir o próximo movimento e empurrar o trabalho sem perder o fio entre ideias, agentes, mídia, canais e publicação. Sucesso: entender o estado em segundos e agir com um clique.

## Chosen direction

Content OS: um dashboard escuro, silencioso e operacional, com moldura flutuante arredondada, trilho gráfite, cartões de estatística, um gráfico de duas séries, uma lista de pendências e uma tabela de conteúdo gerenciável. Um único acento osso preenche o item ativo, o cartão em destaque e as ações primárias; o resto é preto, gráfite e hairline.

## Direction contract

THESIS: A dashboard is a calm operating desk, not a printed programme — one floating rounded rail, one bone accent, and four work regions (stats, trend, attention, content) that make state and the next move legible in seconds, refusing the wall of equal cards and the sidebar-accent default.

OWN-WORLD: Page #050505, frame #0B0B0B, cards #101010, hairlines #202020, ink #F1EEE6, muted #75736C, bone accent #EDE8DD; 20–26px card radii, 12px nav pills, fully rounded controls; Archivo throughout; no glow, glass or decorative gradient.

STORY: The operator sees the size and health of the workspace, notices drafts/projects/syncs waiting on them, and can filter, select or export the content library without leaving the page. Every promised action has a working element.

FIRST VIEWPORT: A quiet topbar (search, Create, notifications, avatar), a rounded graphite rail at left, then "Quick stats" with date and two actions above six stat cards (one bone-filled), followed by a two-series "Workspace statistics" chart and a "Needs attention" list side by side, and the "Manage content" table with status filter and Export below.

FORM: none (pinned) — "eu quero um dashboard igual a esse, porem na cor preta", the supplied Jobbio-style dashboard rebuilt dark.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Constraints

- Manter a fundação dark e não alterar APIs, Prisma, rotas ou comportamento.
- Preservar loading, empty, error, disabled e interação em todas as telas.
- 390px, teclado, foco visível e prefers-reduced-motion como casos de primeira classe.
- Consolidar os CSS existentes em vez de empilhar um novo sistema.

## Unresolved

- Checkpoint do trabalho não commitado antes de editar (Fase 0).
- Escolha tipográfica exata em tempo de build (caráter: display condensado + grotesca de trabalho + mono para códigos/horários).
