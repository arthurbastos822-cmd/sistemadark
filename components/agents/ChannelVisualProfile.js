'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { cx } from '@/lib/format';
import { apiGet, apiPut, apiPatch, apiDelete } from '@/lib/client';
import { I } from '@/components/Icons';
import {
  Modal,
  ConfirmDialog,
  TextField,
  SelectField,
  InfoNote,
  SectionCard,
} from '@/components/system';

const STYLE_OPTIONS = [
  { value: 'cartoon', label: 'Cartoon 3D' },
  { value: 'realistic', label: 'Realista' },
  { value: 'minimal', label: 'Minimalista' },
  { value: 'pixel', label: 'Pixel Art' },
  { value: 'clay', label: 'Clay/Argila' },
  { value: 'anime', label: 'Anime/Mangá' },
  { value: 'vector', label: 'Vetorial Flat' },
];

const EXPRESSION_OPTIONS = [
  { value: 'friendly', label: 'Amigável' },
  { value: 'professional', label: 'Profissional' },
  { value: 'energetic', label: 'Energético' },
  { value: 'calm', label: 'Calmo' },
  { value: 'curious', label: 'Curioso' },
  { value: 'confident', label: 'Confiantes' },
  { value: 'playful', label: 'Divertido' },
];

const CONTRAST_OPTIONS = [
  { value: 'low', label: 'Baixo (suave)' },
  { value: 'medium', label: 'Médio (equilibrado)' },
  { value: 'high', label: 'Alto (vibrante)' },
];

const ACCESSORY_OPTIONS = [
  'headphones', 'glasses', 'microphone', 'camera', 'clapperboard',
  'pen', 'notebook', 'tablet', 'controller', 'vr-headset',
  'hat', 'hoodie', 'jacket', 'badge', 'lanyard',
];

/**
 * ChannelVisualProfile - Componente para gerenciar perfil visual do canal
 */
