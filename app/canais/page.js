'use client'
import { useEffect, useRef, useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { ChannelOverview } from '@/components/ChannelOverview'

const STATUS_TABS = ['All', 'Planning', 'Active', 'Paused']
const STATUS_MAP = { planejamento: '', ativo: 'lime', pausado: 'amber' }
const STATUS_BADGE = { planejamento: '', ativo: 'lime', pausado: 'amber' }

const emptyForm = { name:'', youtubeUrl:'', youtubeId:'', niche:'', description:'', language:'pt-BR', status:'planejamento' }

export default function Canais(){
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [canais, setCanais] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [aba, setAba] = useState('All')
  const [newId, setNewId] = useState(null)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [searchQ, setSearchQ] = useState('')
  const [detalheId, setDetalheId] = useState(null)
  const [oauthConfigured, setOauthConfigured] = useState(true)
  const oauthProcessedRef = useRef(false)

  const statusFilter = aba === 'All' ? '' : aba === 'Active' ? 'active' : aba === 'Paused' ? 'paused' : 'planning'

  // Load
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    fetch('/api/channels?status=' + (statusFilter || ''), { signal: controller.signal })
      .then(r => r.json())
      .then(data => { setCanais(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(err => { if (err.name !== 'AbortError') { setCanais([]); setLoading(false); setError('Unable to load channels. Check your connection and try again.') } })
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
    if (oauthProcessedRef.current) return
    const params = new URLSearchParams(window.location.search)
    const google = params.get('google')
    if (!google) return

    oauthProcessedRef.current = true

    if (google === 'connected') {
      const channelId = params.get('channel')
      notify('Channel connected', 'The channel was successfully linked to Google.')
      fetch('/api/channels')
        .then(r => r.json())
        .then(data => { if (Array.isArray(data)) setCanais(data) })
        .catch(() => {})
      if (channelId) setDetalheId(channelId)
    } else {
      const reasons = {
        config: 'Google OAuth is not configured on the server. Set the credentials in .env.local.',
        denied: 'Authorization was cancelled.',
        state_missing: 'Authorization state is missing. Start the flow again.',
        state_invalid: 'Invalid authorization state.',
        state_expired: 'The authorization session expired. Try again.',
        state_used: 'This authorization state has already been used.',
        code: 'Google did not return a valid authorization code.',
        invalid_grant: 'The authorization code expired or is invalid. Try again.',
        redirect_uri_mismatch: 'The callback URL is not registered in Google Cloud Console.',
        invalid_client: 'The application credentials are invalid.',
        unauthorized_client: 'The client is not authorized to use this flow.',
        unsupported_grant_type: 'Grant type is not supported.',
        invalid_scope: 'Invalid authorization scope.',
        token_exchange_failed: 'Google rejected the authorization code exchange.',
        no_access_token: 'Resposta do Google sem access_token.',
        no_refresh_token: 'Refresh token was not received. Revoke access and try again.',
        pkce_invalid: 'Invalid PKCE verifier.',
        pkce_mismatch: 'The PKCE challenge does not match the verifier.',
        no_channel: 'The authorized Google account has no YouTube channel.',
        youtube_lookup_failed: 'Unable to look up the channel on YouTube.',
        quota_exceeded: 'A API do YouTube atingiu o limite de uso.',
        youtube_unauthorized: 'Access token is invalid or expired.',
        youtube_forbidden: 'Insufficient permission to access the channel.',
        channel_private: 'The channel is private or unavailable.',
        database_error: 'Unable to save the connection.',
        encryption_error: 'Falha ao criptografar os tokens.',
        decryption_error: 'Falha ao descriptografar os tokens.',
        channel_not_found: 'The specified channel was not found.',
        channel_ownership_mismatch: 'The specified channel does not belong to the current user.',
        user_not_found: 'Local user not found.',
        unauthorized: 'Unauthorized. Please sign in.',
        network_error: 'Network error while communicating with Google.',
        http_error: 'HTTP error while communicating with Google.',
        authorization: 'Authorization was not completed on Google.',
        unknown: 'Unable to complete authorization with Google.',
      }
      const reason = params.get('reason')
      const message = reasons[reason] || reasons.unknown
      notify('Unable to connect', message, 'warn')
    }
    // Limpa a URL sem recarregar a página
    window.history.replaceState({}, '', '/canais')
  }, [notify])

  const conectarGoogle = channelId => {
    if (!oauthConfigured) {
      notify('Google not configured', 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (or YOUTUBE_OAUTH_CLIENT_ID/SECRET) on the server.', 'warn')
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
    if (!form.name.trim()) return notify('Name is required', 'Enter the channel name.', 'warn')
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
        if (!r.ok) { const errs = await r.text(); return notify('Unable to save the channel', errs || 'Check the details and try again.', 'warn') }
        let ytFailed = false

        // Sincroniza a descrição com o YouTube sempre que o canal salvo tiver youtubeId
        // (vale para criação e edição). Nome/título não é gravável via API do YouTube.
        const savedId = newId || data?.id
        const savedYoutubeId = data?.youtubeId || payload.youtubeId
        if (savedId && savedYoutubeId && payload.description !== '') {
          try {
            const ytRes = await fetch(`/api/channels/${savedId}/youtube`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ description: payload.description })
            })
            const ytText = await ytRes.text()
            let ytData = null
            try { ytData = JSON.parse(ytText) } catch { ytData = null }
            if (!ytRes.ok) {
              ytFailed = true
              const errMsg = ytData?.message || ytData?.error || ytText || 'Unable to save to YouTube'
              if (ytRes.status === 409 || ytData?.code === 'AUTH_REQUIRED') {
                notify('YouTube: reconecte o canal', errMsg, 'warn')
              } else if (ytRes.status === 429) {
                notify('YouTube: limite de requisições', errMsg, 'warn')
              } else if (ytRes.status === 422) {
                notify('YouTube rejected the change', errMsg, 'warn')
              } else {
                notify('YouTube: ' + errMsg, null, 'warn')
              }
            } else if (ytData?.pendingPropagation) {
              notify('Description sent to YouTube', 'A propagação pode levar até ~1 minuto.', 'ok')
            } else if (ytData?.descriptionChanged) {
              notify('Description confirmed on YouTube', null, 'ok')
            } else {
              notify('Description was already synchronized', null, 'ok')
            }
          } catch (e) {
            notify('Unable to sync with YouTube', e.message || 'Network error', 'warn')
          }
        }

        if (newId) {
          setCanais(cs => cs.map(c => (c.id === newId ? data : c)))
          if (!ytFailed) notify('Channel updated', data.name)
        } else {
          setCanais(cs => [...cs, data])
          notify('Channel created', data.name)
        }
        setForm(emptyForm); setModal(false)
      } catch (e) { notify('Unable to save the channel', e.message || 'Network error', 'warn') }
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
        if (!r.ok) return notify('Unable to delete the channel', d.error || 'Check whether dependent data exists.', 'warn')
        setCanais(cs => cs.filter(c => c.id !== id))
        if (detalheId === id) { setDetalheId(null); setModal(false) }
        notify('Channel deleted', '')
      } catch (e) { notify('Unable to delete the channel', e.message || 'Network error', 'warn') }
    })
  }

  const openDetail = id => setDetalheId(id)

  const badgeClass = c => STATUS_BADGE[c.status] || ''
  const initials = c => (c.name.trim().slice(0,2) || '--').toUpperCase()

  const contagem = canais.reduce((acc, c) => { acc[c.status] = (acc[c.status]||0)+1; return acc }, {})

  if (loading) return <Shell notify={()=>{}}><ToastHost toasts={[]} /><div className="content"><div style={{ padding:'80px 0', textAlign:'center', color:'var(--txt3)' }}><span className="spin" />Loading channels…</div></div></Shell>
  if (error) return <Shell notify={notify}><ToastHost toasts={toasts} /><div className="content"><div style={{ padding:'80px 0', textAlign:'center' }}><div style={{ color:'var(--red)', marginBottom:12 }}><I.alert /> {error}</div><button className="btn btn-primary" onClick={()=>window.location.reload()}>Try again</button></div></div></Shell>

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      {detalheId ? <ChannelOverview key={`${detalheId}-${modal ? 'editing' : 'view'}`} channelId={detalheId} onClose={closeDetail} onEdit={() => { const c = canais.find(x => x.id === detalheId); if (c) editar(c) }} notify={notify} /> : <>
      <div className="page-head">
        <div><h1>Canais</h1><p className="sub">Manage your channels securely.</p></div>
        <div style={{ display:'flex', gap:10, flexWrap:'wrap', justifyContent:'flex-end' }}>
          <button className="btn" onClick={()=>conectarGoogle()} title="Authorize a YouTube channel with your Google account">
            <I.google /> Connect with Google
          </button>
          <button className="btn btn-primary" onClick={()=>{ setForm(emptyForm); setNewId(null); setModal(true) }}><I.plus /> Add channel</button>
        </div>
      </div>

      {!oauthConfigured && (
        <div className="data-note" style={{ marginBottom:14 }}>
          OAuth do Google not configured. Set <code>GOOGLE_CLIENT_ID</code> e <code>GOOGLE_CLIENT_SECRET</code> no <code>.env.local</code> do servidor.
        </div>
      )}

      <div className="sel-row" style={{ marginBottom:14 }}>
        {STATUS_TABS.map(tab=>(
          <button key={tab} className={`pill ${aba===tab?'on':''}`} onClick={()=>setAbaLocal(tab)}>{tab}</button>
        ))}
      </div>

      <input className="input" value={searchQ} onChange={e=>setSearchQ(e.target.value)} placeholder="Search by name…" style={{ marginBottom:14, maxWidth:'60%' }} />

      <div className="grid" style={{ gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))' }}>
        {all.length===0 && <div className="card empty" style={{ gridColumn:'1/-1' }}>
          <b>No channels registered</b>
          <span>Connect a YouTube channel with Google or add one manually.</span>
          <div style={{ display:'flex', gap:8, justifyContent:'center', flexWrap:'wrap', marginTop:16 }}>
            <button className="btn btn-primary" onClick={()=>conectarGoogle()}><I.google /> Connect with Google</button>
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
                  <span className="dim">{c.niche || 'No niche'}</span>
                </div>
                <span className={`badge ${badgeClass(c)}`}>{STATUS_MAP[c.status] || c.status}</span>
              </div>
              <div style={{ display:'flex', gap:6, flexWrap:'wrap', fontSize:12, color:'var(--txt2)', marginBottom:12 }}>
                {c.youtubeUrl && <span style={{ display:'flex', alignItems:'center', gap:4 }}><I.external style={{ width:13, height:13 }} /> YouTube</span>}
                <span style={{ display:'flex', alignItems:'center', gap:4 }}><I.search style={{ width:13, height:13 }} /> {c.language || 'pt-BR'}</span>
                {c.platform === 'youtube' && (
                  c.connectionStatus === 'connected'
                    ? <span className="badge green" style={{ display:'flex', alignItems:'center', gap:4 }}><I.checkCircle style={{ width:12, height:12 }} /> Google conectado</span>
                    : <button type="button" className="badge" style={{ cursor:'pointer', display:'flex', alignItems:'center', gap:4 }} onClick={()=>conectarGoogle(c.id)} title="Connect this channel to Google">
                        <I.google style={{ width:12, height:12 }} /> Conectar Google
                      </button>
                )}
              </div>
              <div style={{ display:'flex', gap:6 }}>
                <button className="btn" style={{ flex:1, justifyContent:'center' }} onClick={()=>openDetail(c.id)}>Overview</button>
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
            <h3>{newId ? 'Edit channel' : 'Add new channel'}</h3>
            <button className="icon-btn" aria-label="Close" onClick={()=>setModal(false)}><I.x /></button>
          </div>
          <form onSubmit={submit}>
            {!newId && (
              <div style={{ marginBottom:16, padding:12, border:'1px solid #242424', borderRadius:12, background:'#0d0d0f' }}>
                <button type="button" className="btn" style={{ width:'100%', justifyContent:'center' }} onClick={()=>conectarGoogle()}>
                  <I.google /> Preencher automaticamente com o Google
                </button>
                <p className="dim" style={{ fontSize:11.5, textAlign:'center', marginTop:8 }}>
                  Imports the name, photo and YouTube ID, then connects the channel.
                </p>
              </div>
            )}
            <div className="field"><label>Channel name</label><input className="input" value={form.name} onChange={e=>setForm(f=>({ ...f, name:e.target.value }))} placeholder="Ex.: My Dark Channel..." required /></div>
            <div className="field"><label>Category / Niche</label><input className="input" value={form.niche} onChange={e=>setForm(f=>({ ...f, niche:e.target.value }))} placeholder="Ex.: True Crime, Histórias de Terror" /></div>
            <div className="field"><label>YouTube channel URL</label><input className="input" value={form.youtubeUrl} onChange={e=>setForm(f=>({ ...f, youtubeUrl:e.target.value }))} placeholder="https://youtube.com/@canal" /></div>
            <div className="field"><label>Channel identifier (YouTube ID)</label><input className="input" value={form.youtubeId} onChange={e=>setForm(f=>({ ...f, youtubeId:e.target.value }))} placeholder="Ex.: uc5XXX" /></div>
            <div className="field"><label>Description</label><textarea className="input" rows={3} value={form.description} onChange={e=>setForm(f=>({ ...f, description:e.target.value }))} placeholder="Short channel description" /></div>
            <div className="field"><label>Language</label>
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
              <button type="button" className="btn btn-ghost" onClick={()=>setModal(false)}>Cancel</button>
              <button className="btn btn-primary" type="submit">{newId ? 'Save Changes' : 'Add Channel'}</button>
            </div>
          </form>
        </div>
      </div>
    </Shell>
  )
}
