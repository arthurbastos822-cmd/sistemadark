# Auditoria Completa — Staghorn (Crouton Alpha)
**Data:** 2026-12-03 | **Branch:** Arthur/configurar-auth-e-apis | **Commit:** 8764dad (chore: initialize project) + 19M/43U não commitados

---

## 1. RESUMO EXECUTIVO DO ESTADO ATUAL

O sistema é um **Next.js 14.2.5 (App Router) + Prisma/SQLite** para gestão de canais dark do YouTube. O código tem estrutura real de SaaS (17 modelos, ~45 endpoints de API, componentes complexos), mas **falta autenticação/autorização totalmente**, o que torna **TODAS as APIs públicas** (CRUD exposto). O build passa, dev server roda na porta 3001, banco tem apenas dados de seed (1 canal, 1 credencial, 6 video-assets). Muitas telas são funcionais visualmente, mas **consomem APIs que não exigem auth** e várias páginas usam **dados hardcoded/mock** em vez do backend real.

**Principais bloqueadores para produção:**
- 🔴 **CRÍTICO:** Zero autenticação/autorização — qualquer um cria/deleta canais, ideias, agentes, vídeos
- 🔴 **CRÍTICO:** 100% Client Components — perde todos benefícios do App Router (streaming, RSC, bundle menor)
- 🟠 **ALTA:** Configuração de produção inexistente (next.config.js vazio, sem Docker/headers/error boundaries/testes)
- 🟠 **ALTA:** Consultas duplicadas sem cache/dedupe + libs pesadas (three.js, GSAP) no bundle de todas as páginas
- 🟡 **MÉDIA:** CRUD incompleto (Narration sem rotas por ID, Publication sem PUT), paginação ausente, upload sem validação de conteúdo

**O que já funciona bem (evidência real):**
- Módulo **Canais** (`/canais`) com 4 abas funcionais (Visão Geral, Ideias, Vídeos, Agendamentos) via `ChannelTabs.js`
- **Nichos** (`/nichos`) com análise de tendências, filtros, ordenação, gráfico SVG
- **Ideias** (`/ideias`) com Kanban drag-and-drop, filtros, formulário com validação
- **Agentes** (`/agentes`, `/agentes/[id]`) com grid, filtros, modal criação/edição, chat com histórico
- **Edição de Vídeo** (`/edicao-video`) com pipeline completo (Briefing → Renderização → Publicação)
- **Text-to-Speech** (`/text-to-speech`) com seleção de voz, preview, download
- **Analytics** (`/analytics`) com dashboard e gráficos SVG (mas dados hardcoded)
- OAuth Google com **PKCE + AES-256-GCM** bem implementado (tokens cifrados, nunca retornados)
- Estados de loading/vazio/erro bem feitos em `components/system.js` (Skeleton, EmptyState, ErrorState)

---

## 2. INVENTÁRIO DOS MÓDULOS EXISTENTES

| Módulo | Rota(s) | Status Real | Backend Conectado? |
|--------|---------|-------------|-------------------|
| Dashboard | `/` | Funcional (UI) | ❌ KPIs hardcoded (zeros) |
| Canais | `/canais` | **Completo** (4 abas) | ✅ `/api/channels` + `/api/channels/[id]/*` |
| Visão Geral Canal | `/canais/visao-geral` | **Abandonado/Duplicado** | ✅ (aba interna em `/canais`) |
| Nichos | `/nichos` | Funcional | ✅ `/api/nichos` (requer YOUTUBE_API_KEY) |
| Ideias | `/ideias` | Funcional (Kanban) | ✅ `/api/ideas` |
| Áudio | `/audio` | **Placeholder vazio** | ❌ |
| Analytics | `/analytics` | Funcional (UI) | ❌ Dados hardcoded, não chama `/api/analytics` |
| Análises | `/analises` | **Abandonado** (redirect) | ❌ |
| Agentes | `/agentes`, `/agentes/[id]` | Funcional (chat, CRUD) | ✅ `/api/agents/*`, `/api/conversations/*` |
| Edição de Vídeo | `/edicao-video` | Funcional (pipeline) | ✅ `/api/video-projects/*` (depende serviço externo) |
| Postar Vídeo | `/videos/postar` | **Wrapper vazio** | ❌ Usa `PostVideoForm` mas sem lógica de submit |
| Agendar Vídeo | `/videos/agendar` | Parcial (calendário) | ✅ `/api/publications`, `/api/videos`, `/api/channels` |
| Text-to-Speech | `/text-to-speech` | Funcional | ✅ `/api/narrations`, `/api/voice-preview` |

**Componentes UI isolados (não usados):** `ChannelQuickPost`, `ChannelVideosPanel`, `ChannelSchedulePanel`, `FluidParticlesBackground`, `GlowCard`, `LiquidGlassButton`, `MacOSDock`, `RadialOrbitalTimeline` — 6 componentes definidos, exportados, **nunca importados**.

---

## 3. FUNCIONALIDADES COMPLETAS (Funcionam ponta-a-ponta)

1. **CRUD de Canais** — listar, criar, editar, excluir, upload thumbnail, 4 abas internas
2. **CRUD de Ideias** — Kanban com drag-and-drop (click-based), filtros, stage picker
3. **CRUD de Agentes** — grid, filtros, modal criação/edição, chat com histórico e export
4. **Análise de Nichos** — busca YouTube, categorização, gráfico SVG, ordenação
5. **Pipeline de Edição de Vídeo** — 6 stages, preview, geração assistida por IA
6. **Text-to-Speech** — input texto, voz/tom/velocidade, preview áudio, download
7. **Agendamento de Publicações** — calendário visual, formulário, integração `/api/publications`
8. **OAuth Google (YouTube)** — PKCE + AES-256-GCM, tokens cifrados, state TTL 10min
9. **Estados de UI** — Skeleton, EmptyState, ErrorState, Toast, Modal, StatusBadge consistentes

---

## 4. FUNCIONALIDADES PARCIALMENTE IMPLEMENTADAS

| Funcionalidade | O Que Falta | Evidência |
|----------------|-------------|-----------|
| Dashboard KPIs | Conectar `/api/analytics` real | `app/page.js:9` kpi hardcoded zeros |
| Analytics Dashboard | Consumir API real, não dados fixos | `app/analytics/page.js` todo hardcoded |
| Publicações (PUT) | Rota PUT inexistente | `app/api/publications/[id]/route.js` só GET/DELETE |
| Narrações (CRUD por ID) | Rotas individuais ausentes | `app/api/narrations/route.js` só GET/POST coleção |
| Vídeos/Postar | Submit não implementado na página | `app/videos/postar/page.js` wrapper vazio |
| Áudio | Página inteira placeholder | `app/audio/page.js:1` "Funcionalidade em desenvolvimento" |
| Paginação APIs | Todas listagens retornam tudo | `app/api/videos/route.js`, `agents`, `ideas`, `video-projects` |
| Validação formulários | CanalForm sem regex URL, IdeaForm sem msg título | `ChannelTabs.js`, `IdeaForm.js` |
| Rate limiting | Zero em todas rotas + APIs externas | Busca global: 0 matches |
| Error boundaries produção | error.js, not-found.js, global-error.js ausentes | `ls app/error.js` vazio |

---

## 5. FUNCIONALIDADES AUSENTES

