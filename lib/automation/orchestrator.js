import { prisma } from '@/lib/prisma'
import { generateVideoScript } from '@/lib/integrations/ai'
import { ensureChannelStyle } from '@/lib/integrations/video'
import { searchAssets } from '@/lib/integrations/library'
import { generateNarration } from '@/lib/voicestudio'
import { renderProjectVideo } from '@/lib/integrations/local-video-renderer'
import { loadSkills, buildSkillPrompt } from '@/lib/automation/skills'

// Orquestrador de produção: recebe um pedido em linguagem natural, gera
// roteiro, narração (TTS local) e o MP4 final, registrando tudo como
// AutomationSession → Task → Artifact e criando o VideoProject/Video.

export const DEFAULT_SETTINGS = {
  aspectRatio: '9:16',
  duration: 45,
  language: 'pt-BR',
}

function parseJson(value, fallback = {}) {
  if (!value) return fallback
  if (typeof value === 'object') return value
  try { return JSON.parse(value) } catch { return fallback }
}

function httpError(message, status) {
  return Object.assign(new Error(message), { status })
}

async function setTask(taskId, data) {
  return prisma.automationTask.update({ where: { id: taskId }, data }).catch(() => null)
}

export async function createSession({ userId, channelId, title, context }) {
  const channel = channelId
    ? await prisma.channel.findFirst({ where: { id: channelId, userId } })
    : null
  if (channelId && !channel) throw httpError('Canal não encontrado.', 404)

  return prisma.automationSession.create({
    data: {
      userId,
      channelId: channel?.id || null,
      title: title || 'Nova automação',
      status: 'active',
      context: JSON.stringify({ settings: DEFAULT_SETTINGS, ...(context || {}) }),
    },
    include: { channel: true },
  })
}

export async function listSessions({ userId, limit = 20 }) {
  return prisma.automationSession.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: limit,
    include: {
      channel: true,
      _count: { select: { messages: true, tasks: true } },
    },
  })
}

export async function getSession({ userId, sessionId }) {
  return prisma.automationSession.findUnique({
    where: { id: sessionId, userId },
    include: {
      channel: true,
      messages: { orderBy: { createdAt: 'asc' } },
      tasks: { orderBy: { createdAt: 'asc' }, include: { artifacts: true } },
      artifacts: { orderBy: { createdAt: 'asc' } },
      videoProject: { include: { scenes: { orderBy: { order: 'asc' } } } },
    },
  })
}

/**
 * Executa um pedido do usuário de ponta a ponta e devolve a sessão atualizada.
 * Etapas: roteiro → cenas → narração → render → vídeo salvo.
 */
