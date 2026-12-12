import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, jsonOrNull, safeHandler } from '@/lib/api'
import { fetchVoices, generateNarration, validateConfig, DEFAULT_MODEL } from '@/lib/voicestudio'
import fs from 'fs/promises'
import path from 'path'
import { requiredString, optionalString, maxLength } from '@/lib/validators'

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

const MAX_LIMIT = 100
const DEFAULT_LIMIT = 20

export async function GET(req) {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)

  // Special case: voices catalog
  if (searchParams.get('voices')) {
    return Response.json(await fetchVoices())
  }

  try {
    const ids = { userId: user.id }
    if (searchParams.get('channelId')) ids.channelId = searchParams.get('channelId')
    if (searchParams.get('ideaId')) ids.ideaId = searchParams.get('ideaId')

    // Pagination parameters
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
    const rawLimit = parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10)
    const limit = Math.min(MAX_LIMIT, Math.max(1, rawLimit > 0 ? rawLimit : DEFAULT_LIMIT))
    const cursor = searchParams.get('cursor') || undefined

    const take = limit + 1 // Fetch one extra to know if there's a next page

    const where = ids
    const orderBy = [{ createdAt: 'desc' }]

    const list = await prisma.narration.findMany({
      where,
      orderBy,
      take,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : { skip: (page - 1) * limit }),
      include: { channel: true, idea: true },
    })

    const hasNextPage = list.length > limit
    const items = hasNextPage ? list.slice(0, limit) : list
    const nextCursor = hasNextPage ? items[items.length - 1].id : null

    return Response.json({
      items,
      pagination: {
        page,
        limit,
        hasNextPage,
        nextCursor,
        total: null, // Optional: can add count query if needed
      },
    })
  } catch (e) {
    return Response.json({ error: e.status ? e.message : 'Erro ao buscar narrações.' }, { status: e.status || 500 })
  }
}

export async function POST(req) {
  const user = requireAuth(req)
  const body = await req.json().catch(() => ({}))

  // Validation using validators
  const titleErr = requiredString(body.title, 'title')
  if (titleErr) return Response.json({ error: titleErr }, { status: 400 })
  const textErr = requiredString(body.text, 'text')
  if (textErr) return Response.json({ error: textErr }, { status: 400 })
  if (body.text.length > 50000) return Response.json({ error: 'Texto excede o limite de 50000 caracteres.' }, { status: 400 })

  const config = {
    voice: body.voice,
    model: body.model || DEFAULT_MODEL,
    speed: body.speed ?? 0.9,
    language: body.language || 'pt-BR',
    format: body.format || 'mp3',
  }
  let data = { status: 'draft' }
  try {
    await validateConfig({ text: body.text, ...config })
    if (body.channelId) {
      const ch = await prisma.channel.findUnique({ where: { id: body.channelId, userId: user.id } })
      if (!ch) return Response.json({ error: 'Canal não encontrado.' }, { status: 404 })
    }
    if (body.ideaId) {
      const idea = await prisma.idea.findUnique({ where: { id: body.ideaId, userId: user.id } })
      if (!idea) return Response.json({ error: 'Ideia não encontrada.' }, { status: 404 })
    }
    const narration = await prisma.narration.create({
      data: {
        title: String(body.title).trim(),
        text: String(body.text),
        voice: config.voice,
        model: config.model,
        settings: JSON.stringify(config),
        status: 'draft',
        channelId: body.channelId || null,
        ideaId: body.ideaId || null,
        userId: user.id,
      },
      include: { channel: true, idea: true },
    })
    if (body.generate) {
      data.status = 'generating'
      await prisma.narration.update({ where: { id: narration.id }, data: { status: 'generating' }, include: { channel: true, idea: true } })
      const result = await generateNarration({ text: body.text, ...config })
      try {
        const updated = await prisma.narration.update({
          where: { id: narration.id },
          data: { status: 'done', audioPath: result.audioPath },
          include: { channel: true, idea: true },
        })
        return Response.json(updated, { status: 201 })
      } catch (updateError) {
        // Remove o áudio gerado se a atualização no Prisma falhar
        await safeRemoveAudio(result.audioPath)
        // Marca falha mesmo assim
        await prisma.narration.update({ where: { id: narration.id }, data: { status: 'failed' } })
        return Response.json({ error: updateError.status ? updateError.message : 'Erro ao salvar narração.', status: 500 }, { status: 500 })
      }
    }
    return Response.json(narration, { status: 201 })
  } catch (e) {
    // Se estava em modo generating e falhou, marcar como failed
    if (data.status === 'generating') {
      await prisma.narration.update({ where: { id: narration.id }, data: { status: 'failed' } })
    }
    return Response.json({ error: e.status ? e.message : 'Erro ao salvar narração.' }, { status: e.status || 500 })
  }
}
