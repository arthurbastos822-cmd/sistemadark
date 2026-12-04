import { prisma } from '@/lib/prisma'
import { requireAuth, assertOwner } from '@/lib/auth-route'
import { ok, fail, safeHandler } from '@/lib/api'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const existing = await prisma.aiAgent.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Agente não encontrado.', 404)
  assertOwner(existing, user.id, 'Agente')
  const copy = await prisma.aiAgent.create({
    data: {
      name: `${existing.name} (cópia)`,
      description: existing.description,
      channelId: existing.channelId,
      role: existing.role,
      instructions: existing.instructions,
      personality: existing.personality,
      objective: existing.objective,
      tone: existing.tone,
      language: existing.language,
      rules: existing.rules,
      allowedTopics: existing.allowedTopics,
      forbiddenTopics: existing.forbiddenTopics,
      responseFormat: existing.responseFormat,
      model: existing.model,
      apiProvider: existing.apiProvider,
      apiConfig: existing.apiConfig,
      status: 'inactive',
      rateLimit: existing.rateLimit,
      notes: existing.notes,
      isPrimary: false,
      connected: existing.connected,
      userId: user.id,
    },
    include: { channel: true, _count: { select: { conversations: true } } },
  })
  return ok(copy, { status: 201 })
})
