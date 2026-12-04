import { prisma } from '@/lib/prisma'
import { ok, safeHandler, fail } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { googleOAuthConfigured } from '@/lib/integrations/google-oauth'

export const dynamic = 'force-dynamic'

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const channels = await prisma.channel.findMany({
    where: { platform: 'youtube', userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      youtubeId: true,
      youtubeUrl: true,
      handle: true,
      avatarUrl: true,
      connectionStatus: true,
    },
  })
  return ok({
    configured: googleOAuthConfigured(),
    channels,
  })
})
