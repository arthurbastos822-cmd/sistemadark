'use client'
import { useState, useEffect } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { IdeaForm, PillSelect } from '@/components/IdeaForm'

const COLS = ['ideas', 'roteiro', 'narration', 'editing', 'review', 'published']
const COL_LABELS = ['Ideias', 'Roteiro', 'Narração', 'Edição', 'Revisão', 'Publicado']
const PRIOR_LIST = ['low', 'medium', 'high']
const PRIOR_LABELS = ['Low', 'Medium', 'High']
const PRIORITY = [{v:'baixa',l:'Low',c:'#71717A'},{v:'media',l:'Medium',c:'#FBBF24'},{v:'alta',l:'High',c:'#F87171'}]
const EMPTY_EMPTY = { title: '', description: '', status: 'ideas', priority: 'media', dueDate: null }

const DEFAULT_FORM = () => ({
  title: '', description: '', status: 'ideas', priority: 'media', channelId: null,
  channel: null, script: '', notes: '', referenceUrl: '', dueDate: null, id: null,
})

function fmtDate(iso) { if (!iso) return ''; return new Date(iso).toLocaleDateString('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric' }) }

export default function Ideias() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [ideias, setIdeias] = useState([])
  const [channels, setChannels] = useState([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(DEFAULT_FORM())
  const [dragCol, setDragCol] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [channelFilter, setChannelFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')

  const fetchAll = async (overrides = {}, signal) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        status: overrides.status ?? statusFilter,
        priority: overrides.priority ?? priorityFilter,
        channelId: overrides.channelId ?? channelFilter,
        limit: '100',
      })
      const res = await fetch('/api/ideas?' + params.toString(), { signal })
      if (!res.ok) throw new Error('Unable to load ideas')
      const list = await res.json()
      setIdeias(list?.items || [])
      try { const cr = await fetch('/api/channels?status=ativo', { signal }); setChannels((await cr.json()) || []) } catch {}
    } catch (err) {
      if (err.name !== 'AbortError') throw err
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    fetchAll({}, controller.signal)
    return () => controller.abort()
  }, [])

  const closeForm = () => { setFormOpen(false); setEditingId(null); setForm(DEFAULT_FORM()); confirmDeleteId(null) }
  const openCreate = () => { setFormOpen(true); setEditingId(null); setForm(DEFAULT_FORM()); confirmDeleteId(null) }
  const openEdit = (idea) => { setFormOpen(true); setEditingId(idea.id); setForm({ title: idea.title || '', description: idea.description || '', status: idea.status, priority: idea.priority, channelId: idea.channelId || null, channel: idea.channel || null, script: idea.script || '', notes: idea.notes || '', referenceUrl: idea.referenceUrl || '', dueDate: idea.dueDate ? idea.dueDate.toISOString() : null, id: idea.id }) }

  const set = (k,v)=>setForm(f=>({ ...f, [k]:v }))

  const saveForm = async (e) => {
    e?.preventDefault()
    if (!form.title || !form.title.trim()) return notify('Title is required','Enter a title for the idea.','warn')
    if (editingId) {
      await fetch(`/api/ideas/${editingId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(form) })
      notify('Idea saved','Status or field updated.')
    } else {
      await fetch('/api/ideas', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(form) })
      notify('Idea created','Idea saved to the database.')
    }
    closeForm(); fetchAll()
  }

  const moveCard = (id, colKey) => {
    setIdeias(xs=>xs.map(x=> x.id===id ? { ...x, status: colKey } : x))
  }

  const deleteConfirm = async () => {
    if (!confirmDeleteId) return
    try {
      await fetch(`/api/ideas/${confirmDeleteId}`, { method:'DELETE' })
      notify('Idea deleted','Deleted from the database.')
      setConfirmDeleteId(null)
      fetchAll()
    } catch (e) { notify('Error', e.message, 'warn') }
  }

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="page-head">
        <div><h1>Ideias</h1><p className="sub">Gerencie ideias, roteiros e prazos dos seus canais.</p></div>
        <button className="btn btn-primary" onClick={openCreate}><I.plus /> Nova ideia</button>
      </div>

      <div style={{display:'flex',gap:8,marginBottom:16,alignItems:'flex-start',flexWrap:'wrap'}}>
        <div style={{minWidth:'0',flex:'1 1 220px'}}><div className="form-section-label" style={{marginBottom:6}}>Canal</div><PillSelect headerLabel="Qualquer canal" items={[{v:'',l:'Todos os canais'},...channels.map(c=>({v:c.id,l:(c.name||'').slice(0,38)}))]} selectedLabel={channelFilter} onChange={v=>{ setChannelFilter(v); fetchAll({ channelId:v }) }} ariaLabel="Filtrar por canal"/></div>
        <div style={{minWidth:'0',flex:'1 1 180px'}}><div className="form-section-label" style={{marginBottom:6}}>Status</div><PillSelect headerLabel="Qualquer status" items={[{v:'',l:'Qualquer status'},...COLS.map((c,i)=>({v:c,l:COL_LABELS[i]}))]} selectedLabel={statusFilter} onChange={v=>{ setStatusFilter(v); fetchAll({ status:v }) }} ariaLabel="Filtrar por status"/></div>
      <div style={{minWidth:'0',flex:'1 1 180px'}}><div className="form-section-label" style={{marginBottom:6}}>Prioridade</div><PillSelect headerLabel="Qualquer prioridade" items={[{v:'',l:'Qualquer prioridade'},...PRIORITY.map(p=>({v:p.v,l:p.l}))]} selectedLabel={priorityFilter} onChange={v=>{ setPriorityFilter(v); fetchAll({ priority:v }) }} ariaLabel="Filtrar por prioridade"/></div>
      </div>

      {loading && <div className="card" style={{ textAlign:'center', color:'var(--txt2)', marginBottom:16 }}><span className="spin" /> Carregando ideias…</div>}

      <div className="kanban">
        {COLS.map((col, idx)=> (
          <section
            className="col"
            key={col}
            onDragOver={e=>{ e.preventDefault(); setDragCol(idx) }}
            onDragLeave={()=>setDragCol(null)}
            onDrop={e=>{ e.preventDefault(); const id=+e.dataTransfer.getData('text/plain'); if(id){ moveCard(id, col) } setDragCol(null) }}
            style={{ borderColor: dragCol===idx ? '#FFFFFF' : '' }}
          >
            <div className="col-head"><b>{COL_LABELS[idx]}</b><span className="badge">{ideias.filter(i=>i.status===col).length}</span></div>
            {ideias.filter(i=>i.status===col).length===0 && <div className="empty" style={{ padding:'22px 10px', minHeight:0 }}><span className="dim" style={{ fontSize:11.5 }}>Nenhuma ideia nesta etapa</span></div>}
            {ideias.filter(i=>i.status===col).map(i=>(
              <article className="idea" key={i.id} draggable onDragStart={e=>e.dataTransfer.setData('text/plain', i.id)}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:10 }}>
                  <a href={i.channel?.youtubeUrl||'#'} target="_blank" rel="noopener noreferrer" style={{ fontSize:13, fontWeight:700, textDecoration:'none' }}>{i.channel?.name || 'Sem canal'}</a>
                  <button className="icon-btn" aria-label="Editar" title="Editar" onClick={(e)=>{ e.preventDefault(); openEdit(i) }}><svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="15" height="15"><path d="M19 12H5a2 2 0 0 0-2 2v7a3 3 0 1 0 3 3h9.5l3-3L19 12z" /></svg></button>
                  <button className="icon-btn" aria-label="Excluir" title="Excluir" onClick={(e)=>{ e.preventDefault(); setConfirmDeleteId(i.id) }}><svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="15" height="15"><path d="M19 7m-2 0c-2.385 0-4 1.654-4 4s1.615 4 4 4 4-1.654 4-4-1.615-4-4-4zm-4 6H5c-1.103 0-2-.897-2-2s.897-2 2-2h14c1.103 0 2 .897 2 2s-.897 2-2 2z" /></svg></button>
                </div>
                <b style={{ display:'block', fontSize:13, marginTop:8, lineHeight:1.2 }}>{i.title}</b>
                {i.script && <div className="mini green" style={{ marginTop:8 }}>Roteiro disponível</div>}
                <div className="meta" style={{ marginTop:6 }}>
                  {i.priority==='baixa' && <span className="mini red">Baixa</span>}
                  {i.priority==='media' && <span className="mini lime">Média</span>}
                  {i.priority==='alta' && <span className="mini amber">Alta</span>}
                  {i.dueDate && <span className="mini">{fmtDate(i.dueDate.toISOString())}</span>}
                </div>
                <div style={{ display:'flex', gap:6, marginTop:8 }}>
                  <button className="btn" type="button" disabled={col===COLS[0]} onClick={()=>moveCard(i.id, COLS[COLS.indexOf(col)-1])}>← Voltar</button>
                  <button className="btn" type="button" disabled={col===COLS[COLS.length-1]} onClick={()=>moveCard(i.id, COLS[COLS.indexOf(col)+1])}>Avançar</button>
                </div>
              </article>
            ))}
          </section>
        ))}
      </div>

      {confirmDeleteId && (
        <div className="modal-bg" style={{ display:'flex', alignItems:'center' }} onClick={()=>setConfirmDeleteId(null)}>
          <div className="modal" onClick={e=>e.stopPropagation()} style={{ maxWidth:420 }}>
            <h3 style={{ fontSize:16, fontWeight:700 }}>Delete idea?</h3>
            <p className="small dim" style={{ margin:14 }}>This action cannot be undone. The idea will be permanently removed.</p>
            <div style={{ display:'flex', gap:10, justifyContent:'flex-end', marginTop:16 }}>
              <button className="btn btn-ghost" onClick={()=>setConfirmDeleteId(null)}>Cancel</button>
              <button className="btn" style={{ background:'#2a2a2a' }} onClick={deleteConfirm}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {formOpen && (
        <div className="modal-bg" style={{ display:'flex', alignItems:'center' }} onClick={closeForm}>
          <div className="modal" onClick={e=>e.stopPropagation()} style={{ maxWidth:580 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:18 }}>
              <h3>{editingId ? 'Edit idea' : 'New idea'}</h3>
              <button className="icon-btn" aria-label="Close" onClick={closeForm}><I.x /></button>
            </div>
            <IdeaForm form={form} channels={channels} editingId={editingId} onChange={set} onClose={closeForm} onSubmit={saveForm} />
          </div>
        </div>
      )}
    </Shell>
  )
}
