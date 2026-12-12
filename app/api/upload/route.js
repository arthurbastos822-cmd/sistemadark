import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import { randomBytes } from 'crypto'
import { ok, fail, safeHandler, text } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { safeFilename, isDangerousPath } from '@/lib/validators'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_VIDEO_BYTES = 1024 * 1024 * 1024 // 1 GB
const MAX_IMAGE_BYTES = 10 * 1024 * 1024  // 10 MB
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024 // 50 MB (galeria/exports)

// Mime → extensão mapeamento válido (inverso do allowlist)
const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4', 'video/webm', 'video/quicktime', // .mp4 .webm .mov
  'video/x-msvideo', 'video/x-matroska', // .avi .mkv
])
const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
])

// Magic bytes para validação real de MIME
function detectMime(buffer) {
  if (buffer.length < 4) return null
  const sig = buffer.slice(0, 8).toString('hex').toLowerCase()
  if (sig.startsWith('89504e47')) return 'image/png'
  if (sig.startsWith('ffd8ff')) return 'image/jpeg'
  if (sig.startsWith('47494638')) return 'image/gif'
  if (sig.startsWith('52494646') && sig.includes('45574542')) return 'video/webm' // RIFF....WEBM
  // ISO BMFF/MP4 stores the `ftyp` box after a 4-byte box-size prefix.
  // Checking only the first bytes rejects valid MP4 files whose signature is
  // `00 00 00 xx 66 74 79 70`.
  if (buffer.length >= 12 && buffer.slice(4, 8).toString('ascii') === 'ftyp') return 'video/mp4'
  return null
}

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const form = await req.formData()
  const file = form.get('file')
  const kind = text(form.get('kind'), 'video')
  const purpose = text(form.get('purpose'), 'default')

  if (!file || typeof file === 'string') return fail('Nenhum arquivo enviado.', 400)

  // Tamanho antes de tudo — evita memória desnecessária
  const max = purpose === 'gallery' ? MAX_UPLOAD_BYTES
    : kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES
  if (file.size > max) return fail(`Arquivo muito grande. Limite de ${Math.round(max / (1024 * 1024))} MB.`, 413)

  // Lê bytes para validar MIME real (não confia no Content-Type do cliente)
  const buffer = Buffer.from(await file.arrayBuffer())
  const detectedMime = detectMime(buffer)

  const allowedMimes = kind === 'image' ? ALLOWED_IMAGE_MIMES : ALLOWED_VIDEO_MIMES
  if (!detectedMime || !allowedMimes.has(detectedMime)) {
    return fail('Tipo de arquivo não permitido. Formatos válidos: mp4, webm, mov, jpg, jpeg, png, webp, gif.', 400)
  }

  // Previne path traversal e nomes perigosos
  const originalName = safeFilename(file.name || 'arquivo')
  if (isDangerousPath(originalName)) {
    return fail('Nome de arquivo inválido.', 400)
  }

  // Extensão derivada do MIME detectado, NÃO do nome do cliente
  const extMap = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
    'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  }
  const ext = extMap[detectedMime] || 'bin'

  const dir = path.join(process.cwd(), 'public', 'uploads')
  await mkdir(dir, { recursive: true })
  // Inclui userId no nome para isolamento; random Bytes extra para unicidade
  const filename = `${user.id}-${Date.now()}-${randomBytes(8).toString('hex')}.${ext}`
  await writeFile(path.join(dir, filename), buffer)

  return ok({
    url: `/uploads/${filename}`,
    name: originalName,
    size: buffer.length,
    format: ext,
    kind,
    purpose,
  }, { status: 201 })
})
