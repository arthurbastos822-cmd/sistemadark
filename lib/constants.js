export const PLATFORMS = [
  { id: 'youtube', label: 'YouTube', icon: 'youtube', color: '#FF0000', category: 'video' },
  { id: 'tiktok', label: 'TikTok', icon: 'tiktok', color: '#000000', category: 'video' },
  { id: 'instagram', label: 'Instagram', icon: 'instagram', color: '#E1306C', category: 'video' },
  { id: 'kwai', label: 'Kwai', icon: 'kwai', color: '#FF6B00', category: 'video' },
];

export const PLATFORM_MAP = {
  youtube: { id: 'youtube', label: 'YouTube', icon: 'youtube', color: '#FF0000' },
  tiktok: { id: 'tiktok', label: 'TikTok', icon: 'tiktok', color: '#000000' },
  instagram: { id: 'instagram', label: 'Instagram', icon: 'instagram', color: '#E1306C' },
  kwai: { id: 'kwai', label: 'Kwai', icon: 'kwai', color: '#FF6B00' },
};

export const CHANNEL_STATUSES = [
  { id: 'active', label: 'Ativo' },
  { id: 'inactive', label: 'Inativo' },
  { id: 'pending', label: 'Pendente' },
  { id: 'error', label: 'Erro' },
];

export const AGENT_STATUSES = [
  { id: 'active', label: 'Ativo' },
  { id: 'inactive', label: 'Inativo' },
  { id: 'draft', label: 'Rascunho' },
];

export const AGENT_ROLES = [
  { id: 'analyst', label: 'Analista' },
  { id: 'writer', label: 'Redator' },
  { id: 'strategist', label: 'Estrategista' },
  { id: 'creative', label: 'Criativo' },
  { id: 'support', label: 'Suporte' },
  { id: 'custom', label: 'Personalizado' },
];

export const AGENT_TONES = [
  { id: 'professional', label: 'Profissional' },
  { id: 'casual', label: 'Casual' },
  { id: 'friendly', label: 'Amigável' },
  { id: 'authoritative', label: 'Autoritativo' },
  { id: 'playful', label: 'Descontraído' },
  { id: 'empathetic', label: 'Empático' },
];

export const LANGUAGES = [
  { id: 'pt-BR', label: 'Português (Brasil)' },
  { id: 'en-US', label: 'English (US)' },
  { id: 'es', label: 'Español' },
  { id: 'fr', label: 'Français' },
  { id: 'de', label: 'Deutsch' },
  { id: 'it', label: 'Italiano' },
];

export const AI_MODELS = [
  { id: 'claude-3-5-sonnet-latest', label: 'Claude 3.5 Sonnet', provider: 'anthropic' },
  { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku', provider: 'anthropic' },
  { id: 'claude-3-opus-latest', label: 'Claude 3 Opus', provider: 'anthropic' },
  { id: 'mock-local', label: 'Modo demonstração (sem API)', provider: 'mock' },
  { id: 'auto', label: 'FreeLLM · Auto (roteador escolhe o modelo)', provider: 'freellm api' },
];

export const RESPONSE_FORMATS = [
  { id: 'text', label: 'Texto livre' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'json', label: 'JSON' },
  { id: 'bullet', label: 'Tópicos' },
  { id: 'numbered', label: 'Numerado' },
  { id: 'script', label: 'Roteiro de vídeo' },
];

export const VIDEO_STATUSES = [
  { id: 'draft', label: 'Rascunho' },
  { id: 'processing', label: 'Processando' },
  { id: 'ready', label: 'Pronto' },
  { id: 'published', label: 'Publicado' },
  { id: 'failed', label: 'Falhou' },
  { id: 'archived', label: 'Arquivado' },
];

export const PUBLICATION_STATUSES = [
  { id: 'scheduled', label: 'Agendado' },
  { id: 'publishing', label: 'Enviando' },
  { id: 'published', label: 'Publicado' },
  { id: 'simulated', label: 'Simulado' },
  { id: 'failed', label: 'Falhou' },
  { id: 'cancelled', label: 'Cancelado' },
  { id: 'needs_auth', label: 'Requer autenticação' },
  { id: 'draft', label: 'Rascunho' },
];

export const VISIBILITIES = [
  { id: 'public', label: 'Público' },
  { id: 'private', label: 'Privado' },
  { id: 'unlisted', label: 'Não listado' },
];

export const VIDEO_CATEGORIES = [
  { id: 'education', label: 'Educação' },
  { id: 'entertainment', label: 'Entretenimento' },
  { id: 'tech', label: 'Tecnologia' },
  { id: 'business', label: 'Negócios' },
  { id: 'lifestyle', label: 'Estilo de vida' },
  { id: 'gaming', label: 'Jogos' },
  { id: 'news', label: 'Notícias' },
  { id: 'sports', label: 'Esportes' },
  { id: 'music', label: 'Música' },
  { id: 'science', label: 'Ciência' },
  { id: 'other', label: 'Outro' },
];

export const SUBTITLE_STYLES = [
  { id: 'default', label: 'Padrão' },
  { id: 'highlight', label: 'Destaque' },
  { id: 'minimal', label: 'Minimalista' },
  { id: 'karaoke', label: 'Karaokê' },
];

export const NARRATION_TONES = [
  { id: 'neutral', label: 'Neutro' },
  { id: 'warm', label: 'Acolhedor' },
  { id: 'energetic', label: 'Energético' },
  { id: 'calm', label: 'Calmo' },
  { id: 'dramatic', label: 'Dramático' },
];

export const NARRATION_TYPES = [
  { id: 'ai', label: 'IA' },
  { id: 'human', label: 'Humano' },
];

export const MUSIC_OPTIONS = [
  { id: 'none', label: 'Sem música' },
  { id: 'ambient', label: 'Ambiente' },
  { id: 'upbeat', label: 'Animado' },
  { id: 'cinematic', label: 'Cinemático' },
  { id: 'lofi', label: 'Lo-fi' },
  { id: 'corporate', label: 'Corporativo' },
];

export const ASPECT_RATIOS = [
  { id: '16:9', label: '16:9 (Horizontal)' },
  { id: '9:16', label: '9:16 (Vertical)' },
  { id: '1:1', label: '1:1 (Quadrado)' },
  { id: '4:3', label: '4:3' },
];

export const EDIT_STAGES = [
  { id: 'raw', label: 'Bruto' },
  { id: 'rough', label: 'Rascunho' },
  { id: 'fine', label: 'Finalizado' },
  { id: 'master', label: 'Master' },
];

export const PERIODS = [
  { id: '7d', label: '7 dias', days: 7 },
  { id: '30d', label: '30 dias', days: 30 },
  { id: '90d', label: '90 dias', days: 90 },
  { id: 'all', label: 'Todo período', days: null },
];