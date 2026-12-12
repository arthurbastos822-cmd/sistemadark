'use client'
import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import gsap from 'gsap'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { summarizeDashboard } from '@/lib/dashboard.mjs'
import { SectionCard, StatCard, StatusBadge, EmptyState, ErrorState, Skeleton } from '@/components/system'

/* ── pipeline Cinematic Field: timeline contínuo ciano-viridiano ──────────── */
const STAGE_ORDER = [
  { key: 'ideas', label: 'Idea', icon: I.idea, hint: 'Topics captured and not worked yet.', color: '#06d6a0' },
  { key: 'roteiro', label: 'Script', icon: I.edit, hint: 'Texts being written or reviewed.', color: '#0891b2' },
  { key: 'narracao', label: 'Voiceover', icon: I.wave, hint: 'Voice being generated with text to speech.', color: '#0e7490' },
  { key: 'edicao', label: 'Editing', icon: I.film, hint: 'Cuts, scenes, and final assembly.', color: '#109aa2' },
  { key: 'revisao', label: 'Review', icon: I.checkCircle, hint: 'Waiting for your approval before publishing.', color: '#38bdf8' },
  { key: 'publicado', label: 'Published', icon: I.upload, hint: 'Complete and available on the channel.', color: '#67e8f9' },
]

const STAGE_LABEL = Object.fromEntries(STAGE_ORDER.map(stage => [stage.key, stage.label]))
const OPEN_STAGES = STAGE_ORDER.filter(stage => stage.key !== 'publicado')

function useCollection(url) {
  const [state, setState] = useState({ status: 'loading', data: [], pagination: null })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading', data: [], pagination: null })
    fetch(url, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Query failed')
        return response.json()
      })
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
  if (!value) return 'Never'
  const diff = Date.now() - new Date(value).getTime()
  if (Number.isNaN(diff)) return '—'
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return minutes + ' min ago'
  const hours = Math.round(minutes / 60)
  if (hours < 24) return hours + ' hr ago'
  const days = Math.round(hours / 24)
  if (days < 30) return days + (days === 1 ? ' day' : ' days') + ' ago'
  return new Date(value).toLocaleDateString('en-US')
}

