import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, safeHandler } from '@/lib/api'

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const conversation = await prisma.conversation.findUnique({
    where: { id: params.id, userId: user.id },
    include: {
      agent: { include: { channel: true } },
      channel: true,
      messages: { orderBy: { createdAt: 'asc' } },
    },
  })
  if (!conversation) return fail('Conversa não encontrada.', 404)
  return ok(conversation)
})

export const PATCH = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const conversation = await prisma.conversation.findUnique({ where: { id: params.id, userId: user.id } })
  if (!conversation) return fail('Conversa não encontrada.', 404)
  const updated = await prisma.conversation.update({
    where: { id: params.id, userId: user.id },
    data: { title: text(body.title, conversation.title) },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  })
  return ok(updated)
})

export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const conversation = await prisma.conversation.findUnique({ where: { id: params.id, userId: user.id } })
  if (!conversation) return fail('Conversa não encontrada.', 404)
  await prisma.conversation.delete({ where: { id: params.id, userId: user.id } })
  return ok({ ok: true })
})
