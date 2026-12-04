'use client'
import { useState } from 'react'

export default function RadialOrbitalTimeline({ items }) {
  const [selectedId, setSelectedId] = useState(null)
  const selected = items.find(item => item.id === selectedId)

  if (!items.length) throw new Error('Pipeline sem etapas disponíveis')

  return (
    <div className="orbital-wrap">
      <div className="orbital-orbit" aria-label="Etapas do pipeline">
        <div className="orbital-stage">
          <div className="orbital-center" aria-hidden="true"><span /></div>
          <div className="orbital-ring" aria-hidden="true" />
          {items.map((item, index) => {
            const angle = (index / items.length * 2 * Math.PI) - Math.PI / 2
            const Icon = item.icon
            return (
              <div key={item.id} className="orbital-node" style={{ left: `${50 + 34 * Math.cos(angle)}%`, top: `${50 + 34 * Math.sin(angle)}%` }}>
                <button type="button" className={`orbital-btn ${selectedId === item.id ? 'selected' : ''}`} aria-pressed={selectedId === item.id} aria-label={`${item.title}: ${item.count} ideias nesta etapa`} onClick={() => setSelectedId(item.id)}>
                  <Icon />
                </button>
                <span className="orbital-node-label">{item.title}</span>
              </div>
            )
          })}
        </div>
      </div>
      <aside className="orbital-detail" aria-live="polite">
        {selected ? (
          <div key={selected.id} className="orbital-detail-inner">
            <span className="orbital-detail-eyebrow">Etapa selecionada</span>
            <h3>{selected.title}</h3>
            <div className="orbital-detail-count"><strong>{selected.count}</strong><span>{selected.count === 1 ? 'ideia' : 'ideias'} nesta etapa</span></div>
            <p>{selected.content}</p>
            {selected.relatedIds.length > 0 && <div className="orbital-related"><span>Etapas relacionadas</span><div>{selected.relatedIds.map(id => {
              const related = items.find(item => item.id === id)
              return related && <button key={id} type="button" onClick={() => setSelectedId(id)}>{related.title}</button>
            })}</div></div>}
          </div>
        ) : (
          <div className="orbital-detail-inner is-idle">
            <span className="orbital-detail-eyebrow">Pipeline de produção</span>
            <h3>Selecione uma etapa</h3>
            <p>Escolha uma etapa para consultar suas ideias.</p>
            <p className="orbital-detail-hint">A seleção não marca a etapa como concluída.</p>
          </div>
        )}
      </aside>
    </div>
  )
}
