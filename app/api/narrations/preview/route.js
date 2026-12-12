import { requireAuth } from '@/lib/auth-route'
import { fail, safeHandler } from '@/lib/api'
import { generatePreview } from '@/lib/voicestudio'

// Prévia de voz: sintetiza uma amostra curta, cacheada em public/audio/previews.
// GET /api/narrations/preview?voice=<id>[&text=<frase>]
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const GET = safeHandler(async (req) => {
  requireAuth(req)
  const { searchParams } = new URL(req.url)
  const voice = searchParams.get('voice')
  if (!voice) return fail('Informe a voz (?voice=).', 400)
  const result = await generatePreview({ voice, text: searchParams.get('text') || undefined })
  return Response.json(result)
})