1. **Autenticação/Autorização** — nenhum modelo User, Role, Tenant; nenhum middleware; APIs 100% públicas
2. **Multi-tenancy / Isolamento de dados** — qualquer um acessa dados de todos
3. **Configuração de produção** — next.config.js vazio, sem Docker/vercel.json/standalone
4. **Testes automatizados** — zero testes em app/, components/, lib/ (só em .claude/skills/)
5. **Observabilidade** — sem structured logging, error tracking (Sentry), métricas, health checks
6. **Server Components** — 100% Client Components (43 arquivos com `'use client'`)
7. **Otimização de imagens** — `<img>` nativo sem next/image, sem remotePatterns para thumbnails YouTube
8. **Cache/dedupe de fetch** — múltiplos fetches paralelos/repetidos sem SWR/React Query
9. **Bundle splitting** — three.js + GSAP em TODAS as páginas (mesmo as que não usam)
10. **Menu mobile / hamburger** — sidebar não colapsa em telas pequenas
11. **Focus-visible / Skip link / ARIA live** — acessibilidade incompleta
12. **Validação de upload** — só extensão/tamanho; sem magic bytes, sem rate limit
13. **Circuit breaker / quota tracking** — APIs externas (Anthropic, YouTube, Minimax) sem limites
14. **Headers de segurança** — CSP, HSTS, X-Frame-Options, etc. ausentes
15. **Variáveis obrigatórias** — ANTHROPIC_API_KEY, YOUTUBE_API_KEY, GOOGLE_CLIENT_ID, TOKEN_ENCRYPTION_KEY vazias

---

## 6. BUGS ENCONTRADOS

| ID | Área | Título | Gravidade | Evidência |
|----|------|--------|-----------|-----------|
| B-01 | Frontend | `fmt()` não importada em `/analytics` — ReferenceError latente | Média | `app/analytics/page.js:55,58` |
| B-02 | Frontend | Fetch frágil em `/canais` — NetworkError não capturado | Média | `app/canais/page.js:127,153` |
| B-03 | Frontend | Filtro inútil em `/analytics` — useMemo sempre retorna `[]` | Baixa | `app/analytics/page.js:11` |
| B-04 | Backend | `/api/nichos` retorna 503 para API key ausente (deveria 400/501) | Baixa | `app/api/nichos/route.js:323` |
| B-05 | Backend | Tratamento erro inconsistente (manual try/catch vs safeHandler) | Baixa | `app/api/channels/[id]/overview/route.js:8-80` |
| B-06 | Backend | IDs demo hardcoded em `/api/video-library` não mapeiam DB real | Baixa | `app/api/video-library/route.js:6-20` |
| B-07 | Backend | `/api/diagnose` expõe estrutura interna MiniMax | Baixa | `app/api/diagnose/route.js:27-36` |
| B-08 | Frontend | Silent catch em `/agentes/[id]` — erros não notificam usuário | Média | `app/agentes/[id]/page.js:70` |
| B-09 | Frontend | Página `/analises` é redirect desnecessário (duplicata) | Baixa | `app/analises/page.js` |
| B-10 | Frontend | `/canais/visao-geral` rota órfã duplicada da aba interna | Baixa | `app/canais/visao-geral/page.js` |

---

## 7. PROBLEMAS DE UX/UI

| ID | Problema | Gravidade | Local |
|----|----------|-----------|-------|
| UX-01 | Link quebrado no Shell: referencia `channel-tabs.css` inexistente | Alta | `components/Shell.js:37` |
| UX-02 | `/text-to-speech` ausente na sidebar navegação | Média | `components/Shell.js` |
| UX-03 | Menu mobile/hamburger não implementado | Alta | `components/Shell.js` |
| UX-04 | Focus-visible ausente em botões navegação | Média | CSS global |
| UX-05 | Sidebar ícones SVG sem tooltip/fallback textual | Média | `components/Shell.js` |
| UX-06 | Nomes inconsistentes: "analises" vs "analytics" | Baixa | Rotas + navegação |
| UX-07 | `/videos/postar` e `/videos/agendar` sobrepõem funções das abas de `/canais` | Média | Rotas + UX |
| UX-08 | Empty states bons, mas sem offline detection / retry exponencial | Baixa | `components/system.js` |
| UX-09 | Aria-live regions ausentes para updates dinâmicos | Baixa | Geral |
| UX-10 | Contraste não auditado formalmente | Baixa | CSS |

---

## 8. PROBLEMAS DE FRONTEND

| ID | Problema | Gravidade | Evidência |
|----|----------|-----------|-----------|
| FE-01 | **100% Client Components** — zero Server Components | Crítica | 43 arquivos `'use client'` |
| FE-02 | **three.js (3MB) + GSAP (500KB) no bundle de TODAS as páginas** | Alta | `ThreeBackground.js`, `mac-os-dock.jsx` |
| FE-03 | **6 componentes UI definidos mas nunca importados** (código morto) | Média | `ChannelQuickPost`, `ChannelVideosPanel`, `ChannelSchedulePanel`, `FluidParticlesBackground`, `GlowCard`, `LiquidGlassButton`, `MacOSDock`, `RadialOrbitalTimeline` |
| FE-04 | Consultas duplicadas sem cache/dedupe (4 useEffect em `/canais`, fetch repetidos em `/ideias`, 4 fetches paralelos em `/text-to-speech`) | Alta | `app/canais/page.js:30-95`, `app/ideias/page.js:37-50`, `app/text-to-speech/page.js:119-122` |
| FE-05 | `<img>` nativo sem next/image, sem otimização, sem remotePatterns | Média | `app/canais/page.js:218`, `components/ChannelOverview.js:45` |
| FE-06 | Dashboard KPIs hardcoded zeros, não consome API | Alta | `app/page.js:9` |
| FE-07 | Analytics página inteira hardcoded, não chama `/api/analytics` | Alta | `app/analytics/page.js` |
| FE-08 | `lib/data.js` — todos arrays FIXOS vazios (dummy completo) | Média | `lib/data.js:1` |
| FE-09 | Links quebrados: `/analises` redirect, `/canais/visao-geral` órfã | Baixa | Rotas |
| FE-10 | Sem error boundaries React (error.js, global-error.js) | Alta | `app/` sem arquivos |

---

## 9. PROBLEMAS DE BACKEND/API/BANCO

| ID | Problema | Gravidade | Evidência |
|----|----------|-----------|-----------|
| BE-01 | **Zero autenticação em TODOS endpoints** (exceto `/api/claude` token opcional) | Crítica | Todos `app/api/**/route.js` |
| BE-02 | **Zero autorização** — sem User, Role, Tenant no schema | Crítica | `prisma/schema.prisma` |
| BE-03 | CRUD incompleto: Narration sem rotas por ID | Média | `app/api/narrations/route.js:1-8` |
| BE-04 | CRUD incompleto: Publication sem PUT | Média | `app/api/publications/[id]/route.js:1-30` |
| BE-05 | Listagens sem paginação (retornam tudo) | Média | `app/api/videos/route.js`, `agents`, `ideas`, `video-projects` |
| BE-06 | Validação inconsistente entre módulos (uns usam validação custom, outros genérico) | Média | `app/api/ideas/[id]/route.js:26-42` vs `app/api/videos/[id]/route.js:7-26` |
| BE-07 | Estado OAuth em memória (globalThis Map) — não persiste, não escala, vazamento | Alta | `lib/integrations/google-oauth.js:18-19` |
| BE-08 | Fallback criptografia usa GOOGLE_CLIENT_SECRET — rotação quebra descriptografia | Alta | `lib/integrations/google-oauth.js:74-78` |
| BE-09 | `/api/upload` sem validação magic bytes, sem rate limit, servido estaticamente | Média | `app/api/upload/route.js:9-34` |
| BE-10 | APIs externas sem rate limit / circuit breaker / quota tracking | Alta | `lib/integrations/http.js:22-57`, `youtube.js:22-36` |
| BE-11 | Models SearchHistory, ApiCache no schema mas sem endpoints REST | Baixa | `prisma/schema.prisma:96-112` |
| BE-12 | Tratamento erro inconsistente (manual try/catch vs safeHandler) | Baixa | `app/api/channels/[id]/overview/route.js` |

---

## 10. RISCOS DE SEGURANÇA

