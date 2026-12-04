'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { summarizeDashboard } from '@/lib/dashboard.mjs'
import { SectionCard, StatCard, StatusBadge, EmptyState, ErrorState, Skeleton } from '@/components/system'

/* ── pipeline canônico (mesmas chaves de /api/ideas) ─────────────────────── */
const PIPELINE = [
  { key: 'ideas', label: 'Ideia', icon: I.idea, hint: 'Temas capturados e ainda não trabalhados.' },
  { key: 'roteiro', label: 'Roteiro', icon: I.edit, hint: 'Textos em escrita ou revisão de conteúdo.' },
  { key: 'narracao', label: 'Narração', icon: I.wave, hint: 'Voz sendo gerada em Text to Speech.' },
  { key: 'edicao', label: 'Edição', icon: I.film, hint: 'Cortes, cenas e montagem final.' },
  { key: 'revisao', label: 'Revisão', icon: I.checkCircle, hint: 'Aguardando sua aprovação antes de publicar.' },
  { key: 'publicado', label: 'Publicado', icon: I.upload, hint: 'Concluído e disponível no canal.' },
]

const STAGE_LABEL = Object.fromEntries(PIPELINE.map(stage => [stage.key, stage.label]))
const OPEN_STAGES = PIPELINE.filter(stage => stage.key !== 'publicado')

function greeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
}

function useCollection(url) {
  const [state, setState] = useState({ status: 'loading', data: [], pagination: null })
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading', data: [], pagination: null })
    fetch(url, { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error('Falha na consulta'); return response.json() })
      .then(data => {
        const paginated = !Array.isArray(data) && Array.isArray(data?.items)
        const items = paginated ? data.items : Array.isArray(data) ? data : []
        setState({ status: 'ready', data: items, pagination: paginated ? data.pagination || null : null })
      })
      .catch(error => {
        if (error.name !== 'AbortError') setState({ status: 'error', data: [], pagination: null })
      })
    return () => controller.abort()
  }, [url, reloadKey])
  return { ...state, reload: () => setReloadKey(value => value + 1) }
}

function relativeDate(value) {
  if (!value) return 'nunca'
  const diff = Date.now() - new Date(value).getTime()
  if (Number.isNaN(diff)) return '—'
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.round(hours / 24)
  if (days < 30) return `há ${days} ${days === 1 ? 'dia' : 'dias'}`
  return new Date(value).toLocaleDateString('pt-BR')
}

