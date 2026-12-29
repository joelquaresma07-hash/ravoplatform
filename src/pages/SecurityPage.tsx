import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  EyeOff,
  FileCode2,
  History,
  KeyRound,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  exportAccessLogsCsv,
  exportAccessLogsJson,
  type AccessLogResult,
} from '../lib/ravo-access-log-domain.ts';
import { buildEnvProductionTemplate } from '../lib/ravo-readiness-domain.ts';
import type {
  AccessLogItem,
  AccessLogsResponse,
  AuditLogEntry,
  SecretSummary,
  SecurityKeyStatus,
  SecurityReadinessResponse,
} from '../types.ts';

export function SecurityPage() {
  const { notify, confirm } = useToast();

  const [tab, setTab] = useState<'secrets' | 'audit' | 'access' | 'readiness'>('secrets');
  const [secrets, setSecrets] = useState<SecretSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [accessLogs, setAccessLogs] = useState<AccessLogItem[]>([]);
  const [accessPrivacyNote, setAccessPrivacyNote] = useState('');
  const [accessResultFilter, setAccessResultFilter] = useState<AccessLogResult | 'all'>('all');
  const [accessEventType, setAccessEventType] = useState('');
  const [accessQuery, setAccessQuery] = useState('');
  const [keyStatus, setKeyStatus] = useState<SecurityKeyStatus | null>(null);
  const [readiness, setReadiness] = useState<SecurityReadinessResponse | null>(null);
  const [loadingReadiness, setLoadingReadiness] = useState(false);
  const [loading, setLoading] = useState(true);

  const [secretName, setSecretName] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAccessLogs = useCallback(
    async (result: AccessLogResult | 'all', query: string, eventType: string) => {
      try {
        const qs = new URLSearchParams();
        if (result !== 'all') qs.set('result', result);
        if (eventType) qs.set('eventType', eventType);
        if (query.trim()) qs.set('query', query.trim());
        const res = await apiRequest<AccessLogsResponse>(
          `/api/security/access-logs${qs.toString() ? `?${qs.toString()}` : ''}`,
        );
        setAccessLogs(res.events);
        setAccessPrivacyNote(res.privacyNote);
      } catch {
        // keep previous logs
      }
    },
    [],
  );

  const loadReadiness = useCallback(async () => {
    setLoadingReadiness(true);
    try {
      const r = await apiRequest<SecurityReadinessResponse>('/api/security/readiness');
      setReadiness(r);
    } catch {
      // keep previous readiness state
    } finally {
      setLoadingReadiness(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [s, a, st] = await Promise.all([
        apiRequest<SecretSummary[]>('/api/security/secrets'),
        apiRequest<AuditLogEntry[]>('/api/security/audit'),
        apiRequest<SecurityKeyStatus>('/api/security/status'),
      ]);
      setSecrets(s);
      setAuditLogs(a);
      setKeyStatus(st);
      await Promise.all([loadAccessLogs('all', '', ''), loadReadiness()]);
    } catch (err) {
      notify('error', 'Erro no RAVO SHIELD', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [loadAccessLogs, loadReadiness, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiRequest<SecretSummary>('/api/security/secrets', {
        method: 'POST',
        body: { name: secretName.trim().toUpperCase(), value: secretValue },
      });
      setSecrets((prev) => [created, ...prev]);
      setSecretName('');
      setSecretValue('');
      notify('success', 'Segredo cifrado', 'Guardado com AES-256-GCM; nunca será exibido novamente.');
      const a = await apiRequest<AuditLogEntry[]>('/api/security/audit');
      setAuditLogs(a);
    } catch (err) {
      notify('error', 'Falha ao guardar segredo', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSecret = async (s: SecretSummary) => {
    const ok = await confirm({
      title: `Remover segredo "${s.name}"?`,
      description: 'O segredo cifrado será apagado permanentemente do cofre.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/security/secrets/${s.id}`, { method: 'DELETE' });
      setSecrets((prev) => prev.filter((item) => item.id !== s.id));
      notify('success', 'Segredo removido do cofre');
    } catch (err) {
      notify('error', 'Erro ao remover', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 dark:border-slate-800">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
          RAVO SHIELD · COFRE E AUDITORIA
        </p>
        <h1 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Segurança, Segredos e Registo de Ações
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Os segredos são cifrados com AES-256-GCM no servidor e nunca são expostos aos modelos de IA ou à interface.
        </p>
      </div>

      {keyStatus ? (
        <div
          className={`flex flex-wrap items-start gap-3 rounded-2xl border p-4 text-xs ${
            keyStatus.warningPt
              ? 'border-amber-300 bg-amber-50/80 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
          }`}
        >
          {keyStatus.warningPt ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div className="space-y-1">
            <p className="font-semibold">
              Estado das Chaves do Servidor: JWT_SECRET ({keyStatus.jwtSource}) · MASTER_KEY ({keyStatus.masterKeySource})
            </p>
            <p className="opacity-90">
              {keyStatus.warningPt ??
                'Ambas as chaves criptográficas provêm de variáveis de ambiente do servidor. Nenhum valor é exposto pela API.'}
            </p>
          </div>
        </div>
      ) : null}

      <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setTab('secrets')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
            tab === 'secrets'
              ? 'bg-emerald-700 text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <KeyRound className="h-4 w-4" />
          Segredos ({secrets.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
            tab === 'audit'
              ? 'bg-emerald-700 text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <History className="h-4 w-4" />
          Audit Log (Últimas 100)
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('access');
            void loadAccessLogs(accessResultFilter, accessQuery, accessEventType);
          }}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
            tab === 'access'
              ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Access Log (Privado)
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('readiness');
            void loadReadiness();
          }}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
            tab === 'readiness'
              ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          Prontidão{readiness ? ` (${readiness.score}%)` : ''}
        </button>
      </div>

      {tab === 'secrets' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Shield className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              Adicionar Segredo Cifrado
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Guarde chaves de integração ou tokens dos seus projetos com cifra AES-256-GCM.
            </p>
            <form onSubmit={(e) => void handleAddSecret(e)} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nome da variável
                </label>
                <input
                  type="text"
                  required
                  value={secretName}
                  onChange={(e) => setSecretName(e.target.value)}
                  placeholder="EXEMPLO_TOKEN_API"
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-sm uppercase outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Valor secreto
                </label>
                <input
                  type="password"
                  required
                  value={secretValue}
                  onChange={(e) => setSecretValue(e.target.value)}
                  placeholder="••••••••••••••••"
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 font-mono text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {saving ? 'A cifrar...' : 'Guardar no Cofre SHIELD'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Segredos Armazenados</h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <EyeOff className="h-3.5 w-3.5" />
              Por política de segurança, os valores originais nunca são devolvidos pela API.
            </p>

            {loading ? (
              <div className="mt-4 h-32 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            ) : secrets.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800">
                Ainda não existem segredos no cofre.
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {secrets.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                        {s.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Cifrado em {new Date(s.createdAt).toLocaleString('pt-PT')} · Valor oculto
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSecret(s)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                      title="Remover segredo"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'audit' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Sem registos de auditoria.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {log.detail}
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {log.action}
                    </p>
                  </div>
                  <span className="tabular-nums font-mono text-xs text-slate-500 dark:text-slate-400">
                    {new Date(log.createdAt).toLocaleString('pt-PT')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'readiness' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
                Checklist Real de Lançamento
              </p>
              <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-[#F1F5F9]">
                {readiness
                  ? `${readiness.score}% pronto · ${readiness.actionRequired} ação(ões) obrigatória(s)`
                  : 'A verificar prontidão...'}
              </h2>
              {readiness ? (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {readiness.passed} aprovados · {readiness.warnings} avisos · Armazenamento atual:{' '}
                  <span className="font-mono">{readiness.storageBackend}</span> (
                  {Math.max(1, Math.round(readiness.storageSizeBytes / 1024))} KB)
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingReadiness}
                onClick={() => void loadReadiness()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#0B1220] dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingReadiness ? 'animate-spin' : ''}`} />
                Revalidar
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([buildEnvProductionTemplate()], {
                    type: 'text/plain;charset=utf-8',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = '.env.production.example';
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                  notify(
                    'success',
                    'Modelo .env.production.example descarregado',
                    'Apenas placeholders — sem segredos reais.',
                  );
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-cyan-700 px-3.5 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                Descarregar .env.production.example
              </button>
            </div>
          </div>

          {readiness ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {readiness.checks.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1A2E]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                      {item.title}
                    </p>
                    <span
                      className={`shrink-0 font-mono text-[11px] font-bold uppercase ${
                        item.status === 'pass'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : item.status === 'warn'
                            ? 'text-amber-700 dark:text-[#E6C26E]'
                            : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {item.status === 'pass'
                        ? 'OK'
                        : item.status === 'warn'
                          ? 'Aviso'
                          : 'Ação'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {item.summary}
                  </p>
                  <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Próximo passo: {item.recommendation}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-36 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por categoria"
                value={accessEventType}
                onChange={(e) => {
                  const next = e.target.value;
                  setAccessEventType(next);
                  void loadAccessLogs(accessResultFilter, accessQuery, next);
                }}
                className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium dark:border-slate-700 dark:bg-[#0B1220]"
              >
                <option value="">Todas as categorias</option>
                <option value="billing.">Faturação / Códigos</option>
                <option value="payout.">Levantamentos</option>
                <option value="assistant.">Assistente / Planos</option>
                <option value="build.">Builds</option>
                <option value="shield.">RAVO SHIELD</option>
                <option value="file.">Importações</option>
                <option value="account.">Conta</option>
              </select>
              <select
                aria-label="Filtrar por resultado"
                value={accessResultFilter}
                onChange={(e) => {
                  const next = e.target.value as AccessLogResult | 'all';
                  setAccessResultFilter(next);
                  void loadAccessLogs(next, accessQuery, accessEventType);
                }}
                className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium dark:border-slate-700 dark:bg-[#0B1220]"
              >
                <option value="all">Todos os resultados</option>
                <option value="success">Sucesso</option>
                <option value="failure">Falha</option>
                <option value="blocked">Bloqueado</option>
              </select>
              <input
                type="search"
                value={accessQuery}
                onChange={(e) => {
                  const q = e.target.value;
                  setAccessQuery(q);
                  void loadAccessLogs(accessResultFilter, q, accessEventType);
                }}
                placeholder="Pesquisar evento ou ID..."
                className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([exportAccessLogsJson(accessLogs)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'ravo-access-log.json';
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                  notify('success', 'Access Log JSON exportado (sem segredos)');
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220]"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([exportAccessLogsCsv(accessLogs)], { type: 'text/csv;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'ravo-access-log.csv';
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(url);
                  notify('success', 'Access Log CSV exportado (sem segredos)');
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-cyan-700 px-3 text-xs font-semibold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar CSV
              </button>
            </div>
          </div>

          {accessPrivacyNote ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">{accessPrivacyNote}</p>
          ) : null}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F1A2E]">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-[#0B1220]">
                <tr>
                  <th className="px-4 py-3">UTC</th>
                  <th className="px-4 py-3">ID Pseudo</th>
                  <th className="px-4 py-3">Evento</th>
                  <th className="px-4 py-3">Resultado</th>
                  <th className="px-4 py-3">Correlação</th>
                  <th className="px-4 py-3">Versão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {accessLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Nenhum evento corresponde ao filtro.
                    </td>
                  </tr>
                ) : (
                  accessLogs.map((ev) => (
                    <tr key={ev.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{ev.timestampUtc}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{ev.pseudoUserId}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-mono font-semibold">{ev.eventType}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{ev.summary}</p>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] font-bold uppercase">
                        <span
                          className={
                            ev.result === 'success'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : ev.result === 'blocked'
                                ? 'text-amber-700 dark:text-[#E6C26E]'
                                : 'text-rose-700 dark:text-rose-400'
                          }
                        >
                          {ev.result}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{ev.correlationId}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{ev.appVersion}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
