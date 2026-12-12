import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, safeHandler } from '@/lib/api'
import { hasAiKey } from '@/lib/integrations/ai'

const STANDARD_PACKAGE = [
  {
    name: 'Agente de Narracao Freellm Auto', role: 'narracao', tone: 'natural e envolvente',
    description: 'Transforma roteiros aprovados em texto final para locucao.', objective: 'Produzir narracao natural e sincronizavel.',
    instructions: 'Entregue a locucao final em pt-BR, com pausas e duracao aproximada. Nao gere audio binario.',
  },
  {
    name: 'Agente de Edicao Freellm Auto', role: 'edicao', tone: 'tecnico e objetivo',
    description: 'Converte roteiros em planos tecnicos de edicao.', objective: 'Definir cenas, cortes, ritmo e formato.',
    instructions: 'Entregue um plano de edicao executavel por cena. Nao afirme que renderizou um video.',
  },
  {
    name: 'Agente de Thumbnail Freellm Auto', role: 'thumbnail', tone: 'criativo e direto',
    description: 'Cria conceitos e prompts visuais para thumbnails.', objective: 'Maximizar clareza, contraste e potencial de clique.',
    instructions: 'Entregue prompt visual, texto curto, composicao, paleta e variacoes. Nao afirme que gerou PNG.',
  },
  {
    name: 'Agente de SEO Freellm Auto', role: 'SEO', tone: 'estrategico e claro',
    description: 'Otimiza titulos, descricoes, hashtags, tags e CTAs.', objective: 'Entregar metadados coerentes com roteiro e canal.',
    instructions: 'Entregue titulo, descricao, hashtags, tags e CTA em pt-BR. Nao invente metricas.',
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
