/**
 * prisma/seed.js — Seed de desenvolvimento para FASE 1.
 *
 * Cria um usuário demo (OAuth-only, sem senha) e dados relacionados.
 * NÃO expõe credenciais reais; todos os tokens são fictícios.
 *
 * Uso: node --require @babel/register prisma/seed.js
 * Ou diretamente com Node 18+ se as importações estiverem configuradas.
 */

const { PrismaClient } = require('@prisma/client')
const crypto = require('crypto')

const prisma = new PrismaClient()

// Gera uma chave de sessão temporária para testes
const SECRET_KEY = process.env.SECRET_AUTH_KEY || crypto.randomBytes(64).toString('hex')
process.env.SECRET_AUTH_KEY = SECRET_KEY

async function main() {
  console.log('Iniciando seed de desenvolvimento...')

  // Cleanup existente
  await prisma.message.deleteMany()
  await prisma.conversation.deleteMany()
  await prisma.narration.deleteMany()
  await prisma.publication.deleteMany()
  await prisma.video.deleteMany()
  await prisma.videoProject.deleteMany()
  await prisma.idea.deleteMany()
  await prisma.aiAgent.deleteMany()
  await prisma.channel.deleteMany()
  await prisma.user.deleteMany()

  // Criar usuário demo (OAuth-only)
  const user = await prisma.user.create({
    data: {
      email: 'demo@staghorn.test',
      name: 'Usuário Demo',
      role: 'admin',
      passwordHash: null, // OAuth-only
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Usuário criado: ${user.email} (id: ${user.id})`)

  // Criar canal demo
  const channel = await prisma.channel.create({
    data: {
      name: 'Canal Demo Dark',
      youtubeUrl: 'https://youtube.com/@canaldemo',
      youtubeId: 'UC_demo_channel_id',
      niche: 'curiosidades',
      description: 'Canal demonstração para testes da FASE 1.',
      language: 'pt-BR',
      status: 'planejamento',
      platform: 'youtube',
      connectionStatus: 'connected',
      userId: user.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Canal criado: ${channel.name}`)

  // Criar agente demo
  const agent = await prisma.aiAgent.create({
    data: {
      name: 'Agente Roteirista',
      description: 'Agente responsável por gerar roteiros.',
      channelId: channel.id,
      userId: user.id,
      role: 'roteirista',
      instructions: 'Você é um especialista em roteiros para YouTube dark channels.',
      personality: 'criativo e analítico',
      objective: 'Criar roteiros envolventes e otimizados para retenção.',
      tone: 'narrativo',
      language: 'pt-BR',
      model: 'claude-3-5-sonnet-latest',
      apiProvider: 'anthropic',
      status: 'active',
      connected: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Agente criado: ${agent.name}`)

  // Criar ideia demo
  const idea = await prisma.idea.create({
    data: {
      title: '10 Curiosidades Sobre o Oceano que Você Não sabia',
      description: 'Ideia inicial para roteiro sobre curiosidades marinhas.',
      status: 'ideas',
      priority: 'media',
      channelId: channel.id,
      userId: user.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Ideia criada: ${idea.title}`)

  // Criar vídeo demo
  const video = await prisma.video.create({
    data: {
      title: 'Vídeo Demo - Curiosidades do Oceano',
      description: 'Vídeo de teste para validação da FASE 1.',
      status: 'draft',
      visibility: 'private',
      userId: user.id,
      channelId: channel.id,
      simulated: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Vídeo criado: ${video.title}`)

  // Criar publicação demo
  const publication = await prisma.publication.create({
    data: {
      videoId: video.id,
      channelId: channel.id,
      platform: 'youtube',
      status: 'scheduled',
      scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      timezone: 'America/Sao_Paulo',
      userId: user.id,
      simulated: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Publicação criada: ${publication.status}`)

  // Criar narração demo
  const narration = await prisma.narration.create({
    data: {
      title: 'Narração Demo',
      text: 'Hoje vamos explorar as profundezas do oceano e descobrir coisas incríveis.',
      voice: 'pt-BR-neural',
      model: 'elevenlabs',
      settings: JSON.stringify({ speed: 0.9, language: 'pt-BR' }),
      status: 'draft',
      userId: user.id,
      channelId: channel.id,
      ideaId: idea.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Narração criada: ${narration.title}`)

  // Criar projeto de vídeo demo
  const project = await prisma.videoProject.create({
    data: {
      title: 'Projeto Demo - Oceano',
      theme: 'curiosidades marinhas',
      prompt: 'Gerar roteiro e edição para vídeo sobre oceanos.',
      status: 'draft',
      userId: user.id,
      channelId: channel.id,
      videoId: video.id,
      simulated: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Projeto criado: ${project.title}`)

  // Criar conversa e mensagem demo
  const conversation = await prisma.conversation.create({
    data: {
      title: 'Conversa com Agente Demo',
      agentId: agent.id,
      userId: user.id,
      channelId: channel.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  })
  console.log(`✓ Conversa criada: ${conversation.title}`)

  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: 'user',
      content: 'Gere um roteiro sobre curiosidades do oceano.',
      userId: user.id,
      createdAt: new Date(),
    },
  })
  console.log('✓ Mensagem criada')

  console.log('\nSeed concluído com sucesso!')
  console.log(`\nResumo:`)
  console.log(`  Usuários:     1 (demo@staghorn.test)`)
  console.log(`  Canais:       1 (${channel.name})`)
  console.log(`  Agentes:      1 (${agent.name})`)
  console.log(`  Ideias:       1 (${idea.title})`)
  console.log(`  Vídeos:       1 (${video.title})`)
  console.log(`  Publicações:  1 (${publication.status})`)
  console.log(`  Narrações:    1 (${narration.title})`)
  console.log(`  Projetos:     1 (${project.title})`)
  console.log(`  Conversas:    1 (${conversation.title})`)
  console.log(`\nChave secreta gerada (use no .env.local):`)
  console.log(`  SECRET_AUTH_KEY=${SECRET_KEY}`)
}

main()
  .catch(e => { console.error('Erro no seed:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
