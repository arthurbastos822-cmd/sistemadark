'use client'
import { useEffect, useRef, useState } from 'react'

function Chev(){return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>}
function Cal(){return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>}
function Person(){return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>}
function Tag(){return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20.59 13.41 12 22 2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z"/><circle cx="7" cy="7" r="1"/></svg>}
function Check({on}){return <svg width="14" height="14" viewBox="0 0 24 24" fill={on?'#FFFFFF':'none'} stroke={on?'#FFFFFF':'currentColor'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13 10 18l5-5" strokeDasharray={on?'0':'4 4'}/></svg>}

export function PillSelect({headerLabel,items,selectedLabel,onChange,ariaLabel}){
  const [open,setOpen]=useState(false); const ref=useRef(null)
  const idx=items.findIndex(x=>x.v===selectedLabel)
  const cur=idx>=0?items[idx]:items[0]
  useEffect(()=>{ if(!open) return; const fn=e=>{ if(ref.current && !ref.current.contains(e.target)) setOpen(false) }; const key=e=>{ if(e.key==='Escape') setOpen(false) }; document.addEventListener('mousedown',fn); document.addEventListener('keydown',key); return ()=>{document.removeEventListener('mousedown',fn);document.removeEventListener('keydown',key)} },[open])
  return <div className="pill-select" ref={ref}>
    <button type="button" className="pill-btn" aria-label={ariaLabel} aria-expanded={open} onClick={e=>{e.stopPropagation();setOpen(v=>!v)}}>
      {cur?.color && <span className="pill-dot" style={{background:cur.color}}/>}
      <span style={{flex:1,textAlign:'left'}}>{cur?cur.l:headerLabel}</span><Chev/>
    </button>
    {open && <div className="pill-menu" role="listbox" aria-label={ariaLabel} onMouseDown={e=>e.stopPropagation()}>{items.map(x=>(
      <button key={x.v} type="button" role="option" aria-selected={x.v===selectedLabel} className={'pill-opt'+(x.v===selectedLabel?' on':'')} onMouseDown={e=>e.stopPropagation()} onClick={()=>{onChange(x.v);setOpen(false)}}>
        <span className="pill-dot" style={{background:x.color}}/><span>{x.l}</span>{x.v===selectedLabel && <span className="check">✓</span>}
      </button>))}</div>}
  </div>
}

const STATUS=[{v:'ideas',l:'Ideias',c:'#A1A1AA'},{v:'roteiro',l:'Roteiro',c:'#93C5FD'},{v:'narracao',l:'Narração',c:'#C4B5FD'},{v:'edicao',l:'Edição',c:'#FCD34D'},{v:'revisao',l:'Revisão',c:'#FDBA74'},{v:'publicado',l:'Publicado',c:'#86EFAC'}]
const PRIORITY=[{v:'baixa',l:'Baixa',c:'#71717A'},{v:'media',l:'Média',c:'#FBBF24'},{v:'alta',l:'Alta',c:'#F87171'}]
const PRIOR_LABELS=['Baixa','Média','Alta']

export function IdeaForm({form,channels,editingId,onChange,onClose,onSubmit}){
  const set=(k,v)=>onChange(k,v)
  const chan=channels.find(c=>c.id===form.channelId)||form.channel||null
  const [labels,setLabels]=useState([]); const [newLabel,setNewLabel]=useState(''); const [showLabel,setShowLabel]=useState(false)
  useEffect(()=>{ setLabels(Array.isArray(form.labels)?form.labels:[]) },[editingId,form.id])
  const addLabel=()=>{ const v=newLabel.trim(); if(v && !labels.includes(v)) setLabels(x=>[...x,v]); setNewLabel(''); setShowLabel(false) }
  return <form onSubmit={onSubmit} noValidate>
    <div style={{display:'grid',gap:14}}>
      <div><div className="form-section-label"><span className="pill-dot" style={{background:'#A1A1AA'}}/>Status</div>
        <PillSelect headerLabel="Qualquer status" items={STATUS} selectedLabel={form.status} onChange={v=>set('status',v)} ariaLabel="Selecionar status"/></div>
      <div><div className="form-section-label"><span className="pill-dot" style={{background:PRIORITY.find(x=>x.v===form.priority)?.c||'#FBBF24'}}/>Prioridade</div>
        <PillSelect headerLabel="Qualquer prioridade" items={PRIORITY} selectedLabel={form.priority} onChange={v=>set('priority',v)} ariaLabel="Selecionar prioridade"/></div>
      <div>
        <div className="form-section-label"><Cal/>Datas</div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
          <div style={{position:'relative'}}><input disabled className="pill-input" aria-label="Data de início" placeholder="Data de início" title="Não suportado pelo banco de dados"/><span style={{position:'absolute',right:14,top:'50%',transform:'translateY(-50%)',color:'#A1A1AA'}}><Cal/></span></div>
          <div style={{position:'relative'}}><input className="pill-input" type="date" aria-label="Prazo" value={form.dueDate?String(form.dueDate).slice(0,10):''} onChange={e=>set('dueDate',e.target.value||null)}/><span style={{position:'absolute',right:14,top:'50%',transform:'translateY(-50%)',color:'#A1A1AA',pointerEvents:'none'}}><Cal/></span></div>
        </div>
      </div>
      <div>
        <div className="form-section-label"><Tag/>Etiquetas</div>
        <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>
          {labels.map(l=><span key={l} className="label-tag">{l}<button type="button" aria-label={'Remover '+l} onClick={()=>setLabels(x=>x.filter(v=>v!==l))}>×</button></span>)}
          <button type="button" className="add-circle" aria-label="Adicionar etiqueta" onClick={()=>setShowLabel(v=>!v)}>+</button>
        </div>
        {showLabel && <div style={{display:'flex',gap:8,marginTop:8}}><input autoFocus className="pill-input" aria-label="Nova etiqueta" value={newLabel} onChange={e=>setNewLabel(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addLabel()}}} placeholder="Nova etiqueta"/><button type="button" className="btn" onClick={addLabel}>Adicionar</button></div>}
        <p className="small dim" style={{marginTop:8}}>Etiquetas: componente visual. Ainda não são salvas no banco de dados.</p>
      </div>
      <div>
        <div className="form-section-label"><Person/>Canal</div>
        <div style={{display:'flex',gap:8,alignItems:'center'}}>
          <div className="channel-pill" style={{flex:1,minWidth:0}}>
            <span className="channel-avatar" aria-hidden="true">{chan?.name||'C'.charAt(0).toUpperCase()}</span>
          <span style={{flex:1,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{chan?.name||'Sem canal'}</span>
          {chan && <button type="button" aria-label="Desvincular canal" onClick={()=>{set('channelId',null);set('channel',null)}} style={{background:'transparent',border:0,color:'#A1A1AA'}}>×</button>}
          </div>
          <label className="add-circle" aria-label="Selecionar canal" style={{cursor:'pointer'}}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 13 10 18l5-5"/><circle cx="10" cy="13" r="1"/></svg></label>
        </div>
        <PillSelect headerLabel="Sem canal" items={[{v:'',l:'Sem canal'},...channels.map(c=>({v:c.id,l:c.name}))]} selectedLabel={form.channelId||''} onChange={v=>{ set('channelId',v||null); set('channel',channels.find(c=>c.id===v)||null) }} ariaLabel="Selecionar canal"/>
      </div>
      <div><label className="form-section-label" htmlFor="idea-title">Título</label><input id="idea-title" className="pill-input" value={form.title} onChange={e=>set('title',e.target.value)} placeholder="Conceito, gancho ou roteiro completo…" required/></div>
      <div><label className="form-section-label" htmlFor="idea-desc">Sinopse</label><textarea id="idea-desc" className="pill-input" style={{height:'auto',minHeight:76,padding:'12px 14px',borderRadius:16}} rows="3" value={form.description} onChange={e=>set('description',e.target.value)} placeholder="Resumo breve da ideia…"/></div>
      <div><label className="form-section-label" htmlFor="idea-script">Roteiro / Notas adicionais</label><textarea id="idea-script" className="pill-input" style={{height:'auto',minHeight:76,padding:'12px 14px',borderRadius:16}} rows="3" value={form.script} onChange={e=>set('script',e.target.value)} placeholder="Roteiro, diálogo ou notas…"/></div>
      <div style={{display:'flex',gap:10,justifyContent:'flex-end'}}>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" type="submit">{editingId?'Salvar':'Criar ideia'}</button>
      </div>
    </div>
  </form>
}
