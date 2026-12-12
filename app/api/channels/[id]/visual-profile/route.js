import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, safeHandler } from '@/lib/api'

/** Obtém o perfil visual do canal. */
export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findFirst({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)

  let profile = await prisma.channelVisualProfile.findUnique({ where: { channelId: params.id } })

  // Se não existe, criar com valores padrão
  if (!profile) {
    profile = await prisma.channelVisualProfile.create({
      data: {
        channelId: params.id,
        preferredColors: '[]',
        preferredStyle: 'cartoon',
        preferredExpression: 'friendly',
        preferredAccessories: '[]',
        contrastLevel: 'medium',
        avoidElements: '[]',
      },
    })
  }

  return ok({
    ...profile,
    preferredColors: JSON.parse(profile.preferredColors || '[]'),
    preferredAccessories: JSON.parse(profile.preferredAccessories || '[]'),
    avoidElements: JSON.parse(profile.avoidElements || '[]'),
  })
})

/** Atualiza o perfil visual do canal. */
export const PATCH = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const channel = await prisma.channel.findFirst({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)

  const data = {}
  if (body.preferredColors) data.preferredColors = JSON.stringify(body.preferredColors)
  if (body.preferredStyle) data.preferredStyle = text(body.preferredStyle, 'cartoon')
  if (body.preferredExpression) data.preferredExpression = text(body.preferredExpression, 'friendly')
  if (body.preferredAccessories) data.preferredAccessories = JSON.stringify(body.preferredAccessories)
  if (body.contrastLevel) data.contrastLevel = text(body.contrastLevel, 'medium')
  if (body.avoidElements) data.avoidElements = JSON.stringify(body.avoidElements)

  const profile = await prisma.channelVisualProfile.upsert({
    where: { channelId: params.id },
    create: {
      channelId: params.id,
      preferredColors: data.preferredColors || '[]',
      preferredStyle: data.preferredStyle || 'cartoon',
      preferredExpression: data.preferredExpression || 'friendly',
      preferredAccessories: data.preferredAccessories || '[]',
      contrastLevel: data.contrastLevel || 'medium',
      avoidElements: data.avoidElements || '[]',
    },
    update: data,
  })

  return ok({
    ...profile,
    preferredColors: JSON.parse(profile.preferredColors || '[]'),
    preferredAccessories: JSON.parse(profile.preferredAccessories || '[]'),
    avoidElements: JSON.parse(profile.avoidElements || '[]'),
  })
})

/** Reseta o perfil visual do canal para valores padrão. */
export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findFirst({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)

  await prisma.channelVisualProfile.delete({ where: { channelId: params.id } })

  // Recriar com valores padrão
  const profile = await prisma.channelVisualProfile.create({
    data: {
      channelId: params.id,
      preferredColors: '[]',
      preferredStyle: 'cartoon',
      preferredExpression: 'friendly',
      preferredAccessories: '[]',
      contrastLevel: 'medium',
      avoidElements: '[]',
    },
  })

  return ok({
    ...profile,
    preferredColors: JSON.parse(profile.preferredColors || '[]'),
    preferredAccessories: JSON.parse(profile.preferredAccessories || '[]'),
    avoidElements: JSON.parse(profile.avoidElements || '[]'),
  })
})