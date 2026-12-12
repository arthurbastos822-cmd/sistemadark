import fs from 'fs/promises'
import path from 'path'
import os from 'os'
import crypto from 'crypto'
import { spawn } from 'child_process'

// Cliente da API local do VoiceStudio (app desktop, engine OmniVoice).
// Base/credencial configuráveis por env; em localhost a chave pode ser qualquer
// string não-vazia ("local"). A app escuta em 127.0.0.1:3900 enquanto roda.
const BASE = (process.env.VOICESTUDIO_BASE_URL || 'http://localhost:3900/v1').replace(/\/+$/, '')
const ORIGIN = BASE.replace(/\/v1$/, '')
const API_KEY = process.env.VOICESTUDIO_API_KEY || 'local'

// Runtime headless do VoiceStudio (Python/uvicorn), sem janela gráfica.
// Sobe sob demanda quando a porta 3900 está fechada, para não precisar abrir
// o app manualmente. Caminho configurável por env.
const RUNTIME_DIR =
  process.env.VOICESTUDIO_RUNTIME_DIR ||
  path.join(os.homedir(), 'AppData', 'Roaming', 'VoiceStudio', 'runtime', 'project')
const RUNTIME_PYTHON =
  process.env.VOICESTUDIO_PYTHON ||
  (process.platform === 'win32'
    ? path.join(RUNTIME_DIR, '.venv', 'Scripts', 'python.exe')
    : path.join(RUNTIME_DIR, '.venv', 'bin', 'python'))

export const DEFAULT_MODEL = 'tts-1'
// Aliases aceitos pela API compatível com OpenAI (mapeados para a voz padrão).
const OPENAI_ALIASES = ['alloy', 'echo', 'fable', 'nova', 'onyx', 'shimmer']

const fail = (message, status = 502) => Object.assign(new Error(message), { status })
const down = () =>
  fail(
    'VoiceStudio não está rodando em localhost:3900 e não foi possível iniciá-lo automaticamente. Verifique a instalação do app.',
    503,
  )