| ID | Risco | Gravidade | Evidência |
|----|-------|-----------|-----------|
| SEC-01 | **Ausência total de autenticação** — APIs CRUD públicas | **CRÍTICA** | `middleware.js` inexistente, curl GET `/api/channels` → 200 |
| SEC-02 | **Ausência total de autorização** — sem isolamento multi-tenant | **CRÍTICA** | Schema sem User/Role/Tenant |
| SEC-03 | **OAuth state em memória** — não persiste, não escala, vazamento | Alta | `google-oauth.js:18-19` (globalThis Map) |
| SEC-04 | **Headers de segurança ausentes** — CSP, HSTS, X-Frame-Options, etc. | Alta | `next.config.js` vazio, sem middleware |
| SEC-05 | **Zero rate limiting** — DoS viável em todas rotas + APIs externas | Alta | Busca global: 0 rate-limit |
| SEC-06 | **HERMES_API_TOKEN placeholder fraco** + timing attack em comparação string | Alta | `.env.local`, `app/api/claude/route.js:47-50` |
| SEC-07 | **TOKEN_ENCRYPTION_KEY ausente** — fallback para GOOGLE_CLIENT_SECRET | Alta | `google-oauth.js:74-78` |
| SEC-08 | **Upload** — só extensão/tamanho, sem magic bytes, servido estaticamente | Média | `app/api/upload/route.js` |
| SEC-09 | **Variáveis produção ausentes** — ANTHROPIC_API_KEY, YOUTUBE_API_KEY, GOOGLE_CLIENT_ID vazias | Média | `.env.local` |
| SEC-10 | Endpoint `/api/claude` GET expõe schema (info disclosure) | Baixa | `app/api/claude/route.js:66-68` |
| SEC-11 | `/api/oauth/google/status` expõe channelId, scopes, expiresAt | Baixa | `app/api/oauth/google/status/route.js:16-25` |

---

## 11. PROBLEMAS DE PERFORMANCE E PRODUÇÃO

| ID | Problema | Gravidade | Evidência |
|----|----------|-----------|-----------|
| PRD-01 | **next.config.js vazio** — sem standalone, headers, images, compressão | Alta | `next.config.js:1-3` |
| PRD-02 | **Zero testes** — nenhum em app/components/lib | Alta | `find *test*` — só em .claude/skills |
| PRD-03 | **Zero error boundaries produção** — error.js, not-found.js, global-error.js ausentes | Alta | `ls app/error.js` vazio |
| PRD-04 | **Three.js + GSAP no bundle cliente de TODAS as páginas** | Alta | `ThreeBackground.js`, `mac-os-dock.jsx` |
| PRD-05 | **Consultas duplicadas sem cache/dedupe** | Alta | 4 useEffect `/canais`, fetch repetidos `/ideias` |
| PRD-06 | **Imagens sem next.image / otimização** | Média | `<img>` nativo, sem remotePatterns |
| PRD-07 | **Sem logging estruturado / observabilidade** | Média | `lib/dashboard.mjs` não é logging |
| PRD-08 | **README desatualizado** — descreve demo sem banco/auth | Média | `README.md` vs código real |
| PRD-09 | **Órfãos na raiz** — pub.json, pub2.json, qa.json, rev.json | Baixa | `git status` |
| PRD-10 | **Build dev contém react-refresh** — não é build de produção | Baixa | `.next/main.js` 5MB com polyfills |

---

## 12. MATRIZ DE PRIORIDADES (Classificação Consolidada)

| Prioridade | Contagem | Exemplos |
|------------|----------|----------|
| **CRÍTICA** | 4 | SEC-01, SEC-02, FE-01, BE-01/BE-02 (mesmo root cause) |
| **ALTA** | 14 | SEC-03,04,05,06,07, BE-07,08,10, FE-02,04, PRD-01,02,03,04 |
| **MÉDIA** | 18 | B-01,02,08, UX-01,03, FE-03,05,06,07, BE-03,04,05,06,09, PRD-05,06,07,08 |
| **BAIXA** | 12 | B-03,04,05,06,07,09,10, UX-02,04,05,06,07,08,09,10, BE-11,12, PRD-09,10 |

---

## 13. BACKLOG ORDENADO POR PRIORIDADE

### CRÍTICO (Bloqueadores de produção)
1. **Implementar autenticação completa** — middleware + session/token + modelo User + roles
2. **Implementar autorização/multi-tenancy** — isolamento de dados por usuário/tenant
3. **Migrar para Server Components** — remover `'use client'` desnecessários, usar RSC + streaming
4. **Configurar next.config.js para produção** — standalone, headers segurança, images, compressão

### ALTA
5. **OAuth state persistente** — mover de `globalThis Map` para DB (Prisma) ou Redis
6. **Corrigir fallback criptografia** — TOKEN_ENCRYPTION_KEY obrigatória, rotação segura
7. **Rate limiting** — todas rotas API + APIs externas (circuit breaker, quota tracking)
8. **Headers de segurança** — CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy
9. **HERMES_API_TOKEN forte** + comparação constant-time
10. **Remover three.js/GSAP do bundle global** — lazy import só nas páginas que usam
11. **Implementar cache/dedupe de fetch** — SWR ou React Query + dedupe em useEffect
12. **Error boundaries produção** — error.js, not-found.js, global-error.js
13. **Testes automatizados** — Jest/Vitest + CI para app/components/lib
14. **Validação upload** — magic bytes, rate limit, armazenamento seguro (não public/)
15. **Variáveis obrigatórias** — popular .env.local com chaves reais de produção

### MÉDIA
16. Completar CRUD Narration (rotas por ID)
17. Completar CRUD Publication (PUT)
18. Paginação em todas listagens API
19. Validação consistente entre módulos (schema Zod/Yup compartilhado)
20. Conectar Dashboard KPIs à `/api/analytics` real
21. Conectar Analytics page à API real (remover hardcoded)
22. Corrigir `fmt()` import em `/analytics`
23. Corrigir fetch frágil em `/canais` (NetworkError)
24. Corrigir silent catch em `/agentes/[id]`
25. next.image + remotePatterns para thumbnails YouTube
26. Logging estruturado (pino/winston) + request IDs + error tracking
27. Menu mobile / hamburger na sidebar
28. Focus-visible global + skip link + ARIA live regions
29. Remover rotas abandonadas: `/analises`, `/canais/visao-geral`, `/audio` (ou implementar)
30. Unificar `/videos/postar` e `/videos/agendar` nas abas de `/canais` ou remover
31. Corrigir link quebrado `channel-tabs.css` no Shell
32. Adicionar `/text-to-speech` na navegação

### BAIXA
33. Remover 6 componentes UI abandonados
34. IDs demo em `/api/video-library` → mapear para DB real
35. `/api/diagnose` — remover ou proteger (info disclosure)
36. `/api/nichos` status code 503 → 400/501
37. Tratamento erro padronizado (safeHandler em todos)
38. Contraste auditado formalmente
39. Offline detection + retry exponencial
40. Limpar órfãos raiz (pub*.json, qa.json, rev.json)
41. Build produção real (output standalone) + Dockerfile

---

## 14. DEPENDÊNCIAS ENTRE TAREFAS

