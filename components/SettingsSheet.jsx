'use client'
import { useEffect, useRef } from 'react'
import { I } from './Icons'
import { ThemePicker } from './Theme'

/* Painel de Settings do produto. Hoje ele governa a aparência; é o lugar
   onde qualquer preferência global passa a entrar. */
export function SettingsSheet({ open, onClose }) {
  const dialogRef = useRef(null)
  const restoreRef = useRef(null)

  useEffect(() => {
    if (!open) return
    restoreRef.current = document.activeElement
    const onKey = event => { if (event.key === 'Escape') onClose?.() }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    const timer = window.setTimeout(() => dialogRef.current?.focus(), 20)
    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
      if (restoreRef.current instanceof HTMLElement) restoreRef.current.focus()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="modal-bg os-sheet-bg" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose?.() }}>
      <div className="modal os-sheet" role="dialog" aria-modal="true" aria-labelledby="os-sheet-title" tabIndex={-1} ref={dialogRef}>
        <header className="os-sheet-head">
          <div>
            <span className="os-sheet-kicker">Workspace</span>
            <h2 id="os-sheet-title">Configurações</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar configurações"><I.x /></button>
        </header>

        <section className="os-sheet-section" aria-labelledby="os-sheet-appearance">
          <div className="os-sheet-label">
            <b id="os-sheet-appearance">Aparência</b>
            <span>Aplica na hora e fica salvo neste dispositivo.</span>
          </div>
          <ThemePicker />
        </section>

        <section className="os-sheet-section" aria-labelledby="os-sheet-operator">
          <div className="os-sheet-label">
            <b id="os-sheet-operator">Operador</b>
            <span>Perfil local desta instalação.</span>
          </div>
          <div className="os-sheet-operator">
            <span className="os-sheet-avatar" aria-hidden="true">A</span>
            <div>
              <b>Arthur</b>
              <small>Operador de conteúdo</small>
            </div>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try { await fetch('/api/auth/logout', { method: 'POST' }) } catch {}
                window.location.assign('/login')
              }}
            >
              Sair
            </button>
          </div>
        </section>

        <footer className="os-sheet-foot">
          <span>Staghorn · Content OS</span>
          <button type="button" className="btn" onClick={onClose}>Concluir</button>
        </footer>
      </div>
    </div>
  )
}
