const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')

const phrases = {
  Portuguese:'Olá! Esta é uma prévia da minha voz.', English:'Hello! This is a preview of my voice.', Spanish:'Hola, esta es una muestra de mi voz.', French:'Bonjour, voici un aperçu de ma voix.', German:'Hallo, dies ist eine Vorschau meiner Stimme.', Italian:'Ciao, questa è un’anteprima della mia voce.', Japanese:'こんにちは。これは私の声のサンプルです。', Korean:'안녕하세요. 제 목소리의 미리보기입니다.', Chinese:'你好，这是我的声音试听。', Cantonese:'你好，這是我的聲音示範。', Dutch:'Hallo, dit is een voorbeeld van mijn stem.', Russian:'Здравствуйте, это пример моего голоса.', Arabic:'مرحباً، هذه عينة من صوتي.', Hindi:'नमस्ते, यह मेरी आवाज़ का नमूना है।', Turkish:'Merhaba, bu sesimin bir örneği.', Indonesian:'Halo, ini contoh suara saya.', Vietnamese:'Xin chào, đây là giọng nói của tôi.', Ukrainian:'Вітаю, це зразок мого голосу.', Thai:'สวัสดี นี่คือตัวอย่างเสียงของฉัน', Polish:'Cześć, to próbka mojego głosu.', Romanian:'Bună, aceasta este o mostră a vocii mele.', Greek:'Γεια σας, αυτό είναι ένα δείγμα της φωνής μου.', greek:'Γεια σας, αυτό είναι ένα δείγμα της φωνής μου.', czech:'Dobrý den, toto je ukázka mého hlasu.', finnish:'Hei, tässä on näyte äänestäni.'
}
const MODEL = 'speech-2.8-hd'
const fail = (message, status) => Object.assign(new Error(message), { status })
const isMp3 = b => b.length > 4 && (b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))

function createPreviewService({ fetchVoices, request = fetch, directory = path.join(process.cwd(), '.voice-preview-cache'), apiKey = () => process.env.MINIMAX_API_KEY, baseUrl = () => process.env.MINIMAX_BASE_URL || 'https://api.minimax.io/v1', now = Date.now }) {
  const pending = new Map()
  let calls = []
  async function resolve(voice, model) {
    if (typeof voice !== 'string' || !voice || voice.length > 200 || model !== MODEL) throw fail('Voz ou modelo inválido.', 400)
    const catalog = await fetchVoices()
    if (!catalog.configured) throw fail('Catálogo de vozes indisponível.', 503)
    const entry = catalog.voices.find(v => (v.voice_id || v.id) === voice)
    if (!entry) throw fail('Voz não encontrada no catálogo.', 404)
    const language = entry.language || entry.lang || entry.locale || voice.split('_')[0]
    const text = phrases[language] || (language === 'Chinese (Mandarin)' ? phrases.Chinese : undefined)
    if (!text) throw fail('Idioma da voz não identificado para prévia.', 422)
    const key = crypto.createHash('sha256').update(JSON.stringify([1, voice, model, text])).digest('hex')
    return { file: path.join(directory, `${key}.mp3`), text, language, voice, model }
  }
  async function read(item) {
    try { const audio = await fs.readFile(item.file); return isMp3(audio) ? audio : null } catch (error) { if (error.code === 'ENOENT') return null; throw error }
  }
  async function generate(item) {
    const cached = await read(item)
    if (cached) return cached
    if (pending.has(item.file)) return pending.get(item.file)
    // ponytail: limites por processo; usar armazenamento compartilhado para múltiplas instâncias.
    calls = calls.filter(t => now() - t < 60000)
    if (calls.length >= 5) throw fail('Limite de prévias atingido. Tente novamente em um minuto.', 429)
    if (!apiKey()) throw fail('MiniMax não configurado.', 503)
    calls.push(now())
    const work = (async () => {
      let response
      try {
        response = await request(`${baseUrl()}/t2a_v2`, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${apiKey()}` }, body:JSON.stringify({ model:item.model, text:item.text, stream:false, output_format:'hex', audio_setting:{ format:'mp3', sample_rate:32000, bitrate:128000, channel:1 }, voice_setting:{ voice_id:item.voice, speed:1, vol:1, pitch:0 }, language_boost:item.language === 'Cantonese' ? 'Chinese,Yue' : 'auto' }) })
      } catch { throw fail('Não foi possível conectar à MiniMax.', 502) }
      const data = await response.json().catch(() => ({}))
      if (!response.ok || (data?.base_resp?.status_code != null && String(data.base_resp.status_code) !== '0')) {
        const rawCode = data?.base_resp?.status_code
        const code = /^(?:0|[1-9]\d{0,6})$/.test(String(rawCode)) ? Number(rawCode) : null
        const http = Number.isInteger(response.status) && response.status >= 100 && response.status <= 599 ? response.status : null
        const detail = [http && `HTTP ${http}`, code !== null && `código MiniMax ${code}`].filter(Boolean).join(', ')
        const message = typeof data?.base_resp?.status_msg === 'string' ? data.base_resp.status_msg.slice(0, 1000) : ''
        let reason = 'Não foi possível gerar a prévia na MiniMax.'
        if (http === 401 || http === 403 || code === 1004) reason = 'Falha de autenticação na MiniMax.'
        else if (/(?:insufficient|not enough|exhausted).{0,30}(?:balance|credit|funds|quota)|(?:balance|credit|funds).{0,30}(?:insufficient|not enough|exhausted)/i.test(message)) reason = 'Créditos ou saldo insuficientes na MiniMax.'
        else if (/\bvoice\b/i.test(message) && /\bmodel\b/i.test(message) && /incompatible|not compatible|unsupported|not support/i.test(message)) reason = 'Prévia indisponível para esta voz e modelo.'
        else if (code === 1002 || code === 1039 || http === 429) reason = 'Limite de requisições da MiniMax atingido.'
        else if (code === 1001 || http === 408 || (http >= 500 && http <= 599)) reason = 'Serviço MiniMax temporariamente indisponível.'
        else if (code === 2013) reason = 'Parâmetros da prévia rejeitados pela MiniMax.'
        throw fail(`${reason}${detail ? ` (${detail})` : ''}`, 502)
      }
      const hex = data?.data?.audio
      if (typeof hex !== 'string' || hex.length > 20_000_000 || !/^(?:[0-9a-f]{2})+$/i.test(hex)) throw fail('Resposta de áudio inválida.', 502)
      const audio = Buffer.from(hex, 'hex')
      if (!isMp3(audio)) throw fail('Resposta de áudio inválida.', 502)
      await fs.mkdir(directory, { recursive:true })
      const tmp = `${item.file}.${crypto.randomUUID()}.tmp`
      try { await fs.writeFile(tmp, audio, { flag:'wx' }); await fs.rename(tmp, item.file) } finally { await fs.unlink(tmp).catch(() => {}) }
      return audio
    })()
    pending.set(item.file, work)
    try { return await work } finally { pending.delete(item.file) }
  }
  return { resolve, read, generate }
}
module.exports = { createPreviewService, MODEL }
