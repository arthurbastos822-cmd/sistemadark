import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, safeHandler } from '@/lib/api'
import { chatWithAgent } from '@/lib/integrations/ai'

const DAY_MS = 24 * 60 * 60 * 1000

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const content = text(body.content, '')
  if (!content) return fail('Escreva uma mensagem antes de enviar.', 400)
  if (content.length > 12000) return fail('A mensagem é muito longa. Limite de 12.000 caracteres.', 400)

  const conversation = await prisma.conversation.findUnique({
    where: { id: params.id, userId: user.id },
    include: { agent: true, messages: { orderBy: { createdAt: 'asc' } } },
  })
  if (!conversation) return fail('Conversa não encontrada.', 404)
  if (!conversation.agentId || conversation.agent?.userId !== user.id) return fail('Conversa não encontrada.', 404)

  if (conversation.agent.rateLimit && conversation.agent.rateLimit > 0) {
    const since = new Date(Date.now() - DAY_MS)
    const count = await prisma.message.count({
      where: {
        role: 'user',
        createdAt: { gte: since },
        conversation: { agentId: conversation.agentId },
      },
    })
    if (count >= conversation.agent.rateLimit) {
      return fail(`Limite de ${conversation.agent.rateLimit} mensagens por dia atingido para este agente.`, 429)
    }
  }

  const userMessage = await prisma.message.create({
    data: { conversationId: conversation.id, role: 'user', content },
  })

  try {
    const history = [...conversation.messages, userMessage].map(message => ({ role: message.role, content: message.content }))
    const result = await chatWithAgent(conversation.agent, history)
    const assistantMessage = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'assistant',
        content: result.content,
        meta: JSON.stringify({ model: result.model, provider: result.provider, mock: result.mock }),
      },
    })
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        updatedAt: new Date(),
        title: conversation.messages.length === 0 ? content.slice(0, 60) : conversation.title,
      },
    })
    await prisma.aiAgent.update({
      where: { id: conversation.agentId },
      data: { lastActivityAt: new Date(), connected: result.mock ? conversation.agent.connected : true },
    })
    return ok({ userMessage, assistantMessage, mock: result.mock, provider: result.provider, model: result.model })
  } catch (error) {
    await prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } })
    return fail(error.message || 'Não foi possível obter resposta do agente.', error.status || 502, { userMessage })
  }
})
