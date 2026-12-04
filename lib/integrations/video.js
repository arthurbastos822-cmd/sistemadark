import { prisma } from '@/lib/prisma'
import { analyzeChannelStyle, generateVideoScript } from './ai'
import { searchAssets } from './library'
import { sleep, logIntegration } from './http'

export function parseJson(value, fallback = null) {
  if (!value) return fallback
  if (typeof value === 'object') return value
  try { return JSON.parse(value) } catch { return fallback }
}

export function projectWithParsed(project) {
  if (!project) return null
  return {
    ...project,
    settings: parseJson(project.settings, {}),
    styleAnalysis: parseJson(project.styleAnalysis, null),
    scenes: (project.scenes || []).map(scene => ({ ...scene })),
  }
}

export async function ensureChannelStyle(channel) {
  const existing = await prisma.channelStyle.findUnique({ where: { channelId: channel.id } })
  const videos = await prisma.video.findMany({ where: { channelId: channel.id }, orderBy: { createdAt: 'desc' }, take: 20 })
  const metrics = await prisma.metric.findMany({ where: { channelId: channel.id }, orderBy: { date: 'desc' }, take: 30 })
  if (existing && existing.source !== 'ai-mock') {
    return { ...parseJson(existing.summary, {}), source: existing.source, confidence: existing.confidence }
  }
  const style = await analyzeChannelStyle({ channel, videos, metrics })
  await prisma.channelStyle.upsert({
    where: { channelId: channel.id },
    update: { summary: JSON.stringify(style), confidence: style.confidence ?? null, source: style.source || 'ai-mock' },
    create: { channelId: channel.id, summary: JSON.stringify(style), confidence: style.confidence ?? null, source: style.source || 'ai-mock' },
  })
  return style
}

export async function generateVideoProject(projectId, overrides = {}) {
  const started = Date.now()
  const project = await prisma.videoProject.findUnique({
    where: { id: projectId },
    include: { channel: true, scenes: { orderBy: { order: 'asc' } } },
  })
  if (!project) throw new Error('Projeto não encontrado.')
  if (!project.channel) throw new Error('Selecione um canal antes de gerar o vídeo.')

  const settings = { ...parseJson(project.settings, {}), ...overrides }
  const prompt = String(overrides.prompt || project.prompt || project.theme || '').trim()
  const style = parseJson(project.styleAnalysis, null) || await ensureChannelStyle(project.channel)

  await prisma.videoProject.update({ where: { id: project.id }, data: { status: 'generating', progress: 12, error: null, settings: JSON.stringify(settings) } })

  // A seleção manual da biblioteca respeita a ordem escolhida pelo usuário.
  const requestedIds = Array.isArray(overrides.libraryAssetIds)
    ? overrides.libraryAssetIds
    : Array.isArray(settings.libraryAssetIds) ? settings.libraryAssetIds : []
  let assets = []
  if (requestedIds.length) {
    const found = await prisma.videoAsset.findMany({ where: { id: { in: requestedIds } } })
    const byId = new Map(found.map(asset => [asset.id, asset]))
    assets = requestedIds.map(id => byId.get(id)).filter(Boolean)
  }
  if (!assets.length) {
    assets = await searchAssets({
      query: prompt || project.theme || project.channel.niche || '',
      tags: settings.keywords || '',
      orientation: settings.aspectRatio === '9:16' ? 'portrait' : settings.aspectRatio === '1:1' ? 'square' : 'landscape',
      limit: 12,
    })
  }
  await prisma.videoProject.update({ where: { id: project.id }, data: { progress: 38 } })

  const script = await generateVideoScript({
    channel: project.channel,
    style,
    prompt,
    settings,
    assets,
  })
  await prisma.videoProject.update({ where: { id: project.id }, data: { progress: 64 } })
  await sleep(350)

  const scenes = Array.isArray(script.scenes) ? script.scenes : []
  await prisma.scene.deleteMany({ where: { projectId: project.id } })
  if (scenes.length) {
    await prisma.scene.createMany({
      data: scenes.map((scene, index) => ({
        projectId: project.id,
        order: index,
        title: scene.title || `Cena ${index + 1}`,
        description: scene.description || null,
        narration: scene.narration || null,
        videoAssetId: scene.videoAssetId || assets[index % Math.max(1, assets.length)]?.id || null,
        startMs: Number(scene.startMs) || index * Math.round(((Number(settings.duration) || 45) * 1000) / scenes.length),
        endMs: Number(scene.endMs) || (index + 1) * Math.round(((Number(settings.duration) || 45) * 1000) / scenes.length),
      })),
    })
  }
  await prisma.videoProject.update({ where: { id: project.id }, data: { progress: 82 } })
  await sleep(450)

  const firstAsset = assets[0]
  const simulated = !process.env.VIDEO_RENDER_API_KEY
  const resultVideoUrl = firstAsset?.url || null
  const updated = await prisma.videoProject.update({
    where: { id: project.id },
    data: {
      title: project.title || script.title || 'Projeto sem título',
      status: 'done',
      progress: 100,
      script: script.script || '',
      description: script.description || '',
      narration: script.narration || '',
      resultVideoUrl,
      simulated,
      settings: JSON.stringify({ ...settings, generatedTitle: script.title, hashtags: script.hashtags, cta: script.cta, audioSuggestions: script.audioSuggestions }),
    },
    include: { channel: true, scenes: { orderBy: { order: 'asc' }, include: { videoAsset: true } } },
  })
  await logIntegration({
    provider: 'video-render',
    action: 'generate',
    status: simulated ? 'mock' : 'ok',
    message: simulated ? 'Prévia demonstrativa: renderização real não conectada.' : null,
    durationMs: Date.now() - started,
  })
  return { project: projectWithParsed(updated), script, simulated }
}

export async function projectStats(projectId) {
  const project = await prisma.videoProject.findUnique({ where: { id: projectId }, select: { status: true, progress: true, error: true, simulated: true } })
  return project
}
