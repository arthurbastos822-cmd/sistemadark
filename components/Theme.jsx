'use client'
import { useEffect, useState } from 'react'

/* Temas do Content OS. A paleta mora em app/content-os.css: cada tema é um
   bloco [data-theme] que redefine só os tokens --os-*, então trocar aqui
   repinta o produto inteiro sem tocar em componente. */
export const THEMES = [
  {
    id: 'copper',
    name: 'Ink & Copper',
    note: 'Grafite quente · acento cobre',
    swatch: ['#080706', '#17130F', '#C9906A', '#F3EDE3'],
  },
  {
    id: 'slate',
    name: 'Cold Slate',
    note: 'Grafite frio · acento gelo',
    swatch: ['#07090B', '#141A21', '#BFD7E4', '#E9EFF4'],
  },
  {
    id: 'noir',
    name: 'Noir',
    note: 'Preto puro · brilho frio',
    swatch: ['#000000', '#101010', '#FFFFFF', '#F7F7F5'],
  },
  {
    id: 'papel',
    name: 'Papel',
    note: 'Papel quente · tinta grafite',
    swatch: ['#F2EDE3', '#FAF6ED', '#16130F', '#16130F'],
  },
]

export const THEME_KEY = 'staghorn-theme'
export const THEME_IDS = THEMES.map(theme => theme.id)

export function readTheme() {
  if (typeof document === 'undefined') return 'copper'
  const value = document.documentElement.getAttribute('data-theme')
  return THEME_IDS.includes(value) ? value : 'copper'
}

export function applyTheme(id) {
  if (typeof document === 'undefined') return
  const next = THEME_IDS.includes(id) ? id : 'copper'
  document.documentElement.setAttribute('data-theme', next)
  try { localStorage.setItem(THEME_KEY, next) } catch {}
  window.dispatchEvent(new CustomEvent('staghorn:theme', { detail: next }))
}

export function useTheme() {
  const [theme, setTheme] = useState('copper')

  useEffect(() => {
    setTheme(readTheme())
    const onChange = event => setTheme(event.detail)
    window.addEventListener('staghorn:theme', onChange)
    return () => window.removeEventListener('staghorn:theme', onChange)
  }, [])

  return [theme, applyTheme]
}

/* Cartões de tema usados em Settings. Cada cartão mostra a paleta real,
   não uma ilustração genérica. */
export function ThemePicker({ compact = false }) {
  const [theme, setTheme] = useTheme()

  return (
    <div className={`os-themes${compact ? ' is-compact' : ''}`} role="radiogroup" aria-label="Appearance">
      {THEMES.map(option => {
        const active = option.id === theme
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={active}
            className={`os-theme${active ? ' is-active' : ''}`}
            onClick={() => setTheme(option.id)}
          >
            <span className="os-theme-preview" aria-hidden="true" style={{ background: option.swatch[0] }}>
              <span className="os-theme-preview-card" style={{ background: option.swatch[1] }}>
                <span className="os-theme-preview-line" style={{ background: option.swatch[2] }} />
                <span className="os-theme-preview-line is-short" style={{ background: option.swatch[3], opacity: .32 }} />
              </span>
            </span>
            <span className="os-theme-text">
              <b>{option.name}</b>
              <small>{option.note}</small>
            </span>
            <span className="os-theme-check" aria-hidden="true">{active ? '✓' : ''}</span>
          </button>
        )
      })}
    </div>
  )
}
