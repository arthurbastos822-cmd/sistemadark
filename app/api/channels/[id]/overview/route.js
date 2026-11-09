import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'

export async function GET(req, { params }) {
  try {
    const channel = await prisma.channel.findUnique({
      where: { id: params.id },
      include: {
        ideas: { orderBy: { updatedAt: 'desc' } },
        narrations: { orderBy: { updatedAt: 'desc' } },
      },
    })
    if (!channel) return NextResponse.json({ error: 'Canal não encontrado' }, { status: 404 })

    let youtube = null
    if (channel.youtubeId && process.env.YOUTUBE_API_KEY) {
      try {
        const url = new URL('https://www.googleapis.com/youtube/v3/channels')
        url.searchParams.set('part', 'snippet,statistics')
        url.searchParams.set('id', channel.youtubeId)
        url.searchParams.set('key', process.env.YOUTUBE_API_KEY)
        const response = await fetch(url)
        if (response.ok) {
          const body = await response.json()
          const item = body.items?.[0]
          if (item) youtube = {
            thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.default?.url || '',
            subscribers: item.statistics?.subscriberCount || null,
            views: item.statistics?.viewCount || null,
            videos: item.statistics?.videoCount || null,
            title: item.snippet?.title || channel.name,
          }
        }
      } catch {}
    }

    const ideaCounts = channel.ideas.reduce((counts, idea) => {
      counts[idea.status] = (counts[idea.status] || 0) + 1
      return counts
    }, {})
    return NextResponse.json({ channel, ideas: channel.ideas, narrations: channel.narrations, ideaCounts, youtube })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Erro ao carregar visão do canal' }, { status: 500 })
  }
}
