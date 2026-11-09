'use client'
import Link from 'next/link'

/* Animated Dock vertical adaptado do 21st.dev para JavaScript.
   Indicador deslizante compartilhado via CSS; sem dependências externas. */
export default function AnimatedDock({ items, path, collapsed, onNavigate }){
  return (
    <nav className={`animated-dock ${collapsed ? 'collapsed' : ''}`} aria-label="Navegação principal">
      {items.map(item => {
        const active = path === item.href
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`animated-dock-link ${active ? 'on' : ''}`}
            aria-current={active ? 'page' : undefined}
            data-tip={item.label}
            onClick={onNavigate}
          >
            {active && <span className="animated-dock-pill" aria-hidden="true" />}
            <span className="animated-dock-icon"><item.icon /></span>
            {!collapsed && <span className="animated-dock-label">{item.label}</span>}
          </Link>
        )
      })}
    </nav>
  )
}
