// Worker local do processador de agendamentos.
//
// Uso:
//   npm run worker:publications            (loop a cada PUBLICATIONS_WORKER_INTERVAL_MS, padrão 30s)
//   npm run worker:publications:once       (uma varredura e sai)
//
// Em produção, o mesmo processador roda via cron externo/Vercel Cron
// apontando para POST /api/cron/publications (secret CRON_SECRET).
// O claim atômico no banco impede execução dupla mesmo com os dois ativos.
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runPublicationsProcessor } from '../lib/publications-worker.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Carrega .env/.env.local sem sobrescrever variáveis já exportadas.
function loadEnvFile(file) {
  const full = path.join(root, file)
  if (!existsSync(full)) return
  const text = readFileSync(full, 'utf8')
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i)
    if (!match) continue
    const [, key, rawValue] = match
    if (process.env[key] !== undefined) continue
    let value = rawValue.trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    process.env[key] = value
  }
}
loadEnvFile('.env')
loadEnvFile('.env.local')

const once = process.argv.includes('--once')
const intervalMs = Number(process.env.PUBLICATIONS_WORKER_INTERVAL_MS || 30_000)

async function tick() {
  try {
    const summary = await runPublicationsProcessor()
    if (summary.processed > 0 || summary.recovered > 0) {
      console.log(`[${new Date().toISOString()}] worker: processados=${summary.processed} publicados=${summary.published} simulados=${summary.simulated} retry=${summary.retry} needs_auth=${summary.needsAuth} falhas=${summary.failed} recuperados=${summary.recovered}`)
    }
  } catch (error) {
    console.error(`[${new Date().toISOString()}] worker: erro na varredura: ${error.message}`)
  }
}

console.log(`Worker de publicações iniciado (intervalo ${intervalMs / 1000}s, modo ${once ? 'once' : 'loop'}).`)
await tick()
if (once) process.exit(0)

let timer = setInterval(tick, intervalMs)
const stop = () => {
  console.log('Worker finalizando…')
  clearInterval(timer)
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
