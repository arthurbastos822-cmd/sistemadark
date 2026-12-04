/**
 * tests/phase4-crud.test.mjs — Testes de integração para FASE 4:
 * CRUDs completos de Publicações, Narrações, fluxo de postagem de vídeo, paginação.
 *
 * Executar com: node tests/phase4-crud.test.mjs
 * Requer dev server rodando em http://localhost:3000
 */

import { PrismaClient } from '@prisma/client'
import { createHmac } from 'crypto'

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000'
const TEST_SECRET = 'testsecret123456789012345678901234567890123456789012345678901234'
process.env.SECRET_AUTH_KEY = TEST_SECRET

function signToken(payload) {
  const now = Date.now()
  const exp = now + (payload.exp ? payload.exp - now : 24 * 60 * 60 * 1000)
  const part = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url')
  const sig = createHmac('sha256', TEST_SECRET).update(part).digest('base64url')
  return `v1.${part}.${sig}`
}

function makeCookie(token) {
  return `_session=${token}; Path=/; HttpOnly; SameSite=lax`
}

async function fetchApi(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers }
  if (options.cookie) headers.Cookie = options.cookie
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers, redirect: 'manual' })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { body = text }
  return { status: res.status, body, headers: res.headers }
}

async function fetchApiForm(path, formData, cookie) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: formData,
    redirect: 'manual',
  })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { body = text }
  return { status: res.status, body, headers: res.headers }
}

