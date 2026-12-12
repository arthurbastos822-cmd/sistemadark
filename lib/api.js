import { NextResponse } from 'next/server'

export function ok(data, init = {}) {
  return NextResponse.json(data, init)
}

export function fail(message, status = 400, extra = {}) {
  return NextResponse.json({ error: message, ...extra }, { status })
}

export async function readJson(req) {
  try {
    const body = await req.json()
    return body && typeof body === 'object' ? body : {}
  } catch {
    return {}
  }
}

export function text(value, fallback = null) {
  if (value === undefined || value === null) return fallback
  const clean = String(value).trim()
  return clean || fallback
}

export function required(value) {
  return text(value, '')
}

export function intOrNull(value) {
  if (value === undefined || value === null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n) : null
}

export function floatOrNull(value) {
  if (value === undefined || value === null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export function bool(value, fallback = false) {
  if (value === undefined || value === null) return fallback
  return value === true || value === 'true' || value === 1 || value === '1'
}

export function jsonOrNull(value) {
  if (value === undefined || value === null) return null
  if (typeof value === 'string') {
    const clean = value.trim()
    if (!clean) return null
    try { return JSON.stringify(JSON.parse(clean)) } catch { return JSON.stringify({ value: clean }) }
  }
  if (typeof value === 'object') return JSON.stringify(value)
  return null
}

export function parseStoredJson(value, fallback = null) {
  if (!value) return fallback
  try { return JSON.parse(value) } catch { return fallback }
}

export function dateOrNull(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function listFromQuery(searchParams, key) {
  const value = searchParams.get(key)
  return value ? String(value).split(',').map(item => item.trim()).filter(Boolean) : []
}

export function safeHandler(handler) {
  return async (...args) => {
    try {
      return await handler(...args)
    } catch (error) {
      if (error?.code === 'P2025') return fail('Registro não encontrado.', 404)
      // Log estruturado — SEM segredos nem stack em produção
      const isProd = process.env.NODE_ENV === 'production'
      console.error('[api-error]', isProd
        ? { code: error?.code, name: error?.name, message: error?.message }
        : { code: error?.code, name: error?.name, message: error?.message, stack: error?.stack }
      )
      return fail(error?.publicMessage || error?.message || 'Erro interno do servidor.', error?.status || 500, error?.code ? { code: error.code } : {})
    }
  }
}
