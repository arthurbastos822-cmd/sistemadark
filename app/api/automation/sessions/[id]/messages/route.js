import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, safeHandler } from '@/lib/api'
import { runSession } from '@/lib/automation/orchestrator'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const message = typeof body.message === 'string' ? body.message : body.content
  if (!message || !String(message).trim()) return fail('Escreva o que você quer no vídeo.', 400)
  if (String(message).length > 4000) return fail('Pedido muito longo (limite de 4.000 caracteres).', 400)

  const session = await runSession({
    userId: user.id,
    sessionId: params.id,
    message: String(message),
    skillIds: Array.isArray(body.skillIds) ? body.skillIds : [],
  })
  if (!session) return fail('Sessão não encontrada.', 404)
  return ok(session)
})
