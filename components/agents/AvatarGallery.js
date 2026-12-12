'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { cx } from '@/lib/format';
import { apiGet, apiPost, apiPatch, apiDelete } from '@/lib/client';
import { I } from '@/components/Icons';
import { Modal, ConfirmDialog, TextField, SelectField, EmptyState, InfoNote } from '@/components/system';
import { AgentAvatar } from './AgentAvatar';

const STYLE_OPTIONS = [
  { value: 'leader', label: 'Líder/Orquestrador' },
  { value: 'creative', label: 'Criativo/Roteiro' },
  { value: 'audio', label: 'Áudio/Narração' },
  { value: 'video', label: 'Vídeo/Edição' },
  { value: 'image', label: 'Imagem/Thumbnail' },
  { value: 'analysis', label: 'Análise/SEO' },
  { value: 'custom', label: 'Personalizado' },
];

const SOURCE_LABELS = {
  'ai-generated': 'Gerado por IA',
  'user-upload': 'Upload manual',
  'api-provider': 'Provedor externo',
  'local-asset': 'Pacote local',
};

const STYLE_LABELS = {
  leader: 'Líder',
  creative: 'Criativo',
  audio: 'Áudio',
  video: 'Vídeo',
  image: 'Imagem',
  analysis: 'Análise',
  custom: 'Personalizado',
};

/**
 * AvatarGallery - Modal de galeria de avatares do agente
 */
