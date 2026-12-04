'use client'
import { useMemo, useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, Chart, useToast } from '@/components/UI'
import { SERIE, fmt } from '@/lib/data'

export default function Analytics(){
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [filtro, setFiltro] = useState('Todos')
  const lista = useMemo(()=> [], [filtro])
  const insc = [0]
  const retencao = [0]
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="page-head">
        <div><h1>Analytics</h1><p className="sub">Visualizações, retenção e crescimento por canal.</p></div>
        <select className="input" style={{ width:220 }} value={filtro} onChange={e=>setFiltro(e.target.value)}>
          <option>Todos</option>
        </select>
      </div>
      <div className="kpi-row">
        <div className="card stat"><span className="dim">Views (30d)</span><div className="num">0</div><span className="delta">—</span></div>
        <div className="card stat"><span className="dim">Inscritos novos</span><div className="num">0</div><span className="delta">—</span></div>
        <div className="card stat"><span className="dim">Retenção média</span><div className="num">0%</div><span className="delta">—</span></div>
        <div className="card stat"><span className="dim">Tempo assistido</span><div className="num">0 h</div><span className="delta">—</span></div>
      </div>
      <div className="grid" style={{ gridTemplateColumns:'repeat(auto-fit,minmax(320px,1fr))', marginTop:16 }}>
        <div className="card"><div className="card-title"><h3>Visualizações</h3><span className="badge lime">mil/dia</span></div><Chart data={SERIE} /></div>
        <div className="card"><div className="card-title"><h3>Crescimento de inscritos</h3><span className="badge">mil</span></div><Chart data={insc} /></div>
        <div className="card"><div className="card-title"><h3>Retenção</h3><span className="badge lime">%</span></div><Chart data={retencao} /></div>
      </div>
      <div className="grid" style={{ gridTemplateColumns:'repeat(auto-fit,minmax(320px,1fr))', marginTop:16 }}>
        <div className="card">
          <div className="card-title"><h3>Desempenho semanal</h3></div>
          <div className="hrow"><span>Seg – Dom</span><span className="badge lime">—</span></div>
          <div className="hrow"><span>Vídeos publicados</span><span className="badge">0</span></div>
          <div className="hrow"><span>Curtidas</span><span className="badge">0</span></div>
          <div className="hrow"><span>Novos comentários</span><span className="badge">0</span></div>
        </div>
        <div className="card">
          <div className="card-title"><h3>Comparativo entre canais</h3></div>
          <p className="dim">Nenhum canal registrado.</p>
        </div>
      </div>
      <div className="card" style={{ padding:0, overflow:'hidden', marginTop:16 }}>
        <div style={{ padding:'20px 20px 0' }} className="card-title"><h3>Tabela de vídeos</h3>{filtro!=='Todos' && <span className="badge">{filtro}</span>}</div>
        <div className="table-wrap"><table>
          <thead><tr><th>Vídeo</th><th>Canal</th><th>Views</th><th>Retenção</th><th>Tempo médio</th><th>Curtidas</th><th>Estado</th></tr></thead>
          <tbody>{lista.map(v=>(
            <tr key={v.id}>
              <td><b style={{ fontWeight:600 }}>{v.title}</b></td>
              <td className="muted">{v.canal}</td>
              <td>{fmt(v.views)}</td>
              <td>{v.retencao ? v.retencao+'%' : '—'}</td>
              <td>{v.tempo}</td>
              <td>{fmt(v.likes)}</td>
              <td><span className={`badge ${v.estado==='Publicado'?'lime':v.estado==='Agendado'?'amber':''}`}>{v.estado}</span></td>
            </tr>
          ))}</tbody>
        </table></div>
        {lista.length===0 && <div className="empty"><b>Nenhum vídeo para validação</b>Conecte os dados reais do seu canal.</div>}
      </div>
    </Shell>
  )
}
