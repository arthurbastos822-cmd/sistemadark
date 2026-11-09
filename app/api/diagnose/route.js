import { fetchVoices, validateConfig } from '@/lib/minimax'

const VOCES_KEYS = ['id', 'voice_id', 'name', 'label', 'language', 'voice_name']
const STATUS_KEYS = ['status_code', 'status_msg']

function pathKeyArray(target, keys, prefix = '') {
  return keys.map(k => `${prefix}${k}`)
}

function flattenObject(value, depth = 1, pathPrefix = '', out = {}) {
  if (depth <= 0) return out
  if (typeof value === 'string' && value.length < 80) out[pathPrefix] = value
  else if (typeof value === 'number' || typeof value === 'boolean') out[pathPrefix] = value
  else if (Array.isArray(value)) {
    out[pathPrefix] = `array(${value.length})`
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      flattenObject(v, depth - 1, `${pathPrefix}.${k}`, out)
    }
  }
  return out
}

export async function GET(req) {
  try {
    const voices = await fetchVoices()
    return Response.json({
      configured: !!voices?.configured,
      requested_voice_type: 'system',
      requested_endpoint: 'POST https://api.minimax.io/v1/get_voice',
      auth_mode: 'Authorization: Bearer env',
      counts: { voices: Array.isArray(voices?.voices) ? voices.voices.length : 0, configured: voices?.configured === true },
      voices: voices?.voices || [],
      structure: voices ? flattenedSchemaPath(voices.voices) : null,
      base_resp: { status_code: null, status_msg: null },
      safety: 'SANITIZED: no API key, token, authorization header, or credit balance exposed.',
    })
  } catch (e) {
    return Response.json({ error: e.message, configured: false, safety: 'SANITIZED: no sensitive fields exposed.' })
  }
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}))
    const cfgCheck = await validateConfig({ text: '', voice: body.voice || DEFAULT_VOICE, model: body.model || DEFAULT_MODEL, speed: body.speed ?? 0.9 })
    if (!cfgCheck.ok) return Response.json({ error: cfgCheck.error, validation: { voice_ok: false, model_ok: !!cfgCheck.ok, speed_ok: cfgCheck.ok === true } })
    const voices = await fetchVoices()
    const voes = voices.voices?.length ? [] : []
    return Response.json({
      status: 'ok',
      validation: cfgCheck,
      counts: voices ? { voices: voices.voices?.length || 0, configured: voices.configured === true } : { voices: 0, configured: false },
      requested_endpoint: 'POST https://api.minimax.io/v1/get_voice',
      auth_mode: 'Authorization: Bearer env',
      safety: 'SANITIZED: no API key, token, authorization header, or credit balance exposed.',
    })
  } catch (e) {
    return Response.json({ error: e.message, status: 'error' })
  }
}

function flattenedSchemaPath(array) {
  if (!Array.isArray(array)) return null
  const result = {}
  const firstKeys = new Set()
  array.slice(0, 3).forEach((v, i) => {
    const shallow = typeof v === 'object' ? Object.keys(v) : ['value']
    shallow.forEach(k => firstKeys.add(k))
  })
  result['array_of'] = firstKeys.size
  result['first_item_labels'] = array[0] ? Object.keys(array[0]) : []
  result['first_item_sample_field_count'] = array[0] ? Object.keys(array[0]).length : 0
  return result
}
