import fs from 'fs/promises'
import path from 'path'
import crypto from 'crypto'

export const DEFAULT_MODEL = 'eleven_multilingual_v2'
const fail = (message, status = 502) => Object.assign(new Error(message), { status })
function headers() { return { 'xi-api-key': process.env.ELEVENLABS_API_KEY } }
function apiError(status) {
  if (status === 401 || status === 403) return fail('Falha de autenticação ou permissão na ElevenLabs.', 502)
  if (status === 429) return fail('Limite ou cota da ElevenLabs atingido.', 502)
  if (status === 400 || status === 422) return fail('A ElevenLabs rejeitou os parâmetros ou créditos estão indisponíveis.', 502)
  return fail('Serviço ElevenLabs indisponível.', 502)
}
export async function fetchVoices() {
  if (!process.env.ELEVENLABS_API_KEY) return { configured:false, voices:[] }
  const voices = [], seen = new Set()
  let token = ''
  do {
    const query = new URLSearchParams({ page_size:'100' })
    if (token) query.set('next_page_token', token)
    const response = await fetch(`https://api.elevenlabs.io/v2/voices?${query}`, { headers:headers(), cache:'no-store' })
    if (!response.ok) throw apiError(response.status)
    const data = await response.json()
    if (!Array.isArray(data.voices)) throw fail('Resposta de catálogo ElevenLabs inválida.')
    voices.push(...data.voices)
    if (!data.has_more) break
    token = data.next_page_token
    if (typeof token !== 'string' || !token || seen.has(token)) throw fail('Paginação do catálogo ElevenLabs inválida.')
    seen.add(token)
  } while (true)
  return { configured:true, voices }
}
export async function validateConfig({ text, voice, model }) {
  if (!process.env.ELEVENLABS_API_KEY) throw fail('Configure ELEVENLABS_API_KEY no servidor.', 503)
  if (typeof text !== 'string' || !text.trim() || typeof voice !== 'string' || !voice || model !== DEFAULT_MODEL) throw fail('Texto, voz ou modelo inválido.', 400)
  const catalog = await fetchVoices()
  if (!catalog.voices.some(v => v.voice_id === voice)) throw fail('Voz não encontrada na conta ElevenLabs.', 400)
}
export async function generateNarration({ text, voice, model }) {
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, { method:'POST', headers:{ ...headers(), 'Content-Type':'application/json' }, body:JSON.stringify({ text, model_id:model }) })
  if (!response.ok) throw apiError(response.status)
  const audio = Buffer.from(await response.arrayBuffer())
  if (audio.length < 4 || !(audio.subarray(0,3).toString() === 'ID3' || (audio[0] === 0xff && (audio[1] & 0xe0) === 0xe0))) throw fail('Resposta de áudio ElevenLabs inválida.')
  const directory = path.join(process.cwd(), 'public', 'audio')
  await fs.mkdir(directory, { recursive:true })
  const filename = `${crypto.randomUUID()}.mp3`
  await fs.writeFile(path.join(directory, filename), audio, { flag:'wx' })
  return { audioPath:`/audio/${filename}` }
}
