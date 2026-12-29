import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FlaskConical,
  Gamepad2,
  Play,
  Send,
  Smartphone,
  Square,
  Terminal,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { ApiError, apiRequest, buildWsUrl } from '../../lib/api.ts';
import type { GameLabCommandEntry, GameLabSession, GameTestSuiteReport } from '../../types.ts';
import { GameEcosystemPanel, type GameLabSection } from '../GameEcosystemPanel.tsx';
import { BetweenLivesGame } from '../../game/betweenLives/BetweenLivesGame.tsx';

type TabGameLabSection = GameLabSection | 'between-lives';

interface TabGameLabProps {
  projectId: string;
  voiceCommand?: string | null;
  onConsumeVoiceCommand?: () => void;
  onFilesChanged?: () => void;
}

const GAMELAB_SECTIONS: Array<{ id: TabGameLabSection; label: string }> = [
  { id: 'bridge', label: 'Bridge Remota' },
  { id: 'between-lives', label: 'Between Lives' },
  { id: 'ecosystem', label: 'Ecossistema' },
  { id: 'idea', label: 'Ideia & Motor' },
  { id: 'maturity', label: 'Maturidade & Audit' },
  { id: 'lifequest', label: 'LIFE + QUEST' },
  { id: 'strategy', label: 'Estratégia 6×6' },
];

