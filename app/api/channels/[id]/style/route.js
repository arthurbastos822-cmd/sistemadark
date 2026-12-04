import { prisma } from '@/lib/prisma'
import { requireAuth, assertOwner } from '@/lib/auth-route'
import { ok, fail, safeHandler } from '@/lib/api'
import { ensureChannelStyle } from '@/lib/integrations/video'

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  assertOwner(channel, user.id, 'Canal')
  const style = await prisma.channelStyle.findUnique({ where: { channelId: params.id } })
  if (!style) return ok({ style: null })
  let parsed = null
  try { parsed = JSON.parse(style.summary) } catch { parsed = null }
  return ok({ style: parsed, source: style.source, confidence: style.confidence, updatedAt: style.updatedAt })
})

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  assertOwner(channel, user.id, 'Canal')
  const style = await ensureChannelStyle(channel)
  return ok({ style })
})
