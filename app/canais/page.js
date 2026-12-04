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
  const [error, setError] = useState('')
  const [aba, setAba] = useState('Todos')
  const [newId, setNewId] = useState(null)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchQ, setSearchQ] = useState('')
  const [detalheId, setDetalheId] = useState(null)
  const [oauthConfigured, setOauthConfigured] = useState(true)

  const statusFilter = aba === 'Todos' ? '' : aba === 'Ativo' ? 'ativo' : aba === 'Pausado' ? 'pausado' : 'planejamento'

  // Load
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    fetch('/api/channels?status=' + (statusFilter || ''), { signal: controller.signal })
      .then(r => r.json())
      .then(data => { setCanais(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(err => { if (err.name !== 'AbortError') { setCanais([]); setLoading(false); setError('Falha ao carregar canais. Verifique sua conexão e tente novamente.') } })
    return () => controller.abort()
  }, [statusFilter])

  // Search debounce
  useEffect(() => {
    if (!searchQ.trim()) return
    const controller = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/channels?search=${encodeURIComponent(searchQ)}&status=${statusFilter || ''}`, { signal: controller.signal })
        .then(r => r.json())
        .then(data => { if (Array.isArray(data)) setCanais(data) })
        .catch(err => { if (err.name !== 'AbortError') console.debug('Search cancelled') })
    }, 250)
    return () => { clearTimeout(t); controller.abort() }
  }, [searchQ, statusFilter])

  // Abre um canal específico quando a navegação traz ?canal=<id>.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const canal = new URLSearchParams(window.location.search).get('canal')
    if (canal) setDetalheId(canal)
  }, [])

  // Verifica se o OAuth do Google está configurado no servidor.
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/oauth/google/status', { signal: controller.signal })
      .then(r => r.json())
      .then(data => setOauthConfigured(Boolean(data.configured)))
      .catch(() => {})
    return () => controller.abort()
  }, [])

  // Retorno do fluxo OAuth do Google.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const google = params.get('google')
    if (!google) return
    if (google === 'connected') {
      const channelId = params.get('channel')
      notify('Canal conectado', 'O canal foi vinculado ao Google com sucesso.')
      fetch('/api/channels')
        .then(r => r.json())
        .then(data => { if (Array.isArray(data)) setCanais(data) })
        .catch(() => {})
      if (channelId) setDetalheId(channelId)
    } else {
      const reasons = {
        config: 'OAuth do Google não configurado no servidor. Defina as credenciais no .env.local.',
        denied: 'Autorização cancelada no Google.',
        state: 'A sessão de autorização expirou. Tente novamente.',
        code: 'O Google não retornou um código de autorização válido.',
        exchange: 'Não foi possível concluir a autorização com o Google.',
        no_channel: 'Nenhum canal do YouTube foi encontrado nesta conta Google.',
        authorization: 'A autorização não foi concluída no Google.',
      }
      notify('Não foi possível conectar', reasons[params.get('reason')] || 'Tente novamente.', 'warn')
    }
    window.history.replaceState({}, '', '/canais')
  }, [])

  const conectarGoogle = channelId => {
    if (!oauthConfigured) {
      notify('Google não configurado', 'Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (ou YOUTUBE_OAUTH_CLIENT_ID/SECRET) no servidor.', 'warn')
      return
    }
    const params = new URLSearchParams({ returnTo: '/canais' })
    if (channelId) params.set('channel', channelId)
    window.location.href = `/api/oauth/google/start?${params.toString()}`
  }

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
        if (!r.ok) { const errs = await r.text(); return notify('Não foi possível salvar o canal', errs || 'Verifique os dados e tente novamente.', 'warn') }
        if (newId) {
          setCanais(cs => cs.map(c => (c.id === newId ? data : c)))
          notify('Canal atualizado', data.name)
        } else {
          setCanais(cs => [...cs, data])
          notify('Canal criado', data.name)
        }
        setForm(emptyForm); setModal(false)
      } catch (e) { notify('Não foi possível salvar o canal', e.message || 'Erro de rede', 'warn') }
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
        if (!r.ok) return notify('Não foi possível excluir o canal', d.error || 'Verifique se há dados dependentes.', 'warn')
        setCanais(cs => cs.filter(c => c.id !== id))
        if (detalheId === id) { setDetalheId(null); setModal(false) }
        notify('Canal excluído', '')
      } catch (e) { notify('Não foi possível excluir o canal', e.message || 'Erro de rede', 'warn') }
    })
  }

  const openDetail = id => setDetalheId(id)

  const badgeClass = c => STATUS_BADGE[c.status] || ''
  const initials = c => (c.name.trim().slice(0,2) || '--').toUpperCase()

  const contagem = canais.reduce((acc, c) => { acc[c.status] = (acc[c.status]||0)+1; return acc }, {})

  if (loading) return <Shell notify={()=>{}}><ToastHost toasts={[]} /><div className="content"><div style={{ padding:'80px 0', textAlign:'center', color:'var(--txt3)' }}><span className="spin" />Carregando canais…</div></div></Shell>
  if (error) return <Shell notify={notify}><ToastHost toasts={toasts} /><div className="content"><div style={{ padding:'80px 0', textAlign:'center' }}><div style={{ color:'var(--red)', marginBottom:12 }}><I.alert /> {error}</div><button className="btn btn-primary" onClick={()=>window.location.reload()}>Tentar novamente</button></div></div></Shell>

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      {detalheId ? <ChannelOverview key={`${detalheId}-${modal ? 'editing' : 'view'}`} channelId={detalheId} onClose={closeDetail} onEdit={() => { const c = canais.find(x => x.id === detalheId); if (c) editar(c) }} notify={notify} /> : <>
      <div className="page-head">
        <div><h1>Canais</h1><p className="sub">Gerencie seus canais de forma segura.</p></div>
        <div style={{ display:'flex', gap:10, flexWrap:'wrap', justifyContent:'flex-end' }}>
          <button className="btn" onClick={()=>conectarGoogle()} title="Autorizar um canal do YouTube com a conta Google">
            <I.google /> Conectar com Google
          </button>
          <button className="btn btn-primary" onClick={()=>{ setForm(emptyForm); setNewId(null); setModal(true) }}><I.plus /> Adicionar canal</button>
        </div>
      </div>

      {!oauthConfigured && (
        <div className="data-note" style={{ marginBottom:14 }}>
          OAuth do Google não configurado. Defina <code>GOOGLE_CLIENT_ID</code> e <code>GOOGLE_CLIENT_SECRET</code> no <code>.env.local</code> do servidor.
        </div>
      )}

      <div className="sel-row" style={{ marginBottom:14 }}>
        {STATUS_TABS.map(tab=>(
          <button key={tab} className={`pill ${aba===tab?'on':''}`} onClick={()=>setAbaLocal(tab)}>{tab}</button>
        ))}
      </div>

      <input className="input" value={searchQ} onChange={e=>setSearchQ(e.target.value)} placeholder="Buscar por nome…" style={{ marginBottom:14, maxWidth:'60%' }} />

      <div className="grid" style={{ gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))' }}>
        {all.length===0 && <div className="card empty" style={{ gridColumn:'1/-1' }}>
          <b>Nenhum canal registrado</b>
          <span>Conecte um canal do YouTube com o Google ou adicione manualmente.</span>
          <div style={{ display:'flex', gap:8, justifyContent:'center', flexWrap:'wrap', marginTop:16 }}>
            <button className="btn btn-primary" onClick={()=>conectarGoogle()}><I.google /> Conectar com Google</button>
            <button className="btn" onClick={()=>{ setForm(emptyForm); setNewId(null); setModal(true) }}><I.plus /> Adicionar manualmente</button>
          </div>
        </div>}
        {all.map(c=>{
          return (
            <article className="card key" key={c.id}>
              <div style={{ display:'flex', gap:12, alignItems:'center', marginBottom:14 }}>
                <div className="avatar" style={{ width:42, height:42, overflow:'hidden', padding:0 }}>
                  {c.avatarUrl
                    ? <img src={c.avatarUrl} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }} />
                    : initials(c)}
                </div>
                <div style={{ minWidth:0, flex:1 }}>
                  <b style={{ display:'block', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{c.name}</b>
                  <span className="dim">{c.niche || 'Sem nicho'}</span>
                </div>
                <span className={`badge ${badgeClass(c)}`}>{STATUS_MAP[c.status] || c.status}</span>
              </div>
              <div style={{ display:'flex', gap:6, flexWrap:'wrap', fontSize:12, color:'var(--txt2)', marginBottom:12 }}>
                {c.youtubeUrl && <span style={{ display:'flex', alignItems:'center', gap:4 }}><I.arrow style={{ width:13, height:13 }} /> YouTube</span>}
                <span style={{ display:'flex', alignItems:'center', gap:4 }}><I.search style={{ width:13, height:13 }} /> {c.language || 'pt-BR'}</span>
                {c.platform === 'youtube' && (
                  c.connectionStatus === 'connected'
                    ? <span className="badge green" style={{ display:'flex', alignItems:'center', gap:4 }}><I.checkCircle style={{ width:12, height:12 }} /> Google conectado</span>
                    : <button type="button" className="badge" style={{ cursor:'pointer', display:'flex', alignItems:'center', gap:4 }} onClick={()=>conectarGoogle(c.id)} title="Conectar este canal com o Google">
                        <I.google style={{ width:12, height:12 }} /> Conectar Google
                      </button>
                )}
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
            {!newId && (
              <div style={{ marginBottom:16, padding:12, border:'1px solid #242424', borderRadius:12, background:'#0d0d0f' }}>
                <button type="button" className="btn" style={{ width:'100%', justifyContent:'center' }} onClick={()=>conectarGoogle()}>
                  <I.google /> Preencher automaticamente com o Google
                </button>
                <p className="dim" style={{ fontSize:11.5, textAlign:'center', marginTop:8 }}>
                  Importa nome, foto, ID do YouTube e já deixa o canal conectado.
                </p>
              </div>
            )}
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
