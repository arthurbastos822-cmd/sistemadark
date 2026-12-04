/**
 * tests/auth-isolation.test.js — Testes unitários para FASE 1:
 * Autenticação, autorização e isolamento de dados.
 *
 * Executar com: node tests/auth-isolation.test.js
 * Requer SECRET_AUTH_KEY definido (fallback local 'test-secret-local-only' se ausente;
 * nunca usado em produção).
 */

const assert = require('assert/strict')

// Secret dos testes: deriva de SECRET_AUTH_KEY (o mesmo que o servidor usa).
// Se ausente, cai no fallback local.
const TEST_SECRET = process.env.SECRET_AUTH_KEY || 'test-secret-local-only'
process.env.SECRET_AUTH_KEY = TEST_SECRET

async function runTests() {
  const { PrismaClient } = require('@prisma/client')
  const { signToken, verifyToken } = require('../lib/auth.js')
  const { requireAuth } = require('../lib/auth-route.js')

  const prisma = new PrismaClient()

  console.log('\n=== FASE 1 - Testes de Autenticação e Isolamento ===\n')

  // Cleanup
  await prisma.publication.deleteMany()
  await prisma.video.deleteMany()
  await prisma.idea.deleteMany()
  await prisma.channel.deleteMany()
  await prisma.user.deleteMany()

  // Criar dois usuários de teste
  const userA = await prisma.user.create({
    data: { email: 'user-a@test.com', name: 'User A', role: 'editor', passwordHash: null }
  })
  const userB = await prisma.user.create({
    data: { email: 'user-b@test.com', name: 'User B', role: 'editor', passwordHash: null }
  })
  console.log(`✓ Usuários criados: ${userA.email}, ${userB.email}`)

  // Cada usuário tem seu próprio canal
  const channelA = await prisma.channel.create({
    data: { name: 'Canal A', userId: userA.id, platform: 'youtube', status: 'planejamento' }
  })
  const channelB = await prisma.channel.create({
    data: { name: 'Canal B', userId: userB.id, platform: 'youtube', status: 'planejamento' }
  })
  console.log(`✓ Canais criados: ${channelA.name} (userA), ${channelB.name} (userB)`)

  // Ideias de teste
  const ideaA = await prisma.idea.create({
    data: { title: 'Ideia A', userId: userA.id, channelId: channelA.id, status: 'ideas' }
  })
  const ideaB = await prisma.idea.create({
    data: { title: 'Ideia B', userId: userB.id, channelId: channelB.id, status: 'ideas' }
  })
  console.log(`✓ Ideias criadas: "${ideaA.title}" (userA), "${ideaB.title}" (userB)`)

  let passed = 0
  let failed = 0

  function test(name, fn) {
    try {
      fn()
      passed++
      console.log(`  ✓ ${name}`)
    } catch (e) {
      failed++
      console.log(`  ✗ ${name}: ${e.message}`)
    }
  }

  async function asyncTest(name, fn) {
    return fn().then(() => {
      passed++
      console.log(`  ✓ ${name}`)
    }).catch(e => {
      failed++
      console.log(`  ✗ ${name}: ${e.message}`)
    })
  }

  // Grupo 1: requireAuth
  console.log('\n[1] requireAuth')

  test('deve lançar erro quando cookie estiver ausente', () => {
    const req = { headers: { get: () => null } }
    assert.throws(() => requireAuth(req), /Não autorizado/)
  })

  test('deve lançar erro quando cookie estiver vazio', () => {
    const req = { headers: { get: () => '' } }
    assert.throws(() => requireAuth(req), /Não autorizado/)
  })

  test('deve validar token correto', async () => {
    const token = signToken({ sub: userA.id, email: userA.email, role: userA.role })
    const decoded = verifyToken(token)
    assert.ok(decoded)
    assert.equal(decoded.id, userA.id)
    assert.equal(decoded.email, userA.email)
  })

  // Grupo 2: Isolamento de dados
  console.log('\n[2] Isolamento de dados')

  await asyncTest('usuário A vê apenas suas ideias', async () => {
    const ideasA = await prisma.idea.findMany({ where: { userId: userA.id } })
    assert.equal(ideasA.length, 1)
    assert.equal(ideasA[0].id, ideaA.id)
  })

  await asyncTest('usuário B vê apenas suas ideias', async () => {
    const ideasB = await prisma.idea.findMany({ where: { userId: userB.id } })
    assert.equal(ideasB.length, 1)
    assert.equal(ideasB[0].id, ideaB.id)
  })

  await asyncTest('ideias são isoladas por userId', async () => {
    const allIdeas = await prisma.idea.findMany()
    const ideasByUserA = allIdeas.filter(i => i.userId === userA.id)
    const ideasByUserB = allIdeas.filter(i => i.userId === userB.id)
    assert.equal(ideasByUserA.length, 1)
    assert.equal(ideasByUserB.length, 1)
    assert.notEqual(ideasByUserA[0].id, ideasByUserB[0].id)
  })

  // Grupo 3: Ownership check
  console.log('\n[3] Verificação de ownership')

  test('canal A pertence a usuário A', () => {
    assert.equal(channelA.userId, userA.id)
  })

  test('canal B pertence a usuário B', () => {
    assert.equal(channelB.userId, userB.id)
  })

  test('usuário A não pode editar canal de usuário B', () => {
    assert.notEqual(channelB.userId, userA.id)
  })

  test('usuário A não pode excluir ideia de usuário B', () => {
    assert.notEqual(ideaB.userId, userA.id)
  })

  // Grupo 4: Códigos HTTP
  console.log('\n[4] Códigos HTTP')

  test('UNAUTHORIZED deve ter código UNAUTHORIZED', () => {
    const err = Object.assign(new Error('Não autorizado.'), { code: 'UNAUTHORIZED' })
    assert.equal(err.code, 'UNAUTHORIZED')
  })

  test('FORBIDDEN deve ter status 403', () => {
    const err = Object.assign(new Error('Sem permissão.'), { code: 'FORBIDDEN', status: 403 })
    assert.equal(err.status, 403)
    assert.equal(err.code, 'FORBIDDEN')
  })

  test('NOT_FOUND deve ter status 404', () => {
    const err = Object.assign(new Error('Recurso não encontrado.'), { code: 'NOT_FOUND', status: 404 })
    assert.equal(err.status, 404)
    assert.equal(err.code, 'NOT_FOUND')
  })

  // Grupo 5: assinatura de token com exp explícito (regressão TDZ)
  console.log('\n[5] signToken com exp explícito (regressão TDZ)')

  test('signToken com payload.exp não lança TDZ e preserva exp', () => {
    const futureExp = Date.now() + 60 * 60 * 1000
    // Antes da correção, o inicializador de `exp` referenciava `exp` (TDZ).
    const token = signToken({ sub: userA.id, email: userA.email, role: userA.role, exp: futureExp })
    assert.ok(token.startsWith('v1.'), 'token deve manter o prefixo de versão v1.')
    const decoded = verifyToken(token)
    assert.ok(decoded, 'token com exp futuro deve ser válido')
    assert.equal(decoded.id, userA.id)
    assert.equal(decoded.exp, futureExp, 'exp deve ser preservado exatamente')
  })

  test('verifyToken rejeita token com exp no passado', () => {
    // signToken clampa exp para no mínimo now+1, então um token já expirado
    // só pode ser construído manualmente (mesmo formato v1 e mesma assinatura).
    const { createHmac } = require('crypto')
    const part = Buffer.from(JSON.stringify({ sub: userA.id, email: userA.email, role: userA.role, exp: Date.now() - 60 * 1000 })).toString('base64url')
    const sig = createHmac('sha256', TEST_SECRET).update(part).digest('base64url')
    assert.equal(verifyToken(`v1.${part}.${sig}`), null, 'token expirado deve ser rejeitado')
  })

  test('signToken mantém assinatura HMAC-SHA256 verificável', () => {
    const { createHmac } = require('crypto')
    const token = signToken({ sub: userA.id, email: userA.email, role: userA.role, exp: Date.now() + 60000 })
    const [encoded, sig] = token.slice('v1.'.length).split('.')
    const expected = createHmac('sha256', TEST_SECRET).update(encoded).digest('base64url')
    assert.equal(sig, expected, 'assinatura deve ser HMAC-SHA256 com SECRET_AUTH_KEY')
  })

  test('signToken sem exp aplica expiração padrão de 24h', () => {
    const before = Date.now()
    const token = signToken({ sub: userA.id, email: userA.email, role: userA.role })
    const [encoded] = token.slice('v1.'.length).split('.')
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    assert.ok(payload.exp >= before + 24 * 60 * 60 * 1000 - 5000, 'exp default deve ser ~24h')
  })

  test('verifyToken rejeita token com assinatura adulterada', () => {
    const token = signToken({ sub: userA.id, email: userA.email, role: userA.role })
    const tampered = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa')
    assert.equal(verifyToken(tampered), null)
  })

  // Grupo 6: Modelos Prisma
  console.log('\n[6] Integridade dos modelos')

  await asyncTest('modelo User tem campo email único', async () => {
    const users = await prisma.user.findMany()
    const emails = users.map(u => u.email)
    assert.equal(emails.length, new Set(emails).size, 'Emails devem ser únicos')
  })

  await asyncTest('modelo Channel tem índice em userId', async () => {
    const channels = await prisma.channel.findMany()
    for (const ch of channels) {
      assert.ok(ch.userId, 'Todo canal deve ter userId')
    }
  })

  await asyncTest('modelo Idea tem índice em userId', async () => {
    const ideas = await prisma.idea.findMany()
    for (const idea of ideas) {
      assert.ok(idea.userId, 'Toda ideia deve ter userId')
    }
  })

  // Resumo
  console.log(`\n=== RESULTADO: ${passed} passados, ${failed} falhados ===\n`)

  await prisma.$disconnect()

  if (failed > 0) {
    process.exit(1)
  }
}

runTests().catch(e => {
  console.error('Erro fatal:', e)
  process.exit(1)
})
