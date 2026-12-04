'use server'

import { revalidatePath } from 'next/cache'
import { runNicheSearch, saveSearchHistory } from '@/app/api/nichos/route'

export async function NicheSearch(formData) {
  const query = formData?.get('query') || ''
  const language = formData?.get('language') || 'pt-BR'
  const region = formData?.get('region') || 'US'
  const pageToken = formData?.get('pageToken') || ''
  const cacheKey = 'search:' + query + ':' + language + ':' + region + ':' + (pageToken || '')
  try {
    const data = await runNicheSearch({ query, language, region, pageToken: pageToken || null })
    const resultCount = data.totals.channels + data.totals.videos
    await saveSearchHistory({ query, language, region, resultCount, cacheKey })
    revalidatePath('/nichos')
    return { ok: true, data, resultCount }
  } catch (e) {
    return { ok: false, error: e.message || 'Falha ao pesquisar nicho' }
  }
}