export function ChannelVisualProfile({ channelId, agentId }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [formData, setFormData] = useState({
    preferredColors: ['#6366f1', '#8b5cf6', '#06b6d4'],
    preferredStyle: 'cartoon',
    preferredExpression: 'friendly',
    preferredAccessories: ['headphones', 'microphone'],
    contrastLevel: 'medium',
    avoidElements: ['sharp angles', 'dark colors', 'complex patterns'],
  });

  const loadProfile = useCallback(async () => {
    if (!channelId) return;
    setLoading(true);
    try {
      const res = await apiGet(`/api/channels/${channelId}/visual-profile`);
      if (res.ok && res.data?.profile) {
        const p = res.data.profile;
        setProfile(p);
        setFormData({
          preferredColors: p.preferredColors ? JSON.parse(p.preferredColors) : ['#6366f1', '#8b5cf6', '#06b6d4'],
          preferredStyle: p.preferredStyle || 'cartoon',
          preferredExpression: p.preferredExpression || 'friendly',
          preferredAccessories: p.preferredAccessories ? JSON.parse(p.preferredAccessories) : ['headphones', 'microphone'],
          contrastLevel: p.contrastLevel || 'medium',
          avoidElements: p.avoidElements ? JSON.parse(p.avoidElements) : ['sharp angles', 'dark colors', 'complex patterns'],
        });
      } else if (res.status === 404) {
        // Perfil não existe ainda - usa padrões
        setProfile(null);
      }
    } catch (err) {
      console.error('[ChannelVisualProfile] loadProfile:', err);
    } finally {
      setLoading(false);
    }
  }, [channelId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSave = async () => {
    if (!channelId) return;
    setSaving(true);
    setError(null);
    try {
      const payload = {
        preferredColors: formData.preferredColors,
        preferredStyle: formData.preferredStyle,
        preferredExpression: formData.preferredExpression,
        preferredAccessories: formData.preferredAccessories,
        contrastLevel: formData.contrastLevel,
        avoidElements: formData.avoidElements,
      };

      const res = await apiPut(`/api/channels/${channelId}/visual-profile`, payload);
      if (res.ok) {
        setProfile(res.data.profile);
        setEditing(false);
        setSuccess('Perfil visual salvo com sucesso');
      } else {
        setError('Erro ao salvar perfil visual');
      }
    } catch (err) {
      setError('Erro ao salvar perfil visual');
      console.error('[ChannelVisualProfile] handleSave:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!channelId) return;
    setSaving(true);
    try {
      const res = await apiDelete(`/api/channels/${channelId}/visual-profile`);
      if (res.ok) {
        setProfile(null);
        setFormData({
          preferredColors: ['#6366f1', '#8b5cf6', '#06b6d4'],
          preferredStyle: 'cartoon',
          preferredExpression: 'friendly',
          preferredAccessories: ['headphones', 'microphone'],
          contrastLevel: 'medium',
          avoidElements: ['sharp angles', 'dark colors', 'complex patterns'],
        });
        setEditing(false);
        setShowResetConfirm(false);
        setSuccess('Perfil visual resetado para padrões');
      } else {
        setError('Erro ao resetar perfil');
      }
    } catch (err) {
      setError('Erro ao resetar perfil');
      console.error('[ChannelVisualProfile] handleReset:', err);
    } finally {
      setSaving(false);
    }
  };

  const toggleColor = (color) => {
    setFormData(prev => {
      const colors = prev.preferredColors.includes(color)
        ? prev.preferredColors.filter(c => c !== color)
        : [...prev.preferredColors, color].slice(0, 6);
      return { ...prev, preferredColors: colors };
    });
  };

  const addColor = (e) => {
    const color = e.target.value;
    if (color && !formData.preferredColors.includes(color) && formData.preferredColors.length < 6) {
      setFormData(prev => ({ ...prev, preferredColors: [...prev.preferredColors, color] }));
      e.target.value = '';
    }
  };

  const toggleAccessory = (accessory) => {
    setFormData(prev => {
      const acc = prev.preferredAccessories.includes(accessory)
        ? prev.preferredAccessories.filter(a => a !== accessory)
        : [...prev.preferredAccessories, accessory];
      return { ...prev, preferredAccessories: acc };
    });
  };

  const addAvoidElement = (e) => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      const element = e.target.value.trim();
      if (!formData.avoidElements.includes(element)) {
        setFormData(prev => ({ ...prev, avoidElements: [...prev.avoidElements, element] }));
      }
      e.target.value = '';
    }
  };

  const removeAvoidElement = (element) => {
    setFormData(prev => ({ ...prev, avoidElements: prev.avoidElements.filter(e => e !== element) }));
  };

  const generatePromptSummary = () => {
    const parts = [];
    if (formData.preferredColors.length) {
      parts.push(`Cores: ${formData.preferredColors.join(', ')}`);
    }
    if (formData.preferredStyle) {
      parts.push(`Estilo: ${STYLE_OPTIONS.find(o => o.value === formData.preferredStyle)?.label || formData.preferredStyle}`);
    }
    if (formData.preferredExpression) {
      parts.push(`Expressão: ${EXPRESSION_OPTIONS.find(o => o.value === formData.preferredExpression)?.label || formData.preferredExpression}`);
    }
    if (formData.preferredAccessories.length) {
      parts.push(`Acessórios: ${formData.preferredAccessories.join(', ')}`);
    }
    if (formData.contrastLevel) {
      parts.push(`Contraste: ${CONTRAST_OPTIONS.find(o => o.value === formData.contrastLevel)?.label || formData.contrastLevel}`);
    }
    if (formData.avoidElements.length) {
      parts.push(`Evitar: ${formData.avoidElements.join(', ')}`);
    }
    return parts.join(' | ');
  };

  if (!channelId) return null;

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded bg-red-900/30 border border-red-700 text-red-200 text-sm flex items-center gap-2" role="alert">
          <I.alertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-200">
            <I.x className="w-4 h-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="p-3 rounded bg-green-900/30 border border-green-700 text-green-200 text-sm flex items-center gap-2" role="status">
          <I.checkCircle className="w-4 h-4 flex-shrink-0" />
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className="ml-auto text-green-400 hover:text-green-200">
            <I.x className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Resumo do perfil (modo leitura) */}
      {!editing && (
        <SectionCard title="Perfil Visual do Canal" subtitle={profile ? 'Configurado' : 'Usando padrões do sistema'}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="p-3 rounded-lg bg-neutral-800/50">
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Cores preferidas</p>
                <div className="flex flex-wrap gap-1">
                  {formData.preferredColors.map((color, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded text-xs font-mono"
                      style={{ backgroundColor: color + '33', borderColor: color, color }}
                    >
                      {color}
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-neutral-800/50">
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Estilo</p>
                <p className="font-medium text-neutral-100">
                  {STYLE_OPTIONS.find(o => o.value === formData.preferredStyle)?.label || formData.preferredStyle}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-neutral-800/50">
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Expressão</p>
                <p className="font-medium text-neutral-100">
                  {EXPRESSION_OPTIONS.find(o => o.value === formData.preferredExpression)?.label || formData.preferredExpression}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-neutral-800/50">
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Acessórios</p>
                <div className="flex flex-wrap gap-1">
                  {formData.preferredAccessories.map((acc, i) => (
                    <span key={i} className="px-2 py-0.5 rounded text-xs bg-neutral-700 text-neutral-300">
                      {acc}
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-neutral-800/50">
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Contraste</p>
                <p className="font-medium text-neutral-100">
                  {CONTRAST_OPTIONS.find(o => o.value === formData.contrastLevel)?.label || formData.contrastLevel}
                </p>
              </div>

              <div className="p-3 rounded-lg bg-neutral-800/50">
                <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Evitar</p>
                <div className="flex flex-wrap gap-1">
                  {formData.avoidElements.map((el, i) => (
                    <span key={i} className="px-2 py-0.5 rounded text-xs bg-red-500/20 text-red-300">
                      {el}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {profile && (
              <div className="pt-3 border-t border-neutral-700 grid gap-3 sm:grid-cols-3 text-sm">
                <div className="p-2 rounded bg-neutral-800/50 text-center">
                  <p className="text-neutral-500 text-xs uppercase tracking-wider">Likes</p>
                  <p className="font-bold text-green-400">{profile.totalLikes || 0}</p>
                </div>
                <div className="p-2 rounded bg-neutral-800/50 text-center">
                  <p className="text-neutral-500 text-xs uppercase tracking-wider">Dislikes</p>
                  <p className="font-bold text-red-400">{profile.totalDislikes || 0}</p>
                </div>
                <div className="p-2 rounded bg-neutral-800/50 text-center">
                  <p className="text-neutral-500 text-xs uppercase tracking-wider">Referências</p>
                  <p className="font-bold text-amber-400">{profile.totalReferences || 0}</p>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-neutral-700">
              <p className="text-xs text-neutral-500 mb-2">Resumo para prompts de geração:</p>
              <code className="block p-2 rounded bg-neutral-900 text-neutral-300 text-xs font-mono whitespace-pre-wrap">
                {generatePromptSummary()}
              </code>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditing(true)}
              >
                <I.edit className="w-4 h-4 mr-1" />
                Editar perfil
              </button>
              <button
                type="button"
                className="btn btn-ghost text-red-400 hover:text-red-300"
                onClick={() => setShowResetConfirm(true)}
              >
                <I.refreshCw className="w-4 h-4 mr-1" />
                Resetar para padrões
              </button>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Formulário de edição */}
      {editing && (
        <SectionCard title="Editar Perfil Visual" subtitle="Preferências aprendidas para geração de avatares">
          <div className="space-y-4">
            {/* Cores */}
            <div>
              <label className="block text-sm text-neutral-400 mb-2">Cores preferidas (máx. 6)</label>
              <div className="flex flex-wrap gap-2 mb-2">
                {formData.preferredColors.map((color, i) => (
                  <span
                    key={i}
                    className="flex items-center gap-1 px-3 py-1 rounded bg-neutral-700 text-sm"
                    style={{ borderColor: color }}
                  >
                    <span
                      className="w-4 h-4 rounded"
                      style={{ backgroundColor: color }}
                    />
                    {color}
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({
                        ...prev,
                        preferredColors: prev.preferredColors.filter((_, idx) => idx !== i)
                      }))}
                      className="text-neutral-500 hover:text-red-400"
                    >
                      <I.x className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="color"
                  className="w-10 h-10 rounded border border-neutral-600 cursor-pointer"
                  onChange={addColor}
                  aria-label="Adicionar cor"
                />
                <input
                  type="text"
                  className="input flex-1"
                  placeholder="#hex ou nome da cor"
                  onKeyDown={(e) => e.key === 'Enter' && addColor(e)}
                  aria-label="Adicionar cor por nome/hex"
                />
              </div>
              <p className="text-xs text-neutral-500 mt-1">
                Clique no seletor de cor ou digite o código hex (ex: #6366f1). Máximo 6 cores.
              </p>
            </div>

            {/* Estilo, Expressão, Contraste */}
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField
                label="Estilo visual"
                value={formData.preferredStyle}
                onChange={(e) => setFormData(prev => ({ ...prev, preferredStyle: e.target.value }))}
                options={STYLE_OPTIONS}
              />

              <SelectField
                label="Expressão padrão"
                value={formData.preferredExpression}
                onChange={(e) => setFormData(prev => ({ ...prev, preferredExpression: e.target.value }))}
                options={EXPRESSION_OPTIONS}
              />

              <SelectField
                label="Nível de contraste"
                value={formData.contrastLevel}
                onChange={(e) => setFormData(prev => ({ ...prev, contrastLevel: e.target.value }))}
                options={CONTRAST_OPTIONS}
              />
            </div>

            {/* Acessórios */}
            <div>
              <label className="block text-sm text-neutral-400 mb-2">Acessórios preferidos</label>
              <div className="flex flex-wrap gap-2">
                {ACCESSORY_OPTIONS.map((acc) => (
                  <label
                    key={acc}
                    className={cx(
                      'inline-flex items-center gap-1 px-3 py-1.5 rounded border text-sm cursor-pointer transition-colors',
                      formData.preferredAccessories.includes(acc)
                        ? 'border-primary-500 bg-primary-500/10 text-primary-300'
                        : 'border-neutral-600 text-neutral-300 hover:border-neutral-400'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={formData.preferredAccessories.includes(acc)}
                      onChange={() => toggleAccessory(acc)}
                      className="rounded border-neutral-600 text-primary-500 focus:ring-primary-500"
                    />
                    {acc}
                  </label>
                ))}
              </div>
            </div>

            {/* Elementos a evitar */}
            <div>
              <label className="block text-sm text-neutral-400 mb-2">Elementos a evitar nos avatares</label>
              <div className="flex flex-wrap gap-2 mb-2">
                {formData.avoidElements.map((el) => (
                  <span
                    key={el}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-500/20 text-red-300 text-sm border border-red-500/30"
                  >
                    {el}
                    <button
                      type="button"
                      onClick={() => removeAvoidElement(el)}
                      className="hover:text-red-100"
                    >
                      <I.x className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <input
                type="text"
                className="input"
                placeholder="Digite e pressione Enter para adicionar (ex: sharp angles, dark colors...)"
                onKeyDown={addAvoidElement}
                aria-label="Adicionar elemento a evitar"
              />
            </div>

            {/* Preview do prompt */}
            <div className="p-3 rounded-lg bg-neutral-800/50 border border-neutral-700">
              <p className="text-xs text-neutral-500 mb-1">Preview do resumo enviado aos prompts de geração:</p>
              <code className="block text-neutral-300 text-xs font-mono whitespace-pre-wrap">
                {generatePromptSummary()}
              </code>
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <>
                    <I.loader className="w-4 h-4 animate-spin mr-2" />
                    Salvando...
                  </>
                ) : (
                  'Salvar perfil'
                )}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditing(false)}
                disabled={saving}
              >
                Cancelar
              </button>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Confirmação de reset */}
      <ConfirmDialog
        open={showResetConfirm}
        title="Resetar perfil visual?"
        message="Isso removerá todas as preferências aprendidas (cores, estilo, acessórios, feedbacks) e voltará aos padrões do sistema. Esta ação não pode ser desfeita."
        confirmLabel="Resetar"
        danger
        busy={saving}
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={handleReset}
      />
    </div>
  );
}

export default ChannelVisualProfile;