import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

const REST_BASE = process.env.MINIMAX_BASE_URL || 'https://api.minimax.io/v1'
const API_KEY = process.env.MINIMAX_API_KEY || ''

export const DEFAULT_VOICE = 'Portuguese_CaptivatingStoryteller'
export const DEFAULT_MODEL = 'speech-2.8-hd'
export const AVAILABLE_VOICES = [DEFAULT_VOICE]
export const AVAILABLE_MODELS = [DEFAULT_MODEL]

function authHeaders() {
  if (!API_KEY) return {}
  return { Authorization: `Bearer ${API_KEY}` }
}

export async function validateConfig({ text, voice, model, speed = 0.9, language = 'pt-BR' } = {}) {
  if (!API_KEY) return { ok: false, error: 'MINIMAX_API_KEY ausente. Geração real bloqueada nesta etapa.' }
  if (!text || !text.trim()) throw Object.assign(new Error('Texto vazio.'), { code: 'VALIDATION' })
  if (!voice || !AVAILABLE_VOICES.includes(voice)) throw Object.assign(new Error('Voz inválida.'), { code: 'VALIDATION' })
  if (model && !AVAILABLE_MODELS.includes(model)) throw Object.assign(new Error('Modelo inválido.'), { code: 'VALIDATION' })
  const s = Number(speed)
  if (!(s >= 0.5 && s <= 2.0)) throw Object.assign(new Error('Velocidade fora do intervalo 0.5–2.0.'), { code: 'VALIDATION' })
  if (language !== 'pt-BR') throw Object.assign(new Error('Idioma não suportado.'), { code: 'VALIDATION' })
  return { ok: true }
}

export async function fetchVoices() {
  if (!API_KEY) return { configured: false, voices: [] }
  const res = await fetch(`${REST_BASE}/get_voice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ voice_type: 'system' }),
  })
  if (!res.ok) throw new Error(`MiniMax get_voice: ${res.status}`)
  const data = await res.json().catch(() => ({}))
  const statusCode = data?.base_resp?.status_code
  if (statusCode != null && String(statusCode) !== '0') {
    throw new Error(`MiniMax get_voice: ${data?.base_resp?.status_msg || 'erro desconhecido'}`)
  }
  let voices = null
  if (Array.isArray(data?.system_voice)) voices = data.system_voice
  else if (Array.isArray(data?.data?.system_voice)) voices = data.data.system_voice
  else if (Array.isArray(data?.data?.voices)) voices = data.data.voices
  else if (Array.isArray(data?.data)) voices = data.data
  else if (Array.isArray(data?.voices)) voices = data.voices
  if (!voices) return { configured: true, voices: [] }
  return { configured: true, voices: voices.map((v) => typeof v === 'string' ? { voice_id: v, id: v } : v) }
}

export async function generateNarration({ text, voice, model, speed = 0.9, language = 'pt-BR' } = {}) {
  const cfg = await validateConfig({ text, voice, model, speed, language })
  if (!cfg.ok) throw new Error(cfg.error || 'Configuração inválida.')

  const payload = {
    model,
    text,
    stream: false,
    output_format: 'hex',
    audio_setting: {
      format: 'mp3',
      sample_rate: 32000,
      bitrate: 128000,
      channel: 1,
    },
    voice_setting: {
      voice_id: voice,
      speed: Number(speed),
      vol: 1,
      pitch: 0,
    },
    language_boost: 'auto',
  }

  const res = await fetch(`${REST_BASE}/t2a_v2`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => ({}))
  const statusCode = data?.base_resp?.status_code
  if (!res.ok || (statusCode != null && String(statusCode) !== '0')) {
    throw new Error(data?.base_resp?.status_msg || `MiniMax t2a_v2: ${res.status}`)
  }
  const audioHex = data?.data?.audio
  if (typeof audioHex !== 'string' || !audioHex) throw new Error('MiniMax t2a_v2: resposta sem áudio.')

  const buf = Buffer.from(audioHex, 'hex')
  const filename = `${crypto.randomUUID()}.mp3`
  const outDir = path.join(process.cwd(), 'public', 'audio')
  await fs.promises.mkdir(outDir, { recursive: true })
  await fs.promises.writeFile(path.join(outDir, filename), buf)
  return { ready: true, audioPath: `/audio/${filename}` }
}
