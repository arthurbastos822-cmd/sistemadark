import { readFile } from 'node:fs/promises'
import path from 'node:path'

// Catálogo de skills disponíveis para o orquestrador de vídeo.
// Uma skill é um texto de instruções que entra no prompt do roteirista —
// não é um serviço em execução. O código (TTS + FFmpeg) continua igual.

const SKILLS = [
  {
    id: 'vox-explainer',
    name: 'Vox Explainer',
    description: 'Explicativo/documentário: gancho, contexto, escalada e releitura. Roteiro mais elaborado, visual editorial.',
    bestFor: 'Explicadores, história, ciência, documentário curto',
    source: 'vox-explainer-skill',
    file: 'vox-explainer/SKILL.md',
  },
  {
    id: 'dark-shorts',
    name: 'Dark Shorts',
    description: 'Preset interno para canais dark: frases curtas, gancho em 3s, uma ideia por cena, fecho memorável.',
    bestFor: 'Shorts, Reels, TikTok, retenção',
    source: 'interno',
    file: 'dark-shorts/SKILL.md',
  },
]

const cache = new Map()

export function listSkills() {
  return SKILLS.map(({ file, ...meta }) => meta)
}

export function isKnownSkill(id) {
  return SKILLS.some(skill => skill.id === id)
}

export async function loadSkill(id) {
  const meta = SKILLS.find(skill => skill.id === id)
  if (!meta) throw Object.assign(new Error(`Skill desconhecida: ${id}`), { status: 400 })
  if (cache.has(id)) return { ...meta, instructions: cache.get(id) }

  const file = path.join(process.cwd(), 'lib', 'automation', 'skills', meta.file)
  try {
    const instructions = (await readFile(file, 'utf8')).trim()
    cache.set(id, instructions)
    return { ...meta, instructions }
  } catch {
    // Deploy sem os arquivos (ex.: bundle serverless): usa só o resumo.
    return { ...meta, instructions: `Siga o estilo "${meta.name}": ${meta.description}` }
  }
}

export async function loadSkills(ids = []) {
  const unique = [...new Set((ids || []).filter(id => isKnownSkill(id)))]
  if (!unique.length) return []
  const loaded = await Promise.all(unique.map(id => loadSkill(id).catch(() => null)))
  return loaded.filter(Boolean)
}

export function buildSkillPrompt(skills = []) {
  if (!skills.length) return ''
  return [
    'Siga OBRIGATORIAMENTE as instruções das skills abaixo ao escrever o roteiro.',
    'Elas definem estrutura, tom, tamanho das cenas e o padrão das descrições visuais.',
    ...skills.map(skill => `### Skill: ${skill.name}\n${skill.instructions}`),
    'Se houver conflito entre skills, priorize a primeira da lista.',
  ].join('\n\n')
}
