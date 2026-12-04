// Cliente JS para Hermes Agent chamar Claude via seu app Next.js.
// Uso (Hermes):
//   const { chamarClaude } = require('./hermes-claude');
//   const r = await chamarClaude({ prompt: 'Resume X', contexto: '...' });
//   console.log(r.resposta);
//
// Env no Hermes (ou no .env do Hermes):
//   CLAUDE_API_URL=http://localhost:3000/api/claude
//   HERMES_API_TOKEN=opcional (mesmo valor do .env.local do Next.js)
const BASE = process.env.CLAUDE_API_URL || 'http://localhost:3000/api/claude'
const TOKEN = process.env.HERMES_API_TOKEN || ''

async function chamarClaude({ prompt, contexto = '', system, modelo, max_tokens = 2000 }) {
  if (!prompt) throw new Error('prompt obrigatório')
  const headers = { 'Content-Type': 'application/json' }
  if (TOKEN) headers['x-hermes-token'] = TOKEN

  const r = await fetch(BASE, {
    method: 'POST',
    headers,
    body: JSON.stringify({ prompt, contexto, system, modelo, max_tokens }),
  })
  const j = await r.json()
  if (!r.ok || j.ok === false) throw new Error(j.erro || `HTTP ${r.status}`)
  return j // { ok: true, resposta, modelo }
}

module.exports = { chamarClaude }

// Exemplo rápido (rode: node hermes-claude.js)
if (require.main === module) {
  chamarClaude({ prompt: 'Diga oi em 1 frase.', contexto: 'Teste de integração Hermes → Claude' })
    .then((r) => console.log('Claude:', r.resposta))
    .catch((e) => { console.error('Erro:', e.message); process.exit(1) })
}
