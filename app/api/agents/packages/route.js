import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, safeHandler } from '@/lib/api'
import { hasAiKey } from '@/lib/integrations/ai'

const STANDARD_PACKAGE = [
  {
    name: 'Agente de Narração Freellm Auto', role: 'narracao', tone: 'natural e envolvente',
    description: 'Transforma roteiros aprovados em texto final para locução.', objective: 'Produzir narração natural e sincronizável.',
    instructions: 'Entregue a locução final em pt-BR, com pausas e duração aproximada. Não gere áudio binário.',
  },
  {
    name: 'Agente de Edição Freellm Auto', role: 'edicao', tone: 'técnico e objetivo',
    description: 'Converte roteiros em planos técnicos de edição.', objective: 'Definir cenas, cortes, ritmo e formato.',
    instructions: 'Entregue um plano de edição executável por cena. Não afirme que renderizou um vídeo.',
  },
  {
    name: 'Agente de Thumbnail Freellm Auto', role: 'thumbnail', tone: 'criativo e direto',
    description: 'Cria conceitos e prompts visuais para thumbnails.', objective: 'Maximizar clareza, contraste e potencial de clique.',
    instructions: 'Entregue prompt visual, texto curto, composição, paleta e variações. Não afirme que gerou PNG.',
  },
  {
    name: 'Agente de SEO Freellm Auto', role: 'SEO', tone: 'estratégico e claro',
    description: 'Otimiza títulos, descrições, hashtags, tags e CTAs.', objective: 'Entregar metadados coerentes com roteiro e canal.',
    instructions: 'Entregue título, descrição, hashtags, tags e CTA em pt-BR. Não invente métricas.',
  },
]

export const GET = safeHandler(async req => {
  requireAuth(req)
  return ok({ name: 'Pacote padrão de produção', description: 'Narração, edição, thumbnail e SEO com Freellm Auto.', agents: STANDARD_PACKAGE })
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const channelId = String(body.channelId || '').trim()
  if (!channelId) return fail('Selecione um canal para instalar o pacote padrão.', 400)
  const channel = await prisma.channel.findFirst({ where: { id: channelId, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)

  const existing = await prisma.aiAgent.findMany({ where: { channelId, userId: user.id } })
  const existingRoles = new Set(existing.map(agent => String(agent.role || '').toLowerCase()))
  const missing = STANDARD_PACKAGE.filter(agent => !existingRoles.has(agent.role.toLowerCase()))
  const connected = hasAiKey()
  const created = await prisma.$transaction(missing.map(agent => prisma.aiAgent.create({
    data: {
      ...agent,
      channelId,
      language: 'pt-BR',
      model: 'auto',
      apiProvider: 'freellm api',
      status: 'active',
      responseFormat: 'Texto livre',
      connected,
      isPrimary: false,
      userId: user.id,
    },
    include: { channel: true, _count: { select: { conversations: true } } },
  })))
  return ok({ package: 'standard', channel, created, existing: existing.length, skipped: STANDARD_PACKAGE.length - missing.length, connected })
})
