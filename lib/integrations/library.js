import { prisma } from '@/lib/prisma'

// Biblioteca demonstrativa. Os itens são identificados como "demo" e usam
// vídeos públicos de amostra apenas para permitir testar a interface.
const DEMO_ASSETS = [
  {
    id: 'demo-asset-1',
    title: 'Cidade à noite — luzes em movimento',
    description: 'Timelapse urbano com luzes de neon e trânsito.',
    category: 'Urbano',
    tags: 'cidade,noite,neon,timelapse',
    durationMs: 12000,
    orientation: 'landscape',
    quality: 'hd',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  },
  {
    id: 'demo-asset-2',
    title: 'Floresta nebulosa — atmosfera misteriosa',
    description: 'Plano aberto de floresta com neblina e luz difusa.',
    category: 'Natureza',
    tags: 'floresta,misterio,neblina,natureza',
    durationMs: 9000,
    orientation: 'landscape',
    quality: 'hd',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  },
  {
    id: 'demo-asset-3',
    title: 'Espaço profundo — estrelas e nebulosas',
    description: 'Animação de fundo espacial com estrelas e poeira cósmica.',
    category: 'Espaço',
    tags: 'espaco,estrelas,universo,curiosidades',
    durationMs: 15000,
    orientation: 'landscape',
    quality: '4k',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
  },
  {
    id: 'demo-asset-4',
    title: 'Laboratório e tecnologia',
    description: 'Planos de equipamentos, telas e circuitos.',
    category: 'Tecnologia',
    tags: 'tecnologia,lab,ciencia,futuro',
    durationMs: 11000,
    orientation: 'landscape',
    quality: 'hd',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
  },
  {
    id: 'demo-asset-5',
    title: 'Vertical — rotina urbana',
    description: 'Composição vertical com pessoas e movimento nas ruas.',
    category: 'Urbano',
    tags: 'vertical,rotina,cidade,pessoas',
    durationMs: 8000,
    orientation: 'portrait',
    quality: 'hd',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
  },
  {
    id: 'demo-asset-6',
    title: 'Texturas e detalhes abstratos',
    description: 'Planos de apoio para transições e composições.',
    category: 'Abstrato',
    tags: 'textura,transicao,abstrato,fundo',
    durationMs: 7000,
    orientation: 'landscape',
    quality: '4k',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
  },
]

export async function ensureDemoAssets() {
  const count = await prisma.videoAsset.count()
  if (count > 0) return
  for (const asset of DEMO_ASSETS) {
    await prisma.videoAsset.upsert({
      where: { id: asset.id },
      update: {},
      create: { ...asset, license: 'demo', source: 'demo' },
    })
  }
}

function normalize(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function scoreAsset(asset, { query, tags, category, orientation, minDuration, maxDuration }) {
  let score = 0
  const haystack = normalize([asset.title, asset.description, asset.category, asset.tags].filter(Boolean).join(' '))
  const terms = normalize(query).split(/\s+/).filter(term => term.length > 2)
  for (const term of terms) if (haystack.includes(term)) score += 4
  if (category && normalize(asset.category) === normalize(category)) score += 6
  const tagList = String(tags || '').split(',').map(tag => normalize(tag.trim())).filter(Boolean)
  for (const tag of tagList) if (haystack.includes(tag)) score += 3
  if (orientation && asset.orientation === orientation) score += 2
  if (minDuration && asset.durationMs && asset.durationMs >= minDuration) score += 1
  if (maxDuration && asset.durationMs && asset.durationMs <= maxDuration) score += 1
  return score
}

export async function searchAssets({ query = '', tags = '', category = '', orientation = '', minDuration = null, maxDuration = null, excludeIds = [], limit = 20 } = {}) {
  await ensureDemoAssets()
  const assets = await prisma.videoAsset.findMany({ orderBy: { createdAt: 'asc' } })
  const excluded = new Set(excludeIds.filter(Boolean))
  return assets
    .filter(asset => !excluded.has(asset.id))
    .map(asset => ({ ...asset, score: scoreAsset(asset, { query, tags, category, orientation, minDuration, maxDuration }) }))
    .sort((a, b) => b.score - a.score || (a.title || '').localeCompare(b.title || ''))
    .slice(0, limit)
}
