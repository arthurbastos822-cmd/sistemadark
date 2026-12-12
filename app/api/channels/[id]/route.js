import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { NextResponse } from 'next/server'

const VALID_STATUSES = ['planejamento', 'ativo', 'pausado']
const VALID_PLATFORMS = ['youtube', 'tiktok', 'instagram', 'kwai']
const VALID_PRIVACY = ['public', 'unlisted', 'private']

// Aceita null (limpa o campo) e string (normaliza espaços) sem estourar no .trim().
const str = value => (value === undefined ? undefined : value === null ? null : String(value).trim())

function validate(data) {
  const errors = []
  if (data.name !== undefined) {
    if (typeof data.name !== 'string') errors.push('Nome inválido')
    else if (!data.name.trim()) errors.push('Nome não pode ser vazio')
  }
  if (typeof data.youtubeUrl === 'string' && data.youtubeUrl && !/^https?:\/\/.*youtube\.com\//.test(data.youtubeUrl) && !/^https?:\/\/youtu\.be\//.test(data.youtubeUrl)) {
    errors.push('URL deve ser do YouTube')
  }
  if (data.status && !VALID_STATUSES.includes(data.status)) errors.push('Status inválido')
  if (data.platform && !VALID_PLATFORMS.includes(data.platform)) errors.push('Plataforma inválida')
  if (data.defaultPrivacy && !VALID_PRIVACY.includes(data.defaultPrivacy)) errors.push('Privacidade padrão inválida')
  if (data.connectionStatus && !['connected', 'disconnected', 'expired', 'error'].includes(data.connectionStatus)) errors.push('Status de conexão inválido')
  return errors
}

// GET /api/channels/:id
export async function GET(req, { params }) {
  const user = requireAuth(req)
  try {
    const { searchParams } = new URL(req.url)
    const includeAgents = searchParams.get('include') === 'agents'

    const channel = await prisma.channel.findUnique({
      where: { id: params.id, userId: user.id },
      include: includeAgents
        ? {
            agents: {
              include: { avatars: true },
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
            },
          }
        : undefined,
    })
    if (!channel) return NextResponse.json({ error: 'Canal não encontrado' }, { status: 404 })
    return NextResponse.json(channel)
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Erro ao buscar canal' }, { status: 500 })
  }
}

// PUT /api/channels/:id
export async function PUT(req, { params }) {
  const user = requireAuth(req)
  try {
    const body = await req.json()
    const errors = validate(body)
    if (errors.length) return NextResponse.json({ error: errors.join(', ') }, { status: 400 })

    const existing = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
    if (!existing) return NextResponse.json({ error: 'Canal não encontrado' }, { status: 404 })

    const data = {}
    if (body.name !== undefined) data.name = str(body.name)
    if (body.youtubeUrl !== undefined) data.youtubeUrl = str(body.youtubeUrl) || null
    if (body.youtubeId !== undefined) data.youtubeId = str(body.youtubeId) || null
    if (body.niche !== undefined) data.niche = str(body.niche) || null
    if (body.description !== undefined) data.description = str(body.description) || null
    if (body.language !== undefined) data.language = str(body.language) || 'pt-BR'
    if (body.status !== undefined) data.status = body.status
    if (body.platform !== undefined) data.platform = body.platform
    if (body.handle !== undefined) data.handle = str(body.handle) || null
    if (body.avatarUrl !== undefined) data.avatarUrl = str(body.avatarUrl) || null
    if (body.connectionStatus !== undefined) data.connectionStatus = body.connectionStatus
    if (body.defaultPrivacy !== undefined) data.defaultPrivacy = VALID_PRIVACY.includes(body.defaultPrivacy) ? body.defaultPrivacy : 'private'
    if (body.defaultCategory !== undefined) data.defaultCategory = str(body.defaultCategory)
    if (body.defaultTags !== undefined) data.defaultTags = str(body.defaultTags)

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
  const user = requireAuth(req)
  try {
    const existing = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
    if (!existing) return NextResponse.json({ error: 'Canal não encontrado' }, { status: 404 })
    await prisma.channel.delete({ where: { id: params.id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    if (e.code === 'P2025') return NextResponse.json({ error: 'Canal não encontrado' }, { status: 404 })
    console.error(e)
    return NextResponse.json({ error: 'Erro ao excluir canal' }, { status: 500 })
  }
}
