import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { ensureChannelStyle } from '@/lib/integrations/video'

export const GET = safeHandler(async (req, { params }) => {
  const channel = await prisma.channel.findUnique({ where: { id: params.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  const style = await prisma.channelStyle.findUnique({ where: { channelId: params.id } })
  if (!style) return ok({ style: null })
  let parsed = null
  try { parsed = JSON.parse(style.summary) } catch { parsed = null }
  return ok({ style: parsed, source: style.source, confidence: style.confidence, updatedAt: style.updatedAt })
})

export const POST = safeHandler(async (req, { params }) => {
  const channel = await prisma.channel.findUnique({ where: { id: params.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  const style = await ensureChannelStyle(channel)
  return ok({ style })
})
