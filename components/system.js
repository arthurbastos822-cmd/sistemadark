'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { I } from './Icons'
import { cx } from '@/lib/format'

export function PageHeader({ title, subtitle, eyebrow, actions, children }) {
  return (
    <div className="sys-page-head">
      <div className="sys-page-head-main">
        {eyebrow && <span className="sys-eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p className="sub">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="sys-page-actions">{actions}</div>}
    </div>
  )
}

export function StatCard({ icon: Icon, label, value, hint, tone = 'default', className }) {
  return (
    <article className={cx('sys-stat', `is-${tone}`, className)}>
      {Icon && <span className="sys-stat-icon"><Icon /></span>}
      <div>
        <span className="sys-stat-label">{label}</span>
        <strong>{value}</strong>
        {hint && <small>{hint}</small>}
      </div>
    </article>
  )
}

export function SectionCard({ title, icon: Icon, actions, children, className, id }) {
  return (
    <section className={cx('sys-card', className)} id={id}>
      {(title || actions) && (
        <header className="sys-card-head">
          <h2>{Icon && <Icon />} {title}</h2>
          {actions && <div className="sys-card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

export function StatusBadge({ status, kind = 'agent', label }) {
  const map = {
    active: ['Ativo', 'green'],
    inactive: ['Inativo', ''],
    draft: ['Rascunho', 'amber'],
    scheduled: ['Agendado', 'amber'],
    publishing: ['Publicando', 'blue'],
    published: ['Publicado', 'green'],
    failed: ['Falhou', 'red'],
    cancelled: ['Cancelado', ''],
    done: ['Concluído', 'green'],
    generating: ['Gerando', 'blue'],
    analyzing: ['Analisando', 'blue'],
    connected: ['Conectado', 'green'],
    disconnected: ['Desconectado', 'red'],
    expired: ['Token expirado', 'amber'],
    simulated: ['Simulado', 'amber'],
    needs_auth: ['Autenticação necessária', 'red'],
    planejamento: ['Planejamento', ''],
    ativo: ['Ativo', 'green'],
    pausado: ['Pausado', 'amber'],
    draft_video: ['Rascunho', 'amber'],
    pending: ['Pendente', 'amber'],
  }
  const [defaultLabel, tone] = map[status] || [status || '—', '']
  const text = label || defaultLabel
  // role="status" faz assistentes técnicos anunciarem mudanças de estado.
  // O texto visível (não apenas cor) garante conformidade WCAG 1.4.1.
  return (
    <span className={cx('badge', tone, 'sys-status')} role="status" aria-label={`Status: ${text}`}>
      {text}
    </span>
  )
}

export function ConnectionIndicator({ connected, label, compact = false }) {
  const text = label || (connected ? 'Conectado' : 'API desconectada')
  return (
    <span className={cx('sys-conn', connected ? 'is-on' : 'is-off')} role="status" aria-label={text} title={text}>
      <span aria-hidden="true">{connected ? <I.wifi /> : <I.wifiOff />}</span>
      {!compact && <span>{text}</span>}
    </span>
  )
}

export function PlatformBadge({ platform, label }) {
  return <span className={cx('sys-platform', `platform-${platform || 'youtube'}`)}>{label || platform || 'YouTube'}</span>
}

export function Avatar({ name, src, size = 'md', className }) {
  const text = String(name || '?').trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()
  return (
    <span className={cx('sys-avatar', `is-${size}`, className)} aria-hidden="true">
      {src ? <img src={src} alt="" /> : text}
    </span>
  )
}

export function EmptyState({ icon: Icon = I.grid, title, description, action, children, className }) {
  return (
    <div className={cx('sys-empty', className)} role="status">
      <span className="sys-empty-icon"><Icon /></span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
      {children}
    </div>
  )
}

export function ErrorState({ title = 'Não foi possível carregar', message, onRetry, className }) {
  return (
    <div className={cx('sys-error', className)} role="alert">
      <span className="sys-error-icon"><I.alert /></span>
      <div>
        <strong>{title}</strong>
        {message && <p>{message}</p>}
        {onRetry && <button type="button" className="btn" onClick={onRetry}><I.refresh /> Tentar de novo</button>}
      </div>
    </div>
  )
}

export function Skeleton({ rows = 3, className }) {
  return (
    <div className={cx('sys-skeleton', className)} aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => <span key={index} style={{ width: `${92 - index * 9}%` }} />)}
    </div>
  )
}

export function CardSkeleton() {
  return (
    <div className="sys-card-skeleton" aria-hidden="true">
      <div className="sys-skeleton-line is-title" />
      <div className="sys-skeleton-line" />
      <div className="sys-skeleton-line is-short" />
      <div className="sys-skeleton-row">
        <div className="sys-skeleton-pill" />
        <div className="sys-skeleton-pill" />
      </div>
    </div>
  )
}

export function GridSkeleton({ count = 6 }) {
  return <div className="sys-grid">{Array.from({ length: count }).map((_, index) => <CardSkeleton key={index} />)}</div>
}

export function InfoNote({ children, tone = 'default', icon: Icon = I.shield, className }) {
  return (
    <div className={cx('sys-note', `is-${tone}`, className)}>
      <Icon />
      <div>{children}</div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', onConfirm, onCancel, danger = false, busy = false, children }) {
  if (!open) return null
  return (
    <div className="modal-bg" onClick={onCancel} role="presentation">
      <div className="modal sys-confirm" onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sys-confirm-head">
          <span className={cx('sys-confirm-icon', danger ? 'is-danger' : '')}><I.alert /></span>
          <div>
            <h3>{title}</h3>
            {message && <p>{message}</p>}
          </div>
        </div>
        {children}
        <div className="sys-confirm-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>{cancelLabel}</button>
          <button type="button" className={cx('btn', danger ? 'btn-danger' : 'btn-primary')} onClick={onConfirm} disabled={busy}>
            {busy && <span className="spin" />} {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function ProgressBar({ value, label }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div className="sys-progress-wrap">
      {label && <div className="sys-progress-label"><span>{label}</span><b>{safe}%</b></div>}
      <div className="progress" role="progressbar" aria-valuenow={safe} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${safe}%` }} />
      </div>
    </div>
  )
}

export function useBeforeUnload(dirty) {
  useEffect(() => {
    if (!dirty) return
    const handler = event => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])
}

export function useDebounced(value, delay = 400) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export function Modal({ open, onClose, title, subtitle, children, wide = false, footer }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const onKey = event => { if (event.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="modal-bg" onClick={onClose} role="presentation">
      <div className={cx('modal', wide ? 'is-wide' : '')} onClick={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sys-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar"><I.x /></button>
        </div>
        <div className="sys-modal-body">{children}</div>
        {footer && <div className="sys-modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function FilterBar({ children, className }) {
  return <div className={cx('sys-filter-bar', className)}>{children}</div>
}

export function SelectField({ label, value, onChange, options, placeholder, required, error, hint, className, id, ...rest }) {
  const selectId = id || (label ? `select-${String(label).toLowerCase().replace(/\s+/g, '-')}` : undefined)
  const errorId = selectId ? `${selectId}-error` : undefined
  const hintId = selectId ? `${selectId}-hint` : undefined
  const describedBy = [error ? errorId : undefined, hint ? hintId : undefined].filter(Boolean).join(' ') || undefined
  return (
    <label className={cx('field', className)} htmlFor={selectId}>
      {label && <span>{label}{required && <b className="sys-req" aria-hidden="true">*</b>}</span>}
      <select
        className={cx('input', error && 'error')}
        value={value}
        onChange={onChange}
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        {...rest}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map(option => (
          <option key={option.id ?? option.value ?? option} value={option.id ?? option.value ?? option}>
            {option.label ?? option}
          </option>
        ))}
      </select>
      {hint && <small className="sys-hint" id={hintId}>{hint}</small>}
      {error && <small className="sys-field-error" id={errorId} role="alert">{error}</small>}
    </label>
  )
}

export function TextField({ label, value, onChange, placeholder, required, error, hint, className, as = 'input', rows = 3, id, ...rest }) {
  const Tag = as === 'textarea' ? 'textarea' : 'input'
  // Gerar id único para associação label/field se o caller não passar um id.
  const fieldId = id || (label ? `field-${String(label).toLowerCase().replace(/\s+/g, '-')}` : undefined)
  const errorId = fieldId ? `${fieldId}-error` : undefined
  const hintId = fieldId ? `${fieldId}-hint` : undefined
  const describedBy = [error ? errorId : undefined, hint ? hintId : undefined].filter(Boolean).join(' ') || undefined
  return (
    <label className={cx('field', className)} htmlFor={fieldId}>
      {label && <span id={fieldId ? `${fieldId}-label` : undefined}>{label}{required && <b className="sys-req" aria-hidden="true">*</b>}</span>}
      <Tag
        id={fieldId}
        className={cx('input', error && 'error')}
        value={value ?? ''}
        onChange={onChange}
        placeholder={placeholder}
        rows={as === 'textarea' ? rows : undefined}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        aria-label={fieldId ? undefined : label}
        {...rest}
      />
      {hint && <small className="sys-hint" id={hintId}>{hint}</small>}
      {error && <small className="sys-field-error" id={errorId} role="alert">{error}</small>}
    </label>
  )
}

export function Segmented({ options, value, onChange, ariaLabel, label, className }) {
  const ref = useRef(null)
  const handleKey = (e) => {
    if (!ref.current) return
    const tabs = Array.from(ref.current.querySelectorAll('[role="tab"]'))
    const currentIdx = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true')
    let nextIdx = -1
    switch (e.key) {
      case 'ArrowRight': nextIdx = (currentIdx + 1) % tabs.length; break
      case 'ArrowLeft': nextIdx = (currentIdx - 1 + tabs.length) % tabs.length; break
      case 'Home': nextIdx = 0; break
      case 'End': nextIdx = tabs.length - 1; break
      default: return
    }
    e.preventDefault()
    tabs[nextIdx]?.focus()
    tabs[nextIdx]?.click()
  }
  const selectedLabel = options.find(o => o.id === value)?.label
  return (
    <div ref={ref} className={cx('sys-segmented', className)} role="tablist" aria-label={ariaLabel || label || 'Alternar seção'} onKeyDown={handleKey}>
      {options.map(option => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={value === option.id}
          tabIndex={value === option.id ? 0 : -1}
          className={value === option.id ? 'on' : ''}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
      {selectedLabel && <span className="sr-only" aria-live="polite">Seção selecionada: {selectedLabel}</span>}
    </div>
  )
}

/**
 * Superfície flutuante de menus. Renderizada em portal para nunca ser
 * recortada por cards com overflow:hidden. Posiciona abaixo do gatilho e
 * vira para cima quando falta espaço.
 */
function MenuSurface({ triggerRef, open, onClose, align = 'start', ariaLabel, role = 'menu', children }) {
  const menuRef = useRef(null)
  const [pos, setPos] = useState(null)

  useEffect(() => {
    if (!open) setPos(null)
  }, [open])

  useEffect(() => {
    if (!open) return
    const update = () => {
      const trigger = triggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      const menu = menuRef.current
      const width = Math.max(rect.width, 210)
      const height = menu?.offsetHeight || 0
      const gap = 6
      const maxLeft = Math.max(8, window.innerWidth - width - 8)
      const left = Math.max(8, Math.min(align === 'end' ? rect.right - width : rect.left, maxLeft))
      const flipUp = height > 0 && rect.bottom + gap + height > window.innerHeight - 8 && rect.top - gap - height > 8
      setPos(flipUp
        ? { bottom: window.innerHeight - rect.top + gap, left, width }
        : { top: rect.bottom + gap, left, width })
    }
    update()
    // Recalcula quando o menu já montou (altura real) e em resize/scroll.
    const frame = requestAnimationFrame(update)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, align, triggerRef])

  useEffect(() => {
    if (!open) return
    const onKey = event => { if (event.key === 'Escape') onClose() }
    const onPointer = event => {
      if (triggerRef.current?.contains(event.target)) return
      if (menuRef.current?.contains(event.target)) return
      onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
    }
  }, [open, onClose, triggerRef])

  const onMenuKeyDown = event => {
    if (!menuRef.current) return
    const items = Array.from(menuRef.current.querySelectorAll('[data-menu-item]:not(:disabled)'))
    if (!items.length) return
    const current = items.indexOf(document.activeElement)
    let next = -1
    if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length
    else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = items.length - 1
    else return
    event.preventDefault()
    items[next]?.focus()
  }

  if (!open || !pos || typeof document === 'undefined') return null

  return createPortal(
    <div
      ref={menuRef}
      className="pop-menu"
      style={pos}
      role={role}
      aria-label={ariaLabel}
      onKeyDown={onMenuKeyDown}
    >
      {children}
    </div>,
    document.body,
  )
}

/** Select com visual próprio — substitui o dropdown nativo do navegador. */
export function PopSelect({ value, onChange, options = [], placeholder = 'Selecionar', ariaLabel, icon: Icon, className }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const selected = options.find(option => option.id === value)

  return (
    <div className={cx('pop-select', className)}>
      <button
        ref={triggerRef}
        type="button"
        className={cx('pop-select-trigger', open && 'is-open', selected && 'has-value')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen(current => !current)}
      >
        {Icon && <Icon />}
        <span className="pop-select-label">{selected?.label ?? placeholder}</span>
        <I.chevronDown className="pop-select-chevron" />
      </button>
      <MenuSurface triggerRef={triggerRef} open={open} onClose={() => setOpen(false)} ariaLabel={ariaLabel} role="listbox">
        {options.map(option => (
          <button
            key={option.id}
            type="button"
            data-menu-item
            role="option"
            aria-selected={option.id === value}
            className={cx('pop-option', option.id === value && 'on')}
            onClick={() => { onChange(option.id); setOpen(false); triggerRef.current?.focus() }}
          >
            {option.tone && <span className={cx('pop-dot', `is-${option.tone}`)} aria-hidden="true" />}
            <span className="pop-option-text">
              <span>{option.label}</span>
              {option.hint && <small>{option.hint}</small>}
            </span>
            {option.id === value && <I.check className="pop-check" />}
          </button>
        ))}
      </MenuSurface>
    </div>
  )
}

/** Menu de ações compacto: agrupa ações secundárias atrás de um só gatilho. */
export function PopMenu({ items = [], label, ariaLabel, icon: TriggerIcon = I.more, align = 'end', showLabel = false, className, triggerClassName, title }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const hasItems = items.some(item => item && !item.separator && !item.hidden)

  return (
    <div className={cx('pop-menu-wrap', className)}>
      <button
        ref={triggerRef}
        type="button"
        className={cx(showLabel ? 'btn' : 'icon-btn', triggerClassName, open && 'is-open')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel || label}
        title={title || (showLabel ? undefined : label)}
        disabled={!hasItems}
        onClick={() => setOpen(current => !current)}
      >
        {TriggerIcon && <TriggerIcon />}
        {showLabel && label && <span>{label}</span>}
      </button>
      <MenuSurface triggerRef={triggerRef} open={open} onClose={() => setOpen(false)} align={align} ariaLabel={ariaLabel || label}>
        {items.map((item, index) => {
          if (!item) return null
          if (item.separator) return <div key={`sep-${index}`} className="pop-sep" role="separator" />
          if (item.hidden) return null
          const ItemIcon = item.icon
          return (
            <button
              key={item.id || item.label || index}
              type="button"
              data-menu-item
              role="menuitem"
              className={cx('pop-option', item.danger && 'is-danger')}
              disabled={item.disabled}
              onClick={() => {
                setOpen(false)
                item.onSelect?.()
              }}
            >
              {ItemIcon && <span className="pop-option-icon" aria-hidden="true"><ItemIcon /></span>}
              <span className="pop-option-text">
                <span>{item.label}</span>
                {item.hint && <small>{item.hint}</small>}
              </span>
            </button>
          )
        })}
      </MenuSurface>
    </div>
  )
}

export function LinkButton({ href, children, className, ...rest }) {
  return <Link href={href} className={cx('btn', className)} {...rest}>{children}</Link>
}
