import { requestJson, IntegrationError, logIntegration } from './http'

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const DEFAULT_MODEL = 'claude-3-5-sonnet-latest'
const DEFAULT_FREELLM_URL = 'http://127.0.0.1:31415/v1/chat/completions'
const FREELLM_URL = process.env.FREELLM_API_URL || DEFAULT_FREELLM_URL
const MOCK_DISCLAIMER = 'Resposta gerada em modo demonstração. Configure FREELLM_API_KEY ou ANTHROPIC_API_KEY para usar o modelo real.'

function anthropicKey() {
  return String(process.env.ANTHROPIC_API_KEY || '').trim()
}

export function hasAiKey() {
  return Boolean(process.env.FREELLM_API_KEY || anthropicKey())
}

export function hasFreellmKey() {
  return Boolean(String(process.env.FREELLM_API_KEY || '').trim())
}

// Base do servidor compatível com OpenAI (sem o sufixo /chat/completions).
export function freellmBaseUrl() {
  return FREELLM_URL.replace(/\/+chat\/completions\/?$/i, '').replace(/\/+$/, '')
}

export function getPreferredAiConfig() {
  if (hasFreellmKey()) return { provider: 'freellm api', model: 'auto' }
  if (anthropicKey()) return { provider: 'anthropic', model: DEFAULT_MODEL }
  return { provider: 'mock', model: 'mock-local' }
}

// Resumo síncrono (sem rede) usado pela UI e por outras integrações.
export function getAiConnectionSummary() {
  const provider = hasFreellmKey() ? 'freellm api' : (anthropicKey() ? 'anthropic' : 'mock')
  return {
    provider,
    configured: provider !== 'mock',
    online: provider === 'mock' ? false : null,
    model: provider === 'freellm api' ? 'auto' : (provider === 'anthropic' ? DEFAULT_MODEL : 'mock-local'),
    url: provider === 'freellm api' ? freellmBaseUrl() : null,
  }
}

// Modelo FreeLLM efetivo para um agente. Modelos Claude não existem no
// roteador FreeLLM, então caem em "auto".
function freellmModelFor(agent) {
  const model = String(agent?.model || '').trim()
  if (!model || model === 'mock-local' || model.startsWith('claude')) return 'auto'
  return model
}

// Decide qual provedor realmente atende a chamada. A presença da chave
// FreeLLM tem prioridade; se o agente aponta para Anthropic mas só existe
// chave FreeLLM, usamos FreeLLM em vez de falhar.
function resolveProvider(agent) {
  const isMockProvider = agent?.apiProvider === 'mock' || agent?.model === 'mock-local'
  if (isMockProvider) return 'mock'
  const free = hasFreellmKey()
  const anthropic = Boolean(anthropicKey())
  if (agent?.apiProvider === 'freellm api') {
    if (free) return 'freellm'
    return anthropic ? 'anthropic' : 'mock'
  }
  if (anthropic) return 'anthropic'
  if (free) return 'freellm'
  return 'mock'
}

function agentSystemPrompt(agent) {
  const lines = [
    `Você é ${agent.name}, um agente de IA${agent.role ? ` com a função de ${agent.role}` : ''}.`,
    agent.description ? `Descrição: ${agent.description}` : '',
    agent.objective ? `Objetivo principal: ${agent.objective}` : '',
    agent.personality ? `Personalidade: ${agent.personality}` : '',
    agent.tone ? `Tom de voz: ${agent.tone}` : '',
    agent.language ? `Idioma das respostas: ${agent.language}` : 'Idioma das respostas: pt-BR',
    agent.instructions ? `Instruções principais:\n${agent.instructions}` : '',
    agent.rules ? `Regras obrigatórias:\n${agent.rules}` : '',
    agent.allowedTopics ? `Assuntos permitidos: ${agent.allowedTopics}` : '',
    agent.forbiddenTopics ? `Assuntos proibidos (recuse educadamente): ${agent.forbiddenTopics}` : '',
    agent.responseFormat ? `Formato de resposta preferido: ${agent.responseFormat}` : '',
    'Responda de forma útil, segura e objetiva. Nunca invente dados que não estejam no contexto.',
  ]
  return lines.filter(Boolean).join('\n\n')
}

