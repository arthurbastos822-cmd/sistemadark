import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, safeHandler } from '@/lib/api'
import {
  getAiConnectionSummary,
  listFreellmModels,
  testFreellmConnection,
} from '@/lib/integrations/ai'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export const GET = safeHandler(async req => {
  requireAuth(req)
  const { searchParams } = new URL(req.url)
  const summary = getAiConnectionSummary()

  if (searchParams.get('models') !== '1' || summary.provider !== 'freellm api') {
    return ok(summary)
  }

  try {
    const models = await listFreellmModels()
    return ok({ ...summary, online: true, models })
  } catch (error) {
    return ok({ ...summary, online: false, models: [], error: error.message })
  }
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const action = text(body.action, 'test')
  const model = text(body.model, 'auto') || 'auto'

  if (action === 'apply') {
    const summary = getAiConnectionSummary()
    const result = await prisma.aiAgent.updateMany({
      where: { userId: user.id },
      data: {
        apiProvider: summary.provider === 'freellm api' ? 'freellm api' : summary.provider,
        model: summary.provider === 'freellm api' ? model : summary.model,
        connected: summary.configured,
      },
    })
    return ok({ applied: result.count, model, provider: summary.provider })
  }

  if (action !== 'test') return fail('Ação inválida.', 400)

  const result = await testFreellmConnection(model)
  if (result.ok) {
    await prisma.aiAgent.updateMany({
      where: { userId: user.id, apiProvider: 'freellm api' },
      data: { connected: true },
    })
  }
  return ok(result)
})
