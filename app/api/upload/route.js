import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import { randomBytes } from 'crypto'
import { ok, fail, safeHandler, text } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VIDEO_EXTENSIONS = ['mp4', 'mov', 'avi', 'wmv', 'flv', 'webm', 'mkv']
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif']
const MAX_VIDEO_BYTES = 1024 * 1024 * 1024
const MAX_IMAGE_BYTES = 10 * 1024 * 1024

function safeName(name) {
  return String(name || 'arquivo').replace(/[^a-zA-Z0-9._-]/g, '-').slice(-80)
}

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const form = await req.formData()
  const file = form.get('file')
  const kind = text(form.get('kind'), 'video')
  if (!file || typeof file === 'string') return fail('Nenhum arquivo enviado.', 400)
  const name = safeName(file.name)
  const ext = path.extname(name).toLowerCase().replace('.', '')
  const allowed = kind === 'image' ? IMAGE_EXTENSIONS : VIDEO_EXTENSIONS
  if (!allowed.includes(ext)) return fail(`Formato .${ext || '?'} não permitido para ${kind === 'image' ? 'imagem' : 'vídeo'}.`, 400)
  const max = kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES
  if (file.size > max) return fail(`Arquivo muito grande. Limite de ${Math.round(max / (1024 * 1024))} MB.`, 413)

  const dir = path.join(process.cwd(), 'public', 'uploads')
  await mkdir(dir, { recursive: true })
  const filename = `${Date.now()}-${randomBytes(6).toString('hex')}-${name}`
  const buffer = Buffer.from(await file.arrayBuffer())
  await writeFile(path.join(dir, filename), buffer)
  return ok({
    url: `/uploads/${filename}`,
    name,
    size: file.size,
    format: ext,
    kind,
  }, { status: 201 })
})
