import { prisma } from '@/lib/prisma'
import { requireAuth, assertOwner } from '@/lib/auth-route'
import { ok, fail, readJson, safeHandler } from '@/lib/api'
import { fetchChannelStats, fetchRecentVideos, updateChannelDetails, YouTubeApiError } from '@/lib/integrations/youtube'

export const dynamic = 'force-dynamic'

// Consulta o YouTube sob demanda (token do canal ou API key global).
// Retorna apenas dados públicos do canal; nenhum token sai do servidor.
export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  assertOwner(channel, user.id, 'Canal')

  try {
    const stats = await fetchChannelStats(channel)
    const videos = await fetchRecentVideos(channel, 12).catch(() => [])
    return ok({
      stats: {
        id: stats.id,
        title: stats.title,
        description: stats.description,
        thumbnail: stats.thumbnail,
        subscribers: stats.subscribers,
        views: stats.views,
        videos: stats.videos,
      },
      videos,
    })
  } catch (error) {
    return fail(error.message || 'Não foi possível consultar o YouTube.', 422, { available: false })
  }
})

// PUT /api/channels/:id/youtube — edita nome/descrição no canal real do
// YouTube (channels.update). Só retorna sucesso com a confirmação da API.
export const PUT = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  const body = await readJson(req)
  const name = body.name !== undefined ? String(body.name ?? '').trim() : undefined
  const description = body.description !== undefined ? String(body.description ?? '').trim() : undefined
  if (name === undefined && description === undefined) return fail('Informe nome e/ou descrição para atualizar.', 400)
  if (name !== undefined && !name) return fail('Nome não pode ser vazio.', 400)
  if (name !== undefined && name.length > 100) return fail('Nome excede o limite de 100 caracteres.', 400)
  if (description !== undefined && description.length > 10000) return fail('Descrição excede o limite de 10.000 caracteres.', 400)
  try {
    const result = await updateChannelDetails({ channel, name, description })
    return ok({
      updated: true,
      confirmed: result.confirmed,
      pendingPropagation: Boolean(result.pendingPropagation),
      descriptionChanged: result.descriptionChanged,
      titleChangeIgnored: result.titleChangeIgnored,
      channel: {
        name: result.updated?.snippet?.title || channel.name,
        description: result.description ?? result.updated?.snippet?.description ?? channel.description,
        avatarUrl: result.updated?.snippet?.thumbnails?.default?.url || channel.avatarUrl,
      },
      readOnly: {
        title: 'O título do canal não é gravável pela API do YouTube — altere em YouTube Studio › Personalização.',
        avatar: 'O avatar do canal não pode ser alterado pela API (consentimento manual no YouTube).',
        handle: 'O handle (@) é alterado na interface do Google/YouTube.',
      },
      message: result.pendingPropagation
        ? 'Descrição enviada ao YouTube. A propagação pode levar até ~1 minuto.'
        : result.descriptionChanged
          ? 'Descrição confirmada pela API do YouTube.'
          : 'Descrição já estava sincronizada no YouTube.',
    })
  } catch (error) {
    if (error instanceof YouTubeApiError) {
      const message = error.message || 'Falha ao atualizar o canal no YouTube.'
      if (error.errorClass === 'auth') {
        return fail(message, 409, { code: 'AUTH_REQUIRED', errorClass: 'auth' })
      }
      if (error.errorClass === 'validation') {
        return fail(message, 422, { code: error.reason || 'VALIDATION', errorClass: 'validation' })
      }
      if (error.errorClass === 'rate') {
        return fail(message, 429, { code: 'RATE_LIMITED', errorClass: 'rate' })
      }
      return fail(message, 502, { code: error.reason || 'UPSTREAM', errorClass: error.errorClass })
    }
    return fail(error.message || 'Falha ao atualizar o canal no YouTube.', 502)
  }
})
