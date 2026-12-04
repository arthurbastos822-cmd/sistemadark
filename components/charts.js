'use client'
import { useMemo, useRef, useState } from 'react'
import { compactNumber, formatNumber } from '@/lib/format'

export function LineChart({ data = [], xKey = 'date', yKey = 'views', height = 220, color = '#e8e8ea', label = 'Valor', formatValue = compactNumber }) {
  const wrapRef = useRef(null)
  const [active, setActive] = useState(null)
  const width = 640
  const pad = { top: 18, right: 16, bottom: 28, left: 42 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const values = data.map(item => Number(item[yKey]) || 0)
  const max = Math.max(...values, 1)
  const min = Math.min(...values, 0)
  const range = max - min || 1
  const points = data.map((item, index) => {
    const x = data.length === 1 ? pad.left + innerW / 2 : pad.left + (index / (data.length - 1)) * innerW
    const y = pad.top + innerH - ((Number(item[yKey]) || 0) - min) / range * innerH
    return { x, y, item, index }
  })
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  const area = points.length ? `${line} L${points[points.length - 1].x.toFixed(1)},${pad.top + innerH} L${points[0].x.toFixed(1)},${pad.top + innerH} Z` : ''
  const grid = [0, 0.25, 0.5, 0.75, 1]
  const gradientId = `sys-line-${String(yKey).replace(/[^a-z0-9]/gi, '')}`

  const onMove = event => {
    if (!wrapRef.current || !points.length) return
    const rect = wrapRef.current.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
    const x = ratio * width
    let nearest = points[0]
    for (const point of points) if (Math.abs(point.x - x) < Math.abs(nearest.x - x)) nearest = point
    setActive(nearest)
  }

  return (
    <div className="sys-chart" ref={wrapRef} onMouseMove={onMove} onMouseLeave={() => setActive(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Gráfico de ${label}`}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {grid.map(ratio => {
          const y = pad.top + innerH * ratio
          const value = max - range * ratio
          return (
            <g key={ratio}>
              <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#252529" strokeWidth="1" />
              <text x={pad.left - 8} y={y + 3} textAnchor="end" fill="#71717a" fontSize="9">{formatValue(value)}</text>
            </g>
          )
        })}
        {area && <path d={area} fill={`url(#${gradientId})`} />}
        {line && <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {points.map(point => (
          <g key={point.index}>
            <circle cx={point.x} cy={point.y} r={active?.index === point.index ? 4.5 : 2.6} fill="#0b0b0d" stroke={color} strokeWidth="2" />
            <title>{`${point.item[xKey]} · ${formatNumber(point.item[yKey])}`}</title>
          </g>
        ))}
        {data.length > 0 && (
          <>
            <text x={pad.left} y={height - 8} fill="#71717a" fontSize="9">{formatDateLabel(data[0]?.[xKey])}</text>
            <text x={width - pad.right} y={height - 8} textAnchor="end" fill="#71717a" fontSize="9">{formatDateLabel(data[data.length - 1]?.[xKey])}</text>
          </>
        )}
        {active && <line x1={active.x} y1={pad.top} x2={active.x} y2={pad.top + innerH} stroke="#3f3f46" strokeDasharray="3 3" />}
      </svg>
      {active && (
        <div className="sys-chart-tip" style={{ left: `${Math.min(78, Math.max(4, (active.x / width) * 100))}%` }}>
          <span>{formatDateLabel(active.item[xKey])}</span>
          <b>{formatNumber(active.item[yKey])}</b>
        </div>
      )}
    </div>
  )
}

export function BarChart({ data = [], xKey = 'label', yKey = 'value', height = 200, color = '#e8e8ea', label = 'Valor' }) {
  const width = 640
  const pad = { top: 18, right: 12, bottom: 34, left: 38 }
  const innerW = width - pad.left - pad.right
  const innerH = height - pad.top - pad.bottom
  const max = Math.max(...data.map(item => Number(item[yKey]) || 0), 1)
  const slot = innerW / Math.max(1, data.length)
  const barWidth = Math.max(4, slot * 0.52)
  return (
    <div className="sys-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Gráfico de ${label}`}>
        {[0, 0.5, 1].map(ratio => {
          const y = pad.top + innerH * ratio
          return <line key={ratio} x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#252529" strokeWidth="1" />
        })}
        {data.map((item, index) => {
          const value = Number(item[yKey]) || 0
          const h = (value / max) * innerH
          const x = pad.left + slot * index + (slot - barWidth) / 2
          const y = pad.top + innerH - h
          return (
            <g key={item[xKey] ?? index}>
              <rect x={x} y={y} width={barWidth} height={Math.max(2, h)} rx="3" fill={color} opacity={0.86}>
                <title>{`${item[xKey]} · ${formatNumber(value)}`}</title>
              </rect>
              <text x={x + barWidth / 2} y={height - 10} textAnchor="middle" fill="#71717a" fontSize="9">{String(item[xKey] ?? '').slice(0, 10)}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function MiniBars({ values = [], color = '#e8e8ea', height = 40 }) {
  const max = Math.max(...values, 1)
  return (
    <span className="sys-mini-bars" style={{ height }} aria-hidden="true">
      {values.map((value, index) => <i key={index} style={{ height: `${Math.max(8, (value / max) * 100)}%`, background: color }} />)}
    </span>
  )
}

function formatDateLabel(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}
