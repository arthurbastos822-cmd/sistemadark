import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, safeHandler } from '@/lib/api'
import { publishPublication } from '@/lib/publications'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const owned = await prisma.publication.findUnique({ where: { id: params.id, userId: user.id } })
  if (!owned) return fail('Agendamento não encontrado.', 404)
  const result = await publishPublication(params.id)
  if (result.needsAuth) return fail(result.error, 409, { code: 'AUTH_REQUIRED', publication: result.publication, message: 'Reconecte o canal com o Google e tente novamente.' })
  if (result.retry) return ok({ publication: result.publication, retry: true, simulated: false, message: result.message || 'Falha transitória: próxima tentativa automática em breve.' })
  if (result.error) return fail(result.error, 502, { publication: result.publication })
  return ok({ publication: result.publication, simulated: result.simulated, message: result.message })
})
