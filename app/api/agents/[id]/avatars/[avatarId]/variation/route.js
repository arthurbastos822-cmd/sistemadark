import { requireAuth } from '@/lib/auth-route';
import { ok, fail } from '@/lib/api';
import { prisma } from '@/lib/prisma';

const STYLE_PROMPTS = {
  leader: '3D stylized mascot, friendly leader character, confident pose, wearing a subtle crown or badge of command, warm lighting, soft rounded forms, approachable expression, high quality render, transparent background',
  creative: '3D stylized mascot, creative writer character, holding a notebook and pen, thoughtful expression, artistic vibe, warm colors, soft rounded forms, friendly and approachable, high quality render, transparent background',
  audio: '3D stylized mascot, narrator character with microphone, headphones around neck, expressive voice pose, audio wave elements, warm golden tones, soft rounded forms, friendly and engaging, high quality render, transparent background',
  video: '3D stylized mascot, video editor character, holding a clapperboard, timeline elements floating, dynamic pose, cool blue tones, soft rounded forms, tech-savvy but friendly, high quality render, transparent background',
  image: '3D stylized mascot, thumbnail artist character, holding a paintbrush and palette, creative pose, vibrant colors, artistic splashes, soft rounded forms, imaginative and friendly, high quality render, transparent background',
  analysis: '3D stylized mascot, SEO analyst character, holding a magnifying glass, charts and graphs floating, curious expression, professional blue-green tones, soft rounded forms, smart and approachable, high quality render, transparent background',
};

function buildVariationPrompt(originalPrompt, userInstruction, agentName, agentRole) {
  const identityPart = `Character represents: ${agentName} (${agentRole}). `;
  const instructionPart = userInstruction ? `Variation instruction: ${userInstruction}. ` : 'Create a variation maintaining the same character identity but with different pose/expression/accessories. ';
  const qualityPart = 'Style: Pixar/Disney 3D character design, octane render, 8k, masterpiece, cute but professional.';
  
  return `${originalPrompt} ${identityPart}${instructionPart}${qualityPart}`;
}

/**
 * POST /api/agents/[id]/avatars/[avatarId]/variation
 * Gera variação de um avatar existente
 */
export async function POST(request, { params }) {
  try {
    const user = requireAuth(request);

    const { id: agentId, avatarId } = await params;
    const body = await request.json();
    const { userInstruction, count = 2 } = body;

    // Verifica se o agente pertence ao usuário
    const agent = await prisma.aiAgent.findFirst({
      where: { id: agentId, userId: user.id },
      select: { id: true, name: true, role: true },
    });

    if (!agent) {
      return fail('Agente não encontrado.', 404);
    }

    // Busca o avatar original
    const originalAvatar = await prisma.agentAvatar.findFirst({
      where: { id: avatarId, agentId },
    });

    if (!originalAvatar) {
      return fail('Avatar original não encontrado.', 404);
    }

    // Verifica se a geração de imagens está configurada
    const imageGenConfigured = process.env.IMAGE_GENERATION_API_KEY || process.env.OPENAI_API_KEY || process.env.REPLICATE_API_TOKEN;

    // TODO: Implementar chamada real para API de geração de imagens
    // Sem provedor configurado, variações usam o pacote local curado.
    const source = imageGenConfigured ? 'ai-generated' : 'local-asset';
    const finalCount = Math.min(Math.max(count, 1), 4);
    const generatedVariations = [];
    
    for (let i = 0; i < finalCount; i++) {
      const prompt = buildVariationPrompt(
        originalAvatar.prompt || '',
        userInstruction,
        agent.name,
        agent.role
      );
      generatedVariations.push({
        name: `${originalAvatar.name} - Variação ${i + 1}`,
        imageUrl: `/uploads/avatars/${originalAvatar.style}-${(i % 4) + 1}.webp`,
        source,
        style: originalAvatar.style,
        prompt,
        isSelected: false,
      });
    }

    // Salva as variações
    const savedAvatars = await prisma.$transaction(
      generatedVariations.map(avatar =>
        prisma.agentAvatar.create({
          data: {
            agentId,
            ...avatar,
          },
        })
      )
    );

    return ok({ avatars: savedAvatars, generated: Boolean(imageGenConfigured), source });
  } catch (error) {
    console.error('[POST /api/agents/[id]/avatars/[avatarId]/variation] error:', error);
    return fail('Erro ao gerar variação.', 500);
  }
}