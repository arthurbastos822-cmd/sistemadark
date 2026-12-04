# Decisões Arquiteturais — Fase 1: Autenticação e Autorização

## Data
2026-12-03

## Escopo
Implementar base segura de autenticação e autorização (Fase 1 da auditoria).

## Decisões

### 1. Sessão stateless via cookie criptografado (sem JWT externo)
- Motivo: evitar dependência de biblioteca de terceiros (`jsonwebtoken`), funcionar no Edge Runtime do Next.js middleware, ser mais seguro contra XSS (httpOnly + signed).
- Algoritmo: HMAC-SHA256 via `crypto.createHmac` nativo do Node.
- Payload do token: `{ sub, role, tenantId, exp }` base64url + signature.
- Cookie: `_session`, httpOnly, secure (prod), sameSite=lax, path=/, maxAge=24h.
- Vantagem: zero storage server-side necessário; stateless escala horizontalmente.
- Desvantagem: logout requer invalidação client-side apenas (não server-side). Aceitável para MVP.

### 2. Middleware em JS (edge compatible)
- Arquivo: `middleware.js` na raiz do projeto (raiz Next.js não precisa estar dentro de `app/`).
- Usa `NextRequest`/`NextResponse` compatível com Edge.
- Extrai usuário do cookie e injeta em `request.auth = { user, sessionId }`.
- Rotas protegidas exigem auth; rotas públicas listadas explicitamente.

### 3. Modelos Prisma modificados
- Adicionado modelo `User`: id, email (unique lowercase), passwordHash?, name, role (admin/editor), createdAt, updatedAt.
- Modelos principais adicionam `userId String?` + índice: Channel, Idea, AiAgent, Video, VideoProject, Publication, Narration, Message, Conversation, Metric, IntegrationLog, ChannelCredential, SearchHistory, ApiCache, OAuthState.
- Relações: `User.channels[]`, `User.ideas[]`, etc.
- Migração: adiciona coluna nullable → dados existentes não quebram.

### 4. Roteamento público vs privado
Públicas (não exigem auth):
- `/api/oauth/google/*`
- `/api/health`
- `/api/diagnose` (protegido por HERMES_API_TOKEN no futuro; permanece como está)
- Páginas estáticas: `/login`, `/register` (se existirem)

Privadas (exigem auth):
- Todas as outras rotas `/api/**` que retornam/modificam dados do usuário
- Todas as páginas que exibem dados privados (canais, ideias, agentes, etc.)

### 5. Isolamento de dados (multi-tenant implícito)
- Cada resource tem `userId String?` → queries filtram por `userId` automaticamente.
- Admin pode ver tudo (role=admin passa flag `allTenants`).
- Middleware injeta `request.user` e middleware filtra queries se implementado no prisma extend.

### 6. Testes
- jest + supertest para rotas API.
- Cobertura: 401 sem token, 403 com token errado, acesso próprio OK, dados alheios bloqueados.
- Setup: banco SQLite em memória ou fixture isolada.

### 7. Non-goals (explícitos)
- Server Components (fase seguinte)
- Rate limiting (fase seguinte)
- Refatoração visual (fase seguinte)
- Novas funcionalidades (foco em segurança)
- Otimização de bundle (fase seguinte)
- Mudanças cosméticas (foco em lógica)

## Arquivos criados/modificados
Criados:
- `lib/auth.js` — funções de sessão
- `lib/auth.test.js` — testes unitários de auth
- `__tests__/auth-routes.test.js` — testes de integração de rotas
- `prisma/migrations/0001_add_users_and_user_id/*/migration.sql`
- `middleware.js` — proteção de rotas

Modificados:
- `prisma/schema.prisma` — modelos User + userId nos principais
- `app/api/channels/route.js` — uso de request.auth
- `app/api/channels/[id]/route.js` — uso de request.auth
- `app/api/ideas/route.js` — uso de request.auth
- `app/api/ideas/[id]/route.js` — uso de request.auth
- `app/api/agents/route.js` — uso de request.auth
- `app/api/agents/[id]/route.js` — uso de request.auth
- `app/api/videos/route.js` — uso de request.auth
- `app/api/videos/[id]/route.js` — uso de request.auth
- `app/api/publications/route.js` — uso de request.auth
- `app/api/narrations/route.js` — uso de request.auth
- `app/api/video-projects/route.js` — uso de request.auth
- `app/api/conversations/route.js` — uso de request.auth
- `app/api/integrations/route.js` — uso de request.auth
- `app/api/upload/route.js` — uso de request.auth
- `.env.local.example` — novas vars de auth

## Critérios de aceite
- [ ] `npm run build` passa sem erros
- [ ] `npm test` passa todos os testes de auth
- [ ] GET /api/channels sem cookie → 401
- [ ] GET /api/channels com cookie válido → 200 com dados do usuário
- [ ] GET /api/channels com cookie de outro usuário → 403 ou 200 vazio (sem dados alheios)
- [ ] DELETE /api/channels/:id sem auth → 401
- [ ] DELETE /api/channels/:id com auth mas canal de outro usuário → 403/404
- [ ] OAuth fluxo Google continua funcionando
- [ ] Migration aplicado com sucesso
- [ ] Seed de dev populado sem credenciais reais

## Riscos conhecidos
- Cookie security depende de `secure: true` em HTTPS (ignorado em localhost dev). Aceitável.
- Token refresh não implementado (stateless). Aceitável para fase 1.
- Logout depende de cliente limpar cookie (não há blacklisting server-side). Aceitável para MVP.
