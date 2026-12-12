/**
 * tests/publications-worker.test.mjs — Testes unitários do processador de
 * agendamentos (regras puras, sem banco):
 *  - classificação de falhas (needs_auth / retry / failed)
 *  - backoff de retry
 *  - verificação do segredo do cron
 *
 * Executar com: npm run test:worker
 * (o loader de alias resolve "@/..." para as libs do projeto)
 */
import assert from 'node:assert/strict'
import { classifyPublishError, retryDelayMs, MAX_ATTEMPTS, RETRY_DELAYS_MS } from '../lib/publications-worker.js'
import { verifyCronSecret, cronSecretConfigured } from '../lib/cron-secret.js'

const passed = []

function check(name, fn) {
  fn()
  passed.push(name)
  console.log(`  ✓ ${name}`)
}

function authError() {
  const e = new Error('Token expirado')
  e.errorClass = 'auth'
  return e
}

function missingOAuthError() {
  const e = new Error('Canal desconectado')
  e.code = 'MISSING_OAUTH'
  e.retryable = false
  return e
}

function transientError() {
  const e = new Error('HTTP 502')
  e.errorClass = 'transient'
  e.retryable = true
  return e
}

function quotaError() {
  const e = new Error('quotaExceeded')
  e.errorClass = 'quota'
  e.retryable = true
  return e
}

function validationError() {
  const e = new Error('Título inválido')
  e.errorClass = 'validation'
  e.retryable = false
  return e
}

console.log('publications-worker:')
check('auth expirado → needs_auth', () => assert.equal(classifyPublishError(authError(), 0), 'needs_auth'))
check('credencial ausente (MISSING_OAUTH) → needs_auth', () => assert.equal(classifyPublishError(missingOAuthError(), 0), 'needs_auth'))
check('transitória na 1ª tentativa → retry', () => assert.equal(classifyPublishError(transientError(), 0), 'retry'))
check('quota na 2ª tentativa → retry', () => assert.equal(classifyPublishError(quotaError(), 1), 'retry'))
check('transitória após o limite de tentativas → failed', () => assert.equal(classifyPublishError(transientError(), MAX_ATTEMPTS - 1), 'failed'))
check('falha de validação nunca retenta', () => assert.equal(classifyPublishError(validationError(), 0), 'failed'))
check('backoff cresce (5/15/45 min)', () => {
  assert.equal(retryDelayMs(1), 5 * 60 * 1000)
  assert.equal(retryDelayMs(2), 15 * 60 * 1000)
  assert.equal(retryDelayMs(3), 45 * 60 * 1000)
  assert.equal(RETRY_DELAYS_MS.length, 3)
})

console.log('cron-secret:')
function fakeReq({ bearer, header, query } = {}) {
  return {
    headers: {
      get: name => (name === 'authorization' ? (bearer ? `Bearer ${bearer}` : '') : name === 'x-cron-secret' ? (header || '') : ''),
    },
    url: query ? `http://localhost/api/cron/publications?secret=${encodeURIComponent(query)}` : 'http://localhost/api/cron/publications',
  }
}

process.env.CRON_SECRET = 'secret-de-teste-123'
check('sem segredo configurado → recusado', () => {
  const saved = process.env.CRON_SECRET
  delete process.env.CRON_SECRET
  try {
    assert.equal(cronSecretConfigured(), false)
    assert.equal(verifyCronSecret(fakeReq({ bearer: 'x' })), false)
  } finally {
    process.env.CRON_SECRET = saved
  }
})
check('segredo em Authorization: Bearer → aceito', () => assert.equal(verifyCronSecret(fakeReq({ bearer: 'secret-de-teste-123' })), true))
check('segredo em x-cron-secret → aceito', () => assert.equal(verifyCronSecret(fakeReq({ header: 'secret-de-teste-123' })), true))
check('segredo na query string → aceito', () => assert.equal(verifyCronSecret(fakeReq({ query: 'secret-de-teste-123' })), true))
check('segredo errado → recusado', () => assert.equal(verifyCronSecret(fakeReq({ bearer: 'errado' })), false))
check('campo vazio → recusado', () => assert.equal(verifyCronSecret(fakeReq({})), false))

console.log(`\n${passed.length} testes passaram.`)
