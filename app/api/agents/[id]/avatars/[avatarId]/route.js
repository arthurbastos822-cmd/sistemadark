import { requireAuth } from '@/lib/auth-route';
import { ok, fail } from '@/lib/api';
import { prisma } from '@/lib/prisma';

/**
 * PATCH /api/agents/[id]/avatars/[avatarId]
 * Seleciona avatar (marca como isSelected) ou atualiza metadados
 */
export async function PATCH(request, { params }) {
  try {
    const user = requireAuth(request);

    const { id: agentId, avatarId } = await params;
    const body = await request.json();
    const { isSelected, name, style, prompt } = body;

    // Verifica se o agente pertence ao usuário
    const agent = await prisma.aiAgent.findFirst({
      where: { id: agentId, userId: user.id },
      select: { id: true },
    });

    if (!agent) {
      return fail('Agente não encontrado.', 404);
    }

    // Verifica se o avatar pertence ao agente
    const avatar = await prisma.agentAvatar.findFirst({
      where: { id: avatarId, agentId },
      select: { id: true, isSelected: true },
    });

    if (!avatar) {
      return fail('Avatar não encontrado.', 404);
    }

    // Se está selecionando este avatar, desmarca os outros em transação
    if (isSelected === true && !avatar.isSelected) {
      await prisma.$transaction([
        prisma.agentAvatar.updateMany({
          where: { agentId, isSelected: true },
          data: { isSelected: false },
        }),
        prisma.agentAvatar.update({
          where: { id: avatarId },
          data: { isSelected: true },
        }),
      ]);
    } else {
      // Atualização normal de metadados
      const updateData = {};
      if (typeof name === 'string') updateData.name = name;
      if (typeof style === 'string') updateData.style = style;
      if (typeof prompt === 'string') updateData.prompt = prompt;
      if (typeof isSelected === 'boolean' && isSelected === false && avatar.isSelected) {
        updateData.isSelected = false;
      }

      if (Object.keys(updateData).length > 0) {
        await prisma.agentAvatar.update({
          where: { id: avatarId },
          data: updateData,
        });
      }
    }

    return ok({ success: true });
  } catch (error) {
    console.error('[PATCH /api/agents/[id]/avatars/[avatarId]] error:', error);
    return fail('Erro ao atualizar avatar.', 500);
  }
}

/**
 * DELETE /api/agents/[id]/avatars/[avatarId]
 * Exclui avatar (com validação: não exclui o ativo sem confirmação explícita)
 */
export async function DELETE(request, { params }) {
  try {
    const user = requireAuth(request);

    const { id: agentId, avatarId } = await params;
    const { searchParams } = new URL(request.url);
    const force = searchParams.get('force') === 'true';

    // Verifica se o agente pertence ao usuário
    const agent = await prisma.aiAgent.findFirst({
      where: { id: agentId, userId: user.id },
      select: { id: true },
    });

    if (!agent) {
      return fail('Agente não encontrado.', 404);
    }

    // Verifica se o avatar pertence ao agente
    const avatar = await prisma.agentAvatar.findFirst({
      where: { id: avatarId, agentId },
      select: { id: true, isSelected: true },
    });

    if (!avatar) {
      return fail('Avatar não encontrado.', 404);
    }

    // Não permite excluir o avatar selecionado sem força explícita
    if (avatar.isSelected && !force) {
      return fail('Não é possível excluir o avatar ativo. Use force=true para confirmar.', 400);
    }

    await prisma.agentAvatar.delete({
      where: { id: avatarId },
    });

    return ok({ success: true });
  } catch (error) {
    console.error('[DELETE /api/agents/[id]/avatars/[avatarId]] error:', error);
    return fail('Erro ao excluir avatar.', 500);
  }
}