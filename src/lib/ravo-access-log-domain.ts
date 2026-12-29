export type AccessLogResult = 'success' | 'failure' | 'blocked';

export interface AccessLogEvent {
  id: string;
  timestampUtc: string;
  pseudoUserId: string;
  eventType: string;
  result: AccessLogResult;
  appVersion: string;
  correlationId: string;
  summary: string;
}

export interface AccessLogFilter {
  eventType?: string;
  result?: AccessLogResult | 'all';
  query?: string;
}

export const APP_VERSION = '4.0.0';

// Pure deterministic non-reversible pseudonymizer (FNV-1a 64-bit style mix, browser + Node safe)
export function pseudonymizeUserId(userId: string): string {
  const clean = userId.trim();
  if (!clean) return 'usr_anon';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `usr_${h1.toString(16).padStart(8, '0')}${h2.toString(16).slice(0, 4)}`;
}

// Strip tokens, API keys, passwords, emails, and bearer headers from audit text before storing/exporting
export function sanitizeLogSummary(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:sk|pk|AIza)[A-Za-z0-9\-_]{10,}/g, '[SECRET_REDACTED]')
    .replace(/\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g, '[JWT_REDACTED]')
    .replace(/(password|senha|token|secret|api[_-]?key)\s*[:=]\s*["']?[^\s"',;]+/gi, '$1=[REDACTED]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL_REDACTED]')
    .slice(0, 240);
}

export function inferAccessLogResult(action: string, detail: string): AccessLogResult {
  const combined = `${action} ${detail}`.toLowerCase();
  if (combined.includes('bloquead') || combined.includes('blocked') || combined.includes('denied')) {
    return 'blocked';
  }
  if (
    combined.includes('falh') ||
    combined.includes('erro') ||
    combined.includes('failed') ||
    combined.includes('invalid')
  ) {
    return 'failure';
  }
  return 'success';
}

export function formatAccessLogFromAudit(entry: {
  id: string;
  userId: string;
  action: string;
  detail: string;
  createdAt: string;
}): AccessLogEvent {
  const date = new Date(entry.createdAt);
  const timestampUtc = Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
  const correlationId = `cor_${entry.id.replace(/[^a-zA-Z0-9]/g, '').slice(-8)}`;
  return {
    id: entry.id,
    timestampUtc,
    pseudoUserId: pseudonymizeUserId(entry.userId),
    eventType: entry.action,
    result: inferAccessLogResult(entry.action, entry.detail),
    appVersion: APP_VERSION,
    correlationId,
    summary: sanitizeLogSummary(entry.detail),
  };
}

export function filterAccessLogs(logs: AccessLogEvent[], filter: AccessLogFilter): AccessLogEvent[] {
  const eventType = filter.eventType?.trim().toLowerCase() ?? '';
  const query = filter.query?.trim().toLowerCase() ?? '';
  const result = filter.result && filter.result !== 'all' ? filter.result : null;

  return logs.filter((log) => {
    if (result && log.result !== result) return false;
    if (eventType && !log.eventType.toLowerCase().startsWith(eventType)) return false;
    if (query) {
      const hay = `${log.id} ${log.eventType} ${log.summary} ${log.correlationId} ${log.pseudoUserId}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportAccessLogsJson(logs: AccessLogEvent[]): string {
  return JSON.stringify(
    {
      format: 'ravo-access-log-v4',
      exportedAtUtc: new Date().toISOString(),
      privacyNote: 'Sem palavras-passe, tokens, chaves de API ou documentos completos.',
      count: logs.length,
      events: logs.map((l) => ({
        ...l,
        summary: sanitizeLogSummary(l.summary),
      })),
    },
    null,
    2,
  );
}

export function exportAccessLogsCsv(logs: AccessLogEvent[]): string {
  const header = [
    'id',
    'timestampUtc',
    'pseudoUserId',
    'eventType',
    'result',
    'appVersion',
    'correlationId',
    'summary',
  ].join(',');
  const rows = logs.map((l) =>
    [
      escapeCsvCell(l.id),
      escapeCsvCell(l.timestampUtc),
      escapeCsvCell(l.pseudoUserId),
      escapeCsvCell(l.eventType),
      escapeCsvCell(l.result),
      escapeCsvCell(l.appVersion),
      escapeCsvCell(l.correlationId),
      escapeCsvCell(sanitizeLogSummary(l.summary)),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}