export function AvatarGallery({
  agentId,
  agentName,
  agentRole,
  isOpen,
  onClose,
  onAvatarSelect,
}) {
  const [avatars, setAvatars] = useState([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedAvatarId, setSelectedAvatarId] = useState(null);
  const [showGenerateForm, setShowGenerateForm] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [generateForm, setGenerateForm] = useState({
    count: 4,
    userInstruction: '',
    style: '',
  });
  const [variationFor, setVariationFor] = useState(null);
  const [variationInstruction, setVariationInstruction] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Carrega avatares do agente
  const loadAvatars = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet(`/api/agents/${agentId}/avatars`);
      if (res?.avatars) {
        setAvatars(res.avatars);
        const selected = res.avatars.find(a => a.isSelected);
        if (selected) setSelectedAvatarId(selected.id);
      }
    } catch (err) {
      setError('Erro ao carregar avatares');
      console.error('[AvatarGallery] loadAvatars:', err);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    if (isOpen) {
      loadAvatars();
    }
  }, [isOpen, loadAvatars]);

  // Seleciona avatar
  const handleSelect = async (avatar) => {
    if (avatar.id === selectedAvatarId) return;
    
    try {
      await apiPatch(`/api/agents/${agentId}/avatars/${avatar.id}`, {
        isSelected: true,
      });
      setAvatars(prev => prev.map(a => ({
        ...a,
        isSelected: a.id === avatar.id,
      })));
      setSelectedAvatarId(avatar.id);
      setSuccess('Avatar selecionado com sucesso');
      onAvatarSelect?.(avatar);
    } catch (err) {
      setError('Erro ao selecionar avatar');
      console.error('[AvatarGallery] handleSelect:', err);
    }
  };

  // Gera galeria com IA
  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await apiPost(`/api/agents/${agentId}/avatars/generate`, {
        count: generateForm.count,
        userInstruction: generateForm.userInstruction || undefined,
        style: generateForm.style || undefined,
      });
      setAvatars(res.avatars || []);
      const selected = (res.avatars || []).find(a => a.isSelected);
      if (selected) setSelectedAvatarId(selected.id);
      setShowGenerateForm(false);
      setGenerateForm({ count: 4, userInstruction: '', style: '' });
      setSuccess(
        res.generated
          ? `Galeria gerada com ${(res.avatars || []).length} opções`
          : `Pacote local aplicado: ${(res.avatars || []).length} opções (sem provedor de IA configurado)`
      );
    } catch (err) {
      setError('Erro ao gerar galeria');
      console.error('[AvatarGallery] handleGenerate:', err);
    } finally {
      setGenerating(false);
    }
  };

  // Gera variação
  const openVariation = (avatar) => {
    setVariationFor(avatar);
    setVariationInstruction('');
  };

  const runVariation = async () => {
    if (!variationFor) return;
    const avatar = variationFor;
    setGenerating(true);
    try {
      const res = await apiPost(`/api/agents/${agentId}/avatars/${avatar.id}/variation`, {
        userInstruction: variationInstruction || undefined,
        count: 2,
      });
      setAvatars(prev => [...(res.avatars || []), ...prev]);
      setSuccess(res.generated ? 'Variações geradas' : 'Variações do pacote local adicionadas');
      setVariationFor(null);
    } catch (err) {
      setError('Erro ao gerar variação');
      console.error('[AvatarGallery] runVariation:', err);
    } finally {
      setGenerating(false);
    }
  };

  // Upload manual
  const handleUpload = async (file) => {
    if (!file) return;
    
    // Validações client-side
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setError('Formato inválido. Use PNG, JPG ou WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Arquivo muito grande. Máximo 5MB.');
      return;
    }

    setUploading(true);
    try {
      // 1. Faz upload do arquivo
      const formData = new FormData();
      formData.append('file', file);
      formData.append('agentId', agentId);
      formData.append('name', `${agentName} - Upload`);
      formData.append('style', generateForm.style || 'custom');
      formData.append('isSelected', 'false');

      const uploadRes = await fetch('/api/uploads/avatars', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) throw new Error(uploadData.message || 'Erro no upload');

      // 2. Cria registro do avatar
      const res = await apiPost(`/api/agents/${agentId}/avatars`, {
        name: `${agentName} - Upload`,
        imageUrl: uploadData.imageUrl,
        source: 'user-upload',
        style: generateForm.style || 'custom',
        isSelected: false,
      });

      await loadAvatars();
      setShowUpload(false);
      setSuccess('Avatar enviado com sucesso');
    } catch (err) {
      setError(err.message || 'Erro ao fazer upload');
      console.error('[AvatarGallery] handleUpload:', err);
    } finally {
      setUploading(false);
    }
  };

  // Exclui avatar
  const handleDelete = async (avatar) => {
    if (avatar.isSelected && !deleteConfirm) {
      setDeleteConfirm(avatar.id);
      return;
    }

    try {
      await apiDelete(`/api/agents/${agentId}/avatars/${avatar.id}`);
      setAvatars(prev => prev.filter(a => a.id !== avatar.id));
      if (avatar.isSelected) setSelectedAvatarId(null);
      setSuccess('Avatar excluído');
    } catch (err) {
      setError('Erro ao excluir avatar');
      console.error('[AvatarGallery] handleDelete:', err);
    }
  };

  // Feedback visual (like/dislike/reference)
  const handleFeedback = async (avatar, action) => {
    try {
      await apiPost(`/api/agents/${agentId}/avatars/${avatar.id}/feedback`, {
        action,
      });
      const messages = {
        like: 'Obrigado! Sua preferência foi registrada.',
        dislike: 'Registrado. Vamos melhorar nas próximas gerações.',
        reference: 'Marcado como referência para futuras gerações.',
      };
      setSuccess(messages[action]);
    } catch (err) {
      console.error('[AvatarGallery] handleFeedback:', err);
      setError('Erro ao registrar feedback');
    }
  };

  if (!isOpen) return null;

  const selectedAvatar = avatars.find(a => a.id === selectedAvatarId);

  return (
    <Modal
      title={`Galeria de Avatares — ${agentName}`}
      subtitle={agentRole}
      open={isOpen}
      onClose={onClose}
      size="xl"
      footer={
        <div className="flex items-center justify-between w-full">
          <button
            type="button"
            className="btn btn-ghost text-sm"
            onClick={onClose}
          >
            Fechar
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-4 p-3 rounded bg-red-900/30 border border-red-700 text-red-200 text-sm flex items-center gap-2" role="alert">
          <I.alertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-200">
            <I.x className="w-4 h-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 rounded bg-green-900/30 border border-green-700 text-green-200 text-sm flex items-center gap-2" role="status">
          <I.checkCircle className="w-4 h-4 flex-shrink-0" />
          <span>{success}</span>
          <button onClick={() => setSuccess(null)} className="ml-auto text-green-400 hover:text-green-200">
            <I.x className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Ações principais */}
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowGenerateForm(true)}
          disabled={generating}
        >
          {generating ? (
            <>
              <I.loader className="w-4 h-4 animate-spin mr-2" />
              Gerando...
            </>
          ) : (
            <>
              <I.sparkles className="w-4 h-4 mr-2" />
              Gerar galeria com IA
            </>
          )}
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setShowUpload(true)}
          disabled={uploading}
        >
          {uploading ? (
            <>
              <I.loader className="w-4 h-4 animate-spin mr-2" />
              Enviando...
            </>
          ) : (
            <>
              <I.upload className="w-4 h-4 mr-2" />
              Fazer upload
            </>
          )}
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setShowGenerateForm(false)}
        >
          <I.plus className="w-4 h-4 mr-2" />
          Gerar mais opções
        </button>
      </div>

      {/* Variação de um avatar específico */}
      {variationFor && (
        <div className="mb-4 p-4 rounded-lg bg-neutral-800/50 border border-neutral-700">
          <h4 className="mb-2 font-medium text-neutral-100 text-sm">
            Gerar variação de “{variationFor.name}”
          </h4>
          <TextField
            as="input"
            placeholder="Instruções para a variação (opcional). Ex: mais cores vivas, expressão diferente…"
            value={variationInstruction}
            onChange={(e) => setVariationInstruction(e.target.value)}
          />
          <div className="flex gap-2 mt-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={runVariation}
              disabled={generating}
            >
              {generating ? 'Gerando…' : 'Gerar 2 variações'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setVariationFor(null)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Formulário de geração */}
      {showGenerateForm && (
        <div className="mb-4 p-4 rounded-lg bg-neutral-800/50 border border-neutral-700">
          <h4 className="mb-3 font-medium text-neutral-100">Gerar nova galeria</h4>
          
          <div className="grid gap-3 sm:grid-cols-2 mb-3">
            <SelectField
              label="Quantidade"
              value={generateForm.count}
              onChange={(e) => setGenerateForm(prev => ({ ...prev, count: parseInt(e.target.value) }))}
              options={[
                { value: 4, label: '4 opções' },
                { value: 5, label: '5 opções' },
                { value: 6, label: '6 opções' },
              ]}
            />
            <SelectField
              label="Estilo visual"
              value={generateForm.style}
              onChange={(e) => setGenerateForm(prev => ({ ...prev, style: e.target.value }))}
              options={STYLE_OPTIONS}
              placeholder="Auto (baseado na função)"
            />
          </div>

          <TextField
            label="Instruções personalizadas (opcional)"
            placeholder="Ex: Quero um bonequinho futurista, simpático, com cores roxas e azuis"
            value={generateForm.userInstruction}
            onChange={(e) => setGenerateForm(prev => ({ ...prev, userInstruction: e.target.value }))}
            rows={2}
            className="mb-3"
          />

          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-primary flex-1"
              onClick={handleGenerate}
              disabled={generating}
            >
              Gerar {generateForm.count} opções
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowGenerateForm(false)}
            >
              Cancelar
            </button>
          </div>

          <InfoNote>
            A geração de imagens requer configuração de API externa (OpenAI DALL-E, Replicate, etc.).
            Se não configurado, use o botão "Fazer upload" para adicionar imagens manualmente.
          </InfoNote>
        </div>
      )}

      {/* Upload manual */}
      {showUpload && (
        <div className="mb-4 p-4 rounded-lg bg-neutral-800/50 border border-neutral-700">
          <h4 className="mb-3 font-medium text-neutral-100">Upload de avatar</h4>
          
          <div className="mb-3">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => e.target.files[0] && handleUpload(e.target.files[0])}
              className="sr-only"
              id="avatar-upload"
              disabled={uploading}
            />
            <label
              htmlFor="avatar-upload"
              className={cx(
                'block p-6 rounded-lg border-2 border-dashed text-center cursor-pointer transition-colors',
                'border-neutral-600 hover:border-primary-500 hover:bg-neutral-800/50',
                uploading && 'opacity-50 cursor-not-allowed'
              )}
            >
              <I.upload className="w-10 h-10 mx-auto mb-2 text-neutral-500" />
              <p className="text-neutral-300">Clique ou arraste um arquivo (PNG, JPG, WebP — máx. 5MB)</p>
              <p className="text-xs text-neutral-500 mt-1">A imagem será redimensionada para 512x512px</p>
            </label>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-secondary flex-1"
              onClick={() => setShowUpload(false)}
              disabled={uploading}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Galeria de avatares */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-3 rounded-lg bg-neutral-800/50 animate-pulse">
              <div className="w-full aspect-square rounded-lg bg-neutral-700 mb-2" />
              <div className="h-4 w-3/4 rounded bg-neutral-700" />
              <div className="h-3 w-1/2 rounded bg-neutral-700 mt-1" />
            </div>
          ))
        ) : avatars.length === 0 ? (
          <div className="col-span-full">
            <EmptyState
              icon={I.image}
              title="Nenhum avatar ainda"
              description="Gere uma galeria com IA ou faça upload de uma imagem para começar."
              action={<button type="button" className="btn btn-primary" onClick={() => setShowGenerateForm(true)}><I.plus /> Gerar galeria com IA</button>}
            />
          </div>
        ) : (
          avatars.map((avatar) => (
            <AvatarCard
              key={avatar.id}
              avatar={avatar}
              isSelected={avatar.id === selectedAvatarId}
              onSelect={() => handleSelect(avatar)}
              onVariation={() => openVariation(avatar)}
              onDelete={() => handleDelete(avatar)}
              onFeedback={handleFeedback}
              deleting={deleteConfirm === avatar.id}
              onConfirmDelete={() => handleDelete(avatar)}
              onCancelDelete={() => setDeleteConfirm(null)}
            />
          ))
        )}
      </div>

      {/* Perfil visual do canal */}
      <ChannelVisualProfileSection agentId={agentId} />
    </Modal>
  );
}

