import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import { randomBytes } from 'crypto'
import { ok, fail, safeHandler, text } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { safeFilename, isDangerousPath } from '@/lib/validators'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024 // 5 MB
const MIN_THUMBNAIL_WIDTH = 640
const MIN_THUMBNAIL_HEIGHT = 360
const RECOMMENDED_THUMBNAIL_WIDTH = 1280
const RECOMMENDED_THUMBNAIL_HEIGHT = 720

const ALLOWED_THUMBNAIL_MIMES = new Set([
  'image/jpeg', 'image/png', 'image/webp',
])

function detectMime(buffer) {
  if (buffer.length < 4) return null
  const sig = buffer.slice(0, 8).toString('hex').toLowerCase()
  if (sig.startsWith('89504e47')) return 'image/png'
  if (sig.startsWith('ffd8ff')) return 'image/jpeg'
  if (sig.startsWith('52494646') && sig.includes('57454250')) return 'image/webp' // RIFF....WEBP
  return null
}

async function getImageDimensions(buffer, mime) {
  // Parser simples para obter dimensões sem dependência externa
  if (mime === 'image/png') {
    // PNG: IHDR chunk at offset 8, width/height 4 bytes each
    if (buffer.length >= 24) {
      return {
        width: buffer.readUInt32BE(16),
        height: buffer.readUInt32BE(20),
      }
    }
  } else if (mime === 'image/jpeg') {
    // JPEG: scan for SOF marker
    let i = 2
    while (i < buffer.length - 2) {
      if (buffer[i] === 0xff && buffer[i + 1] >= 0xc0 && buffer[i + 1] <= 0xcf && buffer[i + 1] !== 0xc4 && buffer[i + 1] !== 0xcc) {
        const height = buffer.readUInt16BE(i + 5)
        const width = buffer.readUInt16BE(i + 7)
        return { width, height }
      }
      i++
    }
  } else if (mime === 'image/webp') {
    // WebP: RIFF container, VP8/VP8L chunk
    if (buffer.length >= 30 && buffer.slice(8, 12).toString('ascii') === 'VP8 ') {
      // VP8: width/height at offset 26
      return {
        width: buffer.readUInt16LE(26) & 0x3fff,
        height: buffer.readUInt16LE(28) & 0x3fff,
      }
    }
    if (buffer.length >= 25 && buffer.slice(8, 12).toString('ascii') === 'VP8L') {
      // VP8L: width/height at offset 21
      const bits = buffer.readUInt32LE(21)
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      }
    }
  }
  return null
}

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const form = await req.formData()
  const file = form.get('file')
  const channelId = text(form.get('channelId'), '')
  const sessionId = text(form.get('sessionId'), '')
  const videoProjectId = text(form.get('videoProjectId'), '')

  if (!file || typeof file === 'string') return fail('Nenhum arquivo enviado.', 400)
  if (!channelId) return fail('Canal é obrigatório.', 400)

  // Verificar se o canal pertence ao usuário
  const { prisma } = await import('@/lib/prisma')
  const channel = await prisma.channel.findFirst({ where: { id: channelId, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)

  if (file.size > MAX_THUMBNAIL_BYTES) return fail('Arquivo muito grande. Limite de 5 MB para thumbnails.', 413)

  const buffer = Buffer.from(await file.arrayBuffer())
  const detectedMime = detectMime(buffer)

  if (!detectedMime || !ALLOWED_THUMBNAIL_MIMES.has(detectedMime)) {
    return fail('Tipo de arquivo não permitido. Formatos válidos: JPG, PNG, WebP.', 400)
  }

  // Validar dimensões
  const dimensions = await getImageDimensions(buffer, detectedMime)
  if (!dimensions) {
    return fail('Não foi possível ler as dimensões da imagem.', 400)
  }

  if (dimensions.width < MIN_THUMBNAIL_WIDTH || dimensions.height < MIN_THUMBNAIL_HEIGHT) {
    return fail(`Dimensões mínimas não atingidas: ${MIN_THUMBNAIL_WIDTH}x${MIN_THUMBNAIL_HEIGHT}px. Imagem tem ${dimensions.width}x${dimensions.height}px.`, 400)
  }

  const isRecommended = dimensions.width >= RECOMMENDED_THUMBNAIL_WIDTH && dimensions.height >= RECOMMENDED_THUMBNAIL_HEIGHT

  const originalName = safeFilename(file.name || 'thumbnail')
  if (isDangerousPath(originalName)) {
    return fail('Nome de arquivo inválido.', 400)
  }

  const extMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
  const ext = extMap[detectedMime] || 'png'

  const dir = path.join(process.cwd(), 'public', 'uploads', 'thumbnails')
  await mkdir(dir, { recursive: true })
  const filename = `${user.id}-${channelId}-${Date.now()}-${randomBytes(8).toString('hex')}.${ext}`
  await writeFile(path.join(dir, filename), buffer)

  const url = `/uploads/thumbnails/${filename}`

  return ok({
    url,
    name: originalName,
    size: buffer.length,
    format: ext,
    width: dimensions.width,
    height: dimensions.height,
    isRecommended,
    mime: detectedMime,
    metadata: {
      width: dimensions.width,
      height: dimensions.height,
      format: ext,
      mime: detectedMime,
    },
  }, { status: 201 })
})