```
CRÍTICO (sequencial obrigatório):
  1. Auth (User + middleware) ──────┬──► 2. AuthZ (multi-tenant)
                                    │
                                    ├──► 3. Server Components (precisa auth no server)
                                    │
                                    └──► 4. next.config.prod (standalone, headers)

ALTA (parcialmente paralelo após 1+2):
  5. OAuth state DB ────────────────► (precisa 1+2 para user context)
  6. Crypto key fix ────────────────► (independente, mas afeta 5)
  7. Rate limiting ─────────────────► (precisa 1 para rate por usuário)
  8. Security headers ──────────────► (next.config, pode paralelo com 4)
  9. HERMES_TOKEN forte ────────────► (independente)
  10. Lazy three/GSAP ──────────────► (precisa 3 Server Components para import condicional)
  11. Cache/dedupe fetch ───────────► (pode paralelo, melhora UX imediato)
  12. Error boundaries ─────────────► (precisa 3/4 para estrutura)
  13. Testes ────────────────────────► (precisa 1+2+3 para testar auth + RSC)
  14. Upload validação ─────────────► (precisa 1 para auth no upload)
  15. Env vars ─────────────────────► (independente, mas bloqueia features reais)

MÉDIA (muitos paralelos após base):
  16-18. CRUD completos + paginação ───► (precisam 1+2 para auth nas rotas)
  19. Validação compartilhada ────────► (independente)
  20-22. Conectar Dashboard/Analytics ──► (precisam 11 cache + APIs reais)
  23-24. Bugs fetch/silent catch ──────► (independentes)
  25. next.image ─────────────────────► (precisa 4 next.config)
  26. Logging ────────────────────────► (independente)
  27-32. UX/nav/rotas ────────────────► (podem paralelo, alguns precisam 3)

BAIXA (limpeza, pós-estável):
  33-41. Remoções/correções cosméticas
```

---

## 15. ROADMAP SUGERIDO

### FASE 1 — CORREÇÕES CRÍTICAS (Semana 1-2) — **SEQUENCIAL**
| Ordem | Tarefa | Responsável | Critério de Aceite |
|-------|--------|-------------|---------------------|
| 1 | Modelo User + Roles + Middleware auth (JWT/session) | Backend | `curl /api/channels` → 401 sem token; 200 com token válido |
| 2 | Multi-tenancy — isolar dados por user/tenant no Prisma + middleware | Backend | User A não vê canais/ideias/agentes do User B |
| 3 | Migrar páginas para Server Components (remover `'use client'` desnecessário) | Frontend | Bundle JS reduzido >40%; streaming visível no Network tab |
| 4 | next.config.js produção — standalone, security headers, images, compressão | DevOps | `npm run build` gera `.next/standalone`; headers presentes em `curl -I` |

### FASE 2 — CORREÇÕES RÁPIDAS + ALTA PRIORIDADE (Semana 2-3) — **PARALELO PÓS-FASE 1**
| Tarefa | Pode Paralelo Com | Critério de Aceite |
|--------|-------------------|---------------------|
| OAuth state → DB (Prisma) | Rate limiting, Security headers | Reiniciar server não perde states OAuth; multi-instância funciona |
| TOKEN_ENCRYPTION_KEY obrigatória + rotação segura | — | Mudar GOOGLE_CLIENT_SECRET não quebra tokens existentes |
| Rate limiting (todas rotas + APIs externas) | Security headers | 429 após N req/min; circuit breaker abre após erros 5xx |
| Security headers (CSP, HSTS, etc.) | Rate limiting | `curl -I` mostra todos headers; CSP não bloqueia app |
| HERMES_API_TOKEN forte + constant-time compare | — | Token 32+ chars aleatórios; timing attack mitigado |
| Lazy import three.js/GSAP só páginas que usam | Server Components | Bundle `/analytics`, `/ideias` sem three/GSAP |
| Cache/dedupe fetch (SWR/React Query) | — | 0 fetches duplicados no Network tab; loading states suaves |
| Error boundaries (error.js, not-found.js, global-error.js) | next.config | Erro 500 mostra UI amigável; 404 mostra página custom |
| Testes unitários/integração (Jest + React Testing Library) | Auth + Server Components | `npm test` passa; CI roda em PR |
| Upload validação (magic bytes, rate limit, storage seguro) | Auth | Upload .exe rejeitado; 1GB+ rejeitado; arquivos não servidos publicamente |
| Popular .env.local produção | — | ANTHROPIC_API_KEY, YOUTUBE_API_KEY, GOOGLE_CLIENT_ID, TOKEN_ENCRYPTION_KEY preenchidos |

### FASE 3 — MELHORIAS ESTRUTURAIS (Semana 3-4) — **MAIORIA PARALELA**
| Tarefa | Dependência | Critério de Aceite |
|--------|-------------|---------------------|
| CRUD Narration completo (rotas por ID) | Auth | GET/PUT/DELETE `/api/narrations/[id]` funcionam |
| CRUD Publication PUT | Auth | PUT `/api/publications/[id]` atualiza agendamento |
| Paginação todas listagens (cursor/offset) | Auth | `?page=2&limit=20` retorna subset; headers `X-Total-Count` |
| Validação compartilhada (Zod schemas) | — | Todos endpoints usam mesmo schema; erro 400 padronizado |
| Dashboard KPIs → `/api/analytics` real | Cache fetch | Dashboard mostra dados reais do banco |
| Analytics page → API real | Cache fetch | Gráficos populados do banco; filtros funcionam |
| Corrigir `fmt()` import + fetch frágil + silent catch | — | Zero erros console; erros de rede mostram toast |
| next/image + remotePatterns (YouTube thumbs) | next.config | Thumbnails otimizadas; LCP < 2.5s |
| Logging estruturado (pino) + request IDs | — | Logs JSON com trace-id; erros correlacionados |
| Menu mobile / hamburger | — | Sidebar colapsa < 768px; touch funcional |
| Focus-visible + skip link + ARIA live | — | Tab navigation visível; screen reader anuncia updates |
| Remover rotas abandonadas (`/analises`, `/canais/visao-geral`, `/audio`) | — | 404 nas rotas antigas; navegação limpa |
| Unificar `/videos/postar` + `/videos/agendar` em `/canais` abas | — | Rotas removidas; funcionalidade nas abas |
| Corrigir `channel-tabs.css` link + adicionar `/text-to-speech` nav | — | Shell carrega CSS correto; TTS no menu |

### FASE 4 — NOVAS FUNCIONALIDADES (Semana 4+) — **APÓS ESTÁVEL**
- Real-time collaboration no editor de vídeo
- Webhooks YouTube/TikTok/Instagram para métricas automáticas
- Agendamento recorrente de publicações
- Biblioteca de assets com tags/IA
- Analytics preditivo / projeção de crescimento
- Integração n8n / workflows automação

### FASE 5 — PREPARAÇÃO PARA PRODUÇÃO (Contínuo)
- Build standalone + Dockerfile multi-stage
- CI/CD (GitHub Actions / Vercel) com testes + lint + typecheck
- Monitoramento (Sentry, Prometheus/Grafana, health checks)
- Documentação API (OpenAPI/Swagger)
- Runbooks de incidentes
- Load testing (k6) antes de launch

---

## 16. TAREFAS QUE PODEM SER EXECUTADAS EM PARALELO

**Após Fase 1 (Auth + Server Components + next.config):**
- ✅ OAuth state → DB
- ✅ TOKEN_ENCRYPTION_KEY fix
- ✅ Rate limiting
- ✅ Security headers
- ✅ HERMES_TOKEN forte
- ✅ Lazy three/GSAP
- ✅ Cache/dedupe fetch
- ✅ Error boundaries
- ✅ Upload validação
- ✅ Env vars produção

**Após Fase 2 (base estável):**
- ✅ CRUD Narration + Publication PUT + Paginação (3 tracks paralelos)
- ✅ Validação compartilhada Zod
- ✅ Dashboard/Analytics conectar API real (2 tracks)
- ✅ Bugs fetch/silent catch/fmt (3 tracks)
- ✅ next.image + remotePatterns
- ✅ Logging estruturado
- ✅ Menu mobile + Focus-visible + ARIA (3 tracks UX)
- ✅ Limpeza rotas abandonadas + unificar videos + corrigir nav (3 tracks)

---

## 17. TAREFAS QUE PRECISAM SER FEITAS EM SEQUÊNCIA

1. **Auth (User + Middleware)** → **AuthZ (Multi-tenancy)** → **Server Components** → **next.config.prod**
   - Cada passo depende do anterior para testar corretamente
