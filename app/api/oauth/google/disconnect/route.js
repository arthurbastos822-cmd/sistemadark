import { ok, fail, readJson, text, safeHandler } from '@/lib/api'
import { disconnectChannel } from '@/lib/integrations/google-oauth'

export const dynamic = 'force-dynamic'

export const POST = safeHandler(async req => {
  const body = await readJson(req)
  const channelId = text(body.channelId, '')
  if (!channelId) return fail('Informe o canal.', 400)
  const channel = await disconnectChannel(channelId)
  if (!channel) return fail('Canal não encontrado.', 404)
  return ok({ channel })
})
