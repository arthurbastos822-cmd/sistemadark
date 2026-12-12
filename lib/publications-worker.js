import { prisma } from './prisma.js'
import { publishVideo } from './integrations/platforms.js'
import { logIntegration } from './integrations/http.js'

// Classifica o desfecho de uma falha de publicação (puro, testável sem banco):
//  - 'needs_auth' → token expirante/ausente; exige reconexão do usuário
//  - 'retry'      → falha transitória; volta para a fila com backoff
//  - 'failed'     → erro permanente; encerra a publicação
export function classifyPublishError(error, attempts) {
  const errorClass = error?.errorClass || null
  if (errorClass === 'auth' || error?.code === 'MISSING_OAUTH') return 'needs_auth'
  const retryable = error?.retryable === true || errorClass === 'transient' || errorClass === 'quota' || errorClass === 'rate'
  if (retryable && attempts + 1 < MAX_ATTEMPTS) return 'retry'
  return 'failed'
}

// ─────────────────────────────────────────────────────────────
// Processador de agendamentos vencidos.
//
// Executa publicações agendadas (status 'scheduled' com scheduledAt/nextRetryAt
// no passado) de forma confiável:
//  - claim atômico por status (impede execução dupla entre instâncias);
//  - retry com backoff (5/15/45 min) para falhas transitórias/quota;
//  - 'needs_auth' quando o token expirou (canal marcado como expirado);
//  - recuperação de jobs presos em 'publishing' (crash/restart);
//  - recorrência diária/semanal ao concluir;
//  - cada tentativa registrada em IntegrationLog.
//
// Roda via endpoint /api/cron/publications (secret CRON_SECRET) e via
// scripts/publications-worker.js (worker local em loop).
// ─────────────────────────────────────────────────────────────

const MAX_ATTEMPTS = 3
const STUCK_AFTER_MS = 20 * 60 * 1000
const RETRY_DELAYS_MS = [5 * 60 * 1000, 15 * 60 * 1000, 45 * 60 * 1000]

function retryDelayMs(attempts) {
  // Delay da N-ésima repetição: 1ª → 5 min, 2ª → 15 min, 3ª → 45 min.
  const index = Math.max(0, Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1))
  return RETRY_DELAYS_MS[index]
}

// Jobs presos em 'publishing' (processo caiu no meio) voltam para a fila.
async function recoverStuck(now) {
  const limit = new Date(now.getTime() - STUCK_AFTER_MS)
  return prisma.publication.updateMany({
    where: { status: 'publishing', updatedAt: { lt: limit } },
    data: { status: 'scheduled', error: 'Processo anterior não concluiu; tentando novamente.' },
  })
}

// Claim atômico: só itens ainda 'scheduled' são promovidos a 'publishing'.
async function claimDue(now, limit) {
  const dueWhere = {
    status: 'scheduled',
    scheduledAt: { lte: now },
    OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: now } }],
  }
  const candidates = await prisma.publication.findMany({
    where: dueWhere,
    orderBy: { scheduledAt: 'asc' },
    take: limit,
    select: { id: true },
  })
  if (!candidates.length) return []
  const claim = await prisma.publication.updateMany({
    where: { id: { in: candidates.map(item => item.id) }, status: 'scheduled' },
    data: { status: 'publishing', progress: 0 },
  })
  if (claim.count === 0) return []
  return prisma.publication.findMany({
    where: { id: { in: candidates.map(item => item.id) }, status: 'publishing' },
    include: { video: true, channel: true },
  })
}

// Recorrência: cria a próxima ocorrência de uma publicação recorrente.
async function scheduleNextRecurrence(publication) {
  if (!publication.frequency) return null
  const base = new Date(publication.scheduledAt)
  const next = new Date(base)
  if (publication.frequency === 'daily') next.setDate(next.getDate() + 1)
  else if (publication.frequency === 'weekly') next.setDate(next.getDate() + 7)
  else return null
  const nextPublication = await prisma.publication.create({
    data: {
      videoId: publication.videoId,
      channelId: publication.channelId || null,
      platform: publication.platform,
      userId: publication.userId || null,
      status: 'scheduled',
      scheduledAt: next,
      timezone: publication.timezone,
      frequency: publication.frequency,
      videoTitle: publication.videoTitle || null,
      attempts: 0,
    },
  })
  return nextPublication
}

