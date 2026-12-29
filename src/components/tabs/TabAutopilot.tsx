import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Play,
  ShieldCheck,
  Square,
  Terminal,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest, buildWsUrl } from '../../lib/api.ts';
import type { AutopilotRun, ProjectSummary } from '../../types.ts';

interface TabAutopilotProps {
  project: ProjectSummary;
  initialGoal?: string;
  onClearVoiceGoal?: () => void;
  onFilesChanged?: () => void;
}

const GOAL_PRESETS = [
  'Criar calculadora que soma dois números e tem teste',
  'Criar aplicação checklist de tarefas em português',
  'Criar landing page moderna em português com testes',
  'Criar API REST Node com endpoints e testes automáticos',
];

const STATUS_LABEL: Record<AutopilotRun['status'], string> = {
  queued: 'Em fila',
  running: 'Em execução',
  awaiting_approval: 'A aguardar aprovação (Supervisionado)',
  done: 'Concluído e verificado',
  failed: 'Falhou dentro do orçamento',
  stopped: 'Interrompido pelo utilizador',
};

export function TabAutopilot({
  project,
  initialGoal,
  onClearVoiceGoal,
  onFilesChanged,
}: TabAutopilotProps) {
  const { capabilities } = useAuth();
  const { notify } = useToast();

  const [runs, setRuns] = useState<AutopilotRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [goal, setGoal] = useState('');
  const [useOffline, setUseOffline] = useState(false);
  const [maxIterations, setMaxIterations] = useState(3);
  const [starting, setStarting] = useState(false);
  const [connectionMode, setConnectionMode] = useState<'idle' | 'websocket' | 'polling'>('idle');

  const wsRef = useRef<WebSocket | null>(null);
  const pollRef = useRef<number | null>(null);
  const lastDoneIdRef = useRef<string | null>(null);

  const loadRuns = useCallback(async () => {
    try {
      const list = await apiRequest<AutopilotRun[]>(`/api/projects/${project.id}/autopilot`);
      setRuns(list);
      if (list.length > 0 && !selectedRunId) {
        setSelectedRunId(list[0].id);
      }
      return list;
    } catch {
      return [];
    }
  }, [project.id, selectedRunId]);

  useEffect(() => {
    void loadRuns();
  }, [project.id]);

  const activeRun = runs.find((r) => r.id === selectedRunId) ?? runs[0] ?? null;

  const stopSubscriptions = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    setConnectionMode('idle');
  };

  useEffect(() => {
    return () => stopSubscriptions();
  }, []);

  const mergeRunUpdate = useCallback(
    (updated: AutopilotRun) => {
      setRuns((prev) => {
        const exists = prev.some((r) => r.id === updated.id);
        return exists ? prev.map((r) => (r.id === updated.id ? updated : r)) : [updated, ...prev];
      });
      if (updated.status === 'done' && lastDoneIdRef.current !== updated.id) {
        lastDoneIdRef.current = updated.id;
        onFilesChanged?.();
      }
    },
    [onFilesChanged],
  );

  const subscribeToRun = useCallback(
    (runId: string) => {
      stopSubscriptions();

      const startPollingFallback = () => {
        if (pollRef.current !== null) return;
        setConnectionMode('polling');
        pollRef.current = window.setInterval(async () => {
          const list = await loadRuns();
          const current = list.find((r) => r.id === runId);
          if (current) {
            mergeRunUpdate(current);
            if (current.status === 'done' || current.status === 'failed' || current.status === 'stopped') {
              stopSubscriptions();
            }
          }
        }, 2000);
      };

      const url = buildWsUrl('autopilot', runId);
      if (!url || typeof WebSocket === 'undefined') {
        startPollingFallback();
        return;
      }

      try {
        const ws = new WebSocket(url);
        wsRef.current = ws;
        ws.onopen = () => setConnectionMode('websocket');
        ws.onmessage = (ev) => {
          try {
            const payload = JSON.parse(ev.data) as {
              type?: string;
              run?: AutopilotRun;
              data?: Partial<AutopilotRun>;
            };
            const updatedRun =
              payload.run && payload.run.id && Array.isArray(payload.run.logs)
                ? payload.run
                : payload.data && payload.data.id && Array.isArray(payload.data.logs)
                  ? (payload.data as AutopilotRun)
                  : null;
            if (updatedRun) {
              mergeRunUpdate(updatedRun);
              if (
                updatedRun.status === 'done' ||
                updatedRun.status === 'failed' ||
                updatedRun.status === 'stopped'
              ) {
                stopSubscriptions();
              }
            }
          } catch {
            // ignore parse noise
          }
        };
        ws.onerror = () => {
          startPollingFallback();
        };
        ws.onclose = () => {
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
        };
      } catch {
        startPollingFallback();
      }
    },
    [loadRuns, mergeRunUpdate],
  );

  const handleStart = useCallback(
    async (customGoal?: string) => {
      const targetGoal = (customGoal ?? goal).trim();
      if (targetGoal.length < 3) return;
      setStarting(true);
      try {
        const run = await apiRequest<AutopilotRun>(`/api/projects/${project.id}/autopilot/start`, {
          method: 'POST',
          body: {
            goal: targetGoal,
            useOfflineFallback: useOffline,
            maxIterations,
          },
        });
        setRuns((prev) => [run, ...prev]);
        setSelectedRunId(run.id);
        setGoal('');
        subscribeToRun(run.id);
        notify('info', 'RAVO AUTOPILOT iniciado', `Objetivo: ${targetGoal}`);
      } catch (err) {
        notify('error', 'Falha ao iniciar Autopilot', err instanceof Error ? err.message : undefined);
      } finally {
        setStarting(false);
      }
    },
    [goal, maxIterations, notify, project.id, subscribeToRun, useOffline],
  );

  useEffect(() => {
    if (initialGoal) {
      setGoal(initialGoal);
      onClearVoiceGoal?.();
      void handleStart(initialGoal);
    }
  }, [handleStart, initialGoal, onClearVoiceGoal]);

  const handleApprove = async (runId: string) => {
    try {
      const updated = await apiRequest<AutopilotRun>(
        `/api/projects/${project.id}/autopilot/${runId}/approve`,
        { method: 'POST' },
      );
      mergeRunUpdate(updated);
      subscribeToRun(runId);
      notify('success', 'Execução aprovada', 'O Autopilot está a gerar e testar os ficheiros.');
    } catch (err) {
      notify('error', 'Erro ao aprovar', err instanceof Error ? err.message : undefined);
    }
  };

  const handleStop = async (runId: string) => {
    try {
      const updated = await apiRequest<AutopilotRun>(
        `/api/projects/${project.id}/autopilot/${runId}/stop`,
        { method: 'POST' },
      );
      mergeRunUpdate(updated);
      notify('warn', 'Paragem solicitada', 'O ciclo será interrompido com segurança.');
    } catch (err) {
      notify('error', 'Erro ao parar', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Start Form */}
      <div className="space-y-5 lg:col-span-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            RAVO AUTOPILOT & REPAIR · Ciclo Verificável
          </p>
          <h2 className="font-display mt-1 text-lg font-bold">
            Planear · Gerar · Executar · Reparar
          </h2>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            O Autopilot só declara conclusão após executar os testes no runner isolado com exitCode 0.
            Em modo <strong>Supervisionado</strong>, pausa após planear para pedir a sua aprovação.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleStart();
            }}
            className="mt-4 space-y-3"
          >
            <textarea
              rows={3}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Descreva o que construir ou reparar..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm outline-none focus:border-emerald-600 focus:bg-white dark:border-slate-700 dark:bg-slate-950"
            />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
                <input
                  type="checkbox"
                  checked={useOffline}
                  onChange={(e) => setUseOffline(e.target.checked)}
                  className="h-4 w-4 accent-emerald-700"
                />
                <span>Modo offline (7 cenários)</span>
              </label>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
                <span>Máx. reparos:</span>
                <select
                  value={maxIterations}
                  onChange={(e) => setMaxIterations(Number(e.target.value))}
                  className="bg-transparent font-semibold outline-none"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} ciclos
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={starting || goal.trim().length < 3}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {starting
                ? 'A iniciar...'
                : capabilities?.hasGeminiKey && !useOffline
                  ? `Executar Autopilot (${capabilities.aiModel})`
                  : 'Executar Autopilot (Offline PT)'}
            </button>
          </form>

          <div className="mt-4">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Cenários prontos a testar:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGoal(preset)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* History list */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Execuções do Projeto ({runs.length})
          </h3>
          <div className="mt-2.5 max-h-60 space-y-2 overflow-y-auto">
            {runs.length === 0 ? (
              <p className="text-xs text-slate-500">Ainda sem execuções de Autopilot.</p>
            ) : (
              runs.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRunId(r.id)}
                  className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                    activeRun?.id === r.id
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {r.goal}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {STATUS_LABEL[r.status]} · {r.providerUsed} · {r.filesWritten.length} ficheiros
                  </p>
                </button>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Live Execution Monitor */}
      <div className="lg:col-span-7">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {!activeRun ? (
            <div className="py-12 text-center">
              <Wrench className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Selecione um objetivo para iniciar o ciclo automático
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Acompanhe o plano, geração, testes isolados e auto-reparação em tempo real.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {STATUS_LABEL[activeRun.status]}
                    {connectionMode !== 'idle' ? ` · ${connectionMode}` : ''}
                  </p>
                  <h3 className="font-display mt-1 text-lg font-bold">{activeRun.goal}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Etapa: {activeRun.currentStep} · Ciclo {activeRun.iteration}/{activeRun.maxIterations} · Modo {activeRun.mode}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {activeRun.status === 'awaiting_approval' ? (
                    <button
                      type="button"
                      onClick={() => void handleApprove(activeRun.id)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Aprovar Execução
                    </button>
                  ) : null}

                  {activeRun.status === 'running' ||
                  activeRun.status === 'queued' ||
                  activeRun.status === 'awaiting_approval' ? (
                    <button
                      type="button"
                      onClick={() => void handleStop(activeRun.id)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Parar
                    </button>
                  ) : null}
                </div>
              </div>

              {activeRun.planSummary ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                  <p className="font-semibold text-slate-800 dark:text-slate-100">Plano Técnico</p>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">{activeRun.planSummary}</p>
                  {activeRun.plannedFiles && activeRun.plannedFiles.length > 0 ? (
                    <p className="mt-1.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                      Ficheiros: {activeRun.plannedFiles.join(', ')} · Teste: {activeRun.testCommand}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* Live Log Timeline */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Terminal className="h-3.5 w-3.5" /> Registo de Execução e Reparação
                </p>
                <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl bg-slate-950 p-3.5 font-mono text-xs text-slate-200">
                  {activeRun.logs.map((log, i) => (
                    <div key={i} className="flex gap-2">
                      <span className="shrink-0 text-slate-500">[{log.step}]</span>
                      <span
                        className={
                          log.level === 'ok'
                            ? 'text-emerald-400'
                            : log.level === 'error'
                              ? 'text-rose-400'
                              : log.level === 'warn'
                                ? 'text-amber-300'
                                : 'text-slate-200'
                        }
                      >
                        {log.message}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {activeRun.lastStdout ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <p className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" /> Saída dos testes (stdout)
                  </p>
                  <pre className="mt-1.5 whitespace-pre-wrap font-mono text-slate-800 dark:text-slate-200">
                    {activeRun.lastStdout}
                  </pre>
                </div>
              ) : null}

              {activeRun.errorExplanation ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  <p className="font-semibold">Diagnóstico RAVO REPAIR (em Português)</p>
                  <p className="mt-1 whitespace-pre-wrap">{activeRun.errorExplanation}</p>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
