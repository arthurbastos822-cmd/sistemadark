import { requireAuth } from '@/lib/auth-route'
import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { getSession } from '@/lib/automation/orchestrator'

export const dynamic = 'force-dynamic'

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const session = await getSession({ userId: user.id, sessionId: params.id })
  if (!session) return fail('Sessão não encontrada.', 404)
  return ok(session)
})

export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const session = await prisma.automationSession.findUnique({ where: { id: params.id, userId: user.id } })
  if (!session) return fail('Sessão não encontrada.', 404)
  await prisma.automationSession.delete({ where: { id: params.id } })
  return ok({ ok: true })
})
