import { prisma } from '@/lib/prisma'
import { requireAuth, errorResponse } from '@/lib/auth-route'
import { NextResponse } from 'next/server'

const VALID_STATUSES = ['planejamento', 'ativo', 'pausado']
const VALID_PLATFORMS = ['youtube', 'tiktok', 'instagram', 'kwai']

function validate(data, partial = false) {
  const errors = []
  if (!partial && (!data.name || !data.name.trim())) errors.push('Nome é obrigatório')
  if (partial && data.name !== undefined && !data.name.trim()) errors.push('Nome não pode ser vazio')
  if (data.youtubeUrl && !/^https?:\/\/.*youtube\.com\//.test(data.youtubeUrl) && !/^https?:\/\/youtu\.be\//.test(data.youtubeUrl)) {
    errors.push('URL deve ser do YouTube')
  }
  if (data.status && !VALID_STATUSES.includes(data.status)) errors.push('Status inválido')
  if (data.platform && !VALID_PLATFORMS.includes(data.platform)) errors.push('Plataforma inválida')
  return errors
}

function sanitize(data) {
  return {
    name: data.name?.trim(),
    youtubeUrl: data.youtubeUrl?.trim() || null,
    youtubeId: data.youtubeId?.trim() || null,
    niche: data.niche?.trim() || null,
    description: data.description?.trim() || null,
    language: data.language?.trim() || 'pt-BR',
    status: data.status || 'planejamento',
    platform: data.platform || 'youtube',
    handle: data.handle?.trim() || null,
    avatarUrl: data.avatarUrl?.trim() || null,
    connectionStatus: data.connectionStatus || 'disconnected',
  }
}

// GET /api/channels?search=&status=&platform=&connection=
export async function GET(req) {
  try {
    const user = requireAuth(req)
    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search') || ''
    const status = searchParams.get('status') || ''
    const platform = searchParams.get('platform') || ''
    const connection = searchParams.get('connection') || ''
    const CONN = ['connected', 'disconnected', 'expired', 'error']

    const where = { userId: user.id }
    if (search) where.name = { contains: search, mode: 'insensitive' }
    if (status && VALID_STATUSES.includes(status)) where.status = status
    if (platform && VALID_PLATFORMS.includes(platform)) where.platform = platform
    if (connection && CONN.includes(connection)) where.connectionStatus = connection

    const channels = await prisma.channel.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { agents: true, _count: { select: { videos: true, publications: true } } },
    })
    return NextResponse.json(channels)
  } catch (e) {
    console.error(e)
    const { status, body } = errorResponse(e, 'Erro ao listar canais')
    return NextResponse.json(body, { status })
  }
}

// POST /api/channels
export async function POST(req) {
  try {
    const user = requireAuth(req)
    const body = await req.json()
    const errors = validate(body)
    if (errors.length) return NextResponse.json({ error: errors.join(', ') }, { status: 400 })
    const channel = await prisma.channel.create({ data: { ...sanitize(body), userId: user.id } })
    return NextResponse.json(channel, { status: 201 })
  } catch (e) {
    console.error(e)
    const { status, body } = errorResponse(e, 'Erro ao criar canal')
    return NextResponse.json(body, { status })
  }
}