export default function Dashboard(){
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const opsRef = useRef(null)

  /* Entrada orquestrada: os blocos do painel sobem em sequência curta.
     Só transform/opacity; reduced-motion mantém tudo estático. */
  useLayoutEffect(() => {
    const root = opsRef.current
    if (!root) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const blocks = Array.from(root.children)
    const tween = gsap.fromTo(blocks,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.06, overwrite: true }
    )
    return () => { tween.kill() }
  }, [])
  const channels = useCollection('/api/channels')
  const ideas = useCollection('/api/ideas?limit=100')
  const agents = useCollection('/api/agents?limit=100')
  const videos = useCollection('/api/videos?limit=100')
  const publications = useCollection('/api/publications?limit=100')
  const projects = useCollection('/api/video-projects?limit=100')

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
      return { tone: 'warn', kicker: 'Start with a channel', title: 'Connect your first channel', body: 'Ideas, videos, and publications are linked to a channel.', label: 'Go to Channels', href: '/canais' }
    }
    if (reviewCount > 0) {
      return { tone: 'warn', kicker: 'Waiting for you', title: reviewCount + (reviewCount === 1 ? ' item needs review' : ' items need review'), body: 'Finished work waiting for approval before scheduling or publishing.', label: 'Review now', href: '/ideias' }
    }
    if (ideas.status === 'ready' && openIdeas.length === 0) {
      return { tone: 'accent', kicker: 'Empty pipeline', title: 'Create your first idea', body: 'An idea moves through script, voiceover, editing, and review until publication.', label: 'Create idea', href: '/ideias' }
    }
    if (focusIdea) {
      return { tone: 'accent', kicker: 'In progress', title: 'Move ' + focusIdea.title + ' forward', body: 'Paused at the ' + (STAGE_ORDER.find(s => s.key === focusIdea.status)?.label || focusIdea.status).toLowerCase() + ' stage.', label: 'Open idea', href: '/ideias' }
    }
    return { tone: 'accent', kicker: 'Next step', title: 'Plan the next production', body: 'Choose a topic in the pipeline and move it to the next stage.', label: 'Open pipeline', href: '/ideias' }
  })()

  /* ── Pipeline visual: etapa atual + próxima ────────────────────────────── */
  const pipelineStageMap = useMemo(() => {
    const map = {}
    OPEN_STAGES.forEach(s => { map[s.key] = (summary.stages[s.key] || 0) })
    return map
  }, [summary.stages])

  const currentStageKey = useMemo(() => {
    if (!focusIdea) return null
    return focusIdea.status || 'ideas'
  }, [focusIdea])

  const nextUpKey = useMemo(() => {
    const active = OPEN_STAGES.filter(k => k !== 'publicado')
    const idx = active.findIndex(k => k === currentStageKey)
    return active[idx + 1] || null
  }, [currentStageKey])

  /* ── Estado de carregamento por stage ──────────────────────────────────── */
  const stageLoadings = useMemo(() => {
    const m = {}
    OPEN_STAGES.forEach(k => { m[k] = ideas.status === 'loading' })
    return m
  }, [ideas.status])

  const stageFailures = useMemo(() => {
    const m = {}
    OPEN_STAGES.forEach(k => { m[k] = ideas.status === 'error' })
    return m
  }, [ideas.status])

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="dash-ops" ref={opsRef}>

        {/* ── 1. cabeçalho contextual ───────────────────────────────────── */}
        <header className="ops-head">
          <div>
            <h1>Command center</h1>
            <p>Content production with AI agents, from idea to publication.</p>
          </div>
          <div className="ops-head-actions">
            <Link href="/ideias" className="btn btn-primary"><I.plus /> New idea</Link>
            <Link href="/videos/agendar" className="btn"><I.calendar /> Calendar</Link>
          </div>
        </header>

        {failed && <ErrorState title="Some data failed to load" message="Channels and ideas are needed to build the overview. Try again." onRetry={() => { channels.reload(); ideas.reload(); agents.reload() }} />}

        {/* ── 2. próximo passo + situação ───────────────────────────────────────────────────────────── */}
        <div className="ops-top">
          <section className={`ops-next is-${nextStep.tone}`} aria-labelledby="ops-next-title">
            <span className="ops-next-kicker">{nextStep.kicker}</span>
            <h2 id="ops-next-title">{nextStep.title}</h2>
            <p>{nextStep.body}</p>
            <Link href={nextStep.href} className="btn btn-primary">{nextStep.label}</Link>
          </section>

          <div className="ops-signals">
            <Signal
              icon={I.checkCircle}
              tone="good"
              label="Pending reviews"
              value={loading ? '…' : reviewCount}
              hint={reviewCount ? 'Need your approval' : 'Nothing waiting for you'}
              href="/ideias"
            />
            <Signal
              icon={I.bot}
              tone={agents.status === 'error' ? 'bad' : workingAgents.length ? 'accent' : 'idle'}
              label="Active agents"
              value={agents.status === 'loading' ? '…' : agents.status === 'error' ? '—' : workingAgents.length}
              hint={agents.status === 'error' ? 'Could not query' : workingAgents.length ? 'Ready to execute' : 'No agents configured'}
              href="/agentes"
            />
            <Signal
              icon={I.alert}
              tone="idle"
              label="Errors last 24h"
              value={agents.status === 'loading' ? '…' : agents.status === 'error' ? '—' : '?'}
              hint={agents.status === 'error' ? 'Not available now' : 'Unavailable — metric not collected by API'}
              href="/agentes"
            />
          </div>
        </div>

        {/* ── 3. pipeline operacional — timeline ciano-viridiano ───────────────────────────────────── */}
        <SectionCard
          title="Production pipeline"
          icon={I.layers}
          className="ops-pipeline"
           actions={<Link href="/ideias" className="sys-link">Open full board</Link>}
        >
          {loading && <Skeleton rows={2} />}
          {!loading && failed && <ErrorState title="Pipeline unavailable" message="Ideas did not arrive in time." onRetry={ideas.reload} />}
          {!loading && !failed && (
            <ol className="ops-stages cinematic-timeline">
              {STAGE_ORDER.map((stage, index) => {
                const count = pipelineStageMap[stage.key] || 0
                const isCurrent = stage.key === currentStageKey
                const isNext = stage.key === nextUpKey
                const tone = isCurrent ? 'is-active' : isNext ? 'is-accent' : (stage.key === 'revisao' && count ? 'is-warn' : stage.key === 'publicado' && count ? 'is-good' : count ? 'is-accent' : 'is-idle')
                const color = stage.color
                return (
                  <li key={stage.key} className={`ops-stage ${tone}`}>
                    <div className="ops-stage-line" style={{ borderColor: color }} aria-hidden="true" />
                    <div className="ops-stage-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                    <Link href={`/ideias?status=${stage.key}`} className="ops-stage-btn" title={stage.hint}>
                      <span className="ops-stage-index">{String(index + 1).padStart(2, '0')}</span>
                      <span className="ops-stage-icon"><stage.icon /></span>
                      <strong>{stage.label}</strong>
                      <span className="ops-stage-count">{count}</span>
                      <span className="ops-stage-hint">{stage.hint}</span>
                    </Link>
                    {index < STAGE_ORDER.length - 1 && <span className="ops-stage-arrow" aria-hidden="true"><I.chevronRight /></span>}
                  </li>
                )
              })}
            </ol>
          )}
        </SectionCard>

        {/* ── 4. produção em andamento — sequência editorial ──────────────────────────────────────────── */}
        <div className="ops-split">
          <SectionCard
            title="In production"
            icon={I.film}
            actions={<Link href="/edicao-video" className="sys-link">Open editor</Link>}
          >
            {loading && <Skeleton rows={3} />}
            {!loading && openIdeas.length === 0 && (
              <EmptyState
                icon={I.film}
                title="No videos in production"
                description='When an idea leaves the "Idea" stage, it appears here with its current stage and next step.'
                action={<Link href="/ideias" className="btn"><I.plus /> Create idea</Link>}
              />
            )}
            {!loading && openIdeas.length > 0 && (
              <ul className="ops-items cinematic-sequence">
                {openIdeas.slice(0, 5).map(idea => {
                  const fromIdx = STAGE_ORDER.findIndex(stage => stage.key === idea.status)
                  const progress = Math.round(((fromIdx >= 0 ? fromIdx + 1 : 1) / STAGE_ORDER.length) * 100)
                  const stage = STAGE_ORDER[fromIdx] || { label: idea.status, hint: '', icon: I.idea, color: '#a855f6' }
                  return (
                    <li key={idea.id}>
                      <span className="ops-item-av" aria-hidden="true">{idea.title?.slice(0, 1).toUpperCase() || '?'}</span>
                      <div className="ops-item-main">
                        <strong>{idea.title}</strong>
                        <small>{idea.channel?.name || mainChannel?.name || 'No linked channel'} · {stage.label || idea.status}</small>
                        <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Pipeline progress"><i style={{ width: `${progress}%` }} /></div>
                      </div>
                      <StatusBadge status={idea.status === 'revisao' ? 'scheduled' : 'generating'} kind="idea" />
                        <Link href="/ideias" className="sys-link">Open</Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="AI agents"
            icon={I.bot}
            actions={<Link href="/agentes" className="sys-link">Manage</Link>}
          >
            {agents.status === 'loading' && <Skeleton rows={3} />}
            {agents.status === 'error' && <ErrorState title="Agents unavailable" message="The agent query failed." onRetry={agents.reload} />}
            {agents.status === 'ready' && agents.data.length === 0 && (
              <EmptyState
                icon={I.bot}
                title="No agents configured"
                description="Agents handle scripts, voiceover and review. Create your first one and link it to a channel."
                action={<Link href="/agentes" className="btn"><I.plus /> Create agent</Link>}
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
                    <span className="ops-agent-meta">{agent.lastActivityAt ? relativeDate(agent.lastActivityAt) : 'Never ran'}</span>
                    <StatusBadge status={agent.status} />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        {/* ── 5. publicações + canais ───────────────────────────────────────────────────────────────── */}
        <div className="ops-split">
          <SectionCard
            title="Upcoming publications"
            icon={I.calendar}
            actions={<Link href="/videos/agendar" className="sys-link">Open schedule</Link>}
          >
            <EmptyState
              icon={I.calendar}
              title="No scheduled publications"
              description="Schedule a video in the editorial calendar to see its date, channel and status here."
              action={<Link href="/videos/agendar" className="btn"><I.calendar /> Schedule video</Link>}
            />
          </SectionCard>

          <SectionCard
            title="Channels"
            icon={I.channel}
            actions={<Link href="/canais" className="sys-link">View all</Link>}
          >
            {channels.status === 'loading' && <Skeleton rows={2} />}
            {channels.status === 'error' && <ErrorState title="Channels unavailable" message="We could not load the channels." onRetry={channels.reload} />}
            {channels.status === 'ready' && channels.data.length === 0 && (
              <EmptyState
                icon={I.channel}
                title="No channel connected yet"
                description="Add a YouTube, TikTok or Instagram channel to connect ideas, videos and publications."
                action={<Link href="/canais" className="btn btn-primary"><I.plus /> Connect channel</Link>}
              />
            )}
            {channels.status === 'ready' && channels.data.length > 0 && (
              <ul className="ops-channels">
                {channels.data.slice(0, 4).map(channel => (
                  <li key={channel.id}>
                    <span className="ops-item-av" aria-hidden="true">{channel.name?.slice(0, 1).toUpperCase()}</span>
                    <div>
                      <strong>{channel.name}</strong>
                        <small>{channel.niche || 'Niche not provided'}</small>
                    </div>
                    <StatusBadge status={channel.status} kind="channel" />
                    <Link href="/canais" className="sys-link">Open</Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="ops-footnote">Third-party metrics (views, subscribers) appear after a channel integration is connected.</p>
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

