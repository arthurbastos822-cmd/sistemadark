import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'

// Cliente da API local do VoiceStudio (app desktop, engine OmniVoice).
// Base/credencial configuráveis por env; em localhost a chave pode ser qualquer
// string não-vazia ("local"). A app escuta em 127.0.0.1:3900 enquanto roda.
const BASE = (process.env.VOICESTUDIO_BASE_URL || 'http://localhost:3900/v1').replace(/\/+$/, '')
const API_KEY = process.env.VOICESTUDIO_API_KEY || 'local'

export const DEFAULT_MODEL = 'tts-1'
// Aliases aceitos pela API compatível com OpenAI (mapeados para a voz padrão).
const OPENAI_ALIASES = ['alloy', 'echo', 'fable', 'nova', 'onyx', 'shimmer']

const fail = (message, status = 502) => Object.assign(new Error(message), { status })
const down = () => fail('VoiceStudio não está rodando em localhost:3900. Abra o app e tente de novo.', 503)
function headers() { return { Authorization: `Bearer ${API_KEY}` } }

function apiError(status) {
  if (status === 401 || status === 403) return fail('VozStudio recusou a credencial (Bearer token).', 502)
  if (status === 404) return fail('Voz não encontrada no VoiceStudio.', 400)
  if (status === 400 || status === 422) return fail('O VoiceStudio rejeitou os parâmetros de geração.', 502)
  if (status === 503) return fail('O motor de voz do VoiceStudio não está pronto (modelo carregando?).', 502)
  return fail('Serviço VoiceStudio indisponível.', 502)
}

// Converte um item de /v1/audio/voices para o formato consumido pela UI.
function normalize(raw) {
  const voiceId = String(raw?.voice_id || raw?.id || raw?.name || '')
  if (!voiceId) return null
  const language = typeof raw?.language === 'string' ? raw.language : ''
  const isProfile = raw?.type === 'profile' || raw?.kind === 'clone' || raw?.kind === 'design'
  return {
    voice_id: voiceId,
    name: String(raw?.name || voiceId),
    description: String(raw?.description || raw?.instruct || ''),
    labels: language ? { language } : {},
    category: isProfile ? 'cloned' : 'premade',
    preview_url: typeof raw?.preview_url === 'string' ? raw.preview_url : '',
    raw,
  }
}

export async function fetchVoices() {
  let response
  try {
    response = await fetch(`${BASE}/audio/voices`, { headers: headers(), cache: 'no-store' })
  } catch {
    return { configured: false, voices: [], error: 'VoiceStudio não está rodando em localhost:3900. Abra o app para carregar as vozes.' }
  }
  if (!response.ok) throw apiError(response.status)
  const data = await response.json().catch(() => null)
  if (!data || !Array.isArray(data.voices)) throw fail('Resposta de catálogo do VoiceStudio inválida.')
  const voices = data.voices.map(normalize).filter(Boolean)
  // Garante ao menos um destino válido mesmo com biblioteca vazia.
  if (!voices.length) voices.push({ voice_id: 'default', name: 'Voz padrão', description: 'Voz padrão do motor do VoiceStudio.', labels: {}, category: 'premade', preview_url: '', raw: { voice_id: 'default' } })
  return { configured: true, voices }
}

export async function validateConfig({ text, voice, model }) {
  if (typeof text !== 'string' || !text.trim()) throw fail('Texto vazio.', 400)
  if (typeof voice !== 'string' || !voice) throw fail('Nenhuma voz selecionada.', 400)
  if (model && model !== DEFAULT_MODEL) throw fail('Modelo inválido (use tts-1).', 400)
  if (voice === 'default' || OPENAI_ALIASES.includes(voice)) return
  // Confere se a voz existe — mas só bloqueia quando o catálogo está acessível,
  // para permitir salvar rascunho com o app fechado.
  const catalog = await fetchVoices()
  if (catalog.configured && !catalog.voices.some((v) => v.voice_id === voice)) {
    throw fail('Voz não encontrada na biblioteca do VoiceStudio.', 400)
  }
}

export async function generateNarration({ text, voice, model }) {
  await validateConfig({ text, voice, model })
  const payload = { model: DEFAULT_MODEL, voice, input: text, response_format: 'mp3' }
  let response
  try {
    response = await fetch(`${BASE}/audio/speech`, {
      method: 'POST',
      headers: { ...headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw down()
  }
  if (!response.ok) throw apiError(response.status)
  const audio = Buffer.from(await response.arrayBuffer())
  const isMp3 = audio.length >= 4 && (audio.subarray(0, 3).toString() === 'ID3' || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0))
  if (!isMp3) throw fail('Resposta de áudio do VoiceStudio inválida.')
  const directory = path.join(process.cwd(), 'public', 'audio')
  await fs.mkdir(directory, { recursive: true })
  const filename = `${crypto.randomUUID()}.mp3`
  await fs.writeFile(path.join(directory, filename), audio, { flag: 'wx' })
  return { audioPath: `/audio/${filename}` }
}
