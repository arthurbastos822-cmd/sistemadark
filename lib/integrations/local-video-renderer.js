import { mkdir, writeFile, rm, access } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'

// Renderer local (FFmpeg) que monta um MP4 real a partir do projeto:
// cenários (clipes/imagens da biblioteca) + narração + legendas embutidas.
// Sem dependências externas de render — usa o ffmpeg do sistema.

const FPS = 30
const IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i

function runFfmpeg(args, { cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { windowsHide: true, cwd })
    let stderr = ''
    child.stderr.on('data', chunk => { stderr += chunk.toString() })
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) return resolve(stderr)
      reject(new Error(`FFmpeg encerrou com código ${code}: ${stderr.slice(-1200)}`))
    })
  })
}

function runFfprobe(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffprobe', args, { windowsHide: true })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', chunk => { stdout += chunk.toString() })
    child.stderr.on('data', chunk => { stderr += chunk.toString() })
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) return resolve(stdout.trim())
      reject(new Error(`ffprobe falhou (${code}): ${stderr.slice(-400)}`))
    })
  })
}

async function mediaDuration(file) {
  const out = await runFfprobe([
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    file,
  ])
  const value = Number(out)
  return Number.isFinite(value) && value > 0 ? value : null
}

function targetSize(aspectRatio) {
  const ratio = String(aspectRatio || '').trim()
  if (ratio === '9:16' || ratio === '4:5') return { width: 720, height: 1280 }
  if (ratio === '1:1') return { width: 900, height: 900 }
  if (ratio === '4:3') return { width: 1024, height: 768 }
  return { width: 1280, height: 720 }
}

function publicFileFromUrl(url) {
  const value = String(url || '')
  if (!value.startsWith('/')) throw new Error('Caminho local inválido.')
  const resolved = path.resolve(process.cwd(), 'public', value.slice(1))
  const publicRoot = path.resolve(process.cwd(), 'public')
  if (!resolved.startsWith(`${publicRoot}${path.sep}`)) throw new Error('Caminho fora de public/.')
  return resolved
}

async function exists(file) {
  try { await access(file); return true } catch { return false }
}

// Resolve o cenário para um arquivo local legível pelo FFmpeg.
// URLs remotas são baixadas para a pasta temporária do render.
async function resolveSceneSource(scene, tmpDir, index) {
  const url = scene?.videoAsset?.url || scene?.assetUrl || null
  if (!url) return null

  if (String(url).startsWith('/')) {
    const file = publicFileFromUrl(url)
    return (await exists(file)) ? { file, isImage: IMAGE_RE.test(file) } : null
  }

  if (/^https?:\/\//i.test(url)) {
    try {
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) return null
      const buffer = Buffer.from(await res.arrayBuffer())
      const pathname = new URL(url).pathname
      const ext = path.extname(pathname) || '.mp4'
      const file = path.join(tmpDir, `src-${String(index).padStart(3, '0')}${ext}`)
      await writeFile(file, buffer)
      return { file, isImage: IMAGE_RE.test(ext) }
    } catch {
      return null
    }
  }

  return null
}

// Distribui o tempo da narração entre as cenas, proporcional ao texto de cada
// uma. Se as cenas já trazem startMs/endMs coerentes, eles prevalecem.
function allocateScenes(scenes, totalSeconds) {
  if (!scenes.length) return []

  const byTiming = scenes.every(scene => Number.isFinite(scene.startMs) && Number.isFinite(scene.endMs) && scene.endMs > scene.startMs)
  if (byTiming) {
    return scenes.map(scene => ({
      ...scene,
      start: Math.max(0, scene.startMs / 1000),
      duration: Math.max(0.4, (scene.endMs - scene.startMs) / 1000),
    }))
  }

  const weights = scenes.map(scene => Math.max(1, String(scene.narration || scene.description || scene.title || '').length))
  const totalWeight = weights.reduce((sum, value) => sum + value, 0)
  let cursor = 0
  return scenes.map((scene, index) => {
    const duration = index === scenes.length - 1
      ? Math.max(0.4, totalSeconds - cursor)
      : Math.max(0.8, (weights[index] / totalWeight) * totalSeconds)
    const start = cursor
    cursor += duration
    return { ...scene, start, duration }
  })
}

function assTime(seconds) {
  const total = Math.max(0, seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = (total % 60).toFixed(2).padStart(5, '0')
  return `${h}:${String(m).padStart(2, '0')}:${s}`
}

function escapeAss(value) {
  return String(value || '')
    .replace(/[{}]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\N')
    .trim()
}

function chunkText(value, maxChars) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean)
  const lines = []
  let current = ''
  for (const word of words) {
    if (!current.length) current = word
    else if (`${current} ${word}`.length <= maxChars) current = `${current} ${word}`
    else { lines.push(current); current = word }
  }
  if (current) lines.push(current)
  return lines
}