async function callAnthropic({ system, messages, model = DEFAULT_MODEL, maxTokens = 1200, temperature = 0.7, provider = 'anthropic' }) {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new IntegrationError('ANTHROPIC_API_KEY não configurada.', { code: 'MISSING_KEY', provider })
  const started = Date.now()
  try {
    const { body } = await requestJson(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ model, max_tokens: maxTokens, temperature, system, messages }),
    }, { timeoutMs: 60000, retries: 1, provider })
    const content = (body?.content || []).map(block => block.text || '').join('').trim()
    if (!content) throw new IntegrationError('O modelo retornou uma resposta vazia.', { provider })
    await logIntegration({ provider, action: 'chat', status: 'ok', durationMs: Date.now() - started })
    return { content, model: body?.model || model, provider, mock: false }
  } catch (error) {
    await logIntegration({ provider, action: 'chat', status: 'error', message: error.message, durationMs: Date.now() - started })
    throw error
  }
}

async function callFreellm({ system, messages, model = 'auto', maxTokens = 1200, temperature = 0.7, provider = 'freellm api' }) {
  const key = String(process.env.FREELLM_API_KEY || '').trim()
  if (!key) throw new IntegrationError('FREELLM_API_KEY não configurada.', { code: 'MISSING_KEY', provider })
  const started = Date.now()
  try {
    const { body } = await requestJson(FREELLM_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: system },
          ...messages
        ],
        max_tokens: maxTokens,
        temperature,
      }),
    }, { timeoutMs: 60000, retries: 1, provider })
    const content = body?.choices?.[0]?.message?.content?.trim()
    if (!content) throw new IntegrationError('O modelo retornou uma resposta vazia.', { provider })
    await logIntegration({ provider, action: 'chat', status: 'ok', durationMs: Date.now() - started })
    return { content, model: body?.model || model, provider, mock: false }
  } catch (error) {
    await logIntegration({ provider, action: 'chat', status: 'error', message: error.message, durationMs: Date.now() - started })
    throw error
  }
}

async function callPreferred({ system, messages, model = DEFAULT_MODEL, maxTokens = 1200, temperature = 0.7 }) {
  if (hasFreellmKey()) {
    return callFreellm({ system, messages, model: 'auto', maxTokens, temperature })
  }
  return callAnthropic({ system, messages, model, maxTokens, temperature })
}

