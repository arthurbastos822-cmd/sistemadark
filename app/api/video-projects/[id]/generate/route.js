import { prisma } from '@/lib/prisma'
import { ok, fail, readJson, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { generateVideoProject } from '@/lib/integrations/video'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const project = await prisma.videoProject.findUnique({ where: { id: params.id, userId: user.id }, include: { channel: true } })
  if (!project) return fail('Projeto não encontrado.', 404)
  if (!project.channel) return fail('Selecione um canal antes de gerar o vídeo.', 400)
  if (project.status === 'generating') return fail('Já existe uma geração em andamento para este projeto.', 409)
  try {
    const result = await generateVideoProject(project.id, body)
    return ok(result)
  } catch (error) {
    await prisma.videoProject.update({ where: { id: project.id }, data: { status: 'failed', error: error.message } }).catch(() => {})
    return fail(error.message || 'Falha ao gerar o vídeo.', 500)
  }
})
