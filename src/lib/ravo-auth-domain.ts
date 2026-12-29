export type UserRole = 'owner' | 'pro' | 'free';
export type FeatureKey = 'ai' | 'import' | 'sync' | 'build';

export interface AuthSession {
  userId: string;
  email: string;
  role: UserRole;
  createdAt: string;
  expiresAt: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isOwner(roleOrSession: UserRole | Pick<AuthSession, 'role'>): boolean {
  const role = typeof roleOrSession === 'string' ? roleOrSession : roleOrSession.role;
  return role === 'owner';
}

export function effectiveTier(roleOrSession: UserRole | Pick<AuthSession, 'role'>): 'pro' | 'free' {
  const role = typeof roleOrSession === 'string' ? roleOrSession : roleOrSession.role;
  return role === 'owner' || role === 'pro' ? 'pro' : 'free';
}

export function canAccessFeature(
  session: Pick<AuthSession, 'role'> | null | undefined,
  feature: FeatureKey,
): boolean {
  if (!session) return false;
  if (isOwner(session)) return true;
  if (effectiveTier(session) === 'pro') return true;

  // Free tier has access to basic AI & import (with transparent daily quotas); sync & cloud build require Pro/Owner
  switch (feature) {
    case 'ai':
    case 'import':
      return true;
    case 'sync':
    case 'build':
      return false;
    default:
      return false;
  }
}

export function validateEmail(email: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, error: 'O endereço de e-mail é obrigatório.' };
  }
  if (normalized.length > 254 || !EMAIL_RE.test(normalized)) {
    return { valid: false, normalized, error: 'Formato de e-mail inválido.' };
  }
  return { valid: true, normalized };
}

export function createSession(
  userId: string,
  email: string,
  role: UserRole = 'free',
  ttlHours = 24 * 30,
  nowMs = Date.now(),
): AuthSession {
  const check = validateEmail(email);
  if (!check.valid) {
    throw new Error(check.error ?? 'E-mail inválido.');
  }
  if (!userId.trim()) {
    throw new Error('Identificador de utilizador inválido.');
  }
  const safeTtlHours = Number.isFinite(ttlHours) && ttlHours > 0 ? ttlHours : 24;
  return {
    userId: userId.trim(),
    email: check.normalized,
    role,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + safeTtlHours * 3600 * 1000).toISOString(),
  };
}
