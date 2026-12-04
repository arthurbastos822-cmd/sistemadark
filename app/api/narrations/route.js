import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { fetchVoices, generateNarration, validateConfig, DEFAULT_MODEL } from '@/lib/elevenlabs'

export async function GET(req) {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  try {
    if (searchParams.get('voices')) {
      return Response.json(await fetchVoices())
    }
    const ids = { userId: user.id }
    if (searchParams.get('channelId')) ids.channelId = searchParams.get('channelId')
    if (searchParams.get('ideaId')) ids.ideaId = searchParams.get('ideaId')
    const list = await prisma.narration.findMany({
      where: ids,
      orderBy: [{ createdAt: 'desc' }],
      include: { channel: true, idea: true },
    })
    return Response.json(list)
  } catch (e) { return Response.json({ error: e.status ? e.message : 'Erro ao buscar narrações.' }, { status: e.status || 500 }) }
}

export async function POST(req) {
  const user = requireAuth(req)
  const body = await req.json().catch(() => ({}))

  if (!body.title || !String(body.title).trim()) return Response.json({ error: 'Título é obrigatório.' }, { status: 400 })
  if (!body.text || !String(body.text).trim()) return Response.json({ error: 'Texto é obrigatório.' }, { status: 400 })
  const config = {
    voice: body.voice,
    model: body.model || DEFAULT_MODEL,
    speed: body.speed ?? 0.9,
    language: body.language || 'pt-BR',
    format: body.format || 'mp3',
  }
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
      const result = await generateNarration({ text: body.text, ...config })
      const updated = await prisma.narration.update({
        where: { id: narration.id },
        data: { status: 'done', audioPath: result.audioPath },
        include: { channel: true, idea: true },
      })
      return Response.json(updated, { status: 201 })
    }
    return Response.json(narration, { status: 201 })
  } catch (e) {
    return Response.json({ error: e.status ? e.message : 'Erro ao salvar narração.' }, { status: e.status || 500 })
  }
}
