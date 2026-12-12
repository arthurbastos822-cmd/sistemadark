import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { renderVideoFromAudio } from '@/lib/integrations/local-video-renderer'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const project = await prisma.videoProject.findUnique({
    where: { id: params.id, userId: user.id },
    include: { automationTasks: { where: { type: 'narration' }, orderBy: { updatedAt: 'desc' }, include: { artifacts: true } } },
  })
  if (!project) return fail('Projeto não encontrado.', 404)
  if (!project.audioUrl) return fail('Gere o áudio da narração antes de renderizar o vídeo.', 409)

  await prisma.videoProject.update({ where: { id: project.id }, data: { status: 'generating', progress: 15, error: null } })
  try {
    const rendered = await renderVideoFromAudio({ projectId: project.id, audioUrl: project.audioUrl })
    const updated = await prisma.videoProject.update({
      where: { id: project.id },
      data: { resultVideoUrl: rendered.url, status: 'done', progress: 100, simulated: false, error: null },
    })

    const narrationTask = project.automationTasks[0]
    const artifact = narrationTask?.artifacts?.[0]
    if (artifact) {
      await prisma.automationArtifact.update({
        where: { id: artifact.id },
        data: { content: `${artifact.content}\n\n**MP4 real renderizado:** [Abrir / baixar](${rendered.url})` },
      })
    }

    return ok({ project: updated, videoUrl: rendered.url, audioUrl: project.audioUrl })
  } catch (error) {
    await prisma.videoProject.update({ where: { id: project.id }, data: { status: 'failed', error: error.message } }).catch(() => {})
    return fail(error.message || 'Falha ao renderizar o MP4.', 500)
  }
})