2. **OAuth state DB** precisa de Auth (user context para associar state)
3. **Rate limiting por usuário** precisa de Auth (identificar requester)
4. **Testes** precisam de Auth + Server Components + next.config para ambiente real
5. **next.image** precisa de next.config com remotePatterns
6. **Conectar Dashboard/Analytics** precisa de Cache/dedupe (para não duplicar fetches)

---

## 18. PROMPTS INDIVIDUAIS PARA IMPLEMENTAR CADA GRUPO

> **Como usar:** Copie cada bloco abaixo e envie para um agente (Claude Code, Codex, etc.) com o contexto do repositório. Cada prompt é auto-contido e produz um deliverável verificável.

---

### PROMPT 1 — AUTH CRÍTICO (User + Middleware + Session)
```
Implemente autenticação completa no Staghorn (Next.js 14.2.5 App Router + Prisma SQLite).

REQUISITOS:
1. Adicione modelo User no prisma/schema.prisma com: id, email (unique, lowercase), passwordHash, name, role (admin/editor/viewer), tenantId?, createdAt, updatedAt
2. Crie middleware.js na raiz do app/ que valide JWT em cookie httpOnly (ou header Authorization) e anexe `request.user` às rotas protegidas
3. Rotas públicas: /, /api/oauth/*, /api/claude (token opcional), /api/nichos (pode ficar público se necessário)
4. TODAS as demais /api/** exigem autenticação (401 se ausente/inválido)
5. Login/Register páginas simples (ou use NextAuth se preferir, mas JWT próprio é mais leve)
6. Hash de senha com bcrypt (cost 12)
7. JWT assinado com HS256, expiração 24h, refresh token rotation opcional
8. Middleware deve funcionar em Edge Runtime (Next.js middleware)

EVIDÊNCIA DE CONCLUSÃO:
- `curl http://localhost:3001/api/channels` → 401
- `curl -H "Authorization: Bearer <token_valido>" http://localhost:3001/api/channels` → 200 com dados do tenant/user
- User A não vê canais do User B (teste com 2 usuários)
- `npm run build` passa
- Zero `console.error` de auth no dev server

ARQUIVOS A CRIAR/MODIFICAR:
- prisma/schema.prisma (model User + relations)
- middleware.js (na raiz app/ ou project root)
- lib/auth.js (helpers: hash, verify, signJWT, verifyJWT, getSession)
- app/api/auth/login/route.js, app/api/auth/register/route.js, app/api/auth/me/route.js
- app/login/page.js, app/register/page.js (UI mínima)
- Atualizar todas app/api/**/route.js para usar `request.user` (ou criar wrapper withAuth)

NÃO FAÇA: NextAuth.js, OAuth providers além do Google já existente, RBAC complexo além de role básico.
```

---

### PROMPT 2 — MULTI-TENANCY / AUTORIZAÇÃO
```
Implemente isolamento de dados por tenant/usuario no Staghorn.

REQUISITOS:
1. Adicione modelo Tenant no Prisma (id, name, slug unique, plan, createdAt)
2. User.tenantId → Tenant (relação opcional, mas enforced no middleware)
3. Todos modelos principais (Channel, Idea, AiAgent, Video, VideoProject, Publication, Metric, Narration, Conversation) já têm channelId ou userId — adicione tenantId onde faltar e crie índices compostos (tenantId, status)
4. Middleware: anexe `request.tenantId` e valide que usuário só acessa dados do próprio tenant
5. Prisma middleware (soft delete ou query filter) para adicionar `WHERE tenantId = ?` automaticamente em TODAS queries (findMany, findUnique, count, aggregate) — use `$extends` ou middleware Prisma
6. APIs de criação (POST) definem tenantId automaticamente do request.tenantId
7. Super-admin (role=admin sem tenant) pode acessar tudo — use para painel admin futuro

EVIDÊNCIA:
- Criar 2 tenants, 1 user cada, criar canais em cada
- User tenant A: GET /api/channels → só canais do tenant A
- User tenant A: POST /api/channels com channelId do tenant B → 403
- Prisma query log mostra `WHERE tenantId = '...'` em todas queries
- Zero vazamento cross-tenant em logs de integração

ARQUIVOS:
- prisma/schema.prisma (Tenant + tenantId nos models + índices)
- lib/prisma.js (extend com middleware de tenant filter)
- middleware.js (anexar tenantId)
- Testes de integração cruzada
```

---

### PROMPT 3 — SERVER COMPONENTS + BUNDLE OTIMIZAÇÃO
```
Migre o Staghorn para Server Components reais e remova three.js/GSAP do bundle global.

REQUISITOS:
1. Audite todos 43 arquivos com `'use client'` — remova onde não há interatividade real (event handlers, useState, useEffect, browser APIs)
2. Páginas que SÓ leem dados (Dashboard, Analytics, Nichos, Ideias listagem) → Server Components com data fetching direto no server (Prisma ou fetch interno)
3. Componentes puramente visuais (Cards, Badges, Charts SVG, Skeletons) → Server Components
4. ThreeBackground.js → lazy import dinâmico SÓ em `/` (Dashboard) com `next/dynamic` + `ssr: false`
5. mac-os-dock.jsx (GSAP) → lazy import SÓ onde usado (verificar se realmente usado)
6. fluid-particles-background, glow-card, liquid-glass-button, mac-os-dock, radial-orbital-timeline → remover se não usados (já auditados como abandonados) OU lazy import
7. next.config.js: `experimental: { optimizePackageImports: ['three', 'gsap'] }` + `webpack: (config) => { config.externals.push({ three: 'three', gsap: 'gsap' }) }` para CDN externo opcional
8. Verifique bundle com `@next/bundle-analyzer` — target: three/GSAP NÃO no main chunk de páginas que não usam

EVIDÊNCIA:
- `grep -r "use client" app components | wc -l` → < 15 (era 43)
- `@next/bundle-analyzer` mostra three.js só no chunk da página `/`
- `npm run build` passa
- Lighthouse Performance score > 80 (era ~50 por bundle JS)
- Dashboard carrega dados do server (view source mostra HTML com dados, não loading skeleton só)

