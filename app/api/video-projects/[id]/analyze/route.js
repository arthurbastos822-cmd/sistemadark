import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { ensureChannelStyle } from '@/lib/integrations/video'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const project = await prisma.videoProject.findUnique({ where: { id: params.id, userId: user.id }, include: { channel: true } })
  if (!project) return fail('Projeto não encontrado.', 404)
  if (!project.channel) return fail('Selecione um canal antes de analisar.', 400)
  const style = await ensureChannelStyle(project.channel)
  const updated = await prisma.videoProject.update({
    where: { id: project.id },
    data: { styleAnalysis: JSON.stringify(style), status: project.status === 'draft' ? 'draft' : project.status },
    include: { channel: true, scenes: { orderBy: { order: 'asc' }, include: { videoAsset: true } } },
  })
  return ok({ style, project: updated })
})