export async function runSession({ userId, sessionId, message, skillIds = [] }) {
  const session = await prisma.automationSession.findUnique({
    where: { id: sessionId, userId },
    include: { channel: true },
  })
  if (!session) throw httpError('Sessão não encontrada.', 404)
  if (!session.channel) throw httpError('Selecione um canal antes de pedir um vídeo.', 400)

  const prompt = String(message || '').trim()
  if (!prompt) throw httpError('Escreva o que você quer no vídeo.', 400)

  const stored = parseJson(session.context, {})
  const settings = { ...DEFAULT_SETTINGS, ...stored.settings }
  const channel = session.channel

  // Skills escolhidas: as do pedido atual prevalecem e ficam salvas na sessão.
  const activeSkillIds = Array.isArray(skillIds) && skillIds.length
    ? skillIds
    : Array.isArray(stored.skillIds) ? stored.skillIds : []
  const skills = await loadSkills(activeSkillIds)
  const skillInstructions = buildSkillPrompt(skills)

  await prisma.automationSession.update({
    where: { id: sessionId },
    data: {
      context: JSON.stringify({ ...stored, settings, skillIds: skills.map(skill => skill.id) }),
    },
  })

  await prisma.automationMessage.create({
    data: { sessionId, userId, role: 'user', content: prompt },
  })
  await prisma.automationSession.update({
    where: { id: sessionId },
    data: { status: 'active', updatedAt: new Date() },
  })

  const scriptTask = await prisma.automationTask.create({
    data: { sessionId, type: 'script', title: 'Roteiro e cenas', status: 'running' },
  })
  const narrationTask = await prisma.automationTask.create({
    data: { sessionId, type: 'narration', title: 'Narração (TTS)', status: 'pending' },
  })
  const renderTask = await prisma.automationTask.create({
    data: { sessionId, type: 'edit', title: 'Montagem do vídeo', status: 'pending' },
  })

  let project = null
  try {
    // 1. Estilo do canal + biblioteca de apoio (pode estar vazia).
    const style = await ensureChannelStyle(channel).catch(() => ({}))
    const assets = await searchAssets({
      query: prompt,
      orientation: settings.aspectRatio === '9:16' ? 'portrait' : 'landscape',
      limit: 8,
    }).catch(() => [])

    // 2. Roteiro estruturado em cenas.
    const script = await generateVideoScript({ channel, style, prompt, settings, assets, skillInstructions })
    const scenes = Array.isArray(script.scenes) && script.scenes.length
      ? script.scenes
      : [{ title: script.title || 'Cena única', narration: script.narration || prompt }]

    await setTask(scriptTask.id, {
      status: 'approved',
      output: `${scenes.length} cena(s): ${script.title || 'sem título'}`,
    })
    await prisma.automationArtifact.create({
      data: {
        sessionId,
        taskId: scriptTask.id,
        type: 'script',
        title: script.title || 'Roteiro',
        content: JSON.stringify(script, null, 2),
        format: 'json',
        source: script.source || 'ai-live',
      },
    })

    // 3. Projeto de vídeo + cenas no banco.
    project = await prisma.videoProject.create({
      data: {
        userId,
        channelId: channel.id,
        title: script.title || 'Vídeo sem título',
        theme: prompt,
        prompt,
        status: 'generating',
        progress: 30,
        settings: JSON.stringify(settings),
        styleAnalysis: JSON.stringify(style || {}),
        script: script.script || '',
        description: script.description || '',
      },
    })
    await prisma.videoProject.update({ where: { id: project.id }, data: { progress: 40 } })

    const assetList = assets.filter(asset => asset?.id)
    const createdScenes = []
    for (let index = 0; index < scenes.length; index += 1) {
      const scene = scenes[index]
      const asset = assetList[index % Math.max(1, assetList.length)] || null
      createdScenes.push(await prisma.scene.create({
        data: {
          projectId: project.id,
          order: index,
          title: scene.title || `Cena ${index + 1}`,
          description: scene.description || null,
          narration: scene.narration || null,
          videoAssetId: asset?.id || null,
        },
        include: { videoAsset: true },
      }))
    }

    const narrationText = String(
      script.narration || createdScenes.map(scene => scene.narration).filter(Boolean).join('\n\n') || prompt,
    ).trim()

    // 4. Narração com o TTS local.
    await setTask(narrationTask.id, { status: 'running' })
    let audioPath
    try {
      const narration = await generateNarration({
        text: narrationText,
        voice: settings.voice || 'default',
        model: settings.voiceModel || 'tts-1',
      })
      audioPath = narration.audioPath
      await prisma.videoProject.update({
        where: { id: project.id },
        data: { audioUrl: audioPath, narration: narrationText, progress: 65 },
      })
      await setTask(narrationTask.id, { status: 'approved', output: `Áudio: ${audioPath}` })
      await prisma.automationArtifact.create({
        data: {
          sessionId,
          taskId: narrationTask.id,
          type: 'audio',
          title: 'Narração',
          content: `[Ouvir narração](${audioPath})`,
          format: 'markdown',
          source: 'ai-live',
          videoProjectId: project.id,
        },
      })
    } catch (error) {
      await setTask(narrationTask.id, { status: 'failed', error: error.message })
      throw httpError(`Falha na narração: ${error.message}`, 502)
    }

    // 5. Render real do MP4 (cenas + legendas + narração).
    await setTask(renderTask.id, { status: 'running' })
    const rendered = await renderProjectVideo({
      projectId: project.id,
      audioUrl: audioPath,
      scenes: createdScenes,
      settings,
    })

    // 6. Vídeo salvo na biblioteca (rascunho, pronto para publicar).
    const video = await prisma.video.create({
      data: {
        title: script.title || project.title,
        description: script.description || '',
        caption: script.cta || null,
        hashtags: script.hashtags || null,
        category: channel.niche || null,
        status: 'draft',
        userId,
        channelId: channel.id,
        fileUrl: rendered.url,
        durationMs: rendered.durationMs,
        width: rendered.width,
        height: rendered.height,
        format: 'mp4',
        source: 'ai',
        simulated: false,
      },
    })
    const updatedProject = await prisma.videoProject.update({
      where: { id: project.id },
      data: {
        status: 'done',
        progress: 100,
        resultVideoUrl: rendered.url,
        videoId: video.id,
        simulated: false,
        error: null,
      },
    })
    await setTask(renderTask.id, { status: 'approved', output: `MP4: ${rendered.url}`, videoProjectId: project.id })
    await prisma.automationArtifact.create({
      data: {
        sessionId,
        taskId: renderTask.id,
        type: 'video',
        title: 'Vídeo final',
        content: `[Assistir / baixar](${rendered.url})`,
        format: 'markdown',
        source: 'ai-live',
        videoProjectId: project.id,
      },
    })
    await prisma.automationSession.update({
      where: { id: sessionId },
      data: { videoProjectId: project.id, status: 'completed' },
    })

    await prisma.automationMessage.create({
      data: {
        sessionId,
        role: 'orchestrator',
        content: [
          `Pronto! Gerei **${script.title || 'o vídeo'}** com ${createdScenes.length} cena(s).`,
          `Duração: ${Math.round(rendered.durationMs / 1000)}s · ${rendered.width}×${rendered.height}`,
          `Vídeo: ${rendered.url}`,
          skills.length ? `Skills aplicadas: ${skills.map(skill => skill.name).join(', ')}.` : 'Skills: nenhuma (roteiro padrão).',
          'Ele está na biblioteca como rascunho — revise e publique quando quiser.',
        ].join('\n'),
        meta: JSON.stringify({ videoId: video.id, projectId: updatedProject.id, videoUrl: rendered.url }),
        userId,
      },
    })

    return getSession({ userId, sessionId })
  } catch (error) {
    if (project) {
      await prisma.videoProject.update({
        where: { id: project.id },
        data: { status: 'failed', error: error.message },
      }).catch(() => {})
    }
    await prisma.automationSession.update({ where: { id: sessionId }, data: { status: 'active' } }).catch(() => {})
    await prisma.automationMessage.create({
      data: {
        sessionId,
        role: 'system',
        content: `Não consegui concluir: ${error.message}`,
        meta: JSON.stringify({ error: true }),
        userId,
      },
    }).catch(() => {})
    throw error
  }
}