ARQUIVOS:
- App Router pages: remover 'use client' + adicionar async data fetching
- components/ThreeBackground.js → export default dynamic(() => import('./ThreeBackground'), { ssr: false })
- components/ui/*.jsx abandonados → DELETE ou lazy
- next.config.js (config otimização)
- package.json: adicionar @next/bundle-analyzer devDep
```

---

### PROMPT 4 — NEXT.CONFIG.JS PRODUÇÃO + SECURITY HEADERS
```
Configure next.config.js completo para produção no Staghorn.

REQUISITOS:
1. output: 'standalone' para Docker
2. headers() async function com:
   - Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://api.anthropic.com https://generativelanguage.googleapis.com https://www.googleapis.com https://api.minimax.io; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
   - X-Frame-Options: DENY
   - X-Content-Type-Options: nosniff
   - Referrer-Policy: strict-origin-when-cross-origin
   - Permissions-Policy: camera=(), microphone=(), geolocation=()
   - Strict-Transport-Security: max-age=31536000; includeSubDomains; preload (só em prod)
3. images: { remotePatterns: [{ protocol: 'https', hostname: '**.ytimg.com' }, { protocol: 'https', hostname: '**.googleusercontent.com' }, { protocol: 'https', hostname: 'lh3.googleusercontent.com' }], formats: ['image/avif', 'image/webp'] }
4. compress: true
5. poweredByHeader: false
6. reactStrictMode: true
7. experimental: { optimizePackageImports: ['three', 'gsap', 'react-dropzone'] }
8. webpack: externals three/gsap para CDN (opcional)
9. async rewrites() para /api/health → health check endpoint

EVIDÊNCIA:
- `npm run build` gera `.next/standalone` funcional
- `docker build -t staghorn .` + `docker run -p 3000:3000 staghorn` roda
- `curl -I http://localhost:3000` mostra todos headers acima
- `next/image` funciona com thumbnails YouTube (teste em /canais)
- Lighthouse Best Practices > 90

ARQUIVO: next.config.js (substituir vazio atual)
```

---

### PROMPT 5 — OAUTH STATE PERSISTENTE + CRYPTO KEY FIX
```
Corrija OAuth Google (YouTube) no Staghorn: state persistente + rotação de chave segura.

REQUISITOS:
1. Substitua `globalThis Map` em lib/integrations/google-oauth.js por tabela Prisma `OAuthState` (id, state, codeVerifier, redirectTo, expiresAt, createdAt) + TTL 10min + cleanup job
2. TOKEN_ENCRYPTION_KEY obrigatória em .env.local (32 bytes base64) — falha no startup se ausente
3. Derivação de chave: PBKDF2(TOKEN_ENCRYPTION_KEY, salt='crouton-alpha:'+tenantId, 100k iters) → 32 bytes para AES-256-GCM
4. Rotação de chave: versão no ciphertext (v1, v2...) + re-encrypt job opcional
5. Nonce opcional mas recomendado para OAuth2 — adicionar se viável
6. Rate limit no /api/oauth/google/start (10/min por IP)

EVIDÊNCIA:
- Reiniciar server: fluxo OAuth completo ainda funciona (state recuperado do DB)
- Duas instâncias simultâneas: state válido em ambas (DB compartilhado)
- Mudar GOOGLE_CLIENT_SECRET não quebra tokens existentes (chave derivada de TOKEN_ENCRYPTION_KEY)
- `npm run build` passa
- Logs mostram cleanup de states expirados

ARQUIVOS:
- prisma/schema.prisma (model OAuthState)
- lib/integrations/google-oauth.js (rewrite state store + crypto)
- lib/prisma.js (cleanup job via setInterval ou cron)
- app/api/oauth/google/start/route.js (rate limit)
```

---

### PROMPT 6 — RATE LIMITING + CIRCUIT BREAKER
```
Implemente rate limiting em TODAS as rotas API + circuit breaker para APIs externas no Staghorn.

REQUISITOS:
1. lib/rate-limit.ts: sliding window log (Redis/Upstash se disponível, senão in-memory Map com cleanup) — key: `ip:path` ou `userId:path` se autenticado
2. Middleware global ou wrapper `withRateLimit(limit, windowMs)` aplicado em todas app/api/**/route.js
3. Defaults: 60 req/min para GET, 20 req/min para POST/PUT/DELETE, 10 req/min para /api/upload, 5 req/min para /api/oauth/*
4. Response headers: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
5. 429 com Retry-After header + JSON { error: 'Rate limited', retryAfter: seconds }
6. Circuit breaker em lib/integrations/http.js: failure threshold 5, timeout 30s, half-open 3 requests
7. Quota tracking YouTube: contador em IntegrationLog + alerta 80% quota diária
8. Anthropic/Minimax: circuit breaker independente por provider

EVIDÊNCIA:
- `for i in {1..70}; do curl -s -o /dev/null -w "%{http_code} " http://localhost:3001/api/channels; done` → 60x 200, depois 429
- Headers de rate limit presentes
- Simular 5 erros 5xx em youtube.js → circuit breaker abre → requests falham rápido por 30s → half-open recupera
- Logs mostram quota YouTube tracking
- Zero DoS viável em dev

ARQUIVOS:
- lib/rate-limit.ts (novo)
- lib/integrations/http.js (circuit breaker)
- middleware.js ou wrapper withRateLimit aplicado em todos route.js
- lib/integrations/youtube.js (quota tracking)
```

---

### PROMPT 7 — CACHE/DEDUPE FETCH + SWR
```
Implemente cache e deduplicação de fetch no frontend do Staghorn.

REQUISITOS:
1. Instale SWR (`npm i swr`) ou React Query (`@tanstack/react-query`)
2. Crie lib/client.ts com fetcher wrapper + config global (revalidateOnFocus: false, dedupingInterval: 2000)
3. Substitua TODOS `fetch('/api/...')` manuais em useEffect por `useSWR('/api/...', fetcher)` ou `useQuery`
4. Páginas problemáticas: /canais (4 fetches), /ideias (fetchAll repetido), /text-to-speech (4 paralelos), /nichos (busca repetida)
5. Mutations (POST/PUT/DELETE) usam `mutate` ou `queryClient.invalidateQueries` para atualizar cache
6. Loading states: `isLoading` do SWR → Skeleton; `error` → ErrorState
7. Prefetch em hover de links navegação (SWR: `preload`)

EVIDÊNCIA:
- Network tab: 0 fetches duplicados para mesmo endpoint em 2s
- /canais: 1 fetch inicial, busca debounced usa cache
- /text-to-speech: 1 fetch paralelo controlado (Promise.allSettled)
- Mutations atualizam UI instantaneamente (optimistic update opcional)
- Zero `console.error` de fetch

ARQUIVOS:
- lib/client.ts (novo: fetcher + SWR config)
- app/canais/page.js, app/ideias/page.js, app/text-to-speech/page.js, app/nichos/page.js (refactor)
- components usando fetch direto → usar hook custom useApi(path)
```

---

### PROMPT 8 — ERROR BOUNDARIES PRODUÇÃO
```
Adicione error boundaries de produção no Staghorn (Next.js App Router).

REQUISITOS:
1. app/error.js — boundary para erros em Server Components (mostra UI amigável + botão "Tentar novamente" que faz `window.location.reload()`)
2. app/global-error.js — boundary raiz (html/body) para erros no layout/root
3. app/not-found.js — 404 amigável com link para home + busca
4. app/api/health/route.js — GET retorna { status: 'ok', timestamp, version, checks: { db: true, redis?: true } }
5. Em lib/api.js safeHandler: adicionar requestId (crypto.randomUUID) no log + response header X-Request-ID
6. Error pages devem ser Server Components (sem 'use client') exceto botão reload

EVIDÊNCIA:
- `curl http://localhost:3001/rota-inexistente` → HTML not-found.js (não Next.js default)
- Forçar erro 500 em API (throw new Error) → error.js renderiza + log tem requestId
- `curl -I http://localhost:3001/api/health` → 200 + JSON health
- `npm run build` passa
- Zero páginas quebradas em dev

ARQUIVOS:
- app/error.js, app/global-error.js, app/not-found.js (novos)
- app/api/health/route.js (novo)
- lib/api.js (safeHandler + requestId)
```

---

### PROMPT 9 — TESTES AUTOMATIZADOS
```
Implemente suite de testes no Staghorn (Jest + React Testing Library + Supertest).

REQUISITOS:
1. `npm i -D jest @types/jest ts-jest @testing-library/react @testing-library/jest-dom supertest jest-environment-node`
2. jest.config.ts: testEnvironment: 'node' para API, 'jsdom' para components; setupFilesAfterEnv; moduleNameMapper para @/
3. Testes API (supertest): 
   - Auth: login → token → acesso protegido; sem token → 401
   - Tenant isolation: user A não vê dados user B
   - CRUD canais/ideias/agentes: create/read/update/delete + validações
   - Rate limiting: 61st request → 429
4. Testes Componentes (RTL):
   - ChannelTabs: 4 abas renderizam, switch funciona
   - IdeaForm: validação título obrigatório, stage picker
   - AgentForm: validação nome + instructions
   - Skeleton/EmptyState/ErrorState: renderizam corretamente
5. Testes Integração: fluxo OAuth start→callback→status
6. CI: GitHub Actions workflow (lint → typecheck → test → build)
7. Coverage target: 60% statements, 50% branches

EVIDÊNCIA:
- `npm test` passa (ou `npm run test:ci` em CI)
- Coverage report gerado
- GitHub Actions verde em PR
- Zero flaky tests (rodar 3x)

ARQUIVOS:
- jest.config.ts, jest.setup.ts
- __tests__/api/**/*.test.ts
- __tests__/components/**/*.test.tsx
- .github/workflows/ci.yml
```

---

### PROMPT 10 — UPLOAD SEGURO + VALIDAÇÃO
```
Corrija /api/upload no Staghorn: validação real, rate limit, storage seguro.

