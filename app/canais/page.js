'use client'
import { useEffect, useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { ChannelOverview } from '@/components/ChannelOverview'

const STATUS_TABS = ['Todos', 'Planejamento', 'Ativo', 'Pausado']
const STATUS_MAP = { planejamento: 'planejamento', ativo: 'Ativo', pausado: 'Pausado' }
const STATUS_BADGE = { planejamento: '', ativo: 'lime', pausado: 'amber' }

const emptyForm = { name:'', youtubeUrl:'', youtubeId:'', niche:'', description:'', language:'pt-BR', status:'planejamento' }

export default function Canais(){
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [canais, setCanais] = useState([])
  const [loading, setLoading] = useState(true)
  const [aba, setAba] = useState('Todos')
  const [newId, setNewId] = useState(null)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchQ, setSearchQ] = useState('')
  const [detalheId, setDetalheId] = useState(null)

  const statusFilter = aba === 'Todos' ? '' : aba === 'Ativo' ? 'ativo' : aba === 'Pausado' ? 'pausado' : 'planejamento'

  // Load
  useEffect(() => {
    let alive = true
    setLoading(true)
    fetch('/api/channels?status=' + (statusFilter || ''))
      .then(r => r.json())
      .then(data => { if (alive) { setCanais(Array.isArray(data) ? data : []); setLoading(false) } })
      .catch(() => { if (alive) { setCanais([]); setLoading(false) } })
    return () => { alive = false }
  }, [statusFilter])

  // Search debounce
  useEffect(() => {
    if (!searchQ.trim()) return
    const t = setTimeout(() => {
      fetch(`/api/channels?search=${encodeURIComponent(searchQ)}&status=${statusFilter || ''}`)
        .then(r => r.json())
        .then(data => { if (Array.isArray(data)) setCanais(data) })
    }, 250)
    return () => clearTimeout(t)
  }, [searchQ, statusFilter])

  const all = searchQ.trim() ? canais : canais

  const setAbaLocal = next => setAba(next)

  const closeDetail = () => setDetalheId(null)


  const submit = e => {
    e.preventDefault()
    if (!form.name.trim()) return notify('Nome obrigatório', 'Informe o nome do canal.', 'warn')
    const payload = {
      name: form.name.trim(),
      youtubeUrl: form.youtubeUrl?.trim() || '',
      youtubeId: form.youtubeId?.trim() || '',
      niche: form.niche?.trim() || '',
      description: form.description?.trim() || '',
      language: form.language?.trim() || 'pt-BR',
      status: form.status || 'planejamento',
    }
    const url = newId ? `/api/channels/${newId}` : '/api/channels'
    fetch(url, {
      method: newId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).then(async r => {
      try {
        const data = await r.json()
        if (!r.ok) { const errs = await r.text(); return notify('Erro', errs, 'warn') }
        if (newId) {
          setCanais(cs => cs.map(c => (c.id === newId ? data : c)))
          notify('Canal atualizado', data.name)
        } else {
          setCanais(cs => [...cs, data])
          notify('Canal criado', data.name)
        }
        setForm(emptyForm); setModal(false)
      } catch (e) { notify('Erro', e.message, 'warn') }
    })
  }

  const editar = c => {
    setForm({ ...c })
    setNewId(c.id)
    setModal(true)
  }

  const excluir = id => {
    if (!confirm('Excluir este canal permanentemente?')) return
    fetch(`/api/channels/${id}`, { method: 'DELETE' }).then(async r => {
      try {
        const d = await r.json()
        if (!r.ok) return notify('Erro', d.error || 'Não foi possível excluir', 'warn')
        setCanais(cs => cs.filter(c => c.id !== id))
        if (detalheId === id) { setDetalheId(null); setModal(false) }
        notify('Canal excluído', '')
      } catch (e) { notify('Erro', e.message, 'warn') }
    })
  }

  const openDetail = id => setDetalheId(id)

  const badgeClass = c => STATUS_BADGE[c.status] || ''
  const initials = c => (c.name.trim().slice(0,2) || '--').toUpperCase()

  const contagem = canais.reduce((acc, c) => { acc[c.status] = (acc[c.status]||0)+1; return acc }, {})

  if (loading) return <Shell notify={()=>{}}><ToastHost toasts={[]} /><div className="content"><div style={{ padding:'80px 0', textAlign:'center', color:'var(--txt3)' }}><span className="spin" />Carregando canais…</div></div></Shell>

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      {detalheId ? <ChannelOverview key={`${detalheId}-${modal ? 'editing' : 'view'}`} channelId={detalheId} onClose={closeDetail} onEdit={() => { const c = canais.find(x => x.id === detalheId); if (c) editar(c) }} notify={notify} /> : <>
      <div className="page-head">
        <div><h1>Canal Management</h1><p className="sub">Gerencie seus canais de forma segura.</p></div>
        <button className="btn btn-primary" onClick={()=>{ setForm(emptyForm); setNewId(null); setModal(true) }}><I.plus /> Adicionar canal</button>
      </div>

      <div className="sel-row" style={{ marginBottom:14 }}>
        {STATUS_TABS.map(tab=>(
          <button key={tab} className={`pill ${aba===tab?'on':''}`} onClick={()=>setAbaLocal(tab)}>{tab}</button>
        ))}
      </div>

      <input className="input" value={searchQ} onChange={e=>setSearchQ(e.target.value)} placeholder="Buscar por nome…" style={{ marginBottom:14, maxWidth:'60%' }} />

      <div className="grid" style={{ gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))' }}>
        {all.length===0 && <div className="card empty" style={{ gridColumn:'1/-1' }}><b>Nenhum canal registrado</b>Clique em Adicionar canal para criar.</div>}
        {all.map(c=>{
          return (
            <article className="card key" key={c.id}>
              <div style={{ display:'flex', gap:12, alignItems:'center', marginBottom:14 }}>
                <div className="avatar" style={{ width:42, height:42 }}>{initials(c)}</div>
                <div style={{ minWidth:0, flex:1 }}>
                  <b style={{ display:'block', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{c.name}</b>
                  <span className="dim">{c.niche || 'Sem nicho'}</span>
                </div>
                <span className={`badge ${badgeClass(c)}`}>{STATUS_MAP[c.status] || c.status}</span>
              </div>
              <div style={{ display:'flex', gap:6, flexWrap:'wrap', fontSize:12, color:'var(--txt2)' }}>
                {c.youtubeUrl && <span style={{ display:'flex', alignItems:'center', gap:4 }}><I.arrow style={{ width:13, height:13 }} /> YouTube</span>}
                <span style={{ display:'flex', alignItems:'center', gap:4 }}><I.search style={{ width:13, height:13 }} /> {c.language || 'pt-BR'}</span>
              </div>
              <div style={{ display:'flex', gap:6 }}>
                <button className="btn" style={{ flex:1, justifyContent:'center' }} onClick={()=>openDetail(c.id)}>Visão geral</button>
                <button className="btn" style={{ justifyContent:'center' }} onClick={()=>editar(c)}><I.edit /> Editar</button>
                <button className="icon-btn" aria-label="Excluir canal" onClick={()=>excluir(c.id)}><I.trash /></button>
              </div>
            </article>
          )
        })}
      </div>

      </>}
      <div className="modal-bg" style={{ display: modal ? 'flex' : 'none', alignItems:'center' }} onClick={()=>setModal(false)}>
        <div className="modal" onClick={e=>e.stopPropagation()}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:18 }}>
            <h3>{newId ? 'Editar canal' : 'Adicionar novo canal'}</h3>
            <button className="icon-btn" aria-label="Fechar" onClick={()=>setModal(false)}><I.x /></button>
          </div>
          <form onSubmit={submit}>
            <div className="field"><label>Nome do canal</label><input className="input" value={form.name} onChange={e=>setForm(f=>({ ...f, name:e.target.value }))} placeholder="Ex.: Meu Canal Dark..." required /></div>
            <div className="field"><label>Categoria / Nicho</label><input className="input" value={form.niche} onChange={e=>setForm(f=>({ ...f, niche:e.target.value }))} placeholder="Ex.: True Crime, Histórias de Terror" /></div>
            <div className="field"><label>URL do canal no YouTube</label><input className="input" value={form.youtubeUrl} onChange={e=>setForm(f=>({ ...f, youtubeUrl:e.target.value }))} placeholder="https://youtube.com/@canal" /></div>
            <div className="field"><label>Identificador do canal (ID do YouTube)</label><input className="input" value={form.youtubeId} onChange={e=>setForm(f=>({ ...f, youtubeId:e.target.value }))} placeholder="Ex.: uc5XXX" /></div>
            <div className="field"><label>Descrição</label><textarea className="input" rows={3} value={form.description} onChange={e=>setForm(f=>({ ...f, description:e.target.value }))} placeholder="Breve descrição do canal" /></div>
            <div className="field"><label>Idioma</label>
              <select className="input" value={form.language} onChange={e=>setForm(f=>({ ...f, language:e.target.value }))}>
                {['pt-BR','en-US','es','fr','de','it'].map(l=> <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="field"><label>Estado</label>
              <select className="input" value={form.status} onChange={e=>setForm(f=>({ ...f, status:e.target.value }))}>
                {['planejamento','ativo','pausado'].map(s=>( <option key={s} value={s}>{s}</option>))}
              </select>
            </div>
            <div style={{ display:'flex', gap:10, justifyContent:'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={()=>setModal(false)}>Cancelar</button>
              <button className="btn btn-primary" type="submit">{newId ? 'Save Changes' : 'Add Channel'}</button>
            </div>
          </form>
        </div>
      </div>
    </Shell>
  )
}
