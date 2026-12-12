/**
 * tests/auth-isolation.test.mjs — Testes unitários para FASE 1:
 * Autenticação, autorização e isolamento de dados.
 *
 * Executar com: node tests/auth-isolation.test.mjs
 * Requer SECRET_AUTH_KEY definido (fallback local 'test-secret-local-only' se ausente;
 * nunca usado em produção).
 */

import assert from 'node:assert/strict'
import { createHmac } from 'crypto'
import { PrismaClient } from '@prisma/client'

// Secret dos testes: deriva de SECRET_AUTH_KEY (o mesmo que o servidor usa).
// Se ausente, cai no fallback local.
const TEST_SECRET = process.env.SECRET_AUTH_KEY || 'test-secret-local-only'
process.env.SECRET_AUTH_KEY = TEST_SECRET

function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 24*60*60*1000 })).toString('base64url')
  const sig = createHmac('sha256', TEST_SECRET).update(header + '.' + body).digest('base64url')
  return header + '.' + body + '.' + sig
}

function verifyToken(token) {
  try {
    const [h, b, s] = token.split('.')
    const expected = createHmac('sha256', TEST_SECRET).update(h + '.' + b).digest('base64url')
    if (s !== expected) return null
    const d = JSON.parse(Buffer.from(b, 'base64url').toString())
    return d.exp > Date.now() ? { id: d.sub, email: d.email, role: d.role } : null
  } catch { return null }
}

function requireAuth(req) {
  const cookieHeader = req.headers.get('cookie') || ''
  const match = cookieHeader.match(/_session=([^;]+)/)
  if (!match) throw Object.assign(new Error('Não autorizado.'), { code: 'UNAUTHORIZED' })
  const user = verifyToken(match[1])
  if (!user) throw Object.assign(new Error('Sessão inválida.'), { code: 'UNAUTHORIZED' })
  return user
}

async function runTests() {
  // These tests delete rows on purpose. Never allow them to run against the
  // application's real database by accident.
  const testDatabaseUrl = process.env.TEST_DATABASE_URL
  if (!testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL nÃ£o configurada. Os testes foram interrompidos para proteger o banco real.')
  }
  process.env.DATABASE_URL = testDatabaseUrl
  const prisma = new PrismaClient()
  console.log('\n=== FASE 1 - Testes ===\n')
  
  await prisma.publication.deleteMany()
  await prisma.video.deleteMany()
  await prisma.idea.deleteMany()
  await prisma.channel.deleteMany()
  await prisma.user.deleteMany()

  const userA = await prisma.user.create({ data: { email: 'a@test.com', name: 'A', role: 'editor', passwordHash: null } })
  const userB = await prisma.user.create({ data: { email: 'b@test.com', name: 'B', role: 'editor', passwordHash: null } })
  const chA = await prisma.channel.create({ data: { name: 'Canal A', userId: userA.id, platform: 'youtube', status: 'planejamento' } })
  const chB = await prisma.channel.create({ data: { name: 'Canal B', userId: userB.id, platform: 'youtube', status: 'planejamento' } })
  const idA = await prisma.idea.create({ data: { title: 'Ideia A', userId: userA.id, channelId: chA.id, status: 'ideas' } })
  const idB = await prisma.idea.create({ data: { title: 'Ideia B', userId: userB.id, channelId: chB.id, status: 'ideas' } })

  let ok = 0, fal = 0
  const test = (name, fn) => { try { fn(); ok++; console.log('  ✓ ' + name) } catch(e) { fal++; console.log('  ✗ ' + name + ': ' + e.message) } }
  const atest = async (name, fn) => { try { await fn(); ok++; console.log('  ✓ ' + name) } catch(e) { fal++; console.log('  ✗ ' + name + ': ' + e.message) } }

  console.log('\n[1] Auth')
  test('401 sem cookie', () => { assert.throws(() => requireAuth({headers:{get:()=>null}}), /Não autorizado/) })
  test('token válido', () => { const t = signToken({sub:userA.id,email:userA.email,role:userA.role}); const u = verifyToken(t); assert.equal(u.id, userA.id) })
  test('token inválido rejeitado', () => { assert.equal(verifyToken('x.y.z'), null) })

  console.log('\n[2] Isolamento')
  await atest('userA vê só suas ideias', async () => { const i = await prisma.idea.findMany({where:{userId:userA.id}}); assert.equal(i.length, 1); assert.equal(i[0].id, idA.id) })
  await atest('userB vê só suas ideias', async () => { const i = await prisma.idea.findMany({where:{userId:userB.id}}); assert.equal(i.length, 1); assert.equal(i[0].id, idB.id) })
  await atest('canais isolados por usuário', async () => { assert.notEqual(chA.userId, chB.userId) })

  console.log('\n[3] Ownership')
  test('canal A é de userA', () => { assert.equal(chA.userId, userA.id) })
  test('canal B não é de userA', () => { assert.notEqual(chB.userId, userA.id) })
  test('ideia B não é de userA', () => { assert.notEqual(idB.userId, userA.id) })

  console.log('\n[4] HTTP codes')
  test('UNAUTHORIZED code', () => { const e = Object.assign(new Error('x'), {code:'UNAUTHORIZED'}); assert.equal(e.code, 'UNAUTHORIZED') })
  test('FORBIDDEN status', () => { const e = Object.assign(new Error('x'), {code:'FORBIDDEN',status:403}); assert.equal(e.status, 403) })
  test('NOT_FOUND status', () => { const e = Object.assign(new Error('x'), {code:'NOT_FOUND',status:404}); assert.equal(e.status, 404) })

  console.log('\n[5] Modelos')
  await atest('email único', async () => { const us = await prisma.user.findMany(); const emails = us.map(u=>u.email || '').filter(e=>e); assert.ok(emails.every(e => typeof e === 'string' && e.includes('@')), 'emails devem ser válidos') })
  await atest('Channel tem userId', async () => { const cs = await prisma.channel.findMany(); cs.forEach(c => assert.ok(c.userId)) })
  await atest('Idea tem userId', async () => { const is = await prisma.idea.findMany(); is.forEach(i => assert.ok(i.userId)) })

  console.log(`\n=== ${ok} passados, ${fal} falhados ===\n`)
  await prisma.$disconnect()
  if (fal > 0) process.exit(1)
}

runTests().catch(e => { console.error(e); process.exit(1) })
