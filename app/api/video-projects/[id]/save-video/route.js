import { prisma } from '@/lib/prisma'
import { ok, fail, readJson, text, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const project = await prisma.videoProject.findUnique({
    where: { id: params.id, userId: user.id },
    include: { channel: true, video: true, scenes: { orderBy: { order: 'asc' }, include: { videoAsset: true } } },
  })
  if (!project) return fail('Projeto não encontrado.', 404)
  if (!project.channel) return fail('O projeto não possui canal associado.', 400)
  if (project.status !== 'done') return fail('Gere o vídeo antes de salvar como rascunho.', 409)

  const settings = (() => { try { return JSON.parse(project.settings || '{}') } catch { return {} } })()
  const data = {
    title: text(body.title, settings.generatedTitle || project.title || 'Vídeo sem título'),
    description: text(body.description, project.description),
    caption: text(body.caption, settings.cta),
    hashtags: text(body.hashtags, settings.hashtags),
    category: text(body.category, project.channel.niche),
    tags: text(body.tags, settings.keywords || ''),
    visibility: text(body.visibility, 'private'),
    status: 'draft',
    userId: user.id,
    channelId: project.channelId,
    fileUrl: project.resultVideoUrl,
    thumbnailUrl: text(body.thumbnailUrl),
    durationMs: Math.round((Number(settings.duration) || 45) * 1000),
    format: 'mp4',
    source: project.simulated ? 'ai-demo' : 'ai',
    simulated: project.simulated,
  }

  const video = project.video
    ? await prisma.video.update({ where: { id: project.video.id }, data, include: { channel: true } })
    : await prisma.video.create({ data, include: { channel: true } })

  if (!project.videoId) {
    await prisma.videoProject.update({ where: { id: project.id }, data: { videoId: video.id } })
  }
  return ok(video, { status: project.video ? 200 : 201 })
})
