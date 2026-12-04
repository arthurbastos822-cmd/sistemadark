import { ok, safeHandler } from '@/lib/api'
import { integrationStatus } from '@/lib/integrations/platforms'

export const GET = safeHandler(async () => ok(integrationStatus()))
