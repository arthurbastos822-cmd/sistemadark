import { requireAuth } from '@/lib/auth-route';
import { prisma } from '@/lib/prisma';

export async function POST(request, { params }) {
  try {
    // requireAuth é síncrono e devolve o usuário direto (lança 401 se não houver sessão).
    const user = requireAuth(request);

    const agentId = params.id;
    const avatarId = params.avatarId;
    const body = await request.json().catch(() => ({}));
    const { action, comment } = body;

    if (!['like', 'dislike', 'reference'].includes(action)) {
      return new Response(JSON.stringify({ error: 'Ação inválida. Use: like, dislike ou reference' }), { status: 400 });
    }

    const agent = await prisma.aiAgent.findFirst({
      where: { id: agentId, userId: user.id },
      include: { channel: true },
    });

    if (!agent) {
      return new Response(JSON.stringify({ error: 'Agente não encontrado' }), { status: 404 });
    }

    const avatar = await prisma.agentAvatar.findFirst({
      where: { id: avatarId, agentId },
    });

    if (!avatar) {
      return new Response(JSON.stringify({ error: 'Avatar não encontrado' }), { status: 404 });
    }

    // Atualiza também o perfil visual do canal se existir
    if (agent.channelId) {
      const profile = await prisma.channelVisualProfile.findUnique({
        where: { channelId: agent.channelId },
      });

      if (profile) {
        const profileUpdate = {};
        if (action === 'like') profileUpdate.totalLikes = { increment: 1 };
        if (action === 'dislike') profileUpdate.totalDislikes = { increment: 1 };
        if (action === 'reference') profileUpdate.totalReferences = { increment: 1 };

        const profileHistory = profile.feedbackHistory ? JSON.parse(profile.feedbackHistory) : [];
        profileHistory.unshift({
          avatarId,
          action,
          comment: comment || null,
          timestamp: new Date().toISOString(),
          userId: user.id,
        });

        await prisma.channelVisualProfile.update({
          where: { channelId: agent.channelId },
          data: {
            ...profileUpdate,
            feedbackHistory: JSON.stringify(profileHistory.slice(0, 100)),
          },
        });
      }
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });
  } catch (error) {
    const status = error?.status || (error?.code === 'UNAUTHORIZED' ? 401 : 500);
    if (status >= 500) {
      console.error('[AvatarFeedback POST] Error:', error);
    }
    return new Response(
      JSON.stringify({ error: status >= 500 ? 'Erro ao registrar feedback' : error.message, code: error?.code || null }),
      { status }
    );
  }
}