import { prisma } from '@/lib/prisma'
import { fail, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const conversation = await prisma.conversation.findUnique({
    where: { id: params.id, userId: user.id },
    include: { agent: { include: { channel: true } }, messages: { orderBy: { createdAt: 'asc' } } },
  })
  if (!conversation) return fail('Conversa não encontrada.', 404)
  const lines = [
    `# Conversa com ${conversation.agent?.name || 'Agente'}`,
    conversation.agent?.channel ? `Canal: ${conversation.agent.channel.name}` : 'Canal: não associado',
    `Exportado em: ${new Date().toLocaleString('pt-BR')}`,
    '',
    ...conversation.messages.map(message => {
      const who = message.role === 'user' ? 'Você' : conversation.agent?.name || 'Agente'
      return `## ${who}\n${message.content}\n`
    }),
  ]
  const filename = `conversa-${conversation.id.slice(0, 8)}.md`
  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
})
