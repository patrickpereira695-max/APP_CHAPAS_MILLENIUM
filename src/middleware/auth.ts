import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { usuarios } from '../db/schema.ts';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  nome: string;
  permissao: string;
  ativo: boolean;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: AppUser;
}

const USER_CACHE_TTL_MS = 3 * 60 * 1000;
const userCache = new Map<string, { user: AppUser; cachedAt: number }>();

export function invalidateUserCache(uid?: string) {
  if (uid) {
    userCache.delete(uid);
  } else {
    userCache.clear();
  }
}

async function syncUsuario(decoded: DecodedIdToken): Promise<AppUser> {
  const cached = userCache.get(decoded.uid);
  if (cached && Date.now() - cached.cachedAt < USER_CACHE_TTL_MS) {
    return cached.user;
  }

  const email = decoded.email ?? '';
  const nome = decoded.name ?? (email ? email.split('@')[0] : 'Operador');

  const existing = await db
    .select()
    .from(usuarios)
    .where(eq(usuarios.uid, decoded.uid))
    .limit(1);

  if (existing.length > 0) {
    const updated = await db
      .update(usuarios)
      .set({
        email: email || existing[0].email,
        nome: existing[0].nome || nome,
        ultimoAcesso: new Date(),
      })
      .where(eq(usuarios.id, existing[0].id))
      .returning();
    userCache.set(decoded.uid, { user: updated[0], cachedAt: Date.now() });
    return updated[0];
  }

  // First user registered becomes ADMIN automatically
  const countRes = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(usuarios);
  const isFirst = (countRes[0]?.total ?? 0) === 0;

  const inserted = await db
    .insert(usuarios)
    .values({
      uid: decoded.uid,
      email,
      nome,
      permissao: isFirst ? 'ADMIN' : 'OPERADOR',
      ativo: true,
      ultimoAcesso: new Date(),
    })
    .onConflictDoUpdate({
      target: usuarios.uid,
      set: {
        email,
        ultimoAcesso: new Date(),
      },
    })
    .returning();

  userCache.set(decoded.uid, { user: inserted[0], cachedAt: Date.now() });
  return inserted[0];
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Não autorizado: token ausente.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Não autorizado: token vazio.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    const appUser = await syncUsuario(decoded);
    if (!appUser.ativo) {
      res.status(403).json({ error: 'Usuário desativado no sistema.' });
      return;
    }
    req.appUser = appUser;
    next();
  } catch (error) {
    console.error('Erro ao verificar token Firebase:', error);
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
  }
};
