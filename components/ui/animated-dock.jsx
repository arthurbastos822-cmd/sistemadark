'use client'
import Link from 'next/link'

/* Animated Dock vertical adaptado do 21st.dev para JavaScript.
   Indicador deslizante compartilhado via CSS; sem dependências externas. */
export default function AnimatedDock({ items, path, collapsed, onNavigate }){
  const hasExact = items.some(item => item.href === path)
  const groups = items.reduce((acc, item) => {
    const name = item.group || 'Navegação'
    if(!acc[name]) acc[name] = []
    acc[name].push(item)
    return acc
  }, {})
  return (
    <nav className={`animated-dock ${collapsed ? 'collapsed' : ''}`} aria-label="Navegação principal">
      {Object.entries(groups).map(([group, groupItems]) => (
        <div className="animated-dock-group" key={group}>
          <span className="animated-dock-group-label" aria-hidden={collapsed ? 'true' : undefined}>{group}</span>
          {groupItems.map(item => {
            const active = hasExact
              ? path === item.href
              : item.href !== '/' && path.startsWith(item.href + '/')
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
        </div>
      ))}
    </nav>
  )
}
