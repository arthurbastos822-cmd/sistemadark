import { NextResponse } from 'next/server'
import { runPublicationsProcessor } from '@/lib/publications-worker'
import { verifyCronSecret, cronSecretConfigured } from '@/lib/cron-secret'

export const dynamic = 'force-dynamic'

// Processa agendamentos vencidos. Protegido por CRON_SECRET (header
// 'Authorization: Bearer <segredo>' ou 'x-cron-secret'). Sem segredo
// configurado, o endpoint permanece fechado (403).
function guard(req) {
  if (!cronSecretConfigured()) {
    return NextResponse.json({ error: 'Cron não configurado. Defina CRON_SECRET para habilitar o processamento de agendamentos.' }, { status: 403 })
  }
  if (!verifyCronSecret(req)) {
    return NextResponse.json({ error: 'Segredo inválido.' }, { status: 401 })
  }
  return null
}

async function run(req) {
  const denied = guard(req)
  if (denied) return denied
  const summary = await runPublicationsProcessor()
  return NextResponse.json({ ok: true, summary })
}

export const GET = run
export const POST = run
