/**
 * lib/validators.js — Validadores de entrada reutilizáveis para rotas API.
 *
 * Todos retornam null quando válidos, ou string com mensagem de erro.
 */

const MAX_STRING_LEN = 2000
const MAX_TITLE_LEN = 200
const MAX_TEXT_LEN = 50000
const MIN_ID_LEN = 10 // cuid() mínimo

// Regex para IDs CUID (prisma default)
const CUID_REGEX = /^c:[a-zA-Z0-9_-]{16,}$/

export function requiredString(value, fieldName) {
  if (value === undefined || value === null) return `${fieldName} é obrigatório.`
  const s = String(value).trim()
  if (!s) return `${fieldName} não pode ser vazio.`
  if (s.length > MAX_STRING_LEN) return `${fieldName} excede o limite de ${MAX_STRING_LEN} caracteres.`
  return null
}

export function optionalString(value, fieldName, maxLen = MAX_STRING_LEN) {
  if (value === undefined || value === null) return null
  const s = String(value).trim()
  if (!s) return null
  if (s.length > maxLen) return `${fieldName} excede o limite de ${maxLen} caracteres.`
  return null
}

export function maxLength(value, max, fieldName) {
  if (value === undefined || value === null) return null
  const s = String(value)
  if (s.length > max) return `${fieldName} deve ter no máximo ${max} caracteres.`
  return null
}

export function minLength(value, min, fieldName) {
  if (value === undefined || value === null) return null
  const s = String(value)
  if (s.length < min) return `${fieldName} deve ter pelo menos ${min} caracteres.`
  return null
}

export function enumValue(value, allowed, fieldName) {
  if (value === undefined || value === null) return null
  if (!allowed.includes(value)) {
    return `${fieldName} inválido. Valores aceitos: ${allowed.join(', ')}.`
  }
  return null
}

export function positiveInt(value, fieldName) {
  if (value === undefined || value === null) return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 1 || !Number.isInteger(n)) {
    return `${fieldName} deve ser um número inteiro positivo.`
  }
  return null
}

export function nonNegativeInt(value, fieldName) {
  if (value === undefined || value === null) return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    return `${fieldName} deve ser um número inteiro não negativo.`
  }
  return null
}

export function paginationParams(searchParams) {
  const take = nonNegativeInt(searchParams.get('take'), 'take')
  if (take !== null && take > 100) return 'take não pode exceder 100.'
  const skip = nonNegativeInt(searchParams.get('skip'), 'skip')
  if (skip !== null && skip > 1000) return 'skip não pode exceder 1000.'
  return null
}

export function validCuid(id) {
  if (!id || !CUID_REGEX.test(String(id))) return 'ID inválido.'
  return null
}

export function validUrl(value, fieldName = 'URL') {
  if (!value) return null
  try {
    const url = new URL(String(value))
    if (!['http:', 'https:'].includes(url.protocol)) {
      return `${fieldName} deve usar http:// ou https://.`
    }
    return null
  } catch {
    return `${fieldName} tem formato inválido.`
  }
}

export function safeFilename(name) {
  if (!name) return 'arquivo'
  // Remove path separators e caracteres perigosos
  const clean = String(name)
    .replace(/[\/\\:*?"<>|]/g, '_')
    .replace(/\.\./g, '.')
    .slice(-80)
  return clean || 'arquivo'
}

export function validateMimeType(fileBuffer, allowedMimes) {
  // Magic bytes para detecção real de MIME
  const buf = fileBuffer.slice(0, 12)
  const sig = buf.toString('hex').slice(0, 16)

  const mimeMap = {
    '89504e47': 'image/png',
    'ffd8ff': 'image/jpeg',
    '47494638': 'image/gif',
    '424d': 'image/bmp',
    '52494646': 'video/webm', // RIFF....WEBM
    '1a45dfa3': 'video/webm',
    '000000': 'video/mp4', // usualmente começa com ftyp
    '66747970': 'video/mp4', // ftyp
    '6674797069736f6d': 'video/mp4',
    '667479706d7034': 'video/mp4',
    '372abd2f': 'video/quicktime', // .mov
    '25504446': 'application/pdf',
    '52494646': null, // could be webm or awave
    '494433': 'audio/mp3',
  }

  for (const [sigKey, mime] of Object.entries(mimeMap)) {
    if (sig.startsWith(sigKey)) {
      return mime || null
    }
  }
  return null
}

export function isDangerousPath(filename) {
  const lower = filename.toLowerCase()
  // Bloqueia nomes de dispositivo Windows e caminhos absolutos
  if (/^[a-z]:\\/i.test(lower) || /^\.\\|\/\.\.$/.test(lower) || lower.includes('..\\') || lower.includes('../')) {
    return true
  }
  // Nomes de dispositivo
  const windowsDevices = ['con', 'prn', 'aux', 'nul', 'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9', 'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9']
  const baseName = lower.replace(/[^a-z0-9._-]/g, '')
  if (windowsDevices.includes(baseName)) return true
  return false
}

export function parseSortOrder(value) {
  if (!value) return { field: 'createdAt', order: 'desc' }
  const parts = String(value).split(':')
  const field = parts[0] || 'createdAt'
  const order = parts[1] === 'asc' ? 'asc' : 'desc'
  return { field, order }
}
