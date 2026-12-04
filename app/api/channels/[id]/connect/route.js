import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { checkChannelConnection } from '@/lib/integrations/platforms'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id }, include: { user: true } })
  if (!channel) return fail('Canal não encontrado.', 404)
  if (channel.userId !== user.id) return fail('Sem permissão para este canal.', 403)
  const result = await checkChannelConnection(channel)
  const updated = await prisma.channel.update({
    where: { id: channel.id },
    data: { connectionStatus: result.connected ? 'connected' : 'disconnected' },
  })
  return ok({ ...result, channel: updated })
})