function headers() { return { Authorization: `Bearer ${API_KEY}` } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function apiError(status) {
  if (status === 401 || status === 403) return fail('VozStudio recusou a credencial (Bearer token).', 502)
  if (status === 404) return fail('Voz não encontrada no VoiceStudio.', 400)
  if (status === 400 || status === 422) return fail('O VoiceStudio rejeitou os parâmetros de geração.', 502)
  if (status === 503) return fail('O motor de voz do VoiceStudio não está pronto (modelo carregando?).', 502)
  return fail('Serviço VoiceStudio indisponível.', 502)
}

// --- Auto-start do backend headless -----------------------------------------

// Checagem rápida de saúde. Aborta em ~timeoutMs para não travar a request.
async function isUp(timeoutMs = 800) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${ORIGIN}/health`, { signal: ctrl.signal, cache: 'no-store' })
    return res.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

// Dispara o uvicorn (runtime headless do VoiceStudio) desanexado do processo
// do Next, sem janela. Retorna true se o processo foi criado.
async function launchServer() {
  try {
    await fs.access(RUNTIME_PYTHON)
  } catch {
    return false // runtime não instalado nesta máquina
  }
  try {
    const child = spawn(
      RUNTIME_PYTHON,
      ['-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', '3900'],
      {
        cwd: RUNTIME_DIR,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: { ...process.env, OMNIVOICE_SERVER_MODE: '1', OMNIVOICE_API_KEY: API_KEY },
      },
    )
    child.on('error', () => {})
    child.unref()
    return true
  } catch {
    return false
  }
}

// Guarda de concorrência: uma única tentativa de launch por vez.
let launching = null

/**
 * Garante que o backend do VoiceStudio esteja respondendo na porta 3900.
 * Se já estiver no ar, retorna imediatamente. Se estiver fechado, sobe o
 * runtime headless (sem janela) e espera ficar saudável.
 *
 * @returns {Promise<boolean>} true se o backend está disponível.
 */
export async function ensureServer({ waitMs = 30000 } = {}) {
  if (await isUp()) return true
  if (!launching) {
    launching = launchServer().finally(() => {
      launching = null
    })
  }
  const started = await launching
  if (!started) return false
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline) {
    if (await isUp(1500)) return true
    await sleep(500)
  }
  return false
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
  // Sobe o backend sozinho se estiver fechado, para a aba funcionar sem abrir o app.
  await ensureServer({ waitMs: 20000 })
  let response
  try {
    response = await fetch(`${BASE}/audio/voices`, { headers: headers(), cache: 'no-store' })
  } catch {
    return { configured: false, voices: [], error: 'VoiceStudio não está rodando em localhost:3900 e não foi possível iniciá-lo automaticamente.' }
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
  // Sobe o backend headless se estiver fechado antes de validar/gerar.
  const ready = await ensureServer({ waitMs: 45000 })
  if (!ready) throw down()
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

// --- Prévia de voz ----------------------------------------------------------
// Gera (e cacheia) uma amostra curta por voz para o botão "ouvir" da biblioteca.
// O catálogo do VoiceStudio não devolve preview_url, então sintetizamos sob demanda.
const PREVIEW_SAMPLE = 'Esta é uma prévia da voz.'
const previewJobs = new Map() // voiceKey -> Promise<{ url, cached }>
const previewFile = (voice) => String(voice).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'default'

export async function generatePreview({ voice, text } = {}) {
  if (typeof voice !== 'string' || !voice) throw fail('Nenhuma voz selecionada.', 400)

  // Normaliza o key do cache usando apenas caracteres seguros no nome de arquivo
  const key = String(voice).replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 80) || 'default'

  const directory = path.join(process.cwd(), 'public', 'audio', 'previews')
  const file = path.join(directory, `${key}.mp3`)
  const publicUrl = `/audio/previews/${key}.mp3`

  // Cache em disco: não regra a mesma voz a cada clique
  try {
    const stat = await fs.stat(file)
    if (stat.size > 0 && stat.size < 10 * 1024 * 1024) {
      // Arquivo existe e tem tamanho razoável (menor que 10MB)
      return { url: publicUrl, cached: true }
    }
  } catch {}

  // Deduplica cliques simultâneos na mesma voz
  if (previewJobs.has(key)) return previewJobs.get(key)

  const job = (async () => {
    const ready = await ensureServer({ waitMs: 45000 })
    if (!ready) throw down()

    // Define o texto da prévia: usa texto do parâmetro ou amostra padrão
    const previewText = (typeof text === 'string' && text.trim())
      ? text.trim().slice(0, 200)
      : PREVIEW_SAMPLE

    let response
    try {
      response = await fetch(`${BASE}/audio/speech`, {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: DEFAULT_MODEL, voice, input: previewText, response_format: 'mp3' })
      })
    } catch {
      throw down()
    }

    if (!response.ok) {
      const textError = await response.text().catch(() => '')
      // Tenta interpretar como JSON para obter mais detalhes
      let jsonError = ''
      try {
        jsonError = await response.json().catch(() => ({}))
      } catch {}
      const status = response.status
      // Mapeia erros conhecidos do VoiceStudio
      if (status === 404) throw fail('Voz não encontrada no VoiceStudio.', 400)
      if (status === 401 || status === 403) throw fail('Credencial VoiceStudio inválida.', 502)
      if (status === 422) throw fail('VoiceStudio rejeitou os parâmetros de geração.', 502)
      if (status >= 500) throw fail('VoiceStudio indisponível no momento.', 502)
      throw fail(`Erro ${status}: ${textError || 'Erro desconhecido'}.`, 502)
    }

    const audio = Buffer.from(await response.arrayBuffer())
    // Valida formato MP3
    const isMp3 = audio.length >= 4 && (audio.subarray(0, 3).toString() === 'ID3' || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0))
    if (!isMp3) throw fail('Resposta de áudio do VoiceStudio inválida (formato inesperado).', 502)

    try {
      await fs.mkdir(directory, { recursive: true })
      const tmp = `${file}.${crypto.randomUUID()}.tmp`
      try { await fs.writeFile(tmp, audio) } catch {/* ignore if tmp exists */}
      await fs.rename(tmp, file).catch(async () => {
        // fallback: tenta escrever diretamente se rename falhar
        await fs.writeFile(file, audio)
      })
    } catch (writeError) {
      throw fail('Não foi possível salvar o arquivo de prévia.', 502)
    }

    return { url: publicUrl, cached: false }
  })().finally(() => previewJobs.delete(key))

  previewJobs.set(key, job)
  return job
}
