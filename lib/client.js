'use client'

async function parse(response) {
  const text = await response.text()
  if (!text) return null
  try { return JSON.parse(text) } catch { return { error: text } }
}

export async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  })
  const data = await parse(response)
  if (!response.ok) {
    const error = new Error(data?.error || `Falha na requisição (${response.status}).`)
    error.status = response.status
    error.data = data
    throw error
  }
  return data
}

export const apiGet = url => api(url)
export const apiPost = (url, body) => api(url, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
export const apiPut = (url, body) => api(url, { method: 'PUT', body: JSON.stringify(body) })
export const apiPatch = (url, body) => api(url, { method: 'PATCH', body: JSON.stringify(body) })
export const apiDelete = url => api(url, { method: 'DELETE' })

// FormData POST (for multipart uploads)
export const apiPostForm = (url, formData) => api(url, { method: 'POST', body: formData })

// Upload com progresso real via XMLHttpRequest.
export function uploadFile(file, kind, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/upload')
    xhr.upload.onprogress = event => {
      if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      let data = null
      try { data = JSON.parse(xhr.responseText) } catch { data = null }
      if (xhr.status >= 200 && xhr.status < 300 && data) resolve(data)
      else reject(new Error(data?.error || `Falha no upload (${xhr.status}).`))
    }
    xhr.onerror = () => reject(new Error('Falha de rede durante o upload.'))
    xhr.send(form)
  })
}

export function formatError(error) {
  return error?.message || 'Erro inesperado.'
}

export function readQuery() {
  if (typeof window === 'undefined') return new URLSearchParams()
  return new URLSearchParams(window.location.search)
}

export function toLocalInput(date = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  }
}

export function combineDateTime(date, time) {
  if (!date) return ''
  return `${date}T${time || '00:00'}`
}
