import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Cpu,
  Download,
  Flag,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type {
  GameEcosystemOverview,
  LifeQuestSnapshot,
  MaturityEvaluation,
  ReverseAuditReport,
  StrategySimState,
  StrategyTile,
} from '../types.ts';

export type GameLabSection =
  | 'bridge'
  | 'ecosystem'
  | 'idea'
  | 'maturity'
  | 'lifequest'
  | 'strategy';

interface GameEcosystemPanelProps {
  projectId: string;
  section: Exclude<GameLabSection, 'bridge'>;
  onFilesChanged?: () => void;
}

interface DecomposedIdea {
  title: string;
  elevatorPitch: string;
  coreLoop: string[];
  recommendedEngine: string;
  engineReason: string;
  mvpModules: Array<{ name: string; priority: 'P0' | 'P1' | 'P2'; description: string }>;
  risks: string[];
  firstPlayableMilestone: string;
}

export function GameEcosystemPanel({
  projectId,
  section,
  onFilesChanged,
}: GameEcosystemPanelProps) {
  const { notify } = useToast();

  // Ecosystem overview
  const [overview, setOverview] = useState<GameEcosystemOverview | null>(null);

  // Idea -> GDD & Engine recommender
  const [ideaText, setIdeaText] = useState('');
  const [platforms, setPlatforms] = useState('Android + Web');
  const [scope, setScope] = useState<'prototipo' | 'indie' | 'ambicioso'>('prototipo');
  const [useOfflineIdea, setUseOfflineIdea] = useState(false);
  const [decomposing, setDecomposing] = useState(false);
  const [ideaResult, setIdeaResult] = useState<{
    providerUsed: string;
    data: DecomposedIdea;
  } | null>(null);
  const [dimension, setDimension] = useState<'2d' | '3d'>('2d');
  const [priority, setPriority] = useState<'rapidez' | 'qualidade' | 'open_source'>('rapidez');
  const [mobileFirst, setMobileFirst] = useState(true);
  const [engineRec, setEngineRec] = useState<{
    engineId: string;
    name: string;
    reason: string;
    alternatives: string[];
  } | null>(null);
  const [savingGodot, setSavingGodot] = useState(false);

  // Maturity & Reverse Audit
  const [matEngine, setMatEngine] = useState<'html5' | 'godot4' | 'unity' | 'unreal'>('godot4');
  const [matChecks, setMatChecks] = useState({
    hasDesignDoc: true,
    hasRunnableCode: true,
    hasPassingTests: false,
    testedOnRealAndroid: false,
    hasZeroAdsAudit: false,
    hasExternalBuildVerified: false,
  });
  const [maturity, setMaturity] = useState<MaturityEvaluation | null>(null);
  const [auditSubject, setAuditSubject] = useState('');
  const [auditAuthorized, setAuditAuthorized] = useState(false);
  const [reverseReport, setReverseReport] = useState<ReverseAuditReport | null>(null);

  // LIFE + QUEST
  const [lqSeed, setLqSeed] = useState(2026);
  const [lifeQuest, setLifeQuest] = useState<LifeQuestSnapshot | null>(null);
  const [lqBusy, setLqBusy] = useState(false);

  // Strategy 6x6
  const [stratSeed, setStratSeed] = useState(777);
  const [strategy, setStrategy] = useState<StrategySimState | null>(null);
  const [stratBusy, setStratBusy] = useState(false);

  const loadEcosystem = useCallback(async () => {
    try {
      const data = await apiRequest<GameEcosystemOverview>('/api/gamelab/ecosystem');
      setOverview(data);
    } catch {
      // silent
    }
  }, []);

  const initLifeQuest = useCallback(
    async (seed = lqSeed) => {
      setLqBusy(true);
      try {
        const snap = await apiRequest<LifeQuestSnapshot>('/api/gamelab/lifequest/init', {
          method: 'POST',
          body: { seed },
        });
        setLifeQuest(snap);
      } catch (err) {
        notify('error', 'Erro no LIFE + QUEST', err instanceof Error ? err.message : undefined);
      } finally {
        setLqBusy(false);
      }
    },
    [lqSeed, notify],
  );

  const initStrategy = useCallback(
    async (seed = stratSeed) => {
      setStratBusy(true);
      try {
        const st = await apiRequest<StrategySimState>('/api/gamelab/strategy/init', {
          method: 'POST',
          body: { seed },
        });
        setStrategy(st);
      } catch (err) {
        notify('error', 'Erro na Estratégia 6×6', err instanceof Error ? err.message : undefined);
      } finally {
        setStratBusy(false);
      }
    },
    [stratSeed, notify],
  );

  useEffect(() => {
    if (section === 'ecosystem' && !overview) void loadEcosystem();
    if (section === 'lifequest' && !lifeQuest) void initLifeQuest(lqSeed);
    if (section === 'strategy' && !strategy) void initStrategy(stratSeed);
  }, [section, overview, lifeQuest, strategy, loadEcosystem, initLifeQuest, initStrategy, lqSeed, stratSeed]);

  const handleDecompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ideaText.trim().length < 5) return;
    setDecomposing(true);
    try {
      const res = await apiRequest<{ providerUsed: string; data: DecomposedIdea }>(
        '/api/gamelab/decompose',
        {
          method: 'POST',
          body: {
            idea: ideaText.trim(),
            platforms: platforms.trim() || 'Android + Web',
            scope,
            useOffline: useOfflineIdea,
          },
        },
      );
      setIdeaResult(res);
    } catch (err) {
      notify('error', 'Falha ao decompor ideia', err instanceof Error ? err.message : undefined);
    } finally {
      setDecomposing(false);
    }
  };

  const handleRecommendEngine = async () => {
    try {
      const rec = await apiRequest<{
        engineId: string;
        name: string;
        reason: string;
        alternatives: string[];
      }>('/api/gamelab/recommend-engine', {
        method: 'POST',
        body: { dimension, priority, mobileFirst },
      });
      setEngineRec(rec);
    } catch (err) {
      notify('error', 'Erro ao recomendar motor', err instanceof Error ? err.message : undefined);
    }
  };

  const handleGodotStarter = async () => {
    setSavingGodot(true);
    try {
      const res = await apiRequest<{ files: string[]; count: number }>(
        `/api/projects/${projectId}/gamelab/godot-starter`,
        { method: 'POST' },
      );
      onFilesChanged?.();
      notify('success', `Starter Godot 4 adicionado (${res.count} ficheiros)`, 'Nível L1 até validação no editor Godot local.');
    } catch (err) {
      notify('error', 'Erro ao criar starter Godot 4', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingGodot(false);
    }
  };

  const handleEvaluateMaturity = async () => {
    try {
      const res = await apiRequest<MaturityEvaluation>('/api/gamelab/maturity', {
        method: 'POST',
        body: { engine: matEngine, ...matChecks },
      });
      setMaturity(res);
    } catch (err) {
      notify('error', 'Erro na avaliação', err instanceof Error ? err.message : undefined);
    }
  };

  const handleReverseAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auditAuthorized) {
      notify('warn', 'Confirme primeiro a autorização ou propriedade do projeto.');
      return;
    }
    try {
      const rep = await apiRequest<ReverseAuditReport>(
        `/api/projects/${projectId}/gamelab/reverse-audit`,
        {
          method: 'POST',
          body: { subject: auditSubject.trim() || undefined, authorized: true },
        },
      );
      setReverseReport(rep);
      notify('success', 'Auditoria ética concluída');
    } catch (err) {
      notify('error', 'Erro na auditoria ética', err instanceof Error ? err.message : undefined);
    }
  };

  const stepLifeQuest = async (choiceId?: string) => {
    if (!lifeQuest) return;
    setLqBusy(true);
    try {
      const next = await apiRequest<LifeQuestSnapshot>('/api/gamelab/lifequest/step', {
        method: 'POST',
        body: { snapshot: lifeQuest, choiceId },
      });
      setLifeQuest(next);
    } catch (err) {
      notify('error', 'Erro ao avançar simulação', err instanceof Error ? err.message : undefined);
    } finally {
      setLqBusy(false);
    }
  };

  const exportLifeQuest = async () => {
    if (!lifeQuest) return;
    try {
      await apiRequest(`/api/projects/${projectId}/gamelab/lifequest/export`, {
        method: 'POST',
        body: { snapshot: lifeQuest },
      });
      onFilesChanged?.();
      notify('success', 'Snapshot LIFE + QUEST gravado no workspace');
    } catch (err) {
      notify('error', 'Erro ao exportar snapshot', err instanceof Error ? err.message : undefined);
    }
  };

  const sendStrategyAction = async (action: {
    type: 'claim' | 'build_market' | 'diplomacy' | 'end_turn';
    x?: number;
    y?: number;
  }) => {
    if (!strategy) return;
    setStratBusy(true);
    try {
      const next = await apiRequest<StrategySimState>('/api/gamelab/strategy/action', {
        method: 'POST',
        body: { state: strategy, action },
      });
      setStrategy(next);
    } catch (err) {
      notify('error', 'Erro na ação', err instanceof Error ? err.message : undefined);
    } finally {
      setStratBusy(false);
    }
  };

  const exportStrategy = async () => {
    if (!strategy) return;
    try {
      await apiRequest(`/api/projects/${projectId}/gamelab/strategy/export`, {
        method: 'POST',
        body: { state: strategy },
      });
      onFilesChanged?.();
      notify('success', 'Estado Estratégia 6×6 gravado no workspace');
    } catch (err) {
      notify('error', 'Erro ao exportar estratégia', err instanceof Error ? err.message : undefined);
    }
  };

  if (section === 'ecosystem') {
    if (!overview) {
      return (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      );
    }
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 text-base font-bold">
            <Layers className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Módulos do Ecossistema ({overview.modules.length})
          </h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {overview.modules.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {m.layer}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-500">
                    {m.status}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold">{m.name}</p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{m.description}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <Compass className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              Referências de Design (Sem Cópia de IP)
            </h3>
            <div className="mt-3 space-y-2.5">
              {overview.referenceGames.map((g) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <p className="font-bold text-slate-900 dark:text-white">
                    {g.title} · <span className="font-medium text-emerald-700 dark:text-emerald-400">{g.genre}</span>
                  </p>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">
                    <strong className="text-slate-800 dark:text-slate-200">Diferencial original:</strong> {g.originalTwist}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="flex items-center gap-2 text-base font-bold">
                <Cpu className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Motores Suportados
              </h3>
              <div className="mt-3 space-y-2.5">
                {overview.engines.map((eng) => (
                  <div
                    key={eng.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <p className="font-bold text-slate-900 dark:text-white">{eng.name}</p>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-400">{eng.bestFor}</p>
                    <p className="mt-1 font-medium text-amber-700 dark:text-amber-400">{eng.honestyNote}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold">Fluxo de Criação ({overview.creationFlow.length} passos)</h3>
              <ol className="mt-3 grid gap-1.5 text-xs text-slate-600 sm:grid-cols-2 dark:text-slate-400">
                {overview.creationFlow.map((step, i) => (
                  <li key={step} className="flex gap-2">
                    <span className="tabular-nums font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'idea') {
    return (
      <div className="grid gap-5 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleDecompose(e)}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="flex items-center gap-2 text-base font-bold">
            <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Decompositor de Ideia → GDD
          </h3>
          <textarea
            rows={4}
            required
            value={ideaText}
            onChange={(e) => setIdeaText(e.target.value)}
            placeholder="Descreva a sua ideia de jogo original (ex.: gestão cooperativa de uma estação costeira em 2D com energia solar e diplomacia)..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={platforms}
              onChange={(e) => setPlatforms(e.target.value)}
              placeholder="Plataformas"
              className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as 'prototipo' | 'indie' | 'ambicioso')}
              className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="prototipo">Escala: Protótipo rápido</option>
              <option value="indie">Escala: Indie</option>
              <option value="ambicioso">Escala: Ambicioso</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={useOfflineIdea}
              onChange={(e) => setUseOfflineIdea(e.target.checked)}
              className="rounded border-slate-300"
            />
            Usar modo offline determinístico (sem consumir quota IA)
          </label>
          <button
            type="submit"
            disabled={decomposing || ideaText.trim().length < 5}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {decomposing ? 'A estruturar GDD...' : 'Gerar Plano MVP'}
          </button>

          {ideaResult ? (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {ideaResult.data.title}
                </p>
                <span className="font-mono text-[11px] uppercase text-emerald-700 dark:text-emerald-400">
                  {ideaResult.providerUsed}
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{ideaResult.data.elevatorPitch}</p>
              <p>
                <strong>Motor sugerido:</strong> {ideaResult.data.recommendedEngine} — {ideaResult.data.engineReason}
              </p>
              <div>
                <p className="font-semibold">Core Loop:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600 dark:text-slate-400">
                  {ideaResult.data.coreLoop.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold">Módulos MVP:</p>
                <div className="mt-1.5 space-y-1">
                  {ideaResult.data.mvpModules.map((m) => (
                    <div key={m.name} className="flex gap-2">
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        [{m.priority}]
                      </span>
                      <span>
                        <strong>{m.name}:</strong> {m.description}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="border-t border-slate-200 pt-2 dark:border-slate-800">
                <strong>Primeiro marco jogável:</strong> {ideaResult.data.firstPlayableMilestone}
              </p>
            </div>
          ) : null}
        </form>

        <div className="space-y-5 lg:col-span-5">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold">Recomendador de Motor</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={dimension}
                onChange={(e) => setDimension(e.target.value as '2d' | '3d')}
                className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="2d">Jogo 2D</option>
                <option value="3d">Jogo 3D</option>
              </select>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as 'rapidez' | 'qualidade' | 'open_source')
                }
                className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="rapidez">Rapidez</option>
                <option value="open_source">Open Source</option>
                <option value="qualidade">Qualidade máxima</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={mobileFirst}
                onChange={(e) => setMobileFirst(e.target.checked)}
              />
              Prioridade mobile / Android
            </label>
            <button
              type="button"
              onClick={() => void handleRecommendEngine()}
              className="min-h-10 w-full rounded-xl border border-emerald-700/30 bg-emerald-50 px-4 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              Recomendar Motor
            </button>
            {engineRec ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/40">
                <p className="font-bold text-emerald-900 dark:text-emerald-200">{engineRec.name}</p>
                <p className="mt-1 text-slate-700 dark:text-slate-300">{engineRec.reason}</p>
                <p className="mt-1 text-slate-500">Alternativas: {engineRec.alternatives.join(', ')}</p>
              </div>
            ) : null}
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold">Starter Godot 4 no Workspace</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Gera `godot4/project.godot`, cena principal `Main.tscn`, script GDScript e guia de importação. Nível L1 honesto até validação no Godot local.
            </p>
            <button
              type="button"
              onClick={() => void handleGodotStarter()}
              disabled={savingGodot}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
            >
              <Download className="h-3.5 w-3.5" />
              {savingGodot ? 'A gerar scaffold...' : 'Gravar Starter Godot 4'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'maturity') {
    const checkLabels: Array<{ key: keyof typeof matChecks; label: string }> = [
      { key: 'hasDesignDoc', label: 'Visão & GDD estruturado (L0)' },
      { key: 'hasRunnableCode', label: 'Código ou scaffold presente (L1)' },
      { key: 'hasPassingTests', label: 'Testes automatizados a passar (L2)' },
      { key: 'hasZeroAdsAudit', label: 'Auditoria Zero-Ads & Segredos aprovada (L3)' },
      { key: 'hasExternalBuildVerified', label: 'Build nativo verificado no motor externo' },
      { key: 'testedOnRealAndroid', label: 'Testado num telemóvel Android real (L4)' },
    ];
    return (
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 text-base font-bold">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Avaliador de Maturidade L0–L6
          </h3>
          <select
            value={matEngine}
            onChange={(e) =>
              setMatEngine(e.target.value as 'html5' | 'godot4' | 'unity' | 'unreal')
            }
            className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="html5">HTML5 / Web / PWA</option>
            <option value="godot4">Godot 4 (motor nativo)</option>
            <option value="unity">Unity (motor nativo)</option>
            <option value="unreal">Unreal Engine 5 (motor nativo)</option>
          </select>
          <div className="space-y-2">
            {checkLabels.map((c) => (
              <label
                key={c.key}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-medium dark:border-slate-800"
              >
                <input
                  type="checkbox"
                  checked={matChecks[c.key]}
                  onChange={(e) =>
                    setMatChecks((prev) => ({ ...prev, [c.key]: e.target.checked }))
                  }
                />
                {c.label}
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleEvaluateMaturity()}
            className="min-h-11 w-full rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Calcular Nível Real
          </button>
          {maturity ? (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex items-center justify-between">
                <span className="font-display text-xl font-bold text-emerald-700 dark:text-emerald-400">
                  {maturity.level}
                </span>
                <span className="font-semibold">{maturity.label}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{maturity.summary}</p>
              <ul className="list-disc space-y-0.5 pl-4 text-slate-500">
                {maturity.nextSteps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <form
          onSubmit={(e) => void handleReverseAudit(e)}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="flex items-center gap-2 text-base font-bold">
            <ShieldAlert className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Reverse Audit Ético (6 Relatórios)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Auditoria apenas sobre projetos próprios ou expressamente autorizados. Nunca contorna DRM, licenças ou sistemas fechados de terceiros.
          </p>
          <input
            type="text"
            value={auditSubject}
            onChange={(e) => setAuditSubject(e.target.value)}
            placeholder="Nome do sistema ou módulo autorizado (opcional)"
            className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
          />
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <input
              type="checkbox"
              checked={auditAuthorized}
              onChange={(e) => setAuditAuthorized(e.target.checked)}
              className="mt-0.5"
            />
            Confirmo que sou proprietário deste projeto ou tenho autorização explícita para auditar os seus ficheiros e metadados.
          </label>
          <button
            type="submit"
            disabled={!auditAuthorized}
            className="min-h-11 w-full rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900"
          >
            Executar Auditoria Autorizada
          </button>
          {reverseReport ? (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/70">
              {reverseReport.sections.map((sec) => (
                <div key={sec.title} className="border-b border-slate-200/70 pb-2 last:border-0 last:pb-0 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{sec.title}</span>
                    <span className="font-mono uppercase text-emerald-700 dark:text-emerald-400">
                      {sec.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-400">{sec.findings.join(' ')}</p>
                </div>
              ))}
            </div>
          ) : null}
        </form>
      </div>
    );
  }

  if (section === 'lifequest') {
    const activeNode = lifeQuest?.questNodes.find((n) => n.id === lifeQuest.activeNodeId);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold">
              <Users className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              RAVO LIFE + QUEST (Determinístico)
            </h3>
            {lifeQuest ? (
              <p className="mt-0.5 tabular-nums text-xs text-slate-500 dark:text-slate-400">
                Dia {lifeQuest.day}, {String(lifeQuest.hour).padStart(2, '0')}:00 · {lifeQuest.weather} · Tensão global: {lifeQuest.worldTension}%
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              value={lqSeed}
              onChange={(e) => setLqSeed(Number(e.target.value) || 2026)}
              className="min-h-9 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              aria-label="Seed LIFE + QUEST"
            />
            <button
              type="button"
              onClick={() => void initLifeQuest(lqSeed)}
              disabled={lqBusy}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reiniciar
            </button>
            <button
              type="button"
              onClick={() => void stepLifeQuest()}
              disabled={lqBusy || !lifeQuest}
              className="min-h-9 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Avançar +4h
            </button>
            <button
              type="button"
              onClick={() => void exportLifeQuest()}
              disabled={!lifeQuest}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5" />
              Gravar no Workspace
            </button>
          </div>
        </div>

        {lifeQuest ? (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              {lifeQuest.npcs.map((npc) => (
                <div
                  key={npc.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{npc.name}</p>
                      <p className="text-emerald-700 dark:text-emerald-400">{npc.role}</p>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">{npc.location}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 tabular-nums">
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">Humor</p>
                      <p className="font-mono font-bold">{npc.mood}%</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">Confiança</p>
                      <p className="font-mono font-bold">{npc.trust}%</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-slate-500">Energia</p>
                      <p className="font-mono font-bold">{npc.energy}%</p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-slate-600 dark:text-slate-400">{npc.lastAction}</p>
                </div>
              ))}
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Nó Narrativo Ativo
                </p>
                {activeNode ? (
                  <>
                    <h4 className="mt-1 text-sm font-bold">{activeNode.title}</h4>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {activeNode.description}
                    </p>
                    <div className="mt-3 space-y-2">
                      {activeNode.choices.map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          disabled={lqBusy}
                          onClick={() => void stepLifeQuest(ch.id)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs transition hover:border-emerald-400 hover:bg-emerald-50/50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950"
                        >
                          <p className="font-bold text-slate-900 dark:text-white">{ch.label}</p>
                          <p className="mt-0.5 text-slate-500">{ch.effect}</p>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    Arco narrativo concluído! Altere a seed e reinicie para explorar outro desfecho.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Diário da Simulação
                </p>
                <div className="max-h-40 space-y-1.5 overflow-y-auto text-xs text-slate-600 dark:text-slate-400">
                  {lifeQuest.history.map((entry, idx) => (
                    <p key={idx}>{entry}</p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // STRATEGY 6x6
  const tileStyle = (tile: StrategyTile) => {
    if (tile.terrain === 'agua') return 'bg-sky-900/20 text-sky-900 dark:bg-sky-950/60 dark:text-sky-300 border-sky-300/60 dark:border-sky-800';
    if (tile.owner === 'player') return 'bg-emerald-600/20 text-emerald-950 dark:bg-emerald-900/50 dark:text-emerald-100 border-emerald-500';
    if (tile.owner === 'rival') return 'bg-rose-500/15 text-rose-950 dark:bg-rose-950/50 dark:text-rose-200 border-rose-400/70';
    if (tile.terrain === 'floresta') return 'bg-lime-100/70 text-lime-950 dark:bg-lime-950/30 dark:text-lime-200 border-lime-300/60 dark:border-lime-900';
    if (tile.terrain === 'ruina') return 'bg-slate-200/80 text-slate-900 dark:bg-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700';
    return 'bg-amber-50/70 text-slate-900 dark:bg-slate-900 dark:text-slate-200 border-slate-200 dark:border-slate-800';
  };

  const ownedCount = strategy ? strategy.map.filter((t) => t.owner === 'player').length : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold">
            <Flag className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Vertical Slice: Estratégia 6×6 Jogável
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Objetivo: conquistar 12 territórios ou atingir 100 de Ciência. Clique numa casa para conquistar ou reforçar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            value={stratSeed}
            onChange={(e) => setStratSeed(Number(e.target.value) || 777)}
            className="min-h-9 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            aria-label="Seed Estratégia"
          />
          <button
            type="button"
            onClick={() => void initStrategy(stratSeed)}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium dark:border-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Novo mapa
          </button>
          <button
            type="button"
            onClick={() => void exportStrategy()}
            disabled={!strategy}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            <Download className="h-3.5 w-3.5" />
            Gravar no Workspace
          </button>
        </div>
      </div>

      {strategy ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-3 gap-2 tabular-nums sm:grid-cols-6">
              {[
                { k: 'Turno', v: strategy.turn },
                { k: 'Territórios', v: `${ownedCount}/12` },
                { k: 'Ouro', v: strategy.gold },
                { k: 'Comida', v: strategy.food },
                { k: 'Ciência', v: `${strategy.science}/100` },
                { k: 'Diplomacia', v: strategy.diplomacy },
              ].map((stat) => (
                <div key={stat.k} className="rounded-xl bg-slate-50 px-2.5 py-2 text-center dark:bg-slate-950">
                  <p className="text-[10px] uppercase text-slate-500">{stat.k}</p>
                  <p className="font-mono text-xs font-bold">{stat.v}</p>
                </div>
              ))}
            </div>

            {strategy.status === 'vitoria' ? (
              <div className="rounded-xl border border-emerald-400 bg-emerald-50 p-3 text-center text-sm font-bold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                Vitória alcançada no turno {strategy.turn}! Pode reiniciar ou gravar o estado no workspace.
              </div>
            ) : null}

            <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
              {strategy.map.map((tile) => (
                <button
                  key={`${tile.x}-${tile.y}`}
                  type="button"
                  disabled={stratBusy || strategy.status !== 'em_curso'}
                  onClick={() =>
                    void sendStrategyAction({ type: 'claim', x: tile.x, y: tile.y })
                  }
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (tile.owner === 'player') {
                      void sendStrategyAction({ type: 'build_market', x: tile.x, y: tile.y });
                    }
                  }}
                  title={`(${tile.x},${tile.y}) ${tile.terrain} · ${tile.owner} · clique dir. no seu setor para Mercado`}
                  className={`flex min-h-14 flex-col items-center justify-center rounded-xl border p-1 text-center transition hover:brightness-95 disabled:opacity-60 sm:min-h-16 ${tileStyle(tile)}`}
                >
                  <span className="text-[10px] font-bold uppercase leading-none">
                    {tile.owner === 'player'
                      ? 'TU'
                      : tile.owner === 'rival'
                        ? 'RIV'
                        : tile.terrain.slice(0, 3)}
                  </span>
                  <span className="mt-1 tabular-nums font-mono text-[10px]">
                    {tile.building === 'mercado'
                      ? 'MKT'
                      : tile.resource === 'ciencia'
                        ? '+CI'
                        : tile.resource === 'ouro'
                          ? '+OU'
                          : tile.garrison > 0
                            ? `G${tile.garrison}`
                            : '·'}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={stratBusy || strategy.status !== 'em_curso'}
                onClick={() => void sendStrategyAction({ type: 'diplomacy' })}
                className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
              >
                Diplomacia (12 Ouro)
              </button>
              <button
                type="button"
                disabled={stratBusy || strategy.status !== 'em_curso'}
                onClick={() => {
                  const playerTile = strategy.map.find(
                    (t) => t.owner === 'player' && t.building !== 'mercado',
                  );
                  if (!playerTile) {
                    notify('info', 'Todos os seus setores já têm Mercado.');
                    return;
                  }
                  void sendStrategyAction({
                    type: 'build_market',
                    x: playerTile.x,
                    y: playerTile.y,
                  });
                }}
                className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
              >
                Erguer Mercado (18 Ouro)
              </button>
              <button
                type="button"
                disabled={stratBusy || strategy.status !== 'em_curso'}
                onClick={() => void sendStrategyAction({ type: 'end_turn' })}
                className="min-h-10 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Terminar Turno
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Registo de Operações
            </p>
            <div className="max-h-72 space-y-1.5 overflow-y-auto text-xs text-slate-600 dark:text-slate-400">
              {strategy.log.map((entry, idx) => (
                <p key={idx}>{entry}</p>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
