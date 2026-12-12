// Loader para rodar o processador de agendamentos em Node puro (worker local).
// As libs do projeto usam o alias "@/..." (resolvido pelo Next.js); aqui o
// mapeamos para a raiz do projeto para o Node entender.
import { registerHooks } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Resolves specifiers sem extensão (imports relativos estilo Next.js).
function resolveNoExt(specifier, parentUrl) {
  const base = fileURLToPath(new URL(specifier, parentUrl))
  const candidates = [`${base}.js`, `${base}.mjs`, path.join(base, 'index.js'), path.join(base, 'index.mjs')]
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return pathToFileURL(candidate).href
  }
  return null
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = path.join(root, specifier.slice(2))
      if (fs.existsSync(target)) return nextResolve(pathToFileURL(target).href, context)
      if (fs.existsSync(`${target}.js`)) return nextResolve(pathToFileURL(`${target}.js`).href, context)
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier)) {
      const resolved = resolveNoExt(specifier, context.parentURL)
      if (resolved) return nextResolve(resolved, context)
    }
    return nextResolve(specifier, context)
  },
})
