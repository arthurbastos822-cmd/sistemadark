// Prefer the user's primary YouTube channel anywhere a channel selector is
// initialized. Never rely on database insertion order for an external action.
export function preferredChannel(channels = []) {
  const list = Array.isArray(channels) ? channels : []
  const arthur = list.find(channel =>
    String(channel?.name || '').trim().toLocaleLowerCase('pt-BR') === 'arthur bastos'
  )
  return arthur || list.find(channel => channel?.connectionStatus === 'connected') || list[0] || null
}

export function preferredChannelId(channels = []) {
  return preferredChannel(channels)?.id || ''
}
