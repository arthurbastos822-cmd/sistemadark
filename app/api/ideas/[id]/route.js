import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
const VALID_STATUS = ['ideas', 'roteiro', 'narracao', 'edicao', 'revisao', 'publicado']
const VALID_PRIORITY = ['baixa', 'media', 'alta']

function validStatus(v) {
  if (!v) return null
  const s = String(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (VALID_STATUS.includes(s)) return s
  if (['ideas', 'ideias'].includes(s)) return 'ideas'
  if (['roteiro', 'roteiros'].includes(s)) return 'roteiro'
  if (['narracao', 'narração', 'narracao'].includes(s)) return 'narracao'
  if (['edicao', 'edição', 'edicao'].includes(s)) return 'edicao'
  if (['revisao', 'revisão', 'revisao'].includes(s)) return 'revisao'
  if (['publicado', 'publicados'].includes(s)) return 'publicado'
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
  if (isCreate && body.title !== undefined) data.title = typeof body.title === 'string' ? body.title.trim() : ''
  else if (body.title !== undefined) data.title = typeof body.title === 'string' ? body.title.trim() : ''
  if (body.description !== undefined) data.description = typeof body.description === 'string' ? body.description : ''
  if (body.status !== undefined) { const st = validStatus(body.status); if (!st) throw Object.assign(new Error('Status inválido.'), { code: 'VALIDATION' }); data.status = st }
  if (body.priority !== undefined) { const pr = validPriority(body.priority); if (!pr) throw Object.assign(new Error('Prioridade inválida.'), { code: 'VALIDATION' }); data.priority = pr }
  if (body.channelId !== undefined) data.channelId = body.channelId || null
  if (body.script !== undefined) data.script = typeof body.script === 'string' ? body.script : ''
  if (body.notes !== undefined) data.notes = typeof body.notes === 'string' ? body.notes : ''
  if (body.referenceUrl !== undefined) data.referenceUrl = typeof body.referenceUrl === 'string' ? body.referenceUrl : ''
  if (body.dueDate !== undefined) {
    if (!body.dueDate) data.dueDate = null
    else { const d = new Date(body.dueDate); if (isNaN(d.getTime())) throw Object.assign(new Error('Prazo inválido.'), { code: 'VALIDATION' }); data.dueDate = d }
  }
  return data
}

// GET /api/ideas/[id]
export async function GET(req, { params }) {
  const user = requireAuth(req)
  try {
    const idea = await prisma.idea.findUnique({ where: { id: params.id, userId: user.id } })
    if (!idea) return Response.json({ error: 'Ideia não encontrada.' }, { status: 404 })
    return Response.json(idea)
  } catch (e) { console.error(e); return Response.json({ error: 'Erro ao buscar ideia.' }, { status: 500 }) }
}

// PUT /api/ideas/[id]
export async function PUT(req, { params }) {
  const user = requireAuth(req)
  const body = await req.json().catch(() => ({}))
  try {
    const idea = await prisma.idea.findUnique({ where: { id: params.id, userId: user.id } })
    if (!idea) return Response.json({ error: 'Ideia não encontrada.' }, { status: 404 })
    const data = buildData(body, false)
    if (data.channelId) {
      const ch = await prisma.channel.findUnique({ where: { id: data.channelId, userId: user.id } })
      if (!ch) return Response.json({ error: 'Canal não encontrado.' }, { status: 404 })
    }
    const updated = await prisma.idea.update({ where: { id: params.id }, data, include: { channel: true } })
    return Response.json(updated)
  } catch (e) {
    if (e.code === 'VALIDATION') return Response.json({ error: e.message }, { status: 400 })
    console.error(e)
    return Response.json({ error: 'Erro ao atualizar ideia.' }, { status: 500 })
  }
}

// DELETE /api/ideas/[id]
export async function DELETE(req, { params }) {
  const user = requireAuth(req)
  try {
    const idea = await prisma.idea.findUnique({ where: { id: params.id, userId: user.id } })
    if (!idea) return Response.json({ error: 'Ideia não encontrada.' }, { status: 404 })
    await prisma.idea.delete({ where: { id: params.id } })
    return Response.json({ ok: true })
  } catch (e) { console.error(e); return Response.json({ error: 'Erro ao excluir ideia.' }, { status: 500 }) }
}