export default function Dashboard(){
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const channels = useCollection('/api/channels')
  const ideas = useCollection('/api/ideas?limit=100')
  const agents = useCollection('/api/agents?limit=100')
  const videos = useCollection('/api/videos?limit=100')
  const publications = useCollection('/api/publications?limit=100')
  const projects = useCollection('/api/video-projects?limit=100')
  const [greetingText, setGreetingText] = useState('Olá')
  useEffect(() => { setGreetingText(greeting()) }, [])

  const summary = useMemo(() => summarizeDashboard(channels.data, ideas.data), [channels.data, ideas.data])
  const loading = channels.status === 'loading' || ideas.status === 'loading'
  const failed = channels.status === 'error' || ideas.status === 'error'

  const openIdeas = useMemo(
    () => ideas.data.filter(idea => idea.status !== 'publicado'),
    [ideas.data]
  )
  const focusIdea = useMemo(() => {
    const rank = { revisao: 0, edicao: 1, narracao: 2, roteiro: 3, ideas: 4 }
    return [...openIdeas].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9))[0] || null
  }, [openIdeas])
  const reviewCount = summary.stages.revisao || 0
  const mainChannel = channels.data[0] || null
  const workingAgents = agents.data.filter(agent => agent.status === 'active')
  const scheduledPublications = useMemo(
    () => publications.data.filter(pub => pub.status === 'scheduled' && pub.scheduledAt && new Date(pub.scheduledAt) >= new Date()),
    [publications.data]
  )
  const totalProjects = useMemo(
    () => projects.data.length,
    [projects.data]
  )

  /* Próximo passo — sempre uma única ação concreta, derivada do estado real. */
  const nextStep = (() => {
    if (channels.status === 'ready' && channels.data.length === 0) {
      return { tone: 'warn', kicker: 'Comece pelo canal', title: 'Conecte seu primeiro canal', body: 'Ideias, vídeos e publicações ficam vinculados a um canal.', label: 'Ir para Canais', href: '/canais' }
    }
    if (reviewCount > 0) {
      return { tone: 'warn', kicker: 'Aguardando você', title: `${reviewCount} ${reviewCount === 1 ? 'item precisa' : 'itens precisam'} de revisão`, body: 'Produções prontas esperando aprovação antes de agendar ou publicar.', label: 'Revisar agora', href: '/ideias' }
    }
    if (ideas.status === 'ready' && openIdeas.length === 0) {
      return { tone: 'accent', kicker: 'Pipeline vazio', title: 'Crie sua primeira ideia', body: 'Uma ideia percorre roteiro, narração, edição e revisão até a publicação.', label: 'Criar ideia', href: '/ideias' }
    }
    if (focusIdea) {
      return { tone: 'accent', kicker: 'Em andamento', title: `Levar “${focusIdea.title}” adiante`, body: `Parada na etapa de ${(STAGE_LABEL[focusIdea.status] || focusIdea.status).toLowerCase()}.`, label: 'Abrir ideia', href: '/ideias' }
    }
    return { tone: 'accent', kicker: 'Próximo passo', title: 'Planeje a próxima produção', body: 'Escolha um tema no pipeline e avance a etapa atual.', label: 'Abrir pipeline', href: '/ideias' }
  })()

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="dash-ops">

        {/* ── 1. cabeçalho contextual ───────────────────────────────────── */}
        <header className="ops-head">
          <div>
            <span className="ops-eyebrow"><b>{greetingText}</b><span aria-hidden="true">·</span>{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</span>
            <h1>Centro de comando</h1>
            <p>Produção de conteúdo com agentes de IA, do tema à publicação.</p>
          </div>
          <div className="ops-head-actions">
            <Link href="/ideias" className="btn btn-primary"><I.plus /> Nova ideia</Link>
            <Link href="/videos/agendar" className="btn"><I.calendar /> Calendário</Link>
          </div>
        </header>

        {failed && <ErrorState title="Alguns dados não carregaram" message="Canais e ideias são necessários para montar o panorama. Tente novamente." onRetry={() => { channels.reload(); ideas.reload(); agents.reload() }} />}

        {/* ── 2. próximo passo + situação ──────────────────────────────── */}
        <div className="ops-top">
          <section className={`ops-next is-${nextStep.tone}`} aria-labelledby="ops-next-title">
            <span className="ops-next-kicker"><I.zap /> {nextStep.kicker}</span>
            <h2 id="ops-next-title">{nextStep.title}</h2>
            <p>{nextStep.body}</p>
            <Link href={nextStep.href} className="btn btn-primary">{nextStep.label} <I.arrow /></Link>
          </section>

          <div className="ops-signals">
            <Signal
              icon={I.checkCircle}
              tone="good"
              label="Revisões pendentes"
              value={loading ? '…' : reviewCount}
              hint={reviewCount ? 'Precisam da sua aprovação' : 'Nada esperando você'}
              href="/ideias"
            />
            <Signal
              icon={I.bot}
              tone={agents.status === 'error' ? 'bad' : workingAgents.length ? 'accent' : 'idle'}
              label="Agentes ativos"
              value={agents.status === 'loading' ? '…' : agents.status === 'error' ? '—' : workingAgents.length}
              hint={agents.status === 'error' ? 'Não foi possível consultar' : workingAgents.length ? 'Prontos para executar' : 'Nenhum agente configurado'}
              href="/agentes"
            />
            <Signal
              icon={I.alert}
              tone="idle"
              label="Erros nas últimas 24h"
              value={agents.status === 'loading' ? '…' : agents.status === 'error' ? '—' : '?'}
              hint={agents.status === 'error' ? 'Não disponível no momento' : 'Indisponível — métrica não coletada pela API'}
              href="/agentes"
            />
          </div>
        </div>

        {/* ── 3. métricas secundárias ──────────────────────────────────── */}
        <section className="ops-metrics" aria-label="Números do sistema">
          <StatCard icon={I.channel} label="Canais ativos" value={channels.status === 'loading' ? '…' : channels.status === 'error' ? '—' : summary.activeChannels} hint={mainChannel ? mainChannel.name : 'Nenhum canal conectado'} />
          <StatCard icon={I.idea} label="No pipeline" value={ideas.status === 'loading' ? '…' : ideas.status === 'error' ? '—' : summary.pipeline} hint="Ideias fora de publicado" />
          <StatCard icon={I.film} label="Em edição" value={loading ? '…' : summary.stages.edicao + summary.stages.narracao} hint="Narração + edição" />
          <StatCard icon={I.upload} label="Publicações" value={publications.status === 'loading' ? '…' : publications.status === 'error' ? '—' : publications.data.length} hint="Vídeos agendados ou publicados" />
          <StatCard icon={I.video} label="Vídeos" value={videos.status === 'loading' ? '…' : videos.status === 'error' ? '—' : videos.data.length} hint="Total de vídeos criados" />
          <StatCard icon={I.layers} label="Projetos" value={projects.status === 'loading' ? '…' : projects.status === 'error' ? '—' : totalProjects} hint="Projetos de vídeo em andamento" />
        </section>

        {/* ── 4. pipeline operacional ──────────────────────────────────── */}
        <SectionCard
          title="Pipeline de produção"
          icon={I.layers}
          className="ops-pipeline"
          actions={<Link href="/ideias" className="sys-link">Abrir quadro completo <I.arrow /></Link>}
        >
          {loading && <Skeleton rows={2} />}
          {!loading && failed && <ErrorState title="Pipeline indisponível" message="Não recebemos as ideias a tempo." onRetry={ideas.reload} />}
          {!loading && !failed && (
            <ol className="ops-stages">
              {PIPELINE.map((stage, index) => {
                const count = summary.stages[stage.key] || 0
                const tone = stage.key === 'revisao' && count ? 'is-warn' : stage.key === 'publicado' && count ? 'is-good' : count ? 'is-accent' : 'is-idle'
                return (
                  <li key={stage.key} className={`ops-stage ${tone}`}>
                    <Link href={`/ideias?status=${stage.key}`} className="ops-stage-btn" title={stage.hint}>
                      <span className="ops-stage-index">{String(index + 1).padStart(2, '0')}</span>
                      <span className="ops-stage-icon"><stage.icon /></span>
                      <strong>{stage.label}</strong>
                      <span className="ops-stage-count">{count}</span>
                      <span className="ops-stage-hint">{stage.hint}</span>
                    </Link>
                    {index < PIPELINE.length - 1 && <span className="ops-stage-arrow" aria-hidden="true"><I.chevronRight /></span>}
                  </li>
                )
              })}
            </ol>
          )}
        </SectionCard>

        {/* ── 5. produções em andamento + agentes ──────────────────────── */}
        <div className="ops-split">
          <SectionCard
            title="Em produção"
            icon={I.film}
            actions={<Link href="/edicao-video" className="sys-link">Abrir editor <I.arrow /></Link>}
          >
            {loading && <Skeleton rows={3} />}
            {!loading && openIdeas.length === 0 && (
              <EmptyState
                icon={I.film}
                title="Nenhum vídeo está em produção"
                description="Quando uma ideia sai da etapa “Ideia”, ela aparece aqui com a etapa atual e o próximo passo."
                action={<Link href="/ideias" className="btn"><I.plus /> Criar ideia</Link>}
              />
            )}
            {!loading && openIdeas.length > 0 && (
              <ul className="ops-items">
                {openIdeas.slice(0, 5).map(idea => {
                  const index = PIPELINE.findIndex(stage => stage.key === idea.status)
                  const progress = Math.round(((index + 1) / PIPELINE.length) * 100)
                  return (
                    <li key={idea.id}>
                      <span className="ops-item-av" aria-hidden="true">{idea.title?.slice(0, 1).toUpperCase() || '?'}</span>
                      <div className="ops-item-main">
                        <strong>{idea.title}</strong>
                        <small>{idea.channel?.name || mainChannel?.name || 'Sem canal vinculado'} · {STAGE_LABEL[idea.status] || idea.status}</small>
                        <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso do pipeline"><i style={{ width: `${progress}%` }} /></div>
                      </div>
                      <StatusBadge status={idea.status === 'revisao' ? 'scheduled' : 'generating'} kind="idea" />
                      <Link href="/ideias" className="sys-link">Abrir <I.arrow /></Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="Agentes de IA"
            icon={I.bot}
            actions={<Link href="/agentes" className="sys-link">Gerenciar <I.arrow /></Link>}
          >
            {agents.status === 'loading' && <Skeleton rows={3} />}
            {agents.status === 'error' && <ErrorState title="Agentes indisponíveis" message="A consulta aos agentes falhou." onRetry={agents.reload} />}
            {agents.status === 'ready' && agents.data.length === 0 && (
              <EmptyState
                icon={I.bot}
                title="Nenhum agente configurado"
                description="Agentes executam roteiro, narração e revisão. Crie o primeiro e vincule a um canal."
                action={<Link href="/agentes" className="btn"><I.plus /> Criar agente</Link>}
              />
            )}
            {agents.status === 'ready' && agents.data.length > 0 && (
              <ul className="ops-agents">
                {agents.data.slice(0, 4).map(agent => (
                  <li key={agent.id}>
                    <span className={`ops-agent-dot is-${agent.status}`} aria-hidden="true" />
                    <div>
                      <strong>{agent.name}</strong>
                      <small>{agent.role || 'Sem função definida'}{agent.model ? ` · ${agent.model}` : ''}</small>
                    </div>
                    <span className="ops-agent-meta">{agent.lastActivityAt ? relativeDate(agent.lastActivityAt) : 'nunca executou'}</span>
                    <StatusBadge status={agent.status} />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        {/* ── 6. publicações + canais ──────────────────────────────────── */}
        <div className="ops-split">
          <SectionCard
            title="Próximas publicações"
            icon={I.calendar}
            actions={<Link href="/videos/agendar" className="sys-link">Abrir calendário <I.arrow /></Link>}
          >
            <EmptyState
              icon={I.calendar}
              title="Não há publicações agendadas"
              description="Agende um vídeo no calendário editorial para ver a fila de publicação aqui, com data, canal e status."
              action={<Link href="/videos/agendar" className="btn"><I.calendar /> Agendar vídeo</Link>}
            />
          </SectionCard>

          <SectionCard
            title="Canais"
            icon={I.channel}
            actions={<Link href="/canais" className="sys-link">Ver todos <I.arrow /></Link>}
          >
            {channels.status === 'loading' && <Skeleton rows={2} />}
            {channels.status === 'error' && <ErrorState title="Canais indisponíveis" message="Não foi possível carregar os canais." onRetry={channels.reload} />}
            {channels.status === 'ready' && channels.data.length === 0 && (
              <EmptyState
                icon={I.channel}
                title="Você ainda não conectou um canal"
                description="Cadastre um canal do YouTube, TikTok ou Instagram para vincular ideias, vídeos e publicações."
                action={<Link href="/canais" className="btn btn-primary"><I.plus /> Conectar canal</Link>}
              />
            )}
            {channels.status === 'ready' && channels.data.length > 0 && (
              <ul className="ops-channels">
                {channels.data.slice(0, 4).map(channel => (
                  <li key={channel.id}>
                    <span className="ops-item-av" aria-hidden="true">{channel.name?.slice(0, 1).toUpperCase()}</span>
                    <div>
                      <strong>{channel.name}</strong>
                      <small>{channel.niche || 'Nicho não informado'}</small>
                    </div>
                    <StatusBadge status={channel.status} kind="channel" />
                    <Link href="/canais" className="sys-link">Abrir <I.arrow /></Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="ops-footnote">Métricas de terceiros (views, inscritos) só aparecem quando a integração do canal está conectada.</p>
          </SectionCard>
        </div>
      </div>
    </Shell>
  )
}

function Signal({ icon: Icon, tone, label, value, hint, href }){
  return (
    <Link href={href} className={`ops-signal is-${tone}`}>
      <span className="ops-signal-icon"><Icon /></span>
      <span className="ops-signal-body">
        <small>{label}</small>
        <strong>{value}</strong>
        <span>{hint}</span>
      </span>
      <I.chevronRight className="ops-signal-go" />
    </Link>
  )
}
