import { logIntegration, IntegrationError } from './http'
import { publishToYouTube, syncChannelMetrics, checkYouTubeConnection, youtubeConfigured, youtubeOAuthConfigured } from './youtube'
import { getChannelAccessToken, googleOAuthConfigured } from './google-oauth'

// Formatos e limites declarados por plataforma. A validação real de formato
// continua sendo responsabilidade do adapter no servidor.
const PLATFORM_DEFINITIONS = {
  youtube: {
    id: 'youtube',
    label: 'YouTube',
    acceptedFormats: ['mp4', 'mov', 'avi', 'wmv', 'flv', 'webm'],
    maxSizeBytes: 256 * 1024 * 1024 * 1024,
    metricsAvailable: () => youtubeConfigured() || googleOAuthConfigured(),
    metricsReason: () => (youtubeConfigured() || googleOAuthConfigured()) ? null : 'Conecte o canal com o Google ou configure YOUTUBE_API_KEY.',
    connection: channel => checkYouTubeConnection(channel),
    publish: async ({ channel, video, publication, onProgress }) => {
      const token = await getChannelAccessToken(channel?.id).catch(() => null)
      if (!token && !process.env.YOUTUBE_OAUTH_TOKEN) {
        return {
          simulated: true,
          message: 'Modo demonstração: conecte o canal com o Google para publicar de verdade no YouTube.',
        }
      }
      return publishToYouTube({ channel, video, publication, onProgress })
    },
    metrics: channel => syncChannelMetrics(channel),
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    acceptedFormats: ['mp4', 'mov', 'webm'],
    maxSizeBytes: 4 * 1024 * 1024 * 1024,
    metricsAvailable: () => Boolean(process.env.TIKTOK_ACCESS_TOKEN),
    metricsReason: () => 'TIKTOK_ACCESS_TOKEN não configurado.',
    connection: channel => ({
      connected: Boolean(process.env.TIKTOK_ACCESS_TOKEN && channel?.handle),
      reason: process.env.TIKTOK_ACCESS_TOKEN ? 'Token presente; validação de conta não implementada.' : 'TIKTOK_ACCESS_TOKEN não configurado.',
    }),
    publish: async () => ({
      simulated: true,
      message: 'Modo demonstração: o adapter do TikTok está preparado, mas a API oficial não está conectada.',
    }),
    metrics: async () => ({ available: false, reason: 'A API do TikTok ainda não está conectada.' }),
  },
  instagram: {
    id: 'instagram',
    label: 'Instagram',
    acceptedFormats: ['mp4', 'mov'],
    maxSizeBytes: 1024 * 1024 * 1024,
    metricsAvailable: () => Boolean(process.env.INSTAGRAM_ACCESS_TOKEN),
    metricsReason: () => 'INSTAGRAM_ACCESS_TOKEN não configurado.',
    connection: channel => ({
      connected: Boolean(process.env.INSTAGRAM_ACCESS_TOKEN && channel?.handle),
      reason: process.env.INSTAGRAM_ACCESS_TOKEN ? 'Token presente; validação de conta não implementada.' : 'INSTAGRAM_ACCESS_TOKEN não configurado.',
    }),
    publish: async () => ({
      simulated: true,
      message: 'Modo demonstração: o adapter do Instagram está preparado, mas a API oficial não está conectada.',
    }),
    metrics: async () => ({ available: false, reason: 'A API do Instagram ainda não está conectada.' }),
  },
  kwai: {
    id: 'kwai',
    label: 'Kwai',
    acceptedFormats: ['mp4', 'mov'],
    maxSizeBytes: 2 * 1024 * 1024 * 1024,
    metricsAvailable: () => Boolean(process.env.KWAI_ACCESS_TOKEN),
    metricsReason: () => 'KWAI_ACCESS_TOKEN não configurado.',
    connection: channel => ({ connected: false, reason: 'Integração com Kwai não configurada.' }),
    publish: async () => ({
      simulated: true,
      message: 'Modo demonstração: o adapter do Kwai está preparado, mas a API oficial não está conectada.',
    }),
    metrics: async () => ({ available: false, reason: 'A API do Kwai ainda não está conectada.' }),
  },
}

export function getPlatform(platformId) {
  return PLATFORM_DEFINITIONS[platformId] || null
}