async function markChannelExpired(channelId) {
  await prisma.channel.updateMany({
    where: { id: channelId, connectionStatus: { in: ['connected', 'expired'] } },
    data: { connectionStatus: 'expired' },
  }).catch(() => {})
}

async function processOne(publication, now) {
  const { video, channel } = publication
  if (!video) {
    await prisma.publication.update({
      where: { id: publication.id },
      data: { status: 'failed', error: 'Vídeo vinculado não encontrado.' },
    })
    return { publication, result: 'failed', reason: 'video_missing' }
  }

  const progressReporter = pct =>
    prisma.publication.update({ where: { id: publication.id }, data: { progress: pct } }).catch(() => {})

  try {
    const result = await publishVideo({ channel, video, publication, onProgress: progressReporter })
    const simulated = Boolean(result.simulated)
    const externalId = result.externalId || null
    await prisma.publication.update({
      where: { id: publication.id },
      data: {
        status: simulated ? 'simulated' : 'published',
        simulated,
        externalId,
        error: null,
        progress: 100,
        publishedAt: new Date(),
      },
    })
    if (externalId) {
      await prisma.video.update({
        where: { id: video.id },
        data: { externalId, simulated, status: 'published', publishedAt: new Date() },
      }).catch(() => {})
    }
    if (channel?.id && !simulated) {
      await prisma.channel.update({
        where: { id: channel.id },
        data: { connectionStatus: 'connected' },
      }).catch(() => {})
    }
    await scheduleNextRecurrence(publication)
    return { publication, result: simulated ? 'simulated' : 'published' }
  } catch (error) {
    const message = error?.message || 'Erro desconhecido durante a publicação.'
    const attempts = publication.attempts || 0
    const outcome = classifyPublishError(error, attempts)

    if (outcome === 'needs_auth') {
      // Token ausente/expirado: só a reconexão do usuário resolve.
      await prisma.publication.update({
        where: { id: publication.id },
        data: { status: 'needs_auth', error: 'Autenticação necessária: conecte o canal novamente com o Google.' },
      })
      if (channel?.id) await markChannelExpired(channel.id)
      await logIntegration({ provider: publication.platform, action: 'publish-retry', status: 'needs_auth', message, entityId: publication.id })
      return { publication, result: 'needs_auth' }
    }

    if (outcome === 'retry') {
      const next = attempts + 1
      await prisma.publication.update({
        where: { id: publication.id },
        data: {
          status: 'scheduled',
          attempts: next,
          nextRetryAt: new Date(now.getTime() + retryDelayMs(next)),
          error: `Tentativa ${next} falhou (${message}). Próxima em ${Math.round(retryDelayMs(next) / 60000)} min.`,
        },
      })
      await logIntegration({ provider: publication.platform, action: 'publish-retry', status: 'scheduled_retry', message, entityId: publication.id })
      return { publication, result: 'retry' }
    }

    await prisma.publication.update({
      where: { id: publication.id },
      data: { status: 'failed', attempts: attempts + 1, nextRetryAt: null, error: message },
    })
    await logIntegration({ provider: publication.platform, action: 'publish', status: 'failed', message, entityId: publication.id })
    return { publication, result: 'failed' }
  }
}

/**
 * Executa uma varredura completa da fila de agendamentos.
 * Idempotente e seguro para concorrencia: o claim atômico garante que
 * cada publicação é processada por apenas uma instância por vez.
 */
export async function runPublicationsProcessor({ now = new Date(), limit = 20 } = {}) {
  const summary = { due: 0, processed: 0, published: 0, simulated: 0, failed: 0, retry: 0, needsAuth: 0, recovered: 0, at: now.toISOString() }
  const recover = await recoverStuck(now)
  summary.recovered = recover.count
  const claimed = await claimDue(now, limit)
  summary.due = claimed.length
  for (const publication of claimed) {
    const outcome = await processOne(publication, now)
    summary.processed += 1
    if (outcome.result === 'published') summary.published += 1
    if (outcome.result === 'simulated') summary.simulated += 1
    if (outcome.result === 'failed') summary.failed += 1
    if (outcome.result === 'retry') summary.retry += 1
    if (outcome.result === 'needs_auth') summary.needsAuth += 1
  }
  return summary
}

export { MAX_ATTEMPTS, RETRY_DELAYS_MS, retryDelayMs }
