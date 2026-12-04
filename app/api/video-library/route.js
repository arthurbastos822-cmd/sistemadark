import { ok, safeHandler, text } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { searchAssets, ensureDemoAssets } from '@/lib/integrations/library'

export const dynamic = 'force-dynamic'

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  await ensureDemoAssets()
  const assets = await searchAssets({
    query: text(searchParams.get('query'), ''),
    tags: text(searchParams.get('tags'), ''),
    category: text(searchParams.get('category'), ''),
    orientation: text(searchParams.get('orientation'), ''),
    minDuration: Number(searchParams.get('minDuration')) || null,
    maxDuration: Number(searchParams.get('maxDuration')) || null,
    excludeIds: text(searchParams.get('exclude'), '') ? text(searchParams.get('exclude'), '').split(',') : [],
    limit: Math.min(60, Number(searchParams.get('limit')) || 24),
  })
  return ok({ assets, demo: assets.every(asset => asset.source === 'demo'), note: 'Biblioteca demonstrativa: itens marcados como demo usam vídeos públicos de amostra.' })
})
