import { requireAuth } from '@/lib/auth-route';
import { ok, fail } from '@/lib/api';
import { prisma } from '@/lib/prisma';

/**
 * GET /api/agents/[id]/avatars
 * Lista todos os avatares de um agente
 */
export async function GET(request, { params }) {
  try {
    const user = requireAuth(request);

    const { id: agentId } = await params;

    // Verifica se o agente pertence ao usuário
    const agent = await prisma.aiAgent.findFirst({
      where: { id: agentId, userId: user.id },
      select: { id: true },
    });

    if (!agent) {
      return fail('Agente não encontrado.', 404);
    }

    const avatars = await prisma.agentAvatar.findMany({
      where: { agentId },
      orderBy: [{ isSelected: 'desc' }, { createdAt: 'desc' }],
    });

    return ok({ avatars });
  } catch (error) {
    console.error('[GET /api/agents/[id]/avatars] error:', error);
    return fail('Erro ao listar avatares.', 500);
  }
}

/**
 * POST /api/agents/[id]/avatars
 * Cria/upload de avatar (manual ou geração IA)
 */
export async function POST(request, { params }) {
  try {
    const user = requireAuth(request);

    const { id: agentId } = await params;
    const body = await request.json();
    const { name, imageUrl, source, style, prompt, isSelected } = body;

    // Verifica se o agente pertence ao usuário
    const agent = await prisma.aiAgent.findFirst({
      where: { id: agentId, userId: user.id },
      select: { id: true },
    });

    if (!agent) {
      return fail('Agente não encontrado.', 404);
    }

    // Validações básicas
    if (!name || !imageUrl) {
      return fail('Nome e URL da imagem são obrigatórios.', 400);
    }

    // Valida formato da URL (deve ser caminho local do storage)
    if (!imageUrl.startsWith('/uploads/') && !imageUrl.startsWith('/api/uploads/')) {
      return fail('URL de imagem inválida. Use upload local.', 400);
    }

    // Se isSelected=true, desmarca o anterior em transação
    if (isSelected) {
      await prisma.$transaction([
        prisma.agentAvatar.updateMany({
          where: { agentId, isSelected: true },
          data: { isSelected: false },
        }),
        prisma.agentAvatar.create({
          data: {
            agentId,
            name,
            imageUrl,
            source: source || 'user-upload',
            style: style || 'custom',
            prompt,
            isSelected: true,
          },
        }),
      ]);
    } else {
      await prisma.agentAvatar.create({
        data: {
          agentId,
          name,
          imageUrl,
          source: source || 'user-upload',
          style: style || 'custom',
          prompt,
          isSelected: false,
        },
      });
    }

    return ok({ success: true }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/agents/[id]/avatars] error:', error);
    return fail('Erro ao criar avatar.', 500);
  }
}