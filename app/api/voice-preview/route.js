export const runtime = 'nodejs'
export async function GET() { return Response.json({ error:'Use a prévia oficial da voz.' }, { status:410 }) }
export async function POST() { return Response.json({ error:'Geração de prévia desativada.' }, { status:410 }) }
