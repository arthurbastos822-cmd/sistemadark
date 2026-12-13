import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, jsonOrNull, safeHandler } from '@/lib/api'
import { projectWithParsed } from '@/lib/integrations/video'

const STATUSES = ['draft', 'analyzing', 'generating', 'done', 'failed', 'cancelled']

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const project = await prisma.videoProject.findUnique({
    where: { id: params.id, userId: user.id },
    include: {
      channel: true,
      scenes: { orderBy: { order: 'asc' }, include: { videoAsset: true } },
      video: true,
    },
  })
  if (!project) return fail('Projeto não encontrado.', 404)
  return ok(projectWithParsed(project))
})

export const PUT = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const existing = await prisma.videoProject.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Projeto não encontrado.', 404)
  const data = {}
  if (body.title !== undefined) data.title = text(body.title, 'Projeto sem título')
  if (body.theme !== undefined) data.theme = text(body.theme)
  if (body.prompt !== undefined) data.prompt = text(body.prompt)
  if (body.settings !== undefined) data.settings = jsonOrNull(body.settings)
  if (body.script !== undefined) data.script = text(body.script)
  if (body.description !== undefined) data.description = text(body.description)
  if (body.narration !== undefined) data.narration = text(body.narration)
  if (body.status !== undefined) data.status = STATUSES.includes(body.status) ? body.status : existing.status
  if (body.channelId !== undefined) {
    const channel = await prisma.channel.findUnique({ where: { id: text(body.channelId, ''), userId: user.id } })
    if (!channel) return fail('Canal não encontrado.', 404)
    data.channelId = channel.id
  }
  const project = await prisma.videoProject.update({
    where: { id: params.id },
    data,
    include: { channel: true, scenes: { orderBy: { order: 'asc' }, include: { videoAsset: true } } },
  })
  return ok(projectWithParsed(project))
})

export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const existing = await prisma.videoProject.findUnique({
    where: { id: params.id, userId: user.id },
    include: { video: { select: { id: true, status: true } } },
  })
  if (!existing) return fail('Projeto não encontrado.', 404)
  // Um projeto gera um vídeo na biblioteca. Ao excluir o projeto, o rascunho
  // gerado também sai da biblioteca; vídeos já publicados ou agendados são
  // preservados como registro de publicação e podem ser excluídos na visão geral.
  await prisma.$transaction(async tx => {
    await tx.videoProject.delete({ where: { id: existing.id } })
    if (existing.video && !['published', 'scheduled', 'publishing'].includes(existing.video.status)) {
      await tx.video.delete({ where: { id: existing.video.id } })
    }
  })
  return ok({ ok: true })
})