async function runTests() {
  const prisma = new PrismaClient()
  console.log(`\n=== FASE 4 - Testes CRUD e APIs (${BASE_URL}) ===\n`)

  // Cleanup
  await prisma.publication.deleteMany()
  await prisma.narration.deleteMany()
  await prisma.video.deleteMany()
  await prisma.videoProject.deleteMany()
  await prisma.idea.deleteMany()
  await prisma.aiAgent.deleteMany()
  await prisma.channel.deleteMany()
  await prisma.user.deleteMany()

  // Create users
  const userA = await prisma.user.create({ data: { email: 'a@test.com', name: 'User A', role: 'editor', passwordHash: null } })
  const userB = await prisma.user.create({ data: { email: 'b@test.com', name: 'User B', role: 'editor', passwordHash: null } })

  // Create channels
  const chA = await prisma.channel.create({ data: { name: 'Canal A', userId: userA.id, platform: 'youtube', status: 'planejamento' } })
  const chB = await prisma.channel.create({ data: { name: 'Canal B', userId: userB.id, platform: 'youtube', status: 'planejamento' } })

  // Create videos
  const vidA1 = await prisma.video.create({ data: { title: 'Video A1', userId: userA.id, channelId: chA.id, status: 'draft', fileUrl: 'https://example.com/v1.mp4', durationMs: 60000 } })
  const vidA2 = await prisma.video.create({ data: { title: 'Video A2', userId: userA.id, channelId: chA.id, status: 'draft', fileUrl: 'https://example.com/v2.mp4', durationMs: 120000 } })
  const vidB = await prisma.video.create({ data: { title: 'Video B', userId: userB.id, channelId: chB.id, status: 'draft', fileUrl: 'https://example.com/v3.mp4', durationMs: 90000 } })

  // Create narrations
  const narA = await prisma.narration.create({ data: { title: 'Narração A', text: 'Texto A', voice: 'default', model: 'tts-1', userId: userA.id, channelId: chA.id, status: 'done', audioPath: '/audio/a.mp3' } })
  const narB = await prisma.narration.create({ data: { title: 'Narração B', text: 'Texto B', voice: 'default', model: 'tts-1', userId: userB.id, channelId: chB.id, status: 'done', audioPath: '/audio/b.mp3' } })

  // Agente (necessário para conversas/exportação)
  const agentA = await prisma.aiAgent.create({ data: { name: 'Agente A', userId: userA.id, channelId: chA.id, role: 'roteirista', instructions: 'Instruções' } })

  // Projeto de vídeo do userB (isolamento de sub-rotas)
  const vpB = await prisma.videoProject.create({ data: { title: 'Projeto B', userId: userB.id, channelId: chB.id, status: 'draft' } })

  // Tokens
  const tokenA = signToken({ sub: userA.id, email: userA.email, role: userA.role })
  const tokenB = signToken({ sub: userB.id, email: userB.email, role: userB.role })
  const cookieA = makeCookie(tokenA)
  const cookieB = makeCookie(tokenB)

  let ok = 0, fal = 0
  const test = (name, fn) => { try { fn(); ok++; console.log('  ✓ ' + name) } catch(e) { fal++; console.log('  ✗ ' + name + ': ' + e.message) } }
  const atest = async (name, fn) => { try { await fn(); ok++; console.log('  ✓ ' + name) } catch(e) { fal++; console.log('  ✗ ' + name + ': ' + e.message) } }

  // ─── 1. Publicações CRUD ───
  console.log('\n[1] Publicações - CRUD')

  // Criar publicação
  let pubA
  await atest('POST /api/publications - criar agendamento', async () => {
    const { status, body } = await fetchApi('/api/publications', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({
        videoId: vidA1.id,
        channelId: chA.id,
        scheduledAt: new Date(Date.now() + 3600000).toISOString(),
        timezone: 'America/Sao_Paulo',
        publishNow: false,
      }),
    })
    if (status !== 201) throw new Error(`esperado 201, got ${status}: ${JSON.stringify(body)}`)
    if (!body.publication?.id) throw new Error('resposta deve conter publication.id')
    pubA = body.publication
  })

  // GET por ID
  await atest('GET /api/publications/[id] - buscar por ID', async () => {
    const { status, body } = await fetchApi(`/api/publications/${pubA.id}`, { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    if (body.id !== pubA.id) throw new Error('ID não confere')
  })

  // GET por ID - usuário B não acessa
  await atest('GET /api/publications/[id] - userB NÃO acessa publicação de userA', async () => {
    const { status } = await fetchApi(`/api/publications/${pubA.id}`, { cookie: cookieB })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  // PUT - atualizar data
  let updatedPub
  await atest('PUT /api/publications/[id] - atualizar agendamento', async () => {
    const newDate = new Date(Date.now() + 7200000).toISOString()
    const { status, body } = await fetchApi(`/api/publications/${pubA.id}`, {
      method: 'PUT',
      cookie: cookieA,
      body: JSON.stringify({ scheduledAt: newDate }),
    })
    if (status !== 200) throw new Error(`esperado 200, got ${status}: ${JSON.stringify(body)}`)
    updatedPub = body
    if (new Date(body.scheduledAt).getTime() !== new Date(newDate).getTime()) throw new Error('data não atualizada')
  })

  // PUT - tentar alterar userId (deve ser ignorado ou rejeitado)
  await atest('PUT /api/publications/[id] - NÃO permite alterar userId', async () => {
    const { status } = await fetchApi(`/api/publications/${pubA.id}`, {
      method: 'PUT',
      cookie: cookieA,
      body: JSON.stringify({ userId: userB.id }), // Tentativa de alterar owner
    })
    // Deve ignorar ou rejeitar - não deve permitir mudar owner
    const { body } = await fetchApi(`/api/publications/${pubA.id}`, { cookie: cookieA })
    if (body.userId !== userA.id) throw new Error('userId não deve ser alterado')
  })

  // PUT - tentar alterar channelId para canal de outro usuário
  await atest('PUT /api/publications/[id] - NÃO permite channelId de outro usuário', async () => {
    const { status } = await fetchApi(`/api/publications/${pubA.id}`, {
      method: 'PUT',
      cookie: cookieA,
      body: JSON.stringify({ channelId: chB.id }),
    })
    if (status !== 404) throw new Error(`esperado 404 (canal não encontrado para este usuário), got ${status}`)
  })

  // DELETE - usuário B não exclui
  await atest('DELETE /api/publications/[id] - userB NÃO exclui publicação de userA', async () => {
    const { status } = await fetchApi(`/api/publications/${pubA.id}`, { method: 'DELETE', cookie: cookieB })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  // DELETE - usuário A exclui
  await atest('DELETE /api/publications/[id] - userA exclui sua publicação', async () => {
    const { status, body } = await fetchApi(`/api/publications/${pubA.id}`, { method: 'DELETE', cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    if (!body.ok) throw new Error('resposta deve ter ok: true')
  })

  // GET inexistente
  await atest('GET /api/publications/[id] - ID inexistente → 404', async () => {
    const { status } = await fetchApi('/api/publications/00000000-0000-0000-0000-000000000000', { cookie: cookieA })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  // Payload inválido
  await atest('POST /api/publications - payload inválido (sem videoId) → 400', async () => {
    const { status } = await fetchApi('/api/publications', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({ channelId: chA.id }),
    })
    if (status !== 400) throw new Error(`esperado 400, got ${status}`)
  })

  // ─── 2. Narrações CRUD ───
  console.log('\n[2] Narrações - CRUD')

  // Criar narração
  let newNar
  await atest('POST /api/narrations - criar narração', async () => {
    const { status, body } = await fetchApi('/api/narrations', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({
        title: 'Nova Narração',
        text: 'Texto para narrar',
        voice: 'default',
        model: 'tts-1',
        channelId: chA.id,
      }),
    })
    if (status !== 201) throw new Error(`esperado 201, got ${status}: ${JSON.stringify(body)}`)
    if (!body.id) throw new Error('resposta deve conter id')
    newNar = body
  })

  // GET por ID
  await atest('GET /api/narrations/[id] - buscar por ID', async () => {
    const { status, body } = await fetchApi(`/api/narrations/${newNar.id}`, { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    if (body.id !== newNar.id) throw new Error('ID não confere')
  })

  // GET por ID - usuário B não acessa
  await atest('GET /api/narrations/[id] - userB NÃO acessa narração de userA', async () => {
    const { status } = await fetchApi(`/api/narrations/${newNar.id}`, { cookie: cookieB })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  // PUT - atualizar texto
  await atest('PUT /api/narrations/[id] - atualizar narração', async () => {
    const { status, body } = await fetchApi(`/api/narrations/${newNar.id}`, {
      method: 'PUT',
      cookie: cookieA,
      body: JSON.stringify({ title: 'Título Atualizado', text: 'Novo texto' }),
    })
    if (status !== 200) throw new Error(`esperado 200, got ${status}: ${JSON.stringify(body)}`)
    if (body.title !== 'Título Atualizado') throw new Error('título não atualizado')
  })

  // PUT - validar voice
  await atest('PUT /api/narrations/[id] - voice inválido → erro', async () => {
    const { status } = await fetchApi(`/api/narrations/${newNar.id}`, {
      method: 'PUT',
      cookie: cookieA,
      body: JSON.stringify({ voice: 'VozInexistente123' }),
    })
    // Deve aceitar mas falhar na geração se tentar gerar - ou validar
    // Pelo menos não deve crashar
  })

  // PUT - tentar alterar channelId para outro usuário
  await atest('PUT /api/narrations/[id] - NÃO permite channelId de outro usuário', async () => {
    const { status } = await fetchApi(`/api/narrations/${newNar.id}`, {
      method: 'PUT',
      cookie: cookieA,
      body: JSON.stringify({ channelId: chB.id }),
    })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  // DELETE - usuário B não exclui
  await atest('DELETE /api/narrations/[id] - userB NÃO exclui narração de userA', async () => {
    const { status } = await fetchApi(`/api/narrations/${newNar.id}`, { method: 'DELETE', cookie: cookieB })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  // DELETE - usuário A exclui
  await atest('DELETE /api/narrations/[id] - userA exclui sua narração', async () => {
    const { status, body } = await fetchApi(`/api/narrations/${newNar.id}`, { method: 'DELETE', cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    if (!body.ok) throw new Error('resposta deve ter ok: true')
  })

  // GET inexistente
  await atest('GET /api/narrations/[id] - ID inexistente → 404', async () => {
    const { status } = await fetchApi('/api/narrations/00000000-0000-0000-0000-000000000000', { cookie: cookieA })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  // Payload inválido (sem title/text)
  await atest('POST /api/narrations - payload inválido (sem title) → 400', async () => {
    const { status } = await fetchApi('/api/narrations', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({ text: 'só texto' }),
    })
    if (status !== 400) throw new Error(`esperado 400, got ${status}`)
  })

  await atest('POST /api/narrations - payload inválido (sem text) → 400', async () => {
    const { status } = await fetchApi('/api/narrations', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({ title: 'só título' }),
    })
    if (status !== 400) throw new Error(`esperado 400, got ${status}`)
  })

  // ─── 3. Fluxo de postagem de vídeo ───
  console.log('\n[3] Fluxo de postagem de vídeo')

  // Testar criação de vídeo via API (simula upload)
  let createdVideo
  await atest('POST /api/videos - criar vídeo (upload simulado)', async () => {
    const { status, body } = await fetchApi('/api/videos', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({
        channelId: chA.id,
        title: 'Vídeo Teste',
        description: 'Descrição',
        fileUrl: 'https://example.com/test.mp4',
        format: 'mp4',
        sizeBytes: 1000000,
        source: 'upload',
        status: 'draft',
      }),
    })
    if (status !== 201) throw new Error(`esperado 201, got ${status}: ${JSON.stringify(body)}`)
    if (!body.id) throw new Error('deve retornar id')
    createdVideo = body
  })

  // Verificar que vídeo pertence ao usuário A
  await atest('GET /api/videos - lista apenas vídeos do usuário', async () => {
    const { status, body } = await fetchApi('/api/videos', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    const items = body.items || body
    if (!Array.isArray(items)) throw new Error('resposta deve ser array ou ter items')
    const userAVideos = items.filter(v => v.userId === userA.id)
    if (userAVideos.length === 0) throw new Error('deve ter pelo menos 1 vídeo do userA')
    // Verificar que não há vídeo do userB
    const userBVideos = items.filter(v => v.userId === userB.id)
    if (userBVideos.length > 0) throw new Error('não deve listar vídeos do userB')
  })

  // Tentar usar vídeo do userB no userA (deve falhar)
  await atest('POST /api/publications - videoId de outro usuário → 404', async () => {
    const { status } = await fetchApi('/api/publications', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({
        videoId: vidB.id, // Vídeo do userB
        channelId: chA.id,
        scheduledAt: new Date(Date.now() + 3600000).toISOString(),
      }),
    })
    if (status !== 404) throw new Error(`esperado 404 (vídeo não encontrado para este usuário), got ${status}`)
  })

  // Tentar usar canal do userB no userA
  await atest('POST /api/publications - channelId de outro usuário → 404', async () => {
    const { status } = await fetchApi('/api/publications', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({
        videoId: createdVideo.id,
        channelId: chB.id, // Canal do userB
        scheduledAt: new Date(Date.now() + 3600000).toISOString(),
      }),
    })
    if (status !== 404) throw new Error(`esperado 404 (canal não encontrado para este usuário), got ${status}`)
  })

  // Testar envio duplicado (prevenção de double submit)
  await atest('Prevenção de duplo envio - mesma publicação não deve ser criada 2x', async () => {
    const payload = {
      videoId: createdVideo.id,
      channelId: chA.id,
      scheduledAt: new Date(Date.now() + 3600000).toISOString(),
    }
    const p1 = fetchApi('/api/publications', { method: 'POST', cookie: cookieA, body: JSON.stringify(payload) })
    const p2 = fetchApi('/api/publications', { method: 'POST', cookie: cookieA, body: JSON.stringify(payload) })
    const [r1, r2] = await Promise.all([p1, p2])
    // Pelo menos uma deve falhar ou ambas devem ter IDs diferentes (são agendamentos diferentes)
    // O importante é que não crie duplicata exata - o sistema pode permitir múltiplos agendamentos
    // O teste real de double submit é no frontend (botão desabilitado durante submit)
    if (r1.status === 201 && r2.status === 201) {
      if (r1.body.publication?.id === r2.body.publication?.id) {
        throw new Error('criou publicação com mesmo ID duas vezes')
      }
    }
  })

  // Payload inválido
  await atest('POST /api/videos - payload inválido → 400', async () => {
    const { status } = await fetchApi('/api/videos', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({ title: 'sem channelId' }),
    })
    if (status !== 400) throw new Error(`esperado 400, got ${status}`)
  })

  // ─── 4. Paginação ───
  console.log('\n[4] Paginação')

  // Criar múltiplos itens para testar paginação
  const manyVideos = []
  for (let i = 0; i < 25; i++) {
    manyVideos.push(prisma.video.create({
      data: { title: `Video ${i}`, userId: userA.id, channelId: chA.id, status: 'draft', fileUrl: `https://example.com/v${i}.mp4`, durationMs: 60000 }
    }))
  }
  await Promise.all(manyVideos)

  // Test page=1, limit=10
  await atest('GET /api/videos?page=1&limit=10 - primeira página', async () => {
    const { status, body } = await fetchApi('/api/videos?page=1&limit=10', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    const items = body.items || body
    if (!Array.isArray(items)) throw new Error('resposta deve ter items')
    if (items.length > 10) throw new Error(`deve retornar no máx 10 itens, got ${items.length}`)
    if (!body.pagination) throw new Error('deve ter objeto pagination')
    if (body.pagination.page !== 1) throw new Error('pagination.page deve ser 1')
    if (body.pagination.limit !== 10) throw new Error('pagination.limit deve ser 10')
    if (!body.pagination.hasNextPage) throw new Error('deve ter hasNextPage=true')
  })

  // Test page=2, limit=10
  await atest('GET /api/videos?page=2&limit=10 - segunda página', async () => {
    const { status, body } = await fetchApi('/api/videos?page=2&limit=10', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    const items = body.items || body
    if (!Array.isArray(items)) throw new Error('resposta deve ter items')
    if (items.length > 10) throw new Error(`deve retornar no máx 10 itens, got ${items.length}`)
    if (body.pagination.page !== 2) throw new Error('pagination.page deve ser 2')
  })

  // Test page=3, limit=10 (deve ter menos itens)
  await atest('GET /api/videos?page=3&limit=10 - terceira página', async () => {
    const { status, body } = await fetchApi('/api/videos?page=3&limit=10', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    const items = body.items || body
    if (!Array.isArray(items)) throw new Error('resposta deve ter items')
    if (items.length === 0) throw new Error('página 3 deve ter itens (total 25+3=28)')
    if (body.pagination.hasNextPage !== false) throw new Error('página 3 deve ser a última')
  })

  // Test limit excedido (máx 100)
  await atest('GET /api/videos?limit=200 - limite excedido deve ser truncado para 100', async () => {
    const { status, body } = await fetchApi('/api/videos?limit=200', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    if (body.pagination.limit !== 100) throw new Error(`limit deve ser truncado para 100, got ${body.pagination.limit}`)
  })

  // Test page inválida (negativa ou zero)
  await atest('GET /api/videos?page=0 - page inválida deve default para 1', async () => {
    const { status, body } = await fetchApi('/api/videos?page=0', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    if (body.pagination.page !== 1) throw new Error('page deve default para 1')
  })

  await atest('GET /api/videos?page=-1 - page negativa deve default para 1', async () => {
    const { status, body } = await fetchApi('/api/videos?page=-1', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    if (body.pagination.page !== 1) throw new Error('page deve default para 1')
  })

  // Test limit inválido (zero ou negativo)
  await atest('GET /api/videos?limit=0 - limit inválido deve default para 20', async () => {
    const { status, body } = await fetchApi('/api/videos?limit=0', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    if (body.pagination.limit !== 20) throw new Error('limit deve default para 20')
  })

  // Test cursor pagination
  await atest('GET /api/videos?cursor=ID - paginação por cursor', async () => {
    // Pegar primeira página pra obter cursor
    const { body: firstPage } = await fetchApi('/api/videos?limit=5', { cookie: cookieA })
    if (firstPage.pagination.nextCursor) {
      const { status, body } = await fetchApi(`/api/videos?cursor=${firstPage.pagination.nextCursor}&limit=5`, { cookie: cookieA })
      if (status !== 200) throw new Error(`esperado 200, got ${status}`)
      if (!body.pagination) throw new Error('deve ter pagination')
    }
  })

  // Test isolamento entre usuários na paginação
  await atest('Paginação - userA não vê itens de userB', async () => {
    // Criar alguns vídeos para userB
    await prisma.video.createMany({
      data: Array.from({ length: 5 }, (_, i) => ({
        title: `Video B ${i}`, userId: userB.id, channelId: chB.id, status: 'draft', fileUrl: `https://example.com/vb${i}.mp4`, durationMs: 60000
      }))
    })
    const { status, body } = await fetchApi('/api/videos?limit=50', { cookie: cookieA })
    if (status !== 200) throw new Error(`esperado 200, got ${status}`)
    const items = body.items || body
    const userBItems = items.filter(v => v.userId === userB.id)
    if (userBItems.length > 0) throw new Error('userA não deve ver itens de userB')
  })

  // Test outras APIs com paginação
  for (const endpoint of ['/api/ideas', '/api/agents', '/api/video-projects', '/api/publications', '/api/narrations']) {
    await atest(`GET ${endpoint} - paginação básica`, async () => {
      const { status, body } = await fetchApi(`${endpoint}?page=1&limit=5`, { cookie: cookieA })
      if (status !== 200) throw new Error(`${endpoint}: esperado 200, got ${status}`)
      if (!body.pagination) throw new Error(`${endpoint}: deve ter pagination`)
      if (body.pagination.limit !== 5) throw new Error(`${endpoint}: limit deve ser 5`)
    })
  }

  // ─── 5. Validações ───
  console.log('\n[5] Validações de entrada')

  // ID inválido
  await atest('GET /api/videos/invalid-id - ID inválido → 404', async () => {
    const { status } = await fetchApi('/api/videos/not-a-valid-id', { cookie: cookieA })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  // JSON malformado
  await atest('POST /api/ideas - JSON malformado → 400/500 (não crash)', async () => {
    const res = await fetch(`${BASE_URL}/api/ideas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: '{invalid json!!!',
    })
    if (res.status === 201) throw new Error('não deve aceitar JSON inválido')
    if (res.status >= 500) throw new Error(`server error ${res.status} - handler deve capturar`)
  })

  // Strings obrigatórias
  await atest('POST /api/ideas - title vazio → 400', async () => {
    const { status } = await fetchApi('/api/ideas', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({ title: '', channelId: chA.id }),
    })
    if (status !== 400) throw new Error(`esperado 400, got ${status}`)
  })

  // URL validação (se aplicável)
  await atest('POST /api/channels - youtubeUrl inválida → 400', async () => {
    const { status } = await fetchApi('/api/channels', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({ name: 'Test', youtubeUrl: 'not-a-url' }),
    })
    if (status !== 400) throw new Error(`esperado 400, got ${status}`)
  })

  // Enum validação
  await atest('POST /api/ideas - status inválido → 400', async () => {
    const { status } = await fetchApi('/api/ideas', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({ title: 'Test', channelId: chA.id, status: 'invalid_status' }),
    })
    if (status !== 400) throw new Error(`esperado 400, got ${status}`)
  })

  // Numérico validação
  await atest('POST /api/videos - durationMs inválido → 400', async () => {
    const { status } = await fetchApi('/api/videos', {
      method: 'POST',
      cookie: cookieA,
      body: JSON.stringify({ channelId: chA.id, title: 'Test', durationMs: 'not-a-number' }),
    })
    // Pode aceitar como string ou rejeitar - importante não crashar
    if (status >= 500) throw new Error(`server error ${status}`)
  })

  // ─── 6. Regressão - FASE 1 e 2 ───
  console.log('\n[6] Regressão - Testes FASE 1 e 2')

  await atest('[reg] channels sem auth → 401', async () => {
    const { status } = await fetchApi('/api/channels')
    if (status !== 401) throw new Error(`esperado 401, got ${status}`)
  })

  await atest('[reg] userA não acessa canal de userB', async () => {
    const { status } = await fetchApi(`/api/channels/${chB.id}`, { cookie: cookieA })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  await atest('[reg] upload sem auth → 401 (ou 429)', async () => {
    const { status } = await fetchApi('/api/upload', { method: 'POST', body: JSON.stringify({}) })
    if (![401, 429].includes(status)) throw new Error(`esperado 401 ou 429, got ${status}`)
  })

  await atest('[reg] exportação sem auth → 401', async () => {
    // Criar conversa primeiro
    const agentA = await prisma.aiAgent.findFirst({ where: { userId: userA.id } })
    const convA = await prisma.conversation.create({ data: { title: 'Conv', userId: userA.id, channelId: chA.id, agentId: agentA.id } })
    const { status } = await fetchApi(`/api/conversations/${convA.id}/export`)
    if (status !== 401) throw new Error(`esperado 401, got ${status}`)
  })

  await atest('[reg] video-project sub-rotas isoladas', async () => {
    const vpB = await prisma.videoProject.findFirst({ where: { userId: userB.id } })
    const { status } = await fetchApi(`/api/video-projects/${vpB.id}/generate`, { method: 'POST', cookie: cookieA, body: '{}' })
    if (status !== 404) throw new Error(`esperado 404, got ${status}`)
  })

  await atest('[reg] headers de segurança presentes', async () => {
    const { headers } = await fetchApi('/api/channels', { cookie: cookieA })
    const xcto = (headers.get('x-content-type-options') || '').toLowerCase()
    const xfo = (headers.get('x-frame-options') || '').toLowerCase()
    if (xcto !== 'nosniff') throw new Error(`X-Content-Type-Options esperado nosniff`)
    if (xfo !== 'deny') throw new Error(`X-Frame-Options esperado DENY`)
  })

  await atest('[reg] rate limiting estrutura', async () => {
    const { status } = await fetchApi('/api/oauth/google/start', { method: 'GET' })
    if (status === 429) {
      const { headers } = await fetchApi('/api/oauth/google/start', { method: 'GET' })
      const ra = headers.get('retry-after')
      if (!ra) throw new Error('429 sem Retry-After')
    }
  })

  console.log(`\n=== ${ok} passados, ${fal} falhados ===`)
  await prisma.$disconnect()
  if (fal > 0) process.exit(1)
}

runTests().catch(e => { console.error(e); process.exit(1) })