REQUISITOS:
1. Magic bytes validation: `file-type` npm package — permitir só video/mp4, video/webm, image/jpeg, image/png, image/webp
2. Rate limit: 5 uploads/min por usuário (usar rate limiter do Prompt 6)
3. Sanitização nome: `safeName` já existe — manter + adicionar UUID prefix
4. Storage: NÃO em public/uploads/ (servido estaticamente). Opções:
   - Local: armazenar fora do web root (ex: /data/uploads/) + rota assinada para download
   - S3/R2: presigned URL upload direto do cliente (preferível para produção)
   - Para MVP: local fora public + rota `/api/files/[id]` com auth + range requests para vídeo
5. Tamanho: manter 1GB vídeo / 10MB imagem + adicionar chunked upload para >100MB (resumable)
6. Scan antivírus opcional (ClamAV) se viável
7. Metadados salvos no Prisma: VideoAsset ou novo model Upload (id, filename, mime, size, path, userId, tenantId, status, createdAt)

EVIDÊNCIA:
- Upload .exe → 400 "Invalid file type"
- Upload 2GB → 413 "File too large"
- 6 uploads rápidos → 429 rate limited
- Arquivo NÃO acessível via URL direta sem auth
- Vídeo 500MB faz seek/buffer corretamente (range requests)
- Prisma tem registro do upload com metadados

ARQUIVOS:
- app/api/upload/route.js (rewrite completo)
- app/api/files/[id]/route.js (nova: download assinado + range)
- prisma/schema.prisma (model Upload ou estender VideoAsset)
- lib/integrations/http.js (chunked upload helper se necessário)
```

---

### PROMPT 11 — ENV VARS PRODUÇÃO + SEGREDOS FORTES
```
Popule .env.local com segredos reais de produção e valide startup.

