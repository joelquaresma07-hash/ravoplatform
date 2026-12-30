const TOKEN_KEY = 'ravo_studio_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export class ApiError extends Error {
  status: number;
  data?: Record<string, unknown>;

  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    formData?: FormData;
  } = {},
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let fetchBody: BodyInit | undefined;
  if (options.formData) {
    fetchBody = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(options.body);
  }

  const res = await fetch(resolveApiUrl(path), {
    method: options.method ?? 'GET',
    headers,
    body: fetchBody,
  });

  if (res.status === 204) {
    return {} as T;
  }

  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  if (contentType.includes('text/html') || text.trimStart().startsWith('<!doctype html')) {
    throw new ApiError(
      'Esta função requer o servidor online do RAVO STUDIO. No modo local, apenas os dados guardados neste dispositivo estão disponíveis.',
      503,
    );
  }

  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { error: text };
  }

  if (!res.ok) {
    const errObj = (parsed ?? {}) as Record<string, unknown>;
    const msg =
      typeof errObj.error === 'string' && errObj.error
        ? errObj.error
        : `Erro HTTP ${res.status} ao comunicar com o servidor.`;
    throw new ApiError(msg, res.status, errObj);
  }

  return parsed as T;
}

export async function downloadProtectedFile(path: string, fallbackFilename: string): Promise<void> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(resolveApiUrl(path), { headers });
  if (!res.ok) {
    throw new ApiError('Não foi possível descarregar o ficheiro.', res.status);
  }

  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const match = cd.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildWsUrl(channel: 'autopilot' | 'gamelab', id: string): string | null {
  const token = getStoredToken();
  if (!token) return null;
  let proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  let host = window.location.host;
  if (API_BASE_URL) {
    try {
      const parsed = new URL(API_BASE_URL);
      proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      host = parsed.host;
    } catch {
      // Fallback to current host if VITE_API_BASE_URL is malformed
    }
  }
  return `${proto}//${host}/ws?channel=${encodeURIComponent(channel)}&id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`;
}