export function listPlatformDefinitions() {
  return Object.values(PLATFORM_DEFINITIONS).map(platform => ({
    id: platform.id,
    label: platform.label,
    acceptedFormats: platform.acceptedFormats,
    maxSizeBytes: platform.maxSizeBytes,
    metricsAvailable: platform.metricsAvailable(),
    metricsReason: platform.metricsReason(),
  }))
}

export function validateVideoForPlatform({ platformId, format, sizeBytes }) {
  const platform = getPlatform(platformId)
  if (!platform) return ['Plataforma não suportada.']
  const errors = []
  const ext = String(format || '').toLowerCase().replace(/^\./, '')
  if (ext && !platform.acceptedFormats.includes(ext)) {
    errors.push(`Formato .${ext} não aceito pelo ${platform.label}. Use: ${platform.acceptedFormats.join(', ')}.`)
  }
  if (sizeBytes && Number(sizeBytes) > platform.maxSizeBytes) {
    errors.push(`O arquivo excede o limite de ${Math.round(platform.maxSizeBytes / (1024 * 1024 * 1024))} GB do ${platform.label}.`)
  }
  return errors
}

export async function checkChannelConnection(channel) {
  const platform = getPlatform(channel?.platform || 'youtube')
  if (!platform) return { connected: false, reason: 'Plataforma desconhecida.' }
  const result = await platform.connection(channel)
  return { platform: platform.id, ...result }
}

export async function publishVideo({ channel, video, publication, onProgress }) {
  const platform = getPlatform(channel?.platform || publication?.platform || 'youtube')
  if (!platform) throw new IntegrationError('Plataforma de publicação não suportada.', { status: 400 })
  const started = Date.now()
  try {
    const result = await platform.publish({ channel, video, publication, onProgress })
    await logIntegration({
      provider: platform.id,
      action: 'publish',
      status: result.simulated ? 'mock' : 'ok',
      message: result.message || null,
      durationMs: Date.now() - started,
    })
    return { platform: platform.id, ...result }
  } catch (error) {
    await logIntegration({
      provider: platform.id,
      action: 'publish',
      status: 'error',
      message: error.message,
      durationMs: Date.now() - started,
    })
    throw error
  }
}

export async function fetchPlatformMetrics(channel) {
  const platform = getPlatform(channel?.platform || 'youtube')
  if (!platform) return { available: false, reason: 'Plataforma desconhecida.' }
  if (!platform.metricsAvailable()) return { available: false, reason: platform.metricsReason() }
  return platform.metrics(channel)
}

export function integrationStatus() {
  const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.FREELLM_API_KEY)
  const aiProvider = process.env.FREELLM_API_KEY ? 'freellm api' : 'anthropic'
  const aiLabel = process.env.FREELLM_API_KEY ? 'FreeLLM API' : 'Claude / Anthropic'
  const aiMode = aiConfigured ? 'live' : 'mock'
  const aiMessage = aiConfigured
    ? process.env.FREELLM_API_KEY
      ? 'Chave FreeLLM configurada no servidor.'
      : 'Chave Anthropic configurada no servidor.'
    : 'Sem chave: agentes e roteiros usam modo demonstração.'

  return {
    ai: {
      provider: aiProvider,
      configured: aiConfigured,
      label: aiLabel,
      mode: aiMode,
      message: aiMessage,
    },
    youtube: {
      provider: 'youtube',
      configured: youtubeConfigured(),
      oauth: youtubeOAuthConfigured(),
      label: 'YouTube',
      mode: youtubeConfigured() || googleOAuthConfigured() ? 'live' : 'mock',
      message: youtubeConfigured()
        ? 'Leitura de métricas habilitada.'
        : googleOAuthConfigured()
          ? 'OAuth do Google configurado: conecte um canal para liberar métricas e publicação.'
          : 'Sem YOUTUBE_API_KEY: conecte o canal com o Google para liberar métricas e publicação.',
    },
    videoRender: {
      provider: 'video-render',
      configured: Boolean(process.env.VIDEO_RENDER_API_KEY),
      label: 'Renderização de vídeo',
      mode: process.env.VIDEO_RENDER_API_KEY ? 'live' : 'mock',
      message: process.env.VIDEO_RENDER_API_KEY ? 'Chave configurada no servidor.' : 'Sem chave: a edição usa prévia demonstrativa.',
    },
    platforms: listPlatformDefinitions().map(platform => ({
      id: platform.id,
      label: platform.label,
      metricsAvailable: platform.metricsAvailable,
      metricsReason: platform.metricsReason,
    })),
  }
}
