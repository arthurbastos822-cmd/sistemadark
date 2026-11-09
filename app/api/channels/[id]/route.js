import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'

const VALID_STATUSES = ['planejamento', 'ativo', 'pausado']

function validate(data) {
  const errors = []
  if (data.name !== undefined && !data.name.trim()) errors.push('Nome não pode ser vazio')
  if (data.youtubeUrl && !/^https?:\/\/.*youtube\.com\//.test(data.youtubeUrl) && !/^https?:\/\/youtu\.be\//.test(data.youtubeUrl)) {
    errors.push('URL deve ser do YouTube')
  }
  if (data.status && !VALID_STATUSES.includes(data.status)) errors.push('Status inválido')
  return errors
}

// PUT /api/channels/:id
export async function PUT(req, { params }) {
  try {
    const body = await req.json()
    const errors = validate(body)
    if (errors.length) return NextResponse.json({ error: errors.join(', ') }, { status: 400 })

    const data = {}
    if (body.name !== undefined) data.name = body.name.trim()
    if (body.youtubeUrl !== undefined) data.youtubeUrl = body.youtubeUrl.trim() || null
    if (body.youtubeId !== undefined) data.youtubeId = body.youtubeId.trim() || null
    if (body.niche !== undefined) data.niche = body.niche.trim() || null
    if (body.description !== undefined) data.description = body.description.trim() || null
    if (body.language !== undefined) data.language = body.language.trim() || 'pt-BR'
    if (body.status !== undefined) data.status = body.status

    const channel = await prisma.channel.update({ where: { id: params.id }, data })
    return NextResponse.json(channel)
  } catch (e) {
    if (e.code === 'P2025') return NextResponse.json({ error: 'Canal não encontrado' }, { status: 404 })
    console.error(e)
    return NextResponse.json({ error: 'Erro ao atualizar canal' }, { status: 500 })
  }
}

// DELETE /api/channels/:id
export async function DELETE(req, { params }) {
  try {
    await prisma.channel.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    if (e.code === 'P2025') return NextResponse.json({ error: 'Canal não encontrado' }, { status: 404 })
    console.error(e)
    return NextResponse.json({ error: 'Erro ao excluir canal' }, { status: 500 })
  }
}
