import { ok, fail, safeHandler } from '@/lib/api'
import { publishPublication } from '@/lib/publications'

export const POST = safeHandler(async (req, { params }) => {
  const result = await publishPublication(params.id)
  if (result.error) return fail(result.error, 502, { publication: result.publication })
  return ok({ publication: result.publication, simulated: result.simulated, message: result.message })
})
