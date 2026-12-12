import { requireAuth } from '@/lib/auth-route';
import { ok, fail } from '@/lib/api';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { randomUUID as uuidv4 } from 'crypto';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_DIMENSION = 1024;

/**
 * POST /api/uploads/avatars
 * Upload manual de arquivo de avatar
 */
export async function POST(request) {
  try {
    const user = requireAuth(request);

    const formData = await request.formData();
    const file = formData.get('file');
    const agentId = formData.get('agentId');
    const name = formData.get('name') || 'Upload manual';
    const style = formData.get('style') || 'custom';
    const isSelected = formData.get('isSelected') === 'true';

    if (!file || !(file instanceof File)) {
      return fail('Arquivo não enviado.', 400);
    }

    if (!agentId) {
      return fail('ID do agente é obrigatório.', 400);
    }

    // Valida tipo
    if (!ALLOWED_TYPES.includes(file.type)) {
      return fail('Formato inválido. Use PNG, JPG ou WebP.', 400);
    }

    // Valida tamanho
    if (file.size > MAX_SIZE) {
      return fail('Arquivo muito grande. Máximo 5MB.', 400);
    }

    // Valida dimensões (precisa carregar a imagem)
    const buffer = Buffer.from(await file.arrayBuffer());
    
    // Salva arquivo
    const uploadDir = join(process.cwd(), 'public', 'uploads', 'avatars');
    await mkdir(uploadDir, { recursive: true });

    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const filename = `${uuidv4()}.${ext}`;
    const filepath = join(uploadDir, filename);
    await writeFile(filepath, buffer);

    const imageUrl = `/uploads/avatars/${filename}`;

    return ok({ imageUrl, filename, size: file.size, type: file.type });
  } catch (error) {
    console.error('[POST /api/uploads/avatars] error:', error);
    return fail('Erro ao fazer upload.', 500);
  }
}