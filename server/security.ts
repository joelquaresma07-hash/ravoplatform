import crypto from 'node:crypto';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import type { PlanTier, UsageMetricType } from './types.ts';
import { store } from './store.ts';

const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_MASTER_KEY = crypto.randomBytes(32);

export function getSecurityKeyStatus(): {
  jwtSource: 'env' | 'ephemeral' | 'weak';
  masterKeySource: 'env' | 'ephemeral' | 'weak';
  warningPt: string | null;
} {
  const rawJwt = process.env.JWT_SECRET?.trim() ?? '';
  const rawMaster = process.env.MASTER_KEY?.trim() ?? '';

  const jwtSource: 'env' | 'ephemeral' | 'weak' = !rawJwt
    ? 'ephemeral'
    : rawJwt.length >= 24
      ? 'env'
      : 'weak';
  const masterKeySource: 'env' | 'ephemeral' | 'weak' = !rawMaster
    ? 'ephemeral'
    : rawMaster.length >= 24
      ? 'env'
      : 'weak';

  const warnings: string[] = [];
  if (jwtSource === 'ephemeral') {
    warnings.push('JWT_SECRET não definido — chave efémera aleatória ativa em memória.');
  } else if (jwtSource === 'weak') {
    warnings.push('JWT_SECRET tem menos de 24 caracteres — recomenda-se chave mais longa.');
  }
  if (masterKeySource === 'ephemeral') {
    warnings.push('MASTER_KEY não definida — segredos do cofre usam chave efémera em memória (não persistem após reinício).');
  } else if (masterKeySource === 'weak') {
    warnings.push('MASTER_KEY tem menos de 24 caracteres — recomenda-se chave forte (>=32 caracteres).');
  }

  return {
    jwtSource,
    masterKeySource,
    warningPt: warnings.length > 0 ? warnings.join(' ') : null,
  };
}

function getJwtSecret(): string {
  const raw = process.env.JWT_SECRET?.trim();
  if (raw && raw.length >= 16) {
    return raw;
  }
  return EPHEMERAL_JWT_SECRET;
}

function getMasterKey(): Buffer {
  const raw = process.env.MASTER_KEY?.trim();
  if (raw && raw.length >= 16) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  return EPHEMERAL_MASTER_KEY;
}

export const PLAN_LIMITS: Record<PlanTier, Record<UsageMetricType, number>> = {
  free: {
    autopilot_runs: 5,
    builds: 10,
    ai_calls: 100,
    deliveries: 5,
    uploads: 50,
  },
  pro: {
    autopilot_runs: 100,
    builds: 500,
    ai_calls: 10000,
    deliveries: 200,
    uploads: 5000,
  },
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, getJwtSecret(), { expiresIn: '30d' });
}

export function verifyToken(token: string): { sub: string } | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (typeof decoded === 'object' && decoded && typeof decoded.sub === 'string') {
      return { sub: decoded.sub };
    }
    return null;
  } catch {
    return null;
  }
}

export function encryptSecret(plaintext: string): {
  encryptedValue: string;
  iv: string;
  authTag: string;
} {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getMasterKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encryptedValue: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

export function decryptSecret(encryptedValue: string, ivB64: string, authTagB64: string): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getMasterKey(),
    Buffer.from(ivB64, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(authTagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function safeJoin(baseDir: string, relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('\0')) {
    throw new Error('Caminho de ficheiro inválido.');
  }
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, normalized);
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Acesso fora da área isolada do projeto bloqueado pelo RAVO SHIELD.');
  }
  return target;
}

export function inferLanguage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.js': 'javascript',
    '.mjs': 'javascript',
    '.cjs': 'javascript',
    '.jsx': 'javascript',
    '.html': 'html',
    '.css': 'css',
    '.json': 'json',
    '.md': 'markdown',
    '.py': 'python',
    '.cs': 'csharp',
    '.cpp': 'cpp',
    '.h': 'cpp',
    '.sh': 'shell',
    '.yml': 'yaml',
    '.yaml': 'yaml',
    '.sql': 'sql',
  };
  return map[ext] ?? 'text';
}

export interface AuthedRequest extends Request {
  userId?: string;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  if (!token) {
    res.status(401).json({ error: 'Autenticação necessária. Inicie sessão primeiro.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Inicie sessão novamente.' });
    return;
  }
  const user = store.findUserById(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Utilizador não encontrado.' });
    return;
  }
  req.userId = user.id;
  next();
}

const rateBuckets = new Map<string, number[]>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const key = `${req.path}:${req.userId ?? req.ip ?? 'anon'}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Limite temporário de pedidos atingido. Aguarde alguns segundos.',
      });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

export function checkAndIncrementQuota(userId: string, metric: UsageMetricType): {
  allowed: boolean;
  used: number;
  limit: number;
} {
  const user = store.findUserById(userId);
  const plan: PlanTier = user?.plan ?? 'free';
  const limit = PLAN_LIMITS[plan][metric];
  const counter = store.getTodayUsage(userId);
  const current = counter[metric];
  if (current >= limit) {
    return { allowed: false, used: current, limit };
  }
  const updated = store.incrementUsage(userId, metric);
  return { allowed: true, used: updated[metric], limit };
}

export function refundQuota(userId: string, metric: UsageMetricType): void {
  store.decrementUsage(userId, metric);
}

export function isPrivateOrLocalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return true;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '169.254.169.254'
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}
