// Endpoint que integra Claude ao Hermes Agent.
// Hermes chama POST /api/claude com { prompt, contexto? }
// Resposta: { ok, resposta, modelo }
// Requer ANTHROPIC_API_KEY no .env.local
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MODEL = 'claude-3-5-sonnet-latest'

async function chamarClaude({ prompt, contexto, system, modelo, max_tokens = 2000 }) {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error('ANTHROPIC_API_KEY não definida no .env.local')

  const mensagens = []
  if (contexto) {
    mensagens.push({ role: 'user', content: `Contexto compartilhado do Hermes Agent:\n${typeof contexto === 'string' ? contexto : JSON.stringify(contexto, null, 2)}\n\nPergunta:\n${prompt}` })
  } else {
    mensagens.push({ role: 'user', content: prompt })
  }

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: modelo || MODEL,
      max_tokens,
      system: system || 'Você é Claude, integrado ao Hermes Agent via API local. Responda em português brasileiro, direto e útil.',
      messages: mensagens,
    }),
  })

  const j = await r.json()
  if (!r.ok) throw new Error(j?.error?.message || `Erro ${r.status} na API Claude`)
  const texto = (j.content || []).map((b) => b.text || '').join('').trim()
  if (!texto) throw new Error('Claude retornou resposta vazia')
  return { resposta: texto, modelo: j.model }
}

export async function POST(req) {
  try {
    // Token opcional (recomendado): defina HERMES_API_TOKEN no .env.local
    // e envie como header x-hermes-token no Hermes.
    const segredo = process.env.HERMES_API_TOKEN
    if (segredo && req.headers.get('x-hermes-token') !== segredo) {
      return Response.json({ ok: false, erro: 'token inválido' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const { prompt, contexto = '', system, modelo, max_tokens } = body
    if (!prompt || typeof prompt !== 'string') {
      return Response.json({ ok: false, erro: 'campo prompt obrigatório (string)' }, { status: 400 })
    }

    const { resposta, modelo: usado } = await chamarClaude({ prompt, contexto, system, modelo, max_tokens })
    return Response.json({ ok: true, resposta, modelo: usado })
  } catch (e) {
    return Response.json({ ok: false, erro: e.message }, { status: 500 })
  }
}

// Teste rápido: GET /api/claude → { ok: true }
export async function GET() {
  return Response.json({ ok: true, endpoint: '/api/claude', metodo: 'POST', campos: ['prompt', 'contexto?', 'system?', 'modelo?', 'max_tokens?'] })
}
