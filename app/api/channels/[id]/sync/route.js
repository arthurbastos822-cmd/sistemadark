import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { fetchPlatformMetrics } from '@/lib/integrations/platforms'
import { verifyChannelOAuth, fetchChannelStats, importRecentVideos } from '@/lib/integrations/youtube'
import { logIntegration } from '@/lib/integrations/http'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  if (channel.userId !== user.id) return fail('Sem permissão para este canal.', 403)
  const started = Date.now()

  // 1) Verificação real do token (channels.list na API do YouTube).
  const verification = await verifyChannelOAuth(channel)
  if (!verification.ok) {
    await prisma.channel.update({
      where: { id: channel.id },
      data: {
        connectionStatus: verification.errorClass === 'auth' ? 'expired' : channel.connectionStatus,
        lastSyncAt: new Date(),
        lastSyncStatus: 'error',
      },
    }).catch(() => {})
    await logIntegration({ provider: channel.platform, action: 'sync', status: 'error', message: verification.message, durationMs: Date.now() - started, entityId: channel.id })
    return fail(verification.message || 'Falha na sincronização.', 422, {
      result: { connection: verification, channel: { connectionStatus: verification.errorClass === 'auth' ? 'expired' : channel.connectionStatus } },
    })
  }

  // 2) Estatísticas reais do canal.
  const stats = await fetchChannelStats(channel).catch(() => null)
  const channelData = {
    connectionStatus: 'connected',
    lastSyncAt: new Date(),
    lastSyncStatus: 'ok',
  }
  if (stats) {
    channelData.youtubeId = stats.id
    channelData.avatarUrl = stats.thumbnail || channel.avatarUrl
  }
  await prisma.channel.update({ where: { id: channel.id }, data: channelData }).catch(() => {})

  // 3) Importa vídeos recentes (deduplicados por externalId).
  const videos = await importRecentVideos(channel, 15).catch(() => ({ imported: 0, total: 0 }))

  // 4) Métricas do período (upsert do dia corrente).
  const metrics = await fetchPlatformMetrics(channel).catch(() => ({ available: false }))

  await logIntegration({ provider: channel.platform, action: 'sync', status: 'ok', message: `Sincronização: ${videos.imported} vídeos importados de ${videos.total} recentes.`, durationMs: Date.now() - started, entityId: channel.id })

  return ok({
    ok: true,
    stats,
    videos: { imported: videos.imported, total: videos.total },
    metrics,
    channel: { ...channel, ...channelData },
    message: stats ? 'Canal sincronizado com o YouTube.' : 'Sincronização concluída (algumas métricas indisponíveis).',
  })
})
