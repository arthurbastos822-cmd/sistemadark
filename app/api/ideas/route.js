import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'

const VALID_STATUS = ['ideas', 'roteiro', 'narracao', 'edicao', 'revisao', 'publicado']
const VALID_PRIORITY = ['baixa', 'media', 'alta']
// constants used only for reference; mapping in validStatus handles accents

function validStatus(v) {
  if (!v) return null
  const s = String(v).toLowerCase().trim()
  const normalized = s.normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (VALID_STATUS.includes(s)) return s
  if (['ideas', 'ideias'].includes(normalized)) return 'ideas'
  if (['roteiro', 'roteiros'].includes(normalized)) return 'roteiro'
  if (['narracao', 'narração', 'narracao', 'producao', 'produção'].includes(normalized)) return 'narracao'
  if (['edicao', 'edição', 'edicao'].includes(normalized)) return 'edicao'
  if (['revisao', 'revisão', 'revisao'].includes(normalized)) return 'revisao'
  if (['publicado', 'publicados'].includes(normalized)) return 'publicado'
  return null
}

function validPriority(v) {
  if (!v) return null
  const s = String(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
  if (VALID_PRIORITY.includes(s)) return s
  if (['baixa', 'low'].includes(s)) return 'baixa'
  if (['media', 'medium'].includes(s)) return 'media'
  if (['alta', 'high'].includes(s)) return 'alta'
  return null
}

function buildData(body, isCreate) {
  const data = {}
  if (body.title !== undefined || isCreate) data.title = typeof body.title === 'string' ? body.title.trim() : ''
  if (body.description !== undefined) data.description = typeof body.description === 'string' ? body.description : ''
  if (body.status !== undefined) {
    const st = validStatus(body.status)
    if (!st) throw Object.assign(new Error('Status inválido.'), { code: 'VALIDATION' })
    data.status = st
  }
  if (body.priority !== undefined) {
    const pr = validPriority(body.priority)
    if (!pr) throw Object.assign(new Error('Prioridade inválida.'), { code: 'VALIDATION' })
    data.priority = pr
  }
  if (body.channelId !== undefined) data.channelId = body.channelId || null
  if (body.script !== undefined) data.script = typeof body.script === 'string' ? body.script : ''
  if (body.notes !== undefined) data.notes = typeof body.notes === 'string' ? body.notes : ''
  if (body.referenceUrl !== undefined) data.referenceUrl = typeof body.referenceUrl === 'string' ? body.referenceUrl : ''
  if (body.dueDate !== undefined) {
    if (!body.dueDate) data.dueDate = null
    else {
      const d = new Date(body.dueDate)
      if (isNaN(d.getTime())) throw Object.assign(new Error('Prazo inválido.'), { code: 'VALIDATION' })
      data.dueDate = d
    }
  }
  return data
}

async function assertChannelExists(channelId, userId) {
  if (!channelId) return
  const exists = await prisma.channel.findUnique({ where: { id: channelId, userId } })
  if (!exists) throw Object.assign(new Error('Canal não encontrado.'), { code: 'NOT_FOUND' })
}

// GET /api/ideas?status=&priority=&channelId=
export async function GET(req) {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')
  const priority = searchParams.get('priority')
  const channelId = searchParams.get('channelId')
  const where = { userId: user.id }
  if (status) {
    const st = validStatus(status)
    if (!st) return Response.json({ error: 'Status inválido.' }, { status: 400 })
    where.status = st
  }
  if (priority) {
    const pr = validPriority(priority)
    if (!pr) return Response.json({ error: 'Prioridade inválida.' }, { status: 400 })
    where.priority = pr
  }
  if (channelId) where.channelId = channelId
  const ideas = await prisma.idea.findMany({ where, orderBy: [{ createdAt: 'desc' }], include: { channel: true } })
  return Response.json(ideas)
}

// POST /api/ideas
export async function POST(req) {
  const user = requireAuth(req)
  const body = await req.json().catch(() => ({}))
  if (!body.title || !String(body.title).trim()) return Response.json({ error: 'Título é obrigatório.' }, { status: 400 })
  try {
    const data = buildData(body, true)
    await assertChannelExists(data.channelId, user.id)
    const idea = await prisma.idea.create({ data: { ...data, userId: user.id }, include: { channel: true } })
    return Response.json(idea, { status: 201 })
  } catch (e) {
    if (e.code === 'VALIDATION') return Response.json({ error: e.message }, { status: 400 })
    if (e.code === 'NOT_FOUND') return Response.json({ error: e.message }, { status: 404 })
    console.error(e)
    return Response.json({ error: 'Erro ao criar ideia.' }, { status: 500 })
  }
}
