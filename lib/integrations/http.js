import { prisma } from '@/lib/prisma'

export class IntegrationError extends Error {
  constructor(message, { code = 'INTEGRATION_ERROR', status = 502, retryable = false, provider = 'unknown' } = {}) {
    super(message)
    this.name = 'IntegrationError'
    this.code = code
    this.status = status
    this.retryable = retryable
    this.provider = provider
  }
}

export async function logIntegration({ provider, action, status, message = null, durationMs = null, entityId = null }) {
  try {
    await prisma.integrationLog.create({ data: { provider, action, status, message, durationMs, entityId } })
  } catch {
    // Logging nunca deve derrubar a operação principal.
  }
}

export async function requestJson(url, options = {}, { timeoutMs = 15000, retries = 1, provider = 'http' } = {}) {
  let lastError = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const started = Date.now()
    try {
      const response = await fetch(url, { ...options, signal: controller.signal })
      const text = await response.text()
      let body = null
      try { body = text ? JSON.parse(text) : null } catch { body = text }
      if (!response.ok) {
        const msg = body?.error?.message || body?.message || `HTTP ${response.status}`
        throw new IntegrationError(msg, {
          code: `HTTP_${response.status}`,
          status: response.status === 401 || response.status === 403 ? 502 : 502,
          retryable: response.status >= 500 || response.status === 429,
          provider,
        })
      }
      return { body, status: response.status, headers: response.headers, durationMs: Date.now() - started }
    } catch (error) {
      lastError = error.name === 'AbortError'
        ? new IntegrationError(`Tempo esgotado ao conectar com ${provider}.`, { code: 'TIMEOUT', retryable: true, provider })
        : error
      if (attempt < retries && lastError.retryable !== false) {
        await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)))
        continue
      }
      throw lastError
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastError
}

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