REQUISITOS:
1. .env.local deve ter (valores reais, não placeholders):
   - ANTHROPIC_API_KEY (sk-ant-...)
   - YOUTUBE_API_KEY (AIza...)
   - GOOGLE_CLIENT_ID (xxx.apps.googleusercontent.com)
   - GOOGLE_CLIENT_SECRET (GOCSPX-...)
   - GOOGLE_OAUTH_REDIRECT_URI (https://seu-dominio.com/api/oauth/google/callback)
   - GOOGLE_OAUTH_SCOPES (https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly)
   - TOKEN_ENCRYPTION_KEY (openssl rand -base64 32)
   - HERMES_API_TOKEN (openssl rand -base64 32)
   - DATABASE_URL (file:./prisma/prod.db ou PostgreSQL)
   - NEXTAUTH_SECRET (openssl rand -base64 32) — se usar NextAuth
2. lib/env-validation.ts: `validateEnv()` chamado no topo de lib/prisma.js e middleware.js — falha rápido se obrigatórias ausentes
3. .env.local.example atualizado com todas vars + descrição
4. .gitignore garante .env.local nunca commitado

EVIDÊNCIA:
- `node -e "require('./lib/env-validation')"` → exit 0
- `npm run dev` inicia sem warnings de env missing
- `/api/nichos` retorna dados reais YouTube (não 503)
- `/api/claude` autentica com HERMES_API_TOKEN real
- OAuth Google fluxo completo funciona (YouTube connect)

ARQUIVOS:
- .env.local (valores reais — NÃO COMMITAR)
- .env.local.example (atualizado)
- lib/env-validation.ts (novo)
- lib/prisma.js, middleware.js (import validateEnv no topo)
```

---

### PROMPT 12 — CRUD COMPLETOS + PAGINAÇÃO + VALIDAÇÃO COMPARTILHADA
```
Complete CRUDs faltantes, adicione paginação e validação Zod compartilhada no Staghorn.

REQUISITOS:
1. Narration: crie app/api/narrations/[id]/route.js com GET/PUT/DELETE
2. Publication: adicione PUT em app/api/publications/[id]/route.js
3. Paginação: TODAS listagens (channels, agents, ideas, videos, video-projects, publications, narrations, conversations) aceitam `?page=1&limit=20` (default 20, max 100) + retornam headers `X-Total-Count`, `X-Page`, `X-Limit` + body { data, meta: { total, page, limit, totalPages } }
4. Validação Zod: crie lib/validators.ts com schemas compartilhados (ChannelSchema, IdeaSchema, AgentSchema, VideoSchema, PublicationSchema, NarrationSchema) — use em TODOS route.js POST/PUT
5. Padronize erro 400: { error: 'Validation failed', issues: zError.flatten().fieldErrors }
6. Cursor pagination opcional para datasets grandes (after/before)

EVIDÊNCIA:
- `curl "/api/channels?page=2&limit=5"` → meta correto + 5 itens
- POST /api/narrations/[id] com body inválido → 400 com issues detalhados
- PUT /api/publications/[id] atualiza agendamento
- Schemas Zod reutilizados em frontend (IdeaForm, AgentForm, etc.)
- Zero validação manual duplicada

ARQUIVOS:
- app/api/narrations/[id]/route.js (novo)
- app/api/publications/[id]/route.js (add PUT)
- lib/validators.ts (novo: schemas Zod)
- Todos app/api/**/route.js listagens (add paginação)
- Todos app/api/**/route.js mutations (use validators)
```

---

### PROMPT 13 — CONECTAR DASHBOARD/ANALYTICS À API REAL
```
Remova hardcoded do Dashboard e Analytics; conecte às APIs reais.

REQUISITOS:
1. app/page.js (Dashboard): remova kpi hardcoded; use SWR `/api/analytics?range=30d` → mostra videosPublished, views, subscribers, watchTime
2. app/analytics/page.js: remova TODOS dados hardcoded; use SWR `/api/analytics?range=30d&channelId=...` para KPIs + séries temporais + top videos
3. /api/analytics/route.js: já existe — verifique se retorna formato esperado (se não, ajuste)
4. lib/format.ts: mova `fmtCount`, `fmtDuration`, `timeAgo` para shared (já existe em components/system.js — unificar)
5. Loading: Skeleton durante fetch; ErrorState se falhar
6. Filtros: período (7d/30d/90d), canal selector

EVIDÊNCIA:
- Dashboard mostra números reais do banco (não zeros)
- Analytics page: gráficos populados, filtros funcionam
- Zero `console.error` de `fmt is not defined`
- Network tab: 1 fetch `/api/analytics` por page load
- `npm run build` passa

ARQUIVOS:
- app/page.js, app/analytics/page.js (refactor)
- app/api/analytics/route.js (ajustar response se necessário)
- lib/format.ts (novo ou mover de components/system.js)
- components/system.js (remover fmt duplicado)
```

---

### PROMPT 14 — CORREÇÕES DE BUGS FRONTEND (fmt, fetch frágil, silent catch)
```
Corrija 3 bugs específicos no frontend do Staghorn.

REQUISITOS:
1. app/analytics/page.js:55,58 — importe `fmt` de `@/lib/format` (ou defina local) — ou remova uso se lista vazia
2. app/canais/page.js:127,153 — wrap fetch em try/catch EXTERNO ao .then: `try { const r = await fetch(...); ... } catch (e) { setError(e.message) }` — capture NetworkError
3. app/agentes/[id]/page.js:70 — substitua `.catch(console.error)` por `.catch(err => { toast.error('Falha ao carregar mensagens'); console.error(err) })` — use useToast

EVIDÊNCIA:
- `npm run dev` → zero ReferenceError no console
- Desconectar rede → /canais mostra ErrorState com "Tentar novamente"
- /agentes/[id] com API down → toast de erro visível
- `npm run build` passa

ARQUIVOS:
- app/analytics/page.js, app/canais/page.js, app/agentes/[id]/page.js
```

---

### PROMPT 15 — NEXT.IMAGE + REMOTE PATTERNS
```
Configure next/image e otimização de thumbnails YouTube no Staghorn.

REQUISITOS:
1. next.config.js: images.remotePatterns já no Prompt 4 — confirmar ativo
2. Substitua TODOS `<img src={...} loading="lazy" />` por `<Image src={...} alt={...} width={...} height={...} loading="lazy" placeholder="blur" blurDataURL="data:..." />`
3. Lugares: app/canais/page.js (thumbnails canal), components/ChannelOverview.js (avatar), app/nichos/page.js (thumbnails vídeo), app/videos/postar/page.js (preview)
4. Para URLs externas YouTube: use `unoptimized={true}` se next/image não suportar domínio (mas remotePatterns resolve)
5. Blur placeholder: gere base64 tiny version ou use `placeholder="empty"` para evitar layout shift

EVIDÊNCIA:
- Lighthouse: "Properly size images" + "Serve images in next-gen formats" passam
- Network tab: thumbnails servidos via `/_next/image?url=...` com width/quality otimizados
- Zero layout shift (CLS < 0.1)
- `npm run build` passa

ARQUIVOS:
- next.config.js (confirmar remotePatterns)
- app/canais/page.js, components/ChannelOverview.js, app/nichos/page.js, app/videos/postar/page.js
```

---

### PROMPT 16 — LOGGING ESTRUTURADO + REQUEST ID
```
Implemente logging estruturado (pino) + request IDs no Staghorn.

REQUISITOS:
1. `npm i pino pino-pretty`
2. lib/logger.ts: `export const logger = pino({ level: process.env.LOG_LEVEL || 'info', transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty' } : undefined })`
3. Middleware: gere `requestId = crypto.randomUUID()` → anexe em `request.headers['x-request-id']` + `logger.child({ requestId })`
4. lib/api.js safeHandler: use logger.child({ requestId }) — log error com `err.requestId = requestId`
5. Logs JSON em produção (stdout) — compatível com Datadog/Elastic/Splunk
6. Níveis: info (request/response), warn (4xx), error (5xx), debug (query params)
7. Não loggar segredos (tokens, passwords) — sanitize em serializer

EVIDÊNCIA:
- `curl /api/channels` → log JSON com requestId, method, path, status, duration
- Erro 500 → log error com stack + requestId correlacionado
- `grep requestId logs/*.log` mostra trace completo de uma request
- Zero segredos em logs
- Performance: < 1ms overhead por request

ARQUIVOS:
- lib/logger.ts (novo)
- middleware.js (requestId + logger child)
- lib/api.js (safeHandler usa logger)
- package.json (pino deps)
```

---

### PROMPT 17 — UX: MENU MOBILE + FOOCUS + ARIA + NAV LIMPA
```
Corrija UX crítico: menu mobile, focus-visible, ARIA, navegação limpa no Staghorn.

REQUISITOS:
1. components/Shell.js: adicione hamburger menu (SVG) + state `isMobileOpen` + sidebar `transform-x-full` → `transform-x-0` em mobile (< 768px) — use `useMediaQuery` hook ou CSS media query
2. CSS global (app/globals.css): `:focus-visible { outline: 2px solid var(--lime); outline-offset: 2px; }` para TODOS botões, links, inputs
3. Skip link: `<a href="#main" className="sr-only focus:not-sr-only">Pular para conteúdo principal</a>` no topo do layout
4. ARIA live regions: `<div aria-live="polite" id="toast-region" />` para toasts; `aria-live="assertive"` para erros críticos
5. Shell.js:37 — remover link quebrado `channel-tabs.css` (não existe)
6. Shell.js: adicionar `/text-to-speech` na sidebar com ícone de microfone
7. Remover rotas abandonadas: DELETE app/analises/, app/canais/visao-geral/, app/audio/ (ou implementar audio se viável)
8. Unificar: DELETE app/videos/postar/, app/videos/agendar/ — funcionalidade já nas abas de /canais

EVIDÊNCIA:
- Mobile (Chrome DevTools device toolbar): hamburger abre/fecha sidebar
- Tab navigation: focus visível em todos elementos interativos
- Screen reader (NVDA/VoiceOver): anuncia toasts, erros, skip link funciona
- `npm run build` passa (rotas removidas não quebram imports)
- Navegação lateral limpa, consistente, sem links quebrados

ARQUIVOS:
- components/Shell.js (hamburger, mobile state, nav links, aria-live)
- app/globals.css (focus-visible, skip link styles)
- app/layout.js (skip link)
- DELETE: app/analises/, app/canais/visao-geral/, app/audio/, app/videos/postar/, app/videos/agendar/
- Atualizar imports que referenciem rotas deletadas
```

---

### PROMPT 18 — LIMPEZA: COMPONENTES ABANDONADOS + ÓRFÃOS + BUILD PROD
```
Remova código morto, órfãos e configure build de produção real no Staghorn.

REQUISITOS:
1. DELETE componentes nunca importados (auditados):
   - components/channels/ChannelQuickPost.js
   - components/channels/ChannelVideosPanel.js
   - components/channels/ChannelSchedulePanel.js
   - components/ui/fluid-particles-background.jsx
   - components/ui/glow-card.jsx
   - components/ui/liquid-glass-button.jsx
   - components/ui/mac-os-dock.jsx
   - components/ui/radial-orbital-timeline.jsx
2. DELETE órfãos raiz: pub.json, pub2.json, qa.json, rev.json
3. .gitignore: confirmar cobertura .env*, prisma/*.db, .next/, node_modules/, .claude/logs/
4. Dockerfile multi-stage:
   - Stage 1: builder (node:20-alpine, npm ci, npm run build)
   - Stage 2: runner (node:20-alpine, copy standalone + public + .next/static)
   - Non-root user, healthcheck `/api/health`
5. .dockerignore: node_modules, .next, .git, .env*, *.log, coverage
6. README.md: atualizar para refletir estado real (auth, banco, APIs, não mais "demo sem banco")

EVIDÊNCIA:
- `grep -r "ChannelQuickPost\|ChannelVideosPanel\|ChannelSchedulePanel\|fluid-particles\|glow-card\|liquid-glass-button\|mac-os-dock\|radial-orbital" --include="*.js" --include="*.jsx" .` → 0 resultados (exceto os arquivos deletados)
- `ls pub*.json qa.json rev.json` → "No such file"
- `docker build -t staghorn . && docker run -p 3000:3000 staghorn` → healthcheck passa
- `npm run build` → `.next/standalone` funcional
- README.md descreve auth, multi-tenant, APIs reais

ARQUIVOS:
- DELETE 8 arquivos components/
- DELETE 4 arquivos raiz
- Dockerfile, .dockerignore (novos)
- README.md (rewrite)
- .gitignore (verificar)
```

---

## RESUMO FINAL

**Estado:** Sistema com **base técnica sólida** (schema, APIs, componentes, OAuth bem feito) mas **zero segurança de produção** e **arquitetura frontend inversa** (tudo Client Component). 

**Caminho crítico:** Auth → Multi-tenancy → Server Components → Config Produção → Rate Limit/Cache/Tests → Features completas → Polish.

**Esforço estimado:** 4-6 semanas para produção mínima com 1-2 devs full-stack experientes em Next.js/Prisma.

**Risco maior:** Tentar adicionar features antes de corrigir Auth + Server Components + Config Produção — cria débito técnico exponencial.