/**
 * Card individual de avatar na galeria
 */
function AvatarCard({
  avatar,
  isSelected,
  onSelect,
  onVariation,
  onDelete,
  onFeedback,
  deleting,
  onConfirmDelete,
  onCancelDelete,
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className={cx(
        'relative group p-3 rounded-xl border transition-all duration-200',
        'bg-neutral-800/50',
        isSelected
          ? 'border-primary-500 bg-primary-500/10 ring-2 ring-primary-500/20'
          : 'border-neutral-700 hover:border-neutral-500',
        deleting && 'opacity-50'
      )}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Badge de selecionado */}
      {isSelected && (
        <div className="absolute -top-2 -right-2 z-10">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500 text-white text-[10px] font-medium">
            <I.check className="w-3 h-3" />
            Ativo
          </span>
        </div>
      )}

      {/* Badge de origem */}
      <div className="absolute top-2 left-2 z-10 flex gap-1">
        <span className={cx(
          'px-1.5 py-0.5 rounded text-[9px] font-medium uppercase',
          avatar.source === 'ai-generated' && 'bg-purple-500/20 text-purple-300',
          avatar.source === 'user-upload' && 'bg-blue-500/20 text-blue-300',
          avatar.source === 'api-provider' && 'bg-amber-500/20 text-amber-300',
          avatar.source === 'local-asset' && 'bg-teal-500/20 text-teal-300',
        )}>
          {SOURCE_LABELS[avatar.source] || avatar.source}
        </span>
        <span className={cx(
          'px-1.5 py-0.5 rounded text-[9px] font-medium uppercase',
          'bg-neutral-700 text-neutral-300'
        )}>
          {STYLE_LABELS[avatar.style] || avatar.style}
        </span>
      </div>

      {/* Imagem do avatar */}
      <div className="relative aspect-square rounded-lg overflow-hidden mb-3 bg-neutral-700">
        <AgentAvatar
          src={avatar.imageUrl}
          name={avatar.name}
          size="xl"
          className="w-full h-full"
        />
        
        {/* Overlay de ações no hover */}
        <div className={cx(
          'absolute inset-0 flex items-center justify-center gap-2 opacity-0 transition-opacity',
          'bg-black/60 backdrop-blur-sm',
          hovered && 'opacity-100'
        )}>
          {!isSelected && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onSelect}
              title="Selecionar este avatar"
            >
              <I.check className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onVariation}
            title="Gerar variação"
            disabled={deleting}
          >
            <I.gitBranch className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm text-blue-300 hover:text-blue-100"
            onClick={() => onFeedback(avatar, 'like')}
            title="Gostei — usar como referência"
          >
            <I.heart className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm text-neutral-400 hover:text-red-300"
            onClick={() => onFeedback(avatar, 'dislike')}
            title="Não gostei"
          >
            <I.heartOff className="w-4 h-4" />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm text-amber-300 hover:text-amber-100"
            onClick={() => onFeedback(avatar, 'reference')}
            title="Usar como referência"
          >
            <I.bookmark className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Info do avatar */}
      <div className="space-y-1">
        <h5 className="font-medium text-neutral-100 truncate" title={avatar.name}>
          {avatar.name}
        </h5>
        <div className="flex items-center gap-2 text-xs text-neutral-500">
          <span className="truncate">{avatar.style}</span>
          {avatar.prompt && (
            <button
              type="button"
              className="btn btn-ghost btn-xs p-0 hover:text-neutral-300"
              title={avatar.prompt}
            >
              <I.fileText className="w-3 h-3" />
            </button>
          )}
        </div>
        <div className="text-[10px] text-neutral-600">
          {new Date(avatar.createdAt).toLocaleDateString('pt-BR')}
        </div>
      </div>

      {/* Confirmação de exclusão */}
      {deleting && (
        <div className="mt-3 p-3 rounded-lg bg-red-900/30 border border-red-700">
          <p className="text-sm text-red-200 mb-2">
            Excluir "{avatar.name}"? {avatar.isSelected && '⚠️ Este é o avatar ativo.'}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-danger btn-sm flex-1"
              onClick={onConfirmDelete}
            >
              Confirmar exclusão
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm flex-1"
              onClick={onCancelDelete}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Seção de perfil visual do canal
 */
function ChannelVisualProfileSection({ agentId }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({
    preferredColors: [],
    preferredStyle: 'cartoon',
    preferredExpression: 'friendly',
    preferredAccessories: [],
    contrastLevel: 'medium',
    avoidElements: [],
  });

  // Carregar perfil do canal via agent
  useEffect(() => {
    let mounted = true;
    async function loadProfile() {
      try {
        const agent = await apiGet(`/api/agents/${agentId}`);
        if (!agent?.channelId) return;

        const data = await apiGet(`/api/channels/${agent.channelId}/visual-profile`).catch(() => null);
        if (mounted && data) {
          setProfile(data);
          setFormData({
            preferredColors: data.preferredColors || [],
            preferredStyle: data.preferredStyle || 'cartoon',
            preferredExpression: data.preferredExpression || 'friendly',
            preferredAccessories: data.preferredAccessories || [],
            contrastLevel: data.contrastLevel || 'medium',
            avoidElements: data.avoidElements || [],
          });
        }
      } catch (err) {
        console.error('[ChannelVisualProfileSection] Erro ao carregar:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadProfile();
    return () => { mounted = false; };
  }, [agentId]);

  const handleSave = async () => {
    try {
      const agent = await apiGet(`/api/agents/${agentId}`);
      if (!agent?.channelId) return;

      const data = await apiPatch(`/api/channels/${agent.channelId}/visual-profile`, formData);
      setProfile(data);
      setEditing(false);
    } catch (err) {
      console.error('[ChannelVisualProfileSection] Erro ao salvar:', err);
    }
  };

  const handleReset = async () => {
    try {
      const agent = await apiGet(`/api/agents/${agentId}`);
      if (!agent?.channelId) return;

      const data = await apiDelete(`/api/channels/${agent.channelId}/visual-profile`);
      setProfile(data);
      setFormData({
        preferredColors: data.preferredColors || [],
        preferredStyle: data.preferredStyle || 'cartoon',
        preferredExpression: data.preferredExpression || 'friendly',
        preferredAccessories: data.preferredAccessories || [],
        contrastLevel: data.contrastLevel || 'medium',
        avoidElements: data.avoidElements || [],
      });
    } catch (err) {
      console.error('[ChannelVisualProfileSection] Erro ao resetar:', err);
    }
  };

  if (loading) {
    return (
      <div className="mt-6 pt-6 border-t border-neutral-700">
        <div className="animate-pulse space-y-3">
          <div className="h-6 w-48 bg-neutral-800/50 rounded" />
          <div className="grid gap-2 sm:grid-cols-4">
            {[1,2,3,4].map(i => <div key={i} className="p-3 rounded-lg bg-neutral-800/50"><div className="h-4 w-24 bg-neutral-700 rounded mb-1"/><div className="h-6 w-16 bg-neutral-700 rounded"/></div>)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 pt-6 border-t border-neutral-700">
      <h4 className="mb-3 font-medium text-neutral-100 flex items-center gap-2">
        <I.palette className="w-5 h-5 text-primary-400" />
        Perfil Visual do Canal
      </h4>
      <InfoNote>
        O perfil visual aprende com seus feedbacks (Gostei/Não gostei/Referência) para melhorar
        futuras gerações de avatares. Cores, estilo, expressão e acessórios preferidos são
        incorporados automaticamente aos prompts de geração.
      </InfoNote>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-sm">
        <div className="p-3 rounded-lg bg-neutral-800/50">
          <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Cores preferidas</p>
          <p className="font-mono text-neutral-300">
            {profile?.preferredColors?.length
              ? profile.preferredColors.join(', ')
              : '—'}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-neutral-800/50">
          <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Estilo</p>
          <p className="font-medium text-neutral-100 capitalize">{profile?.preferredStyle || 'cartoon'}</p>
        </div>
        <div className="p-3 rounded-lg bg-neutral-800/50">
          <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Expressão</p>
          <p className="font-medium text-neutral-100 capitalize">{profile?.preferredExpression || 'friendly'}</p>
        </div>
        <div className="p-3 rounded-lg bg-neutral-800/50">
          <p className="text-neutral-500 text-xs uppercase tracking-wider mb-1">Contraste</p>
          <p className="font-medium text-neutral-100 capitalize">{profile?.contrastLevel || 'medium'}</p>
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className={cx('btn btn-ghost btn-sm', editing && 'bg-primary-500/20')}
          onClick={() => setEditing(!editing)}
        >
          <I.palette className="w-4 h-4 mr-1" />
          {editing ? 'Cancelar' : 'Editar perfil'}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm text-red-400 hover:text-red-300"
          onClick={handleReset}
          disabled={editing}
        >
          <I.refreshCw className="w-4 h-4 mr-1" />
          Resetar perfil
        </button>
      </div>

      {editing && (
        <div className="mt-4 space-y-4 p-4 rounded-lg bg-neutral-800/50 border border-neutral-700">
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Cores preferidas (hex, separadas por vírgula)</label>
            <TextField
              value={formData.preferredColors.join(', ')}
              onChange={(e) => setFormData(prev => ({ ...prev, preferredColors: e.target.value.split(',').map(c => c.trim()).filter(Boolean) }))}
              placeholder="#6366f1, #8b5cf6, #06b6d4"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Estilo preferido"
              value={formData.preferredStyle}
              onChange={(e) => setFormData(prev => ({ ...prev, preferredStyle: e.target.value }))}
              options={[
                { value: 'cartoon', label: 'Cartoon 3D' },
                { value: 'realistic', label: 'Realista' },
                { value: 'minimal', label: 'Minimalista' },
                { value: 'pixel', label: 'Pixel Art' },
                { value: 'clay', label: 'Clay/Argila' },
              ]}
            />
            <SelectField
              label="Expressão preferida"
              value={formData.preferredExpression}
              onChange={(e) => setFormData(prev => ({ ...prev, preferredExpression: e.target.value }))}
              options={[
                { value: 'friendly', label: 'Amigável' },
                { value: 'professional', label: 'Profissional' },
                { value: 'energetic', label: 'Energético' },
                { value: 'calm', label: 'Calmo' },
                { value: 'curious', label: 'Curioso' },
              ]}
            />
            <SelectField
              label="Contraste"
              value={formData.contrastLevel}
              onChange={(e) => setFormData(prev => ({ ...prev, contrastLevel: e.target.value }))}
              options={[
                { value: 'low', label: 'Baixo' },
                { value: 'medium', label: 'Médio' },
                { value: 'high', label: 'Alto' },
              ]}
            />
            <TextField
              label="Acessórios preferidos (separados por vírgula)"
              value={formData.preferredAccessories.join(', ')}
              onChange={(e) => setFormData(prev => ({ ...prev, preferredAccessories: e.target.value.split(',').map(c => c.trim()).filter(Boolean) }))}
              placeholder="headphones, glasses, microphone"
            />
          </div>
          <div>
            <label className="block text-xs text-neutral-400 mb-1">Elementos a evitar (separados por vírgula)</label>
            <TextField
              value={formData.avoidElements.join(', ')}
              onChange={(e) => setFormData(prev => ({ ...prev, avoidElements: e.target.value.split(',').map(c => c.trim()).filter(Boolean) }))}
              placeholder="sharp angles, dark colors, complex patterns"
            />
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={handleSave}>
              <I.save className="w-4 h-4 mr-1" />
              Salvar
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default AvatarGallery;