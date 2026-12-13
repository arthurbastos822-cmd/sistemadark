import { ok, safeHandler } from '@/lib/api'
import { listSkills } from '@/lib/automation/skills'

export const dynamic = 'force-dynamic'

export const GET = safeHandler(async () => ok(listSkills()))
