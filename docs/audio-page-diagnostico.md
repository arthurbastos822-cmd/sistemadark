# Diagnóstico da Página de Áudio (`/audio`)

## Estado Atual

A página `app/audio/page.js` é **apenas um placeholder/demo local** que simula geração de narração **sem integração com o backend real**.

### O que existe (mock/local):

1. **Formulário local** com campos: Título, Canal, Provedor (ElevenLabs/MiniMax/Play.ht), Voz, Velocidade (0.5x-2x), Tom/Estilo
2. **Roteiro** (textarea livre)
3. **Histórico simulado** em estado local (`useState`) - não persiste
4. **Waveform preview** visual apenas (CSS animado)
5. **Player simulado** com barra de progresso fake
6. **Geração mockada** via `setTimeout(1800ms)` retornando duração aleatória

### O que NÃO existe (backend necessário):

| Recurso | Status | Necessário para produção |
|---------|--------|--------------------------|
| API de criação de narração | ✅ `/api/narrations` POST | Conectar formulário |
| API de listagem de narrações | ✅ `/api/narrations` GET (com paginação) | Carregar histórico real |
| API de detalhe de narração | ✅ `/api/narrations/[id]` GET | Reprodução/edição |
| API de atualização | ✅ `/api/narrations/[id]` PUT | Editar/regenerar |
| API de exclusão | ✅ `/api/narrations/[id]` DELETE | Limpar histórico |
| Geração real via ElevenLabs | ✅ `lib/elevenlabs.js` | Backend já tem integração |
| Validação de voz/modelo | ✅ `lib/elevenlabs.js:validateConfig` | Usar validação existente |
| Seleção de canais do usuário | ✅ `/api/channels` | Substituir input texto por select |
| Persistência de histórico | ✅ Prisma `Narration` model | Usar banco real |

## Componentes Reutilizáveis Disponíveis

| Componente | Localização | Uso potencial |
|------------|-------------|---------------|
| `PostVideoForm` | `components/videos/PostVideoForm.js` | Referência de fluxo completo (upload + validação + submit + loading + erro) |
| `Shell` + `ToastHost` | `components/Shell.js` + `components/UI.js` | Layout e notificações (já usados) |
| `SelectField`, `TextField` | `components/system.js` | Substituir inputs nativos |
| `ConfirmDialog` | `components/system.js` | Confirmações (ex: regenerar, excluir) |
| `StatusBadge` | `components/system.js` | Status da narração |
| `Progress` / `Skeleton` | `components/system.js` | Loading states |
| `apiGet`, `apiPost`, `apiPut` | `lib/client.js` | Chamadas API tipadas |

## APIs Existentes (prontas para uso)

### Narrações
- `GET /api/narrations` - Lista com paginação, filtros `channelId`, `ideaId`, `voices`
- `POST /api/narrations` - Cria narração (campos: title, text, voice, model, channelId, ideaId, generate)
- `GET /api/narrations/[id]` - Detalhe com ownership
- `PUT /api/narrations/[id]` - Atualiza (title, text, voice, model, settings, status, channelId, ideaId, generate)
- `DELETE /api/narrations/[id]` - Exclui com ownership

### Canais (para select no formulário)
- `GET /api/channels` - Lista canais do usuário com `connectionStatus`

## Gaps para Implementação Completa

### 1. Conectar formulário ao backend
- Substituir `canal` (input text) por `SelectField` carregando `/api/channels`
- Substituir geração mock por chamada `POST /api/narrations` com `{ generate: true }`
- Usar `apiPost` de `lib/client.js` com loading state

### 2. Carregar histórico real
- No `useEffect` inicial, chamar `GET /api/narrations?page=1&limit=20`
- Renderizar lista real com `StatusBadge` (draft/generating/done/failed)
- Adicionar paginação (botões "Carregar mais" ou scroll infinito)

### 3. Player de áudio real
- Quando status === 'done', usar `narration.audioPath` para `<audio>` nativo
- Controles reais: play/pause, seek, volume
- Remover waveform fake

### 4. Ações por item do histórico
- Botão "Reproduzir" (usa audioPath)
- Botão "Editar" (abre modal com PUT /api/narrations/[id])
- Botão "Regenerar" (PUT com generate=true)
- Botão "Excluir" (DELETE com ConfirmDialog)

### 5. Validações
- Reutilizar `lib/validators.js`: `requiredString`, `enumValue` (voice), `positiveInt` (velocidade)
- Validar voice contra lista do ElevenLabs (`GET /api/narrations?voices`)

## Escopo Mínimo para MVP Funcional

| Fase | Tarefa | Esforço estimado |
|------|--------|------------------|
| 1 | Conectar formulário → POST /api/narrations | 2-3h |
| 2 | Carregar histórico → GET /api/narrations | 1-2h |
| 3 | Player de áudio real (HTML5 `<audio>`) | 1-2h |
| 4 | Ações CRUD por item (editar/excluir/regenerar) | 2-3h |
| 5 | Paginação + loading states + erros | 1-2h |
| **Total** | **MVP completo** | **~7-12h** |

## Decisão Recomendada

**Não implementar na Fase 4**. O backend de narrações está **completo e funcional** (CRUD + geração ElevenLabs + paginação + ownership). A página `/audio` precisa apenas de **frontend** para consumir essas APIs.

Recomendo criar uma **issue/tarefa separada** "Conectar Voiceover Studio ao backend de narrações" para ser trabalhada em sprint dedicado de frontend, reutilizando os padrões já estabelecidos em `PostVideoForm`.