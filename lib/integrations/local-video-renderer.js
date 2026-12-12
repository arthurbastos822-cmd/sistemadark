import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { windowsHide: true })
    let stderr = ''
    child.stderr.on('data', chunk => { stderr += chunk.toString() })
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) return resolve()
      reject(new Error(`FFmpeg encerrou com código ${code}: ${stderr.slice(-1200)}`))
    })
  })
}

function publicFileFromUrl(url) {
  const value = String(url || '')
  if (!value.startsWith('/audio/')) throw new Error('O projeto não possui um áudio local do VoiceStudio.')
  const file = path.resolve(process.cwd(), 'public', value.slice(1))
  const audioRoot = path.resolve(process.cwd(), 'public', 'audio')
  if (!file.startsWith(`${audioRoot}${path.sep}`)) throw new Error('Caminho de áudio inválido.')
  return file
}

export async function renderVideoFromAudio({ projectId, audioUrl }) {
  const audioFile = publicFileFromUrl(audioUrl)
  const outputDir = path.resolve(process.cwd(), 'public', 'videos')
  await mkdir(outputDir, { recursive: true })
  const filename = `${projectId}-${randomUUID()}.mp4`
  const outputFile = path.join(outputDir, filename)

  await runFfmpeg([
    '-y',
    '-f', 'lavfi',
    '-i', 'color=c=0x111827:s=1280x720:r=30',
    '-i', audioFile,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-tune', 'stillimage',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-shortest',
    '-movflags', '+faststart',
    outputFile,
  ])

  return { file: outputFile, url: `/videos/${filename}` }
}
