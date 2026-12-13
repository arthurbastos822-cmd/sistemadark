'use client'
import { useEffect, useRef, useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { ConfirmDialog } from '@/components/system'
import { I } from '@/components/Icons'
import { ChannelOverview } from '@/components/ChannelOverview'

const STATUS_TABS = [
  { id: 'All', label: 'Todos' },
  { id: 'Planning', label: 'Planejamento' },
  { id: 'Active', label: 'Ativos' },
  { id: 'Paused', label: 'Pausados' },
]
const STATUS_MAP = { planejamento: '', ativo: 'lime', pausado: 'amber' }
const STATUS_BADGE = { planejamento: '', ativo: 'lime', pausado: 'amber' }
const STATUS_LABEL = { planejamento: 'Planejamento', ativo: 'Ativo', pausado: 'Pausado' }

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
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const oauthProcessedRef = useRef(false)

  const statusFilter = aba === 'All' ? '' : aba === 'Active' ? 'active' : aba === 'Paused' ? 'paused' : 'planning'

  // Load
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    fetch('/api/channels?status=' + (statusFilter || ''), { signal: controller.signal })
      .then(r => r.json())
      .then(data => { setCanais(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(err => { if (err.name !== 'AbortError') { setCanais([]); setLoading(false); setError('Não foi possível carregar os canais. Verifique sua conexão e tente novamente.') } })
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
      notify('Canal conectado', 'O canal foi vinculado ao Google com sucesso.')
      fetch('/api/channels')
        .then(r => r.json())
        .then(data => { if (Array.isArray(data)) setCanais(data) })
        .catch(() => {})
      if (channelId) setDetalheId(channelId)
    } else {
      const reasons = {
        config: 'O OAuth do Google não está configurado no servidor. Defina as credenciais no .env.local.',
        denied: 'A autorização foi cancelada.',
        state_missing: 'O estado da autorização está ausente. Inicie o fluxo de novo.',
        state_invalid: 'O estado da autorização é inválido.',
        state_expired: 'A sessão de autorização expirou. Tente de novo.',
        state_used: 'Este estado de autorização já foi usado.',
        code: 'O Google não devolveu um código de autorização válido.',
        invalid_grant: 'O código de autorização expirou ou é inválido. Tente de novo.',
        redirect_uri_mismatch: 'A URL de retorno não está registrada no Google Cloud Console.',
        invalid_client: 'As credenciais da aplicação são inválidas.',
        unauthorized_client: 'O cliente não está autorizado a usar este fluxo.',
        unsupported_grant_type: 'O tipo de concessão não é suportado.',
        invalid_scope: 'O escopo de autorização é inválido.',
        token_exchange_failed: 'O Google recusou a troca do código de autorização.',
        no_access_token: 'O Google respondeu sem access_token.',
        no_refresh_token: 'O refresh token não foi recebido. Revogue o acesso e tente de novo.',
        pkce_invalid: 'O verificador PKCE é inválido.',
        pkce_mismatch: 'O desafio PKCE não corresponde ao verificador.',
        no_channel: 'A conta Google autorizada não tem um canal no YouTube.',
        youtube_lookup_failed: 'Não foi possível consultar o canal no YouTube.',
        quota_exceeded: 'A API do YouTube atingiu o limite de uso.',
        youtube_unauthorized: 'O token de acesso é inválido ou expirou.',
        youtube_forbidden: 'Permissão insuficiente para acessar o canal.',
        channel_private: 'O canal é privado ou está indisponível.',
        database_error: 'Não foi possível salvar a conexão.',
        encryption_error: 'Falha ao criptografar os tokens.',
        decryption_error: 'Falha ao descriptografar os tokens.',
        channel_not_found: 'O canal informado não foi encontrado.',
        channel_ownership_mismatch: 'O canal informado não pertence ao usuário atual.',
        user_not_found: 'Usuário local não encontrado.',
        unauthorized: 'Sessão inválida. Entre novamente.',
        network_error: 'Falha de rede ao falar com o Google.',
        http_error: 'Erro HTTP ao falar com o Google.',
        authorization: 'A autorização não foi concluída no Google.',
        unknown: 'Não foi possível concluir a autorização com o Google.',
      }
      const reason = params.get('reason')
      const message = reasons[reason] || reasons.unknown
      notify('Não foi possível conectar', message, 'warn')
    }
    // Limpa a URL sem recarregar a página
    window.history.replaceState({}, '', '/canais')
  }, [notify])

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
        if (!r.ok) { const errs = await r.text(); return notify('Não foi possível salvar o canal', errs || 'Revise os dados e tente novamente.', 'warn') }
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
              const errMsg = ytData?.message || ytData?.error || ytText || 'Não foi possível salvar no YouTube'
              if (ytRes.status === 409 || ytData?.code === 'AUTH_REQUIRED') {
                notify('YouTube: reconecte o canal', errMsg, 'warn')
              } else if (ytRes.status === 429) {
                notify('YouTube: limite de requisições', errMsg, 'warn')
              } else if (ytRes.status === 422) {
                notify('YouTube recusou a alteração', errMsg, 'warn')
              } else {
                notify('YouTube: ' + errMsg, null, 'warn')
              }
            } else if (ytData?.pendingPropagation) {
              notify('Descrição enviada ao YouTube', 'A propagação pode levar até ~1 minuto.', 'ok')
            } else if (ytData?.descriptionChanged) {
              notify('Descrição confirmada no YouTube', null, 'ok')
            } else {
              notify('A descrição já estava sincronizada', null, 'ok')
            }
          } catch (e) {
            notify('Não foi possível sincronizar com o YouTube', e.message || 'Falha de conexão.', 'warn')
          }
        }

        if (newId) {
          setCanais(cs => cs.map(c => (c.id === newId ? data : c)))
          if (!ytFailed) notify('Canal atualizado', data.name)
        } else {
          setCanais(cs => [...cs, data])
          notify('Canal criado', data.name)
        }
        setForm(emptyForm); setModal(false)
      } catch (e) { notify('Não foi possível salvar o canal', e.message || 'Falha de conexão.', 'warn') }
    })
  }

  const editar = c => {
    setForm({ ...c })
    setNewId(c.id)
    setModal(true)
  }

  const excluir = id => {
    setDeleting(true)
    fetch(`/api/channels/${id}`, { method: 'DELETE' }).then(async r => {
      try {
        const d = await r.json()
        if (!r.ok) return notify('Não foi possível excluir o canal', d.error || 'Verifique se existem dados vinculados a ele.', 'warn')
        setCanais(cs => cs.filter(c => c.id !== id))
        if (detalheId === id) { setDetalheId(null); setModal(false) }
        setDeleteTarget(null)
        notify('Canal excluído', 'O canal foi removido do workspace.')
      } catch (e) { notify('Não foi possível excluir o canal', e.message || 'Falha de conexão.', 'warn') }
      finally { setDeleting(false) }
    })
  }

  const openDetail = id => setDetalheId(id)

  const badgeClass = c => STATUS_BADGE[c.status] || ''
  const initials = c => (c.name.trim().slice(0,2) || '--').toUpperCase()

  const contagem = canais.reduce((acc, c) => { acc[c.status] = (acc[c.status]||0)+1; return acc }, {})

  if (loading) return (
    <Shell notify={()=>{}}>
      <ToastHost toasts={[]} />
      <div className="ch-page">
        <header className="page-head">
          <div>
            <span className="page-kicker">Rede · Canais</span>
            <h1>Canais</h1>
            <p className="sub">Conecte, organize e acompanhe os canais que publicam pelo Staghorn.</p>
          </div>
        </header>
        <div className="ch-loading" aria-hidden="true">
          {[0, 1, 2].map(item => <div className="ch-skel" key={item} />)}
        </div>
        <span className="sr-only" role="status">Carregando canais…</span>
      </div>
    </Shell>
  )

  if (error) return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="ch-page">
        <header className="page-head">
          <div>
            <span className="page-kicker">Rede · Canais</span>
            <h1>Canais</h1>
            <p className="sub">Conecte, organize e acompanhe os canais que publicam pelo Staghorn.</p>
          </div>
        </header>
        <div className="sys-error" role="alert">
          <span className="sys-error-icon"><I.alert /></span>
          <div>
            <strong>Não foi possível carregar os canais</strong>
            <p>Verifique sua conexão e tente novamente. Nenhum canal foi alterado.</p>
            <button type="button" className="btn" onClick={()=>window.location.reload()}><I.refresh /> Tentar de novo</button>
          </div>
        </div>
      </div>
    </Shell>
  )

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      {detalheId ? <ChannelOverview key={`${detalheId}-${modal ? 'editing' : 'view'}`} channelId={detalheId} onClose={closeDetail} onEdit={() => { const c = canais.find(x => x.id === detalheId); if (c) editar(c) }} notify={notify} /> : <>
      <div className="ch-page">
        <header className="page-head">
          <div>
            <span className="page-kicker">Rede · Canais</span>
            <h1>Canais</h1>
            <p className="sub">Conecte, organize e acompanhe os canais que publicam pelo Staghorn.</p>
          </div>
          <div className="sys-page-actions">
            <button className="btn btn-ghost" onClick={()=>conectarGoogle()} title="Autorizar um canal do YouTube com sua conta Google">
              <I.google /> Conectar Google
            </button>
            <button className="btn btn-primary" onClick={()=>{ setForm(emptyForm); setNewId(null); setModal(true) }}><I.plus /> Adicionar canal</button>
          </div>
        </header>

        {!oauthConfigured && (
          <div className="sys-note is-info" style={{ marginBottom: 14 }}>
            <I.shield />
            <div>
              <b>A conexão com o Google ainda não está configurada.</b>
              <p>Defina <code>GOOGLE_CLIENT_ID</code> e <code>GOOGLE_CLIENT_SECRET</code> no servidor para autorizar canais do YouTube. Você ainda pode adicionar canais manualmente.</p>
            </div>
          </div>
        )}

        <div className="ch-toolbar">
          <div className="ch-tabs" role="tablist" aria-label="Filtrar canais por estado">
            {STATUS_TABS.map(tab=>(
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={aba===tab.id}
                className={aba===tab.id?'on':''}
                onClick={()=>setAbaLocal(tab.id)}
              >{tab.label}</button>
            ))}
          </div>
          <label className="ch-search">
            <I.search aria-hidden="true" />
            <input value={searchQ} onChange={e=>setSearchQ(e.target.value)} placeholder="Buscar canal por nome" aria-label="Buscar canal por nome" />
          </label>
          <span className="ch-count" aria-live="polite">{all.length} {all.length === 1 ? 'canal' : 'canais'}</span>
        </div>

        {all.length === 0 ? (
          <div className="ch-empty">
            <span className="ch-empty-icon" aria-hidden="true"><I.channel /></span>
            <b>{searchQ.trim() ? 'Nenhum canal com esse nome' : 'Sua rede começa pelo primeiro canal'}</b>
            <p>
              {searchQ.trim()
                ? 'Tente outro termo ou limpe a busca para ver todos os canais conectados.'
                : 'Conecte um canal do YouTube com o Google para publicar e sincronizar, ou cadastre um canal manualmente enquanto prepara a produção.'}
            </p>
            <div className="ch-empty-actions">
              {searchQ.trim() ? (
                <button className="btn" onClick={()=>setSearchQ('')}>Limpar busca</button>
              ) : (
                <>
                  <button className="btn btn-primary" onClick={()=>conectarGoogle()}><I.google /> Conectar com Google</button>
                  <button className="btn" onClick={()=>{ setForm(emptyForm); setNewId(null); setModal(true) }}><I.plus /> Adicionar manualmente</button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="ch-grid">
            {all.map(c=>{
              const connected = c.platform === 'youtube' && c.connectionStatus === 'connected'
              return (
                <article className="ch-card" key={c.id}>
                  <div className="ch-card-head">
                    <span className="ch-avatar" aria-hidden="true">
                      {c.avatarUrl && <img src={c.avatarUrl} alt="" onError={event => { event.currentTarget.style.display = 'none' }} />}
                      <span className="ch-avatar-initials">{initials(c)}</span>
                    </span>
                    <div className="ch-id">
                      <b title={c.name}>{c.name}</b>
                      <span>{c.niche || 'Sem nicho definido'}</span>
                    </div>
                    <span className={`badge ${badgeClass(c)}`}>{STATUS_LABEL[c.status] || c.status}</span>
                  </div>

                  <dl className="ch-facts">
                    <div>
                      <dt>Plataforma</dt>
                      <dd>{c.platform === 'youtube' || c.youtubeUrl ? 'YouTube' : 'Manual'}</dd>
                    </div>
                    <div>
                      <dt>Idioma</dt>
                      <dd>{c.language || 'pt-BR'}</dd>
                    </div>
                    <div>
                      <dt>Conexão</dt>
                      <dd className={connected ? 'is-ok' : c.platform === 'youtube' ? 'is-off' : undefined} title={connected ? 'Google conectado' : c.platform === 'youtube' ? 'Autorização pendente' : 'Sem integração'}>
                        {connected ? 'Conectado' : c.platform === 'youtube' ? 'Pendente' : 'Manual'}
                      </dd>
                    </div>
                  </dl>

                  <div className="ch-actions">
                    <button className="btn btn-ghost ch-open" onClick={()=>openDetail(c.id)}>
                      Abrir visão geral <I.arrow />
                    </button>
                    {c.platform === 'youtube' && !connected && (
                      <button className="btn btn-sm" onClick={()=>conectarGoogle(c.id)} title="Conectar este canal ao Google">
                        <I.google /> Conectar
                      </button>
                    )}
                    <button className="icon-btn" aria-label={`Editar ${c.name}`} title="Editar canal" onClick={()=>editar(c)}><I.edit /></button>
                    <button className="icon-btn" aria-label={`Excluir ${c.name}`} title="Excluir canal" onClick={()=>setDeleteTarget(c)}><I.trash /></button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
      </>}

      <div className="modal-bg" style={{ display: modal ? 'flex' : 'none', alignItems:'center' }} onClick={()=>setModal(false)}>
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="channel-modal-title" onClick={e=>e.stopPropagation()}>
          <div className="sys-modal-head">
            <div>
              <h3 id="channel-modal-title">{newId ? 'Editar canal' : 'Novo canal'}</h3>
              <p>{newId ? 'Atualize as informações do canal e a descrição publicada no YouTube.' : 'Cadastre o canal manualmente ou importe os dados da conta Google.'}</p>
            </div>
            <button type="button" className="icon-btn" aria-label="Fechar" onClick={()=>setModal(false)}><I.x /></button>
          </div>
          <form className="ch-form" onSubmit={submit}>
            {!newId && (
              <div className="ch-form-note">
                <button type="button" className="btn" onClick={()=>conectarGoogle()}>
                  <I.google /> Preencher automaticamente com o Google
                </button>
                <p>Importa nome, foto e ID do YouTube e conecta o canal à conta autorizada.</p>
              </div>
            )}
            <div className="ch-form-grid">
              <div className="field">
                <label htmlFor="channel-name">Nome do canal</label>
                <input id="channel-name" className="input" value={form.name} onChange={e=>setForm(f=>({ ...f, name:e.target.value }))} placeholder="Ex.: Meu canal dark" required />
              </div>
              <div className="field">
                <label htmlFor="channel-niche">Nicho / categoria</label>
                <input id="channel-niche" className="input" value={form.niche} onChange={e=>setForm(f=>({ ...f, niche:e.target.value }))} placeholder="Ex.: true crime, terror" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="channel-url">URL do canal no YouTube</label>
              <input id="channel-url" className="input" value={form.youtubeUrl} onChange={e=>setForm(f=>({ ...f, youtubeUrl:e.target.value }))} placeholder="https://youtube.com/@canal" />
            </div>
            <div className="field">
              <label htmlFor="channel-ytid">Identificador do canal (YouTube ID)</label>
              <input id="channel-ytid" className="input" value={form.youtubeId} onChange={e=>setForm(f=>({ ...f, youtubeId:e.target.value }))} placeholder="Ex.: UC5XXXX" />
            </div>
            <div className="field">
              <label htmlFor="channel-description">Descrição</label>
              <textarea id="channel-description" className="input" rows={3} value={form.description} onChange={e=>setForm(f=>({ ...f, description:e.target.value }))} placeholder="Descrição curta do canal" />
            </div>
            <div className="ch-form-grid">
              <div className="field">
                <label htmlFor="channel-language">Idioma</label>
                <select id="channel-language" className="input" value={form.language} onChange={e=>setForm(f=>({ ...f, language:e.target.value }))}>
                  {['pt-BR','en-US','es','fr','de','it'].map(l=> <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="channel-status">Estado</label>
                <select id="channel-status" className="input" value={form.status} onChange={e=>setForm(f=>({ ...f, status:e.target.value }))}>
                  {['planejamento','ativo','pausado'].map(s=>( <option key={s} value={s}>{STATUS_LABEL[s] || s}</option>))}
                </select>
              </div>
            </div>
            <div className="ch-form-actions">
              <button type="button" className="btn btn-ghost" onClick={()=>setModal(false)}>Cancelar</button>
              <button className="btn btn-primary" type="submit">{newId ? 'Salvar alterações' : 'Adicionar canal'}</button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Excluir canal?"
        message={deleteTarget ? `“${deleteTarget.name}” será removido do workspace. Vídeos e publicações já existentes não são apagados, mas deixam de aparecer vinculados a este canal.` : ''}
        confirmLabel="Excluir canal"
        cancelLabel="Manter canal"
        danger
        busy={deleting}
        onCancel={()=>setDeleteTarget(null)}
        onConfirm={()=>deleteTarget && excluir(deleteTarget.id)}
      />
    </Shell>
  )
}
