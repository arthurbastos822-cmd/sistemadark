import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, jsonOrNull, safeHandler } from '@/lib/api'
import { fetchVoices, generateNarration, validateConfig, DEFAULT_MODEL } from '@/lib/voicestudio'
import { requiredString, optionalString, enumValue, maxLength, positiveInt } from '@/lib/validators'
import fs from 'fs/promises'
import path from 'path'

const NARRATION_STATUSES = ['draft', 'generating', 'done', 'failed']

// Rastauração segura do áudio — só remove se o path estiver dentro de public/audio
async function safeRemoveAudio(audioPath) {
  if (!audioPath) return
  try {
    const resolved = path.resolve('public', audioPath)
    const publicResolved = path.resolve('public')
    if (!resolved.startsWith(publicResolved + path.sep) && resolved !== publicResolved) return
    await fs.access(resolved)
    await fs.unlink(resolved)
  } catch {
    // Arquivo já ausente ou fora do escopo — silencioso
  }
}

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const narration = await prisma.narration.findUnique({
    where: { id: params.id, userId: user.id },
    include: { channel: true, idea: true },
  })
  if (!narration) return fail('Narração não encontrada.', 404)
  return ok(narration)
})

export const PUT = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)

  const existing = await prisma.narration.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Narração não encontrada.', 404)

  const data = {}
  if (body.title !== undefined) {
    const titleErr = requiredString(body.title, 'title')
    if (titleErr) return fail(titleErr, 400)
    data.title = text(body.title, '')
  }
  if (body.text !== undefined) {
    const textErr = requiredString(body.text, 'text')
    if (textErr) return fail(textErr, 400)
    if (body.text.length > 50000) return fail('Texto excede o limite de 50000 caracteres.', 400)
    data.text = text(body.text)
  }
  if (body.voice !== undefined) data.voice = text(body.voice)
  if (body.model !== undefined) data.model = text(body.model, DEFAULT_MODEL)
  if (body.settings !== undefined) data.settings = jsonOrNull(body.settings)
  if (body.status !== undefined) {
    const statusErr = enumValue(body.status, NARRATION_STATUSES, 'status')
    if (statusErr) return fail(statusErr, 400)
    data.status = body.status
  }
  if (body.channelId !== undefined) {
    if (body.channelId === null) {
      data.channelId = null
    } else {
      const channel = await prisma.channel.findUnique({ where: { id: text(body.channelId, ''), userId: user.id } })
      if (!channel) return fail('Canal não encontrado.', 404)
      data.channelId = channel.id
    }
  }
  if (body.ideaId !== undefined) {
    if (body.ideaId === null) {
      data.ideaId = null
    } else {
      const idea = await prisma.idea.findUnique({ where: { id: text(body.ideaId, ''), userId: user.id } })
      if (!idea) return fail('Ideia não encontrada.', 404)
      data.ideaId = idea.id
    }
  }

  // Se houver mudança de voz/texto/model e generate=true, regenerar áudio
  const shouldRegenerate = body.generate === true && (body.text !== undefined || body.voice !== undefined || body.model !== undefined)
  const config = {
    voice: data.voice ?? existing.voice,
    model: data.model ?? existing.model,
    speed: body.speed ?? 0.9,
    language: body.language || 'pt-BR',
    format: body.format || 'mp3',
  }

  try {
    // Se haver regerar, define status generating antes de tentar
    if (shouldRegenerate) {
      data.status = 'generating'
    }

    const narration = await prisma.narration.update({
      where: { id: params.id },
      data,
      include: { channel: true, idea: true },
    })

    if (shouldRegenerate) {
      const result = await generateNarration({ text: narration.text, ...config })
      // Se áudio criado mas update no Prisma falhar, remove o arquivo gerado
      try {
        const updated = await prisma.narration.update({
          where: { id: params.id },
          data: { status: 'done', audioPath: result.audioPath },
          include: { channel: true, idea: true },
        })
        return ok(updated)
      } catch (updateError) {
        // Remove o áudio gerado se a atualização no Prisma falhar
        await safeRemoveAudio(result.audioPath)
        throw updateError
      }
    }

    return ok(narration)
  } catch (e) {
    if (shouldRegenerate) {
      await prisma.narration.update({ where: { id: params.id }, data: { status: 'failed' } })
    }
    return fail(e.status ? e.message : 'Erro ao atualizar narração.', e.status || 500)
  }
})

export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const existing = await prisma.narration.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Narração não encontrada.', 404)
  // Remove o arquivo de áudio somente se o path estiver dentro de public/audio
  await safeRemoveAudio(existing.audioPath)
  await prisma.narration.delete({ where: { id: params.id } })
  return ok({ ok: true })
})
