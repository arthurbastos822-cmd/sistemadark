import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'

const VALID_STATUSES = ['planejamento', 'ativo', 'pausado']

function validate(data, partial = false) {
  const errors = []
  if (!partial && (!data.name || !data.name.trim())) errors.push('Nome é obrigatório')
  if (partial && data.name !== undefined && !data.name.trim()) errors.push('Nome não pode ser vazio')
  if (data.youtubeUrl && !/^https?:\/\/.*youtube\.com\//.test(data.youtubeUrl) && !/^https?:\/\/youtu\.be\//.test(data.youtubeUrl)) {
    errors.push('URL deve ser do YouTube')
  }
  if (data.status && !VALID_STATUSES.includes(data.status)) errors.push('Status inválido')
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
  }
}

// GET /api/channels?search=&status=
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search') || ''
    const status = searchParams.get('status') || ''

    const where = {}
    if (search) where.name = { contains: search, mode: 'insensitive' }
    if (status && VALID_STATUSES.includes(status)) where.status = status

    const channels = await prisma.channel.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(channels)
  } catch (e) {
    return NextResponse.json({ error: 'Erro ao listar canais' }, { status: 500 })
  }
}

// POST /api/channels
export async function POST(req) {
  try {
    const body = await req.json()
    const errors = validate(body)
    if (errors.length) return NextResponse.json({ error: errors.join(', ') }, { status: 400 })
    const channel = await prisma.channel.create({ data: sanitize(body) })
    return NextResponse.json(channel, { status: 201 })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: 'Erro ao criar canal' }, { status: 500 })
  }
}
