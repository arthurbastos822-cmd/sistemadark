'use client'
import { useEffect, useState } from 'react'
import { I } from '@/components/Icons'
import { Modal, TextField, SelectField } from '@/components/system'
import { AGENT_ROLES, AGENT_STATUSES, AGENT_TONES, AI_MODELS, LANGUAGES, RESPONSE_FORMATS } from '@/lib/constants'
import { apiPost, apiPut, formatError } from '@/lib/client'

const empty = {
  name: '',
  role: 'Roteirista',
  description: '',
  channelId: '',
  objective: '',
  personality: '',
  tone: 'Profissional',
  language: 'pt-BR',
  model: 'auto',
  status: 'active',
  instructions: '',
  rules: '',
  allowedTopics: '',
  forbiddenTopics: '',
  responseFormat: 'Texto livre',
  rateLimit: '',
  notes: '',
  isPrimary: false,
}

function fromAgent(agent) {
  if (!agent) return { ...empty }
  return {
    ...empty,
    ...agent,
    channelId: agent.channelId || '',
    rateLimit: agent.rateLimit ?? '',
    isPrimary: Boolean(agent.isPrimary),
  }
}

export function AgentForm({ open, agent, channels, onClose, onSaved, notify }) {
  const [form, setForm] = useState(fromAgent(agent))
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (open) {
      setForm(fromAgent(agent))
      setErrors({})
    }
  }, [open, agent])

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

  const submit = async event => {
    event.preventDefault()
    const nextErrors = {}
    if (!form.name.trim()) nextErrors.name = 'Informe o nome do agente.'
    if (!form.instructions.trim()) nextErrors.instructions = 'As instruções principais são obrigatórias.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    const model = AI_MODELS.find(item => item.id === form.model)
    const payload = {
      name: form.name.trim(),
      role: form.role,
      description: form.description?.trim() || '',
      channelId: form.channelId || null,
      objective: form.objective?.trim() || '',
      personality: form.personality?.trim() || '',
      tone: form.tone,
      language: form.language,
      model: form.model,
      apiProvider: model?.provider || 'anthropic',
      status: form.status,
      instructions: form.instructions.trim(),
      rules: form.rules?.trim() || '',
      allowedTopics: form.allowedTopics?.trim() || '',
      forbiddenTopics: form.forbiddenTopics?.trim() || '',
      responseFormat: form.responseFormat,
      rateLimit: form.rateLimit === '' ? null : Number(form.rateLimit),
      notes: form.notes?.trim() || '',
      isPrimary: form.channelId ? Boolean(form.isPrimary) : false,
    }

    setSaving(true)
    try {
      const saved = agent
        ? await apiPut(`/api/agents/${agent.id}`, payload)
        : await apiPost('/api/agents', payload)
      notify(agent ? 'Agente atualizado' : 'Agente criado', saved.name)
      onSaved(saved)
      onClose()
    } catch (error) {
      notify('Não foi possível salvar', formatError(error), 'warn')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={agent ? 'Editar agente' : 'Novo agente de IA'}
      subtitle="As instruções ficam salvas no banco e são aplicadas em todas as conversas."
      wide
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={saving}>
            {saving ? <span className="spin" /> : <I.save />} {agent ? 'Salvar alterações' : 'Criar agente'}
          </button>
        </>
      )}
    >
      <form onSubmit={submit} className="video-form-grid">
        <TextField label="Nome do agente" required value={form.name} onChange={e => set('name', e.target.value)} placeholder="Ex.: Clara, roteirista do canal" error={errors.name} />
        <SelectField label="Função" value={form.role} onChange={e => set('role', e.target.value)} options={AGENT_ROLES} />
        <SelectField label="Canal associado" value={form.channelId} onChange={e => set('channelId', e.target.value)} placeholder="Sem canal" options={channels.map(channel => ({ id: channel.id, label: `${channel.name} · ${channel.platform || 'youtube'}` }))} hint="O agente herda o contexto do canal selecionado." />
        <SelectField label="Modelo de IA" value={form.model} onChange={e => set('model', e.target.value)} options={AI_MODELS.map(model => ({ id: model.id, label: model.label }))} hint="O modo Auto usa sua API FreeLLM. Sem chave configurada no servidor, o agente responde em modo demonstração." />
        <SelectField label="Tom de voz" value={form.tone} onChange={e => set('tone', e.target.value)} options={AGENT_TONES} />
        <SelectField label="Idioma" value={form.language} onChange={e => set('language', e.target.value)} options={LANGUAGES} />
        <SelectField label="Status" value={form.status} onChange={e => set('status', e.target.value)} options={AGENT_STATUSES} />
        <SelectField label="Formato de resposta" value={form.responseFormat} onChange={e => set('responseFormat', e.target.value)} options={RESPONSE_FORMATS} />
        <TextField className="is-full" as="textarea" rows={3} label="Descrição" value={form.description} onChange={e => set('description', e.target.value)} placeholder="O que este agente faz e para quem." />
        <TextField className="is-full" as="textarea" rows={3} label="Objetivo principal" value={form.objective} onChange={e => set('objective', e.target.value)} placeholder="Ex.: produzir roteiros envolventes para vídeos de true crime." />
        <TextField className="is-full" as="textarea" rows={5} label="Instruções principais" required value={form.instructions} onChange={e => set('instructions', e.target.value)} placeholder="Descreva o comportamento, o contexto e as regras permanentes deste agente." error={errors.instructions} />
        <TextField className="is-full" as="textarea" rows={3} label="Regras obrigatórias" value={form.rules} onChange={e => set('rules', e.target.value)} placeholder="Ex.: nunca citar nomes de vítimas; sempre indicar fontes." />
        <TextField label="Assuntos permitidos" value={form.allowedTopics} onChange={e => set('allowedTopics', e.target.value)} placeholder="Ex.: história, mistério, ciência" />
        <TextField label="Assuntos proibidos" value={form.forbiddenTopics} onChange={e => set('forbiddenTopics', e.target.value)} placeholder="Ex.: política, violência explícita" />
        <TextField as="textarea" rows={2} label="Personalidade" value={form.personality} onChange={e => set('personality', e.target.value)} placeholder="Ex.: curiosa, direta e bem-humorada." />
        <TextField type="number" min="0" label="Limite diário de mensagens" value={form.rateLimit} onChange={e => set('rateLimit', e.target.value)} placeholder="Sem limite" hint="Deixe vazio para não limitar." />
        <TextField className="is-full" as="textarea" rows={2} label="Notas internas" value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Observações visíveis apenas no painel." />
        {form.channelId && (
          <label className="field is-full" style={{ display: 'flex', alignItems: 'center', gap: 9, flexDirection: 'row' }}>
            <input type="checkbox" checked={form.isPrimary} onChange={e => set('isPrimary', e.target.checked)} />
            <span style={{ margin: 0 }}>Definir como agente principal deste canal</span>
          </label>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