// Gera legendas ASS com os trechos de narração de cada cena, divididos em
// blocos curtos para caber na tela.
function buildCaptions(scenes, { width, height }) {
  const fontSize = Math.round(height * 0.042)
  const marginV = Math.round(height * 0.11)
  const marginH = Math.round(width * 0.08)
  const maxChars = Math.max(18, Math.round(width / (fontSize * 0.62)))
  const lines = []

  for (const scene of scenes) {
    const text = escapeAss(scene.narration || scene.description || scene.title || '')
    if (!text) continue
    const chunks = chunkText(text, maxChars)
    if (!chunks.length) continue
    const perChunk = scene.duration / chunks.length
    chunks.forEach((chunk, index) => {
      const start = scene.start + index * perChunk
      const end = Math.min(scene.start + scene.duration, start + perChunk)
      lines.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Default,,0,0,0,,${chunk}`)
    })
  }

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,Arial,${fontSize},&H00FFFFFF,&H000000FF,&H00101010,&H80000000,-1,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(fontSize * 0.09))},1,2,${marginH},${marginH},${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n')

  return `${header}\n${lines.join('\n')}\n`
}

function sceneFilter(width, height) {
  return `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${FPS},format=yuv420p`
}

async function buildSegment({ source, duration, index, tmpDir, width, height }) {
  const name = `seg-${String(index).padStart(3, '0')}.mp4`
  const output = path.join(tmpDir, name)
  const args = ['-y']

  if (source && source.isImage) {
    args.push('-loop', '1', '-i', source.file)
  } else if (source) {
    args.push('-stream_loop', '-1', '-i', source.file)
  } else {
    args.push('-f', 'lavfi', '-i', `color=c=0x0E1116:s=${width}x${height}:r=${FPS}`)
  }

  args.push(
    '-t', duration.toFixed(3),
    '-vf', sceneFilter(width, height),
    '-an',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '21',
    '-pix_fmt', 'yuv420p',
    '-r', String(FPS),
    output,
  )

  await runFfmpeg(args)
  return name
}

/**
 * Renderiza o MP4 final de um projeto.
 * @param {object} options
 * @param {string} options.projectId
 * @param {string} options.audioUrl  URL local em /audio/... (narração)
 * @param {Array}  [options.scenes]  cenas com videoAsset.url e startMs/endMs
 * @param {object} [options.settings] settings do projeto (aspectRatio, musicUrl)
 */
export async function renderProjectVideo({ projectId, audioUrl, scenes = [], settings = {} } = {}) {
  if (!audioUrl) throw new Error('O projeto não possui áudio de narração.')
  const narrationFile = publicFileFromUrl(audioUrl)
  if (!(await exists(narrationFile))) throw new Error('O arquivo de narração não foi encontrado em public/audio.')

  const { width, height } = targetSize(settings.aspectRatio)
  const totalSeconds = (await mediaDuration(narrationFile)) || Number(settings.duration) || 30

  const tmpDir = path.join(os.tmpdir(), `staghorn-render-${projectId.slice(0, 12)}-${randomUUID().slice(0, 8)}`)
  await mkdir(tmpDir, { recursive: true })

  try {
    const timeline = allocateScenes(scenes, totalSeconds)
    const hasScenes = timeline.length > 0
    const work = hasScenes
      ? timeline
      : [{ id: 'fallback', narration: settings.title || '', start: 0, duration: totalSeconds }]

    const segments = []
    for (let index = 0; index < work.length; index += 1) {
      const scene = work[index]
      const source = await resolveSceneSource(scene, tmpDir, index)
      segments.push(await buildSegment({
        source,
        duration: Math.max(0.4, scene.duration),
        index,
        tmpDir,
        width,
        height,
      }))
    }

    await writeFile(
      path.join(tmpDir, 'list.txt'),
      segments.map(name => `file '${name}'`).join('\n') + '\n',
      'utf8',
    )
    await runFfmpeg([
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', 'list.txt',
      '-c', 'copy',
      'visual.mp4',
    ], { cwd: tmpDir })

    await writeFile(path.join(tmpDir, 'cap.ass'), buildCaptions(work, { width, height }), 'utf8')

    // Música opcional de fundo, bem abaixo da narração.
    let musicName = null
    const musicUrl = settings.musicUrl
    if (musicUrl) {
      try {
        const music = await resolveSceneSource({ assetUrl: musicUrl }, tmpDir, 'music')
        if (music) musicName = path.basename(music.file)
      } catch { /* música é opcional */ }
    }

    const args = ['-y', '-i', 'visual.mp4', '-i', narrationFile]
    if (musicName) args.push('-stream_loop', '-1', '-i', musicName)

    const filter = musicName
      ? `[0:v]subtitles=cap.ass[v];[1:a]volume=1.0[a1];[2:a]volume=0.12[a2];[a1][a2]amix=inputs=2:duration=first:dropout_transition=0[a]`
      : `[0:v]subtitles=cap.ass[v];[1:a]volume=1.0[a]`

    args.push(
      '-filter_complex', filter,
      '-map', '[v]',
      '-map', '[a]',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      '-movflags', '+faststart',
    )

    const outputDir = path.resolve(process.cwd(), 'public', 'videos')
    await mkdir(outputDir, { recursive: true })
    const filename = `${projectId}-${randomUUID()}.mp4`
    const outputFile = path.join(outputDir, filename)
    args.push(outputFile)

    await runFfmpeg(args, { cwd: tmpDir })

    return {
      file: outputFile,
      url: `/videos/${filename}`,
      durationMs: Math.round(totalSeconds * 1000),
      width,
      height,
      sceneCount: work.length,
    }
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {})
  }
}

// Compatibilidade com o endpoint /render que enviava apenas o áudio.
export async function renderVideoFromAudio({ projectId, audioUrl }) {
  return renderProjectVideo({ projectId, audioUrl, scenes: [], settings: {} })
}
