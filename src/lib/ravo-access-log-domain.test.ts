import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  exportAccessLogsCsv,
  exportAccessLogsJson,
  filterAccessLogs,
  formatAccessLogFromAudit,
  pseudonymizeUserId,
  sanitizeLogSummary,
} from './ravo-access-log-domain.ts';

test('pseudonymizeUserId is deterministic and hides original id', () => {
  const a = pseudonymizeUserId('usr_demo_ravo');
  const b = pseudonymizeUserId('usr_demo_ravo');
  const c = pseudonymizeUserId('usr_other');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(a.includes('demo'), false);
});

test('sanitizeLogSummary redacts secrets, JWTs, tokens and emails', () => {
  const raw = 'Erro Bearer abcdef.123 password=supersecret email demo@ravo.ao sk-1234567890abcdef';
  const clean = sanitizeLogSummary(raw);
  assert.equal(clean.includes('supersecret'), false);
  assert.equal(clean.includes('demo@ravo.ao'), false);
  assert.equal(clean.includes('sk-1234567890abcdef'), false);
  assert.match(clean, /REDACTED/);
});

test('filterAccessLogs and CSV/JSON export work cleanly', () => {
  const log1 = formatAccessLogFromAudit({
    id: 'aud_1001',
    userId: 'usr_a',
    action: 'shield.secret_add',
    detail: 'Segredo adicionado com sucesso',
    createdAt: '2026-12-27T01:00:00.000Z',
  });
  const log2 = formatAccessLogFromAudit({
    id: 'aud_1002',
    userId: 'usr_a',
    action: 'build.run',
    detail: 'Falha no build =formula',
    createdAt: '2026-12-27T02:00:00.000Z',
  });
  const filtered = filterAccessLogs([log1, log2], { result: 'failure' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'aud_1002');

  const csv = exportAccessLogsCsv([log2]);
  assert.match(csv, /timestampUtc/);
  const json = JSON.parse(exportAccessLogsJson([log1])) as { format: string; count: number };
  assert.equal(json.format, 'ravo-access-log-v4');
  assert.equal(json.count, 1);
});