export function TabGameLab({
  projectId,
  voiceCommand,
  onConsumeVoiceCommand,
  onFilesChanged,
}: TabGameLabProps) {
  const { notify, confirm } = useToast();
  const [section, setSection] = useState<TabGameLabSection>('bridge');

  const handleExportBetweenLivesKit = useCallback(async () => {
    try {
      const res = await apiRequest<{ files: string[]; count: number }>(
        `/api/projects/${projectId}/gamelab/between-lives/export`,
        { method: 'POST' },
      );
      onFilesChanged?.();
      notify(
        'success',
        'Kit Unity URP exportado',
        `${res.count} ficheiros gravados em between-lives/ no workspace (snapshot criado).`,
      );
    } catch (err) {
      notify(
        'error',
        'Erro ao exportar kit Between Lives',
        err instanceof Error ? err.message : 'Tenta novamente.',
      );
    }
  }, [projectId, onFilesChanged, notify]);
  const [sessions, setSessions] = useState<GameLabSession[]>([]);
  const [engine, setEngine] = useState<'unity' | 'unreal' | 'godot'>('unity');
  const [provider, setProvider] = useState<'mock-local' | 'cloud-gpu'>('mock-local');
  const [starting, setStarting] = useState(false);
  const [commandPt, setCommandPt] = useState('');
  const [sendingCmd, setSendingCmd] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [runningTests, setRunningTests] = useState(false);
  const [testReport, setTestReport] = useState<GameTestSuiteReport | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotOffsetRef = useRef({ rx: 0, ry: 0 });

  const handleRunTestSuite = async () => {
    setRunningTests(true);
    try {
      const report = await apiRequest<GameTestSuiteReport>(
        `/api/projects/${projectId}/gamelab/test-suite`,
        { method: 'POST' },
      );
      setTestReport(report);
      notify(
        report.allPassed ? 'success' : 'warn',
        `RAVO TEST LAB: ${report.passed}/${report.total} aprovados`,
        `Concluído em ${report.durationMs}ms.`,
      );
    } catch (err) {
      notify('error', 'Erro no RAVO TEST LAB', err instanceof Error ? err.message : undefined);
    } finally {
      setRunningTests(false);
    }
  };

  const loadSessions = useCallback(async () => {
    try {
      const data = await apiRequest<GameLabSession[]>(
        `/api/projects/${projectId}/gamelab/session`,
      );
      setSessions(data);
    } catch {
      // silent refresh error
    }
  }, [projectId]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const activeSession =
    sessions.find((s) => s.status === 'running') ?? sessions[0] ?? null;

  // WebSocket live stream + 2.5s fallback
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') {
      setWsConnected(false);
      return;
    }

    const wsUrl = buildWsUrl('gamelab', activeSession.id);
    let ws: WebSocket | null = null;
    if (wsUrl) {
      try {
        ws = new WebSocket(wsUrl);
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => setWsConnected(false);
        ws.onerror = () => setWsConnected(false);
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as {
              data?: { session?: GameLabSession };
            };
            const updated = msg.data?.session;
            if (updated) {
              setSessions((prev) =>
                prev.map((s) => (s.id === updated.id ? updated : s)),
              );
            }
          } catch {
            // ignore
          }
        };
      } catch {
        setWsConnected(false);
      }
    }

    const poll = setInterval(() => {
      void loadSessions();
    }, 2500);

    return () => {
      clearInterval(poll);
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  }, [activeSession?.id, activeSession?.status, loadSessions]);

  // Interactive HTML5 canvas wireframe scene preview
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let angle = 0;

    const vertices: Array<[number, number, number]> = [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ];
    const edges: Array<[number, number]> = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#090f1a';
      ctx.fillRect(0, 0, w, h);

      // Perspective ground grid
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= w; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, h * 0.62);
        ctx.lineTo(w / 2 + (gx - w / 2) * 2.2, h);
        ctx.stroke();
      }
      for (let gy = h * 0.62; gy <= h; gy += 18) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      if (activeSession?.status === 'running') {
        angle += 0.018;
      }

      const rx = 0.45 + rotOffsetRef.current.rx;
      const ry = angle + rotOffsetRef.current.ry;

      const project = ([x, y, z]: [number, number, number]): [number, number] => {
        const x1 = x * Math.cos(ry) - z * Math.sin(ry);
        const z1 = x * Math.sin(ry) + z * Math.cos(ry);
        const y2 = y * Math.cos(rx) - z1 * Math.sin(rx);
        const z2 = y * Math.sin(rx) + z1 * Math.cos(rx);
        const scale = 200 / (4.2 + z2);
        return [w / 2 + x1 * scale, h / 2 - 14 + y2 * scale];
      };

      const pts = vertices.map(project);
      ctx.strokeStyle = activeSession?.status === 'running' ? '#34d399' : '#64748b';
      ctx.lineWidth = 2;
      for (const [a, b] of edges) {
        ctx.beginPath();
        ctx.moveTo(pts[a][0], pts[a][1]);
        ctx.lineTo(pts[b][0], pts[b][1]);
        ctx.stroke();
      }

      // Telemetry HUD inside viewport
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '12px ui-monospace, monospace';
      const label = activeSession
        ? `${activeSession.engine.toUpperCase()} · ${activeSession.sceneName} · ${activeSession.resolution} · ${activeSession.fps} FPS`
        : 'Viewport remoto pronto — inicie uma sessão abaixo';
      ctx.fillText(label, 12, 22);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeSession]);

  const startSession = async (confirmPaid = false) => {
    setStarting(true);
    try {
      const created = await apiRequest<GameLabSession>(
        `/api/projects/${projectId}/gamelab/session`,
        {
          method: 'POST',
          body: { engine, provider, confirmPaid },
        },
      );
      setSessions((prev) => [created, ...prev]);
      notify('success', `Sessão ${engine.toUpperCase()} iniciada`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 402 && err.data?.requiresConfirmation) {
        const accepted = await confirm({
          title: 'Confirmar Sessão Cloud GPU ($0.68/h)',
          description:
            typeof err.data.error === 'string'
              ? err.data.error
              : 'Esta estação remota utiliza GPU dedicada com custo estimado de $0.68/h. Pretende confirmar explicitamente?',
          confirmLabel: 'Confirmar e Iniciar',
        });
        if (accepted) {
          await startSession(true);
        }
      } else {
        notify('error', 'Erro ao iniciar Game Lab', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setStarting(false);
    }
  };

  const sendCommand = useCallback(
    async (cmdText: string) => {
      if (!activeSession || activeSession.status !== 'running') {
        notify('warn', 'Inicie primeiro uma sessão Game Lab.');
        return;
      }
      const trimmed = cmdText.trim();
      if (!trimmed) return;
      setSendingCmd(true);
      try {
        const res = await apiRequest<{ session: GameLabSession; entry: GameLabCommandEntry }>(
          `/api/projects/${projectId}/gamelab/${activeSession.id}/command`,
          {
            method: 'POST',
            body: { commandPt: trimmed },
          },
        );
        setSessions((prev) =>
          prev.map((s) => (s.id === res.session.id ? res.session : s)),
        );
        setCommandPt('');
      } catch (err) {
        notify('error', 'Erro ao enviar comando', err instanceof Error ? err.message : undefined);
      } finally {
        setSendingCmd(false);
      }
    },
    [activeSession, notify, projectId],
  );

  // Consume voice command forwarded from ProjectWorkspacePage
  useEffect(() => {
    if (voiceCommand && activeSession?.status === 'running') {
      void sendCommand(voiceCommand);
      onConsumeVoiceCommand?.();
    } else if (voiceCommand) {
      setCommandPt(voiceCommand);
      onConsumeVoiceCommand?.();
    }
  }, [voiceCommand, activeSession?.status, sendCommand, onConsumeVoiceCommand]);

  const stopSession = async () => {
    if (!activeSession) return;
    try {
      const updated = await apiRequest<GameLabSession>(
        `/api/projects/${projectId}/gamelab/${activeSession.id}/stop`,
        { method: 'POST' },
      );
      setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      notify('info', 'Sessão remota terminada');
    } catch (err) {
      notify('error', 'Erro ao parar sessão', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation for RAVO Game Ecosystem + RAVO TEST LAB */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="overflow-x-auto">
          <div className="inline-flex min-w-full gap-1 rounded-2xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0F1A2E]">
            {GAMELAB_SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                className={`min-h-9 shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition ${
                  section === s.id
                    ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={runningTests}
          onClick={() => void handleRunTestSuite()}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-50 px-4 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50 dark:border-[#E6C26E]/50 dark:bg-[#E6C26E]/12 dark:text-[#E6C26E]"
        >
          <FlaskConical className="h-3.5 w-3.5" />
          {runningTests ? 'A testar jogos...' : 'RAVO TEST LAB'}
        </button>
      </div>

      {testReport ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-[#0F1A2E]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <span className={testReport.allPassed ? 'font-bold text-emerald-700 dark:text-emerald-400' : 'font-bold text-amber-700 dark:text-[#E6C26E]'}>
              RAVO TEST LAB · {testReport.passed}/{testReport.total} verificações aprovadas
            </span>
            <span className="tabular-nums font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {testReport.durationMs}ms
            </span>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {testReport.checks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#0B1220]"
              >
                {chk.passed ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white">{chk.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{chk.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {section === 'between-lives' ? (
        <BetweenLivesGame
          projectId={projectId}
          onFilesChanged={onFilesChanged}
          onNotify={notify}
          onExportKit={handleExportBetweenLivesKit}
        />
      ) : section !== 'bridge' ? (
        <GameEcosystemPanel
          projectId={projectId}
          section={section}
          onFilesChanged={onFilesChanged}
        />
      ) : (
        <>
      {/* Configuration & Honest notice */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Gamepad2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold">RAVO GAME LAB — Unity, Unreal & Godot</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Controlo remoto por navegador/Android com comandos em português e exportação aberta para PC local.
              </p>
            </div>
          </div>

          {activeSession?.status === 'running' ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Wifi className="h-3.5 w-3.5" />
                {wsConnected ? 'WebSocket ativo' : 'Sync ativo'}
              </span>
              <button
                type="button"
                onClick={() => void stopSession()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5" />
                Parar Sessão
              </button>
            </div>
          ) : null}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Motor de Jogo
            </label>
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value as 'unity' | 'unreal' | 'godot')}
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="unity">Unity (Remote Bridge)</option>
              <option value="unreal">Unreal Engine (Remote Bridge)</option>
              <option value="godot">Godot Engine</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Infraestrutura
            </label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as 'mock-local' | 'cloud-gpu')}
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="mock-local">Simulação Local ($0.00/h · Gratuito)</option>
              <option value="cloud-gpu">Estação Cloud GPU ($0.68/h · Requer confirmação)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void startSession(false)}
              disabled={starting}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {starting ? 'A iniciar estação...' : 'Iniciar Sessão Remota'}
            </button>
          </div>
        </div>

        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-950/60 dark:text-slate-400">
          Nota transparente: o streaming binário completo de vídeo de uma VM Unity/Unreal exige uma
          instância GPU dedicada provisionada. Esta sessão valida o ciclo de controlo remoto,
          comandos em português, confirmação de custo e portabilidade sem aprisionamento para PC local.
        </p>
      </div>

      {/* Viewport & Touch Controls */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Cpu className="h-4 w-4 text-emerald-600" />
              Viewport Remoto Interativo
            </span>
            {activeSession?.lastBuildTarget ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                <Smartphone className="h-3.5 w-3.5" />
                {activeSession.lastBuildTarget}
              </span>
            ) : null}
          </div>

          <canvas
            ref={canvasRef}
            width={640}
            height={320}
            className="w-full rounded-xl border border-slate-800 bg-slate-950"
          />

          {/* Camera orbit touch buttons + PT preset commands */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  rotOffsetRef.current.ry -= 0.4;
                }}
                className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
              >
                Rodar Esq.
              </button>
              <button
                type="button"
                onClick={() => {
                  rotOffsetRef.current.ry += 0.4;
                }}
                className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
              >
                Rodar Dir.
              </button>
              <button
                type="button"
                onClick={() => {
                  rotOffsetRef.current = { rx: 0, ry: 0 };
                }}
                className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
              >
                Centrar
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['iniciar cena', 'compilar android', 'baixo consumo', 'exportar pc'].map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  disabled={!activeSession || activeSession.status !== 'running' || sendingCmd}
                  onClick={() => void sendCommand(cmd)}
                  className="min-h-9 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 disabled:opacity-40 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendCommand(commandPt);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={commandPt}
              onChange={(e) => setCommandPt(e.target.value)}
              placeholder='Comando em português (ex.: "compilar android", "recalcular iluminação")'
              className="min-h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={!activeSession || activeSession.status !== 'running' || sendingCmd || !commandPt.trim()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Enviar
            </button>
          </form>
        </div>

        {/* Command Log */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2">
            <Terminal className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-semibold">Registo de Comandos Game Lab</h3>
          </div>

          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {!activeSession || activeSession.commands.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800">
                Nenhum comando enviado nesta sessão ainda.
              </p>
            ) : (
              activeSession.commands.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      PT: “{entry.commandPt}”
                    </span>
                    <span
                      className={
                        entry.status === 'ok'
                          ? 'font-semibold text-emerald-600'
                          : 'font-semibold text-amber-600'
                      }
                    >
                      {entry.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-sky-700 dark:text-sky-400">
                    {entry.translatedAction}
                  </p>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">{entry.output}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
