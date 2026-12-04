import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const project = await prisma.videoProject.findUnique({ where: { id: params.id, userId: user.id } })
  if (!project) return fail('Projeto não encontrado.', 404)
  const updated = await prisma.videoProject.update({
    where: { id: project.id },
    data: { status: 'cancelled', progress: 0, error: 'Geração cancelada pelo usuário.' },
  })
  return ok(updated)
})
