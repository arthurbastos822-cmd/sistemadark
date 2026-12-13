import { requireAuth } from '@/lib/auth-route'
import { ok, readJson, safeHandler } from '@/lib/api'
import { createSession, listSessions } from '@/lib/automation/orchestrator'

export const dynamic = 'force-dynamic'

export const GET = safeHandler(async (req) => {
  const user = requireAuth(req)
  const sessions = await listSessions({ userId: user.id })
  return ok(sessions)
})

export const POST = safeHandler(async (req) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const session = await createSession({
    userId: user.id,
    channelId: body.channelId || null,
    title: body.title || null,
    context: body.context || null,
  })
  return ok(session, { status: 201 })
})
