import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, jsonOrNull, safeHandler } from '@/lib/api'
import { projectWithParsed } from '@/lib/integrations/video'

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  const where = { userId: user.id }
  const channelId = text(searchParams.get('channelId'), '')
  const status = text(searchParams.get('status'), '')
  if (channelId) where.channelId = channelId
  if (status) where.status = status
  const projects = await prisma.videoProject.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: { channel: true, _count: { select: { scenes: true } } },
  })
  return ok(projects.map(projectWithParsed))
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const channelId = text(body.channelId, '')
  if (!channelId) return fail('Selecione um canal para o projeto.', 400)
  const channel = await prisma.channel.findUnique({ where: { id: channelId, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  const project = await prisma.videoProject.create({
    data: {
      channelId,
      title: text(body.title, `Novo projeto · ${channel.name}`),
      theme: text(body.theme),
      prompt: text(body.prompt),
      settings: jsonOrNull(body.settings),
      status: 'draft',
      userId: user.id,
    },
    include: { channel: true, scenes: true },
  })
  return ok(projectWithParsed(project), { status: 201 })
})