export async function listFreellmModels() {
  const key = String(process.env.FREELLM_API_KEY || '').trim()
  if (!key) throw new IntegrationError('FREELLM_API_KEY não configurada.', { code: 'MISSING_KEY', provider: 'freellm api' })
  const { body } = await requestJson(`${freellmBaseUrl()}/models`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${key}` },
  }, { timeoutMs: 8000, retries: 0, provider: 'freellm api' })
  const list = Array.isArray(body?.data) ? body.data : []
  return list
    .filter(model => model && model.id && model.available !== false)
    .map(model => ({
      id: model.id,
      name: model.name || model.id,
      contextWindow: model.context_window || model.context_length || null,
      available: model.available !== false,
    }))
}

export async function testFreellmConnection(model = 'auto') {
  const started = Date.now()
  if (!hasFreellmKey()) {
    return { ok: false, mode: 'mock', latencyMs: 0, message: 'FREELLM_API_KEY não configurada no servidor.' }
  }
  try {
    const result = await callFreellm({
      system: 'Responda apenas "ok".',
      messages: [{ role: 'user', content: 'ping' }],
      model: model || 'auto',
      maxTokens: 8,
      temperature: 0,
    })
    return {
      ok: true,
      mode: 'live',
      provider: 'freellm api',
      model: result.model,
      latencyMs: Date.now() - started,
      message: `Conexão validada com ${result.model}.`,
    }
  } catch (error) {
    return { ok: false, mode: 'live', provider: 'freellm api', latencyMs: Date.now() - started, message: error.message }
  }
}

function extractJson(text) {
  if (!text) return null
  const cleaned = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim()
  try { return JSON.parse(cleaned) } catch {}
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)) } catch {}
  }
  return null
}

function mockChatReply(agent, userText) {
  const text = String(userText || '').trim()
  const topic = text.length > 140 ? text.slice(0, 140) + '…' : text
  const lines = [
    `**${agent.name}** · ${agent.role || 'Agente de IA'}`,
    '',
    `Recebi sua mensagem: “${topic || 'sem conteúdo'}”.`,
    '',
    agent.objective
      ? `Meu objetivo aqui é ${agent.objective.replace(/\.$/, '')}.`
      : 'Estou configurado para ajudar com o conteúdo deste canal.',
    agent.tone ? `Vou responder com um tom ${String(agent.tone).toLowerCase()}.` : '',
    agent.forbiddenTopics ? `Não vou tratar dos assuntos proibidos configurados: ${agent.forbiddenTopics}.` : '',
    '',
    'Sugestão de próximo passo: conecte a chave da API de IA no servidor para receber respostas reais deste agente. Enquanto isso, posso ajudar a estruturar ideias, roteiros e respostas usando suas instruções.',
    '',
    `_${MOCK_DISCLAIMER}_`,
  ]
  return lines.filter(line => line !== '').join('\n')
}

export async function chatWithAgent(agent, history) {
  const messages = history
    .filter(message => message.role === 'user' || message.role === 'assistant')
    .slice(-24)
    .map(message => ({ role: message.role, content: String(message.content || '') }))
  const lastUser = [...messages].reverse().find(message => message.role === 'user')
  if (!lastUser) throw new IntegrationError('Mensagem do usuário não encontrada.', { code: 'BAD_REQUEST', status: 400 })

  const provider = resolveProvider(agent)

  if (provider === 'mock') {
    await logIntegration({ provider: 'anthropic', action: 'chat', status: 'mock', message: 'Chave ausente; resposta simulada.' })
    return { content: mockChatReply(agent, lastUser.content), model: 'mock-local', provider: 'mock', mock: true }
  }

  if (provider === 'freellm') {
    return callFreellm({
      system: agentSystemPrompt(agent),
      messages,
      model: freellmModelFor(agent),
      maxTokens: 1400,
      temperature: 0.7,
    })
  }

  return callAnthropic({
    system: agentSystemPrompt(agent),
    messages,
    model: agent.model && !String(agent.model).startsWith('claude') ? DEFAULT_MODEL : (agent.model || DEFAULT_MODEL),
    maxTokens: 1400,
    temperature: 0.7,
  })
}

export async function testAgentConnection(agent) {
  const started = Date.now()
  const provider = resolveProvider(agent)

  if (provider === 'mock') {
    await logIntegration({ provider: 'anthropic', action: 'test', status: 'mock', message: 'Teste em modo demonstração.' })
    return {
      ok: true,
      mode: 'mock',
      latencyMs: Date.now() - started,
      message: 'Modo demonstração ativo. O agente responde localmente; configure FREELLM_API_KEY ou ANTHROPIC_API_KEY para validar a API real.',
    }
  }

  if (provider === 'freellm') {
    const result = await testFreellmConnection(freellmModelFor(agent))
    return { ...result, latencyMs: Date.now() - started }
  }

  try {
    const result = await callPreferred({
      system: 'Responda apenas "ok".',
      messages: [{ role: 'user', content: 'ping' }],
      model: agent.model || DEFAULT_MODEL,
      maxTokens: 8,
      temperature: 0,
    })
    return { ok: true, mode: 'live', latencyMs: Date.now() - started, message: `Conexão validada com ${result.model}.` }
  } catch (error) {
    return { ok: false, mode: 'live', latencyMs: Date.now() - started, message: error.message }
  }
}

function mockStyle(channel, videos) {
  const categories = [...new Set(videos.map(v => v.category).filter(Boolean))]
  const tags = [...new Set(videos.flatMap(v => String(v.tags || '').split(',').map(t => t.trim()).filter(Boolean)))]
  const durations = videos.map(v => v.durationMs).filter(Boolean)
  const avgDuration = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null
  const themes = categories.length ? categories.slice(0, 5) : [channel.niche || 'Conteúdo do canal']
  const summary = [
    `Análise sugerida para o canal “${channel.name}”.`,
    `Tema central: ${themes.join(', ')}.`,
    avgDuration ? `Duração média observada: ${Math.round(avgDuration / 1000)}s.` : 'Ainda não há vídeos suficientes para calcular a duração média.',
    `Formato recomendado: ${channel.platform === 'youtube' ? 'horizontal 16:9' : 'vertical 9:16'}.`,
    `Tom provável: ${channel.niche ? `conteúdo de ${String(channel.niche).toLowerCase()}` : 'informativo e direto'}.`,
    tags.length ? `Palavras-chave recorrentes: ${tags.slice(0, 8).join(', ')}.` : 'Sem tags recorrentes cadastradas.',
  ].join(' ')
  return {
    summary,
    themes,
    keywords: tags.slice(0, 10),
    avgDurationMs: avgDuration,
    format: channel.platform === 'youtube' ? '16:9' : '9:16',
    visualStyle: 'Contraste alto, cortes secos e imagens de apoio em tela cheia.',
    pacing: 'Ritmo médio com cortes a cada 3–5 segundos.',
    tone: channel.niche || 'Informativo',
    language: channel.language || 'pt-BR',
    narration: 'Narração em primeira pessoa, dicção clara e pausas curtas.',
    subtitles: 'Legendas dinâmicas com palavras destacadas.',
    music: 'Trilha ambiente discreta, sem competir com a narração.',
    scriptStructure: 'Gancho nos primeiros 3 segundos → contexto → desenvolvimento em blocos → CTA final.',
    postingFrequency: 'Sugestão: 2 a 3 publicações por semana.',
    topVideos: videos.slice(0, 3).map(v => ({ id: v.id, title: v.title, views: v.views ?? null })),
    confidence: videos.length ? Math.min(0.85, 0.45 + videos.length * 0.04) : 0.35,
    source: 'ai-mock',
    disclaimer: 'Sugestão gerada em modo demonstração. Revise e ajuste antes de usar.',
  }
}

export async function analyzeChannelStyle({ channel, videos = [], metrics = [] }) {
  if (!hasAiKey()) {
    await logIntegration({ provider: 'anthropic', action: 'analyze-channel', status: 'mock', message: 'Análise simulada por ausência de chave.' })
    return mockStyle(channel, videos)
  }
  const prompt = [
    'Analise o estilo de conteúdo do canal abaixo e responda SOMENTE com JSON válido.',
    'Formato esperado: {"summary":"...","themes":["..."],"keywords":["..."],"avgDurationMs":0,"format":"16:9","visualStyle":"...","pacing":"...","tone":"...","language":"pt-BR","narration":"...","subtitles":"...","music":"...","scriptStructure":"...","postingFrequency":"...","topVideos":[{"id":"","title":"","views":0}],"confidence":0.0,"disclaimer":"..."}',
    `Canal: ${JSON.stringify({ name: channel.name, niche: channel.niche, description: channel.description, language: channel.language, platform: channel.platform })}`,
    `Vídeos: ${JSON.stringify(videos.slice(0, 20).map(v => ({ title: v.title, category: v.category, tags: v.tags, durationMs: v.durationMs, status: v.status })))}`,
    `Métricas: ${JSON.stringify(metrics.slice(0, 30))}`,
  ].join('\n')
  try {
    const result = await callPreferred({
      system: 'Você é um analista de conteúdo audiovisual. Responda apenas JSON válido, em português do Brasil.',
      messages: [{ role: 'user', content: prompt }],
      maxTokens: 1600,
      temperature: 0.4,
    })
    const parsed = extractJson(result.content)
    if (!parsed) throw new IntegrationError('A análise não retornou JSON válido.', { provider: 'anthropic' })
    return { ...parsed, source: 'ai-live', disclaimer: 'Sugestão gerada por IA. Revise antes de usar.' }
  } catch (error) {
    await logIntegration({ provider: 'anthropic', action: 'analyze-channel', status: 'error', message: error.message })
    return { ...mockStyle(channel, videos), disclaimer: `Não foi possível usar a IA real (${error.message}). Exibindo sugestão local.` }
  }
}

function mockScript({ channel, prompt, settings, assets }) {
  const sceneCount = Math.max(1, Math.min(12, Number(settings?.scenes) || 5))
  const duration = Math.max(10, Number(settings?.duration) || 45)
  const perScene = Math.round(duration / sceneCount)
  const theme = settings?.theme || prompt || channel.niche || 'conteúdo do canal'
  const titles = [
    'Gancho', 'Contexto', 'Descoberta', 'Virada', 'Detalhe', 'Consequência',
    'Contraponto', 'Conexão', 'Clímax', 'Fechamento', 'CTA', 'Bônus',
  ]
  const scenes = Array.from({ length: sceneCount }, (_, index) => {
    const asset = assets[index % Math.max(1, assets.length)]
    return {
      title: titles[index] || `Cena ${index + 1}`,
      description: `Cena ${index + 1} sobre ${theme}, com imagens de apoio e ritmo ${index === 0 ? 'acelerado' : 'constante'}.`,
      narration: index === 0
        ? `Você sabia que ${theme} esconde detalhes que quase ninguém percebe?`
        : index === sceneCount - 1
          ? `Se esse vídeo fez sentido para você, siga o canal para continuar acompanhando.`
          : `Agora observe este ponto: ${theme} muda de perspectiva quando analisamos o contexto completo.`,
      videoAssetId: asset?.id || null,
      startMs: index * perScene * 1000,
      endMs: (index + 1) * perScene * 1000,
    }
  })
  const title = `O que ninguém te conta sobre ${theme}`
  const description = `Neste vídeo exploramos ${theme} com uma abordagem ${settings?.tone ? String(settings.tone).toLowerCase() : 'direta'}.\n\nAssista até o final e comente o que você achou.`
  const hashtags = ['#conteudo', '#curiosidades', channel.niche ? `#${String(channel.niche).toLowerCase().replace(/\s+/g, '')}` : '#canal'].join(' ')
  return {
    title,
    script: scenes.map((scene, index) => `CENA ${index + 1} — ${scene.title}\n${scene.narration}`).join('\n\n'),
    description,
    hashtags,
    cta: 'Siga o canal para mais conteúdos como este.',
    narration: scenes.map(scene => scene.narration).join('\n\n'),
    scenes,
    audioSuggestions: {
      music: settings?.music || 'Ambient',
      volume: settings?.musicVolume ?? 0.2,
      voice: settings?.voice || 'Narração IA',
    },
    source: 'ai-mock',
    disclaimer: 'Roteiro gerado em modo demonstração. Revise antes de publicar.',
  }
}

export async function generateVideoScript({ channel, style, prompt, settings, assets = [], skillInstructions = '' }) {
  if (!hasAiKey()) {
    await logIntegration({ provider: 'anthropic', action: 'generate-script', status: 'mock', message: 'Roteiro simulado por ausência de chave.' })
    return mockScript({ channel, prompt, settings, assets })
  }
  const instruction = [
    'Gere um roteiro de vídeo curto e responda SOMENTE com JSON válido, em português do Brasil.',
    'O campo "title" deve ser um título curto e chamativo (máx. 60 caracteres), sem copiar o pedido do usuário.',
    'Formato: {"title":"...","script":"...","description":"...","hashtags":"...","cta":"...","narration":"...","scenes":[{"title":"","description":"","narration":"","videoAssetId":"","startMs":0,"endMs":0}],"audioSuggestions":{"music":"","volume":0.2,"voice":""},"disclaimer":"..."}',
    `Canal: ${JSON.stringify({ name: channel.name, niche: channel.niche, language: channel.language, platform: channel.platform })}`,
    `Estilo identificado: ${JSON.stringify(style || {})}`,
    `Prompt do usuário: ${prompt || settings?.theme || 'sem prompt'}`,
    `Configurações: ${JSON.stringify(settings || {})}`,
    `Vídeos disponíveis: ${JSON.stringify(assets.slice(0, 20).map(a => ({ id: a.id, title: a.title, tags: a.tags, durationMs: a.durationMs })))}`,
    'Use somente os IDs de vídeos fornecidos. Divida o roteiro em cenas coerentes.',
    skillInstructions ? `\n${skillInstructions}\n` : '',
    'Cada cena precisa de "narration" (texto falado, pronto para TTS) e "description" (prompt visual curto). A soma das narrações é a narração do vídeo.',
  ].join('\n')
  try {
    const result = await callPreferred({
      system: 'Você é um roteirista e editor de vídeos. Responda apenas JSON válido.',
      messages: [{ role: 'user', content: instruction }],
      maxTokens: 2600,
      temperature: 0.7,
    })
    const parsed = extractJson(result.content)
    if (!parsed) throw new IntegrationError('O roteiro não retornou JSON válido.', { provider: 'anthropic' })
    return { ...parsed, source: 'ai-live', disclaimer: 'Roteiro gerado por IA. Revise antes de publicar.' }
  } catch (error) {
    await logIntegration({ provider: 'anthropic', action: 'generate-script', status: 'error', message: error.message })
    return { ...mockScript({ channel, prompt, settings, assets }), disclaimer: `IA real indisponível (${error.message}). Roteiro local de demonstração.` }
  }
}

export function suggestImprovements({ channel, metrics = [], topVideos = [] }) {
  const suggestions = []
  if (!metrics.length) {
    suggestions.push('Conecte uma plataforma com credenciais válidas para receber métricas reais e sugestões baseadas em desempenho.')
  } else {
    suggestions.push('Compare a retenção dos três vídeos com melhor desempenho e repita a estrutura de abertura deles.')
    suggestions.push('Teste títulos mais curtos e diretos nos próximos vídeos para melhorar a taxa de clique.')
    suggestions.push('Mantenha uma frequência estável de publicação; consistência tende a favorecer o alcance.')
  }
  if (channel?.niche) suggestions.push(`Dobre a aposta no nicho “${channel.niche}”: o público do canal já demonstra interesse nesse tema.`)
  if (topVideos.length) suggestions.push(`Analise o vídeo “${topVideos[0].title}” e transforme os elementos de maior sucesso em um formato reutilizável.`)
  return {
    items: suggestions,
    source: hasAiKey() ? 'ai-live' : 'ai-mock',
    disclaimer: hasAiKey() ? 'Sugestões geradas por IA.' : 'Sugestões locais de demonstração; não representam análise de dados reais.',
  }
}

export { DEFAULT_MODEL, MOCK_DISCLAIMER }
