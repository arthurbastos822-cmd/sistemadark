export function summarizeDashboard(channels, ideas) {
  const stages = Object.fromEntries(['ideas', 'roteiro', 'narracao', 'edicao', 'revisao', 'publicado'].map(status => [status, 0]))
  for (const idea of ideas) if (Object.hasOwn(stages, idea.status)) stages[idea.status]++
  return {
    activeChannels: channels.filter(channel => channel.status === 'ativo').length,
    pipeline: ideas.filter(idea => idea.status !== 'publicado').length,
    stages,
  }
}
