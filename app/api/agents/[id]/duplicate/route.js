import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'

export const POST = safeHandler(async (req, { params }) => {
  const existing = await prisma.aiAgent.findUnique({ where: { id: params.id } })
  if (!existing) return fail('Agente não encontrado.', 404)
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
    },
    include: { channel: true, _count: { select: { conversations: true } } },
  })
  return ok(copy, { status: 201 })
})
