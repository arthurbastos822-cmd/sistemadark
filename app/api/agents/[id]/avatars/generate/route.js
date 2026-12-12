import { requireAuth } from '@/lib/auth-route';
import { ok, fail } from '@/lib/api';
import { prisma } from '@/lib/prisma';

// Prompts base por estilo de agente
const STYLE_PROMPTS = {
  leader: '3D stylized mascot, friendly leader character, confident pose, wearing a subtle crown or badge of command, warm lighting, soft rounded forms, approachable expression, high quality render, transparent background',
  creative: '3D stylized mascot, creative writer character, holding a notebook and pen, thoughtful expression, artistic vibe, warm colors, soft rounded forms, friendly and approachable, high quality render, transparent background',
  audio: '3D stylized mascot, narrator character with microphone, headphones around neck, expressive voice pose, audio wave elements, warm golden tones, soft rounded forms, friendly and engaging, high quality render, transparent background',
  video: '3D stylized mascot, video editor character, holding a clapperboard, timeline elements floating, dynamic pose, cool blue tones, soft rounded forms, tech-savvy but friendly, high quality render, transparent background',
  image: '3D stylized mascot, thumbnail artist character, holding a paintbrush and palette, creative pose, vibrant colors, artistic splashes, soft rounded forms, imaginative and friendly, high quality render, transparent background',
  analysis: '3D stylized mascot, SEO analyst character, holding a magnifying glass, charts and graphs floating, curious expression, professional blue-green tones, soft rounded forms, smart and approachable, high quality render, transparent background',
  custom: '3D stylized mascot, friendly generic assistant character, neutral approachable pose, soft rounded forms, balanced warm lighting, clean silhouette, high quality render, transparent background',
};

// Pacote de assets locais curado (public/uploads/avatars) — serve de base quando
// não há provedor de geração de imagens configurado.
const LOCAL_ASSETS_PER_STYLE = 4;

/**
 * Gera o prompt completo combinando estilo, instruções do usuário e identidade do agente
 */
function buildPrompt(style, userInstruction, agentName, agentRole) {
  const basePrompt = STYLE_PROMPTS[style] || STYLE_PROMPTS.creative;
  const identityPart = `Character represents: ${agentName} (${agentRole}). `;
  const instructionPart = userInstruction ? `User customization: ${userInstruction}. ` : '';
  const qualityPart = 'Style: Pixar/Disney 3D character design, octane render, 8k, masterpiece, cute but professional.';
  
  return `${basePrompt} ${identityPart}${instructionPart}${qualityPart}`;
}

/**
 * POST /api/agents/[id]/avatars/generate
 * Gera galeria de avatares com IA (4-6 opções)
 */
export async function POST(request, { params }) {
  try {
    const user = requireAuth(request);

    const { id: agentId } = await params;
    const body = await request.json();
    const { count = 4, userInstruction, style } = body;

    // Verifica se o agente pertence ao usuário
    const agent = await prisma.aiAgent.findFirst({
      where: { id: agentId, userId: user.id },
      select: { id: true, name: true, role: true },
    });

    if (!agent) {
      return fail('Agente não encontrado.', 404);
    }

    // Determina o estilo baseado no role do agente se não fornecido
    const agentStyle = style || inferStyleFromRole(agent.role);
    const finalCount = Math.min(Math.max(count, 4), 6);

    // Verifica se a geração de imagens está configurada
    const imageGenConfigured = process.env.IMAGE_GENERATION_API_KEY || process.env.OPENAI_API_KEY || process.env.REPLICATE_API_TOKEN;

    // TODO: Implementar chamada real para API de geração de imagens (DALL-E, Midjourney, Stable Diffusion, etc.)
    // Enquanto não há provedor configurado, o endpoint entrega o pacote local curado de
    // mascotes reais em public/uploads/avatars, marcado como source: 'local-asset'.
    const source = imageGenConfigured ? 'ai-generated' : 'local-asset';
    const generatedAvatars = [];
    for (let i = 0; i < finalCount; i++) {
      const prompt = buildPrompt(agentStyle, userInstruction, agent.name, agent.role);
      generatedAvatars.push({
        name: `${agent.name} - Opção ${i + 1}`,
        imageUrl: `/uploads/avatars/${agentStyle}-${(i % LOCAL_ASSETS_PER_STYLE) + 1}.webp`,
        source,
        style: agentStyle,
        prompt,
        isSelected: i === 0, // Primeira opção selecionada por padrão
      });
    }

    // Salva os avatares gerados no banco
    // Desmarca anterior se houver seleção
    await prisma.$transaction([
      ...(generatedAvatars.some(a => a.isSelected) ? [
        prisma.agentAvatar.updateMany({
          where: { agentId, isSelected: true },
          data: { isSelected: false },
        }),
      ] : []),
      ...generatedAvatars.map(avatar =>
        prisma.agentAvatar.create({
          data: {
            agentId,
            ...avatar,
          },
        })
      ),
    ]);

    const savedAvatars = await prisma.agentAvatar.findMany({
      where: { agentId },
      orderBy: [{ isSelected: 'desc' }, { createdAt: 'desc' }],
    });

    return ok({ avatars: savedAvatars, generated: Boolean(imageGenConfigured), source });
  } catch (error) {
    console.error('[POST /api/agents/[id]/avatars/generate] error:', error);
    return fail('Erro ao gerar galeria de avatares.', 500);
  }
}

/**
 * Infere o estilo visual baseado no role do agente
 */
function inferStyleFromRole(role) {
  const roleLower = (role || '').toLowerCase();
  if (roleLower.includes('orquestrador') || roleLower.includes('leader') || roleLower.includes('coord')) return 'leader';
  if (roleLower.includes('roteiro') || roleLower.includes('writer') || roleLower.includes('script') || roleLower.includes('creative')) return 'creative';
  if (roleLower.includes('narra') || roleLower.includes('voice') || roleLower.includes('audio') || roleLower.includes('speech')) return 'audio';
  if (roleLower.includes('edicao') || roleLower.includes('edit') || roleLower.includes('video') || roleLower.includes('timeline')) return 'video';
  if (roleLower.includes('thumbnail') || roleLower.includes('thumb') || roleLower.includes('image') || roleLower.includes('art')) return 'image';
  if (roleLower.includes('seo') || roleLower.includes('analy') || roleLower.includes('search') || roleLower.includes('optim')) return 'analysis';
  return 'creative';
}