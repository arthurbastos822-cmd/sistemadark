import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const project = await prisma.videoProject.findUnique({
    where: { id: params.id, userId: user.id },
    select: { id: true, status: true, progress: true, error: true, simulated: true, updatedAt: true },
  })
  if (!project) return fail('Projeto não encontrado.', 404)
  return ok(project)
})
