import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CloudDownload,
  Code2,
  Cpu,
  Download,
  FileUp,
  Gamepad2,
  Hammer,
  LayoutGrid,
  ListChecks,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { ApiError, apiRequest, downloadProtectedFile } from '../lib/api.ts';
import {
  ENVIRONMENT_META,
  ENVIRONMENT_ORDER,
  EnvironmentIndicator,
  resolveEnvironment,
} from '../components/EnvironmentBadge.tsx';
import type {
  PermissionPolicy,
  ProjectEnvironment,
  ProjectPermissions,
  ProjectSummary,
  ProjectTarget,
  VoiceIntentResult,
  WorkMode,
} from '../types.ts';
import {
  OFFLINE_SYNC_EVENT,
  exportMemoriesOfflineJson,
  getCachedProjectDetail,
  getCachedProjects,
  getCachedTasks,
  getProjectPendingSyncCount,
  mergeMemoriesWithPendingQueue,
  prepareOfflineWorkspaceSnapshot,
  saveOfflineProjectDetail,
  syncPendingMemories,
} from '../lib/offlineMemory.ts';
import { isLocalProjectId } from '../lib/localWorkspace.ts';
import { LocalProjectWorkspace } from '../components/LocalProjectWorkspace.tsx';

function isOfflineError(err: unknown): boolean {
  return (
    !navigator.onLine ||
    err instanceof TypeError ||
    (err instanceof ApiError && (err.status === 0 || err.status >= 502))
  );
}
import { TabAutopilot } from '../components/tabs/TabAutopilot.tsx';
import { TabBuilder } from '../components/tabs/TabBuilder.tsx';
import { TabBuildsDelivery } from '../components/tabs/TabBuildsDelivery.tsx';
import { TabCode } from '../components/tabs/TabCode.tsx';
import { TabFiles } from '../components/tabs/TabFiles.tsx';
import { TabGameLab } from '../components/tabs/TabGameLab.tsx';
import { TabTasksBrain } from '../components/tabs/TabTasksBrain.tsx';
import { TabTeamCompat } from '../components/tabs/TabTeamCompat.tsx';

type WorkspaceTabId =
  | 'tasks'
  | 'files'
  | 'code'
  | 'autopilot'
  | 'builder'
  | 'team'
  | 'gamelab'
  | 'builds';

interface ProjectWorkspacePageProps {
  projectId: string;
  onBack: () => void;
  voiceAction?: VoiceIntentResult | null;
  onConsumeVoiceAction?: () => void;
}

const TABS: Array<{
  id: WorkspaceTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'tasks', label: 'Tarefas & Brain', icon: ListChecks },
  { id: 'files', label: 'Importação', icon: FileUp },
  { id: 'code', label: 'Código & Testes', icon: Code2 },
  { id: 'autopilot', label: 'Autopilot', icon: Bot },
  { id: 'builder', label: 'Builder Visual', icon: LayoutGrid },
  { id: 'team', label: 'Equipa & Compat.', icon: Users },
  { id: 'gamelab', label: 'Game Lab', icon: Gamepad2 },
  { id: 'builds', label: 'Builds & Entrega', icon: Hammer },
];

export function ProjectWorkspacePage({
  projectId,
  onBack,
  voiceAction,
  onConsumeVoiceAction,
}: ProjectWorkspacePageProps) {
  const { user, localOnlyMode } = useAuth();
  const { notify } = useToast();
  const online = useOnlineStatus();
  const isLocal = localOnlyMode || isLocalProjectId(projectId);
  const [usingCache, setUsingCache] = useState(false);
  const [preparingOffline, setPreparingOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(() =>
    user ? getProjectPendingSyncCount(user.id, projectId) : 0,
  );

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingMeta, setUpdatingMeta] = useState(false);
  const [showPermissions, setShowPermissions] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('tasks');
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [voiceBrainPrompt, setVoiceBrainPrompt] = useState<string | undefined>(undefined);
  const [voiceGoal, setVoiceGoal] = useState<string | undefined>(undefined);
  const [voiceRunCmd, setVoiceRunCmd] = useState<string | undefined>(undefined);
  const [voiceGameCmd, setVoiceGameCmd] = useState<string | null>(null);
  const [autoBuild, setAutoBuild] = useState(false);

  const refreshPendingCount = useCallback(() => {
    if (!user) return;
    setPendingCount(getProjectPendingSyncCount(user.id, projectId));
  }, [projectId, user]);

  const loadProject = useCallback(async () => {
    setLoading(true);
    if (isLocal) {
      if (user) {
        const localMatch =
          getCachedProjects(user.id).find((p) => p.id === projectId) ??
          getCachedProjectDetail(user.id, projectId);
        setProject(localMatch ?? null);
        setUsingCache(true);
      } else {
        setProject(null);
      }
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<ProjectSummary>(`/api/projects/${projectId}`);
      setProject(data);
      setUsingCache(false);
      if (user) {
        saveOfflineProjectDetail(user.id, data);
        refreshPendingCount();
      }
    } catch (err) {
      if (user && isOfflineError(err)) {
        const cached = getCachedProjectDetail(user.id, projectId);
        if (cached) {
          setProject(cached);
          setUsingCache(true);
          refreshPendingCount();
          return;
        }
      }
      notify(
        'error',
        'Erro ao carregar projeto',
        err instanceof Error ? err.message : undefined,
      );
      setProject(null);
    } finally {
      setLoading(false);
    }
  }, [isLocal, notify, projectId, refreshPendingCount, user]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  useEffect(() => {
    refreshPendingCount();
    const onSyncEvent = () => refreshPendingCount();
    window.addEventListener(OFFLINE_SYNC_EVENT, onSyncEvent);
    return () => window.removeEventListener(OFFLINE_SYNC_EVENT, onSyncEvent);
  }, [refreshPendingCount]);

  const handlePrepareOffline = async () => {
    if (!user || !project) return;
    setPreparingOffline(true);
    try {
      const stats = await prepareOfflineWorkspaceSnapshot(user.id, project.id);
      refreshPendingCount();
      notify(
        'success',
        'Projeto guardado offline',
        `${stats.taskCount} tarefa(s), ${stats.memoryCount} memória(s) e ${stats.fileCount} ficheiro(s) em cache local.`,
      );
    } catch (err) {
      notify(
        'error',
        'Falha ao guardar projeto offline',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setPreparingOffline(false);
    }
  };

  const handleSyncPending = async () => {
    if (!user) return;
    setSyncing(true);
    try {
      const result = await syncPendingMemories(user.id);
      refreshPendingCount();
      if (result.failed > 0) {
        notify(
          'warn',
          'Sincronização parcial',
          `${result.synced} sincronizado(s), ${result.failed} falha(s), ${result.remaining} pendente(s).`,
        );
      } else {
        notify(
          'success',
          'Memória sincronizada',
          `${result.synced} registo(s) enviado(s) para o servidor.`,
        );
      }
    } catch (err) {
      notify(
        'error',
        'Erro ao sincronizar memória',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (!voiceAction) return;
    switch (voiceAction.intent) {
      case 'analisar_brain':
        setActiveTab('tasks');
        setVoiceBrainPrompt(voiceAction.argument);
        break;
      case 'executar_autopilot':
        setActiveTab('autopilot');
        setVoiceGoal(voiceAction.argument);
        break;
      case 'correr_testes':
        setActiveTab('code');
        setVoiceRunCmd(voiceAction.argument || 'node calculator.test.js');
        break;
      case 'explicar':
        setActiveTab('code');
        break;
      case 'gerar_build':
        setActiveTab('builds');
        setAutoBuild(true);
        break;
      case 'comando_gamelab':
        setActiveTab('gamelab');
        setVoiceGameCmd(voiceAction.argument);
        break;
      default:
        break;
    }
    onConsumeVoiceAction?.();
  }, [voiceAction, onConsumeVoiceAction]);

  const bumpFiles = useCallback(() => {
    setRefreshSignal((s) => s + 1);
  }, []);

  const patchProject = async (patch: {
    mode?: WorkMode;
    target?: ProjectTarget;
    status?: 'ativo' | 'em_recuperacao' | 'entregue';
    environment?: ProjectEnvironment;
    permissions?: Partial<ProjectPermissions>;
  }) => {
    if (!project) return;
    setUpdatingMeta(true);
    try {
      const updated = await apiRequest<ProjectSummary>(`/api/projects/${project.id}`, {
        method: 'PATCH',
        body: patch,
      });
      setProject(updated);
      if (user) {
        saveOfflineProjectDetail(user.id, updated);
      }
      notify('success', 'Definições do projeto atualizadas');
    } catch (err) {
      const isGate = err instanceof ApiError && err.status === 409;
      notify(
        isGate ? 'warn' : 'error',
        isGate ? 'Promoção para Produção bloqueada' : 'Não foi possível atualizar o projeto',
        err instanceof Error ? err.message : undefined,
      );
      if (isGate) {
        setActiveTab('builds');
      }
    } finally {
      setUpdatingMeta(false);
    }
  };

  const handleBackup = async () => {
    if (!project) return;
    if (!online && user) {
      exportMemoriesOfflineJson(
        project,
        mergeMemoriesWithPendingQueue(user.id, project.id),
        getCachedTasks(user.id, project.id),
      );
      notify('info', 'Backup offline exportado', 'Inclui memória técnica e tarefas guardadas localmente.');
      return;
    }
    try {
      await downloadProtectedFile(
        `/api/projects/${project.id}/backup`,
        `ravo-backup-${project.id}.json`,
      );
      notify('success', 'Backup JSON exportado');
    } catch (err) {
      if (user && isOfflineError(err)) {
        exportMemoriesOfflineJson(
          project,
          mergeMemoriesWithPendingQueue(user.id, project.id),
          getCachedTasks(user.id, project.id),
        );
        notify('info', 'Backup offline exportado', 'Sem ligação ao servidor; exportada a cópia local.');
      } else {
        notify('error', 'Falha ao exportar backup', err instanceof Error ? err.message : undefined);
      }
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-12 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold">Projeto não encontrado</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          O projeto pode ter sido removido ou não pertence à conta atual.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar aos Projetos
        </button>
      </div>
    );
  }

  if (isLocal && user) {
    return (
      <LocalProjectWorkspace
        userId={user.id}
        initialProject={project}
        onBack={onBack}
      />
    );
  }

  const activeEnv = resolveEnvironment(project.environment);
  const envMeta = ENVIRONMENT_META[activeEnv];

  return (
    <div className="space-y-4">
      {/* Workspace Header (clean surface, environment color on top edge only — zero decoration behind code) */}
      <section
        className={`rounded-2xl border border-t-2 border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E] ${envMeta.edgeClass}`}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:text-cyan-800 dark:text-[#00E5FF] dark:hover:text-cyan-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Todos os Projetos
              </button>
              <EnvironmentIndicator environment={activeEnv} />
            </div>
            <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
              {project.name}
            </h1>
            {project.description ? (
              <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                {project.description}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Environment Switcher (DEV / TESTE / PROD) */}
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-[#0B1220]"
              role="group"
              aria-label="Ambiente do projeto"
            >
              {ENVIRONMENT_ORDER.map((envId) => {
                const meta = ENVIRONMENT_META[envId];
                const isSelected = activeEnv === envId;
                return (
                  <button
                    key={envId}
                    type="button"
                    disabled={updatingMeta}
                    onClick={() => void patchProject({ environment: envId })}
                    title={meta.description}
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold tracking-wide transition ${
                      isSelected
                        ? meta.activeButtonClass
                        : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                    {meta.short}
                  </button>
                );
              })}
            </div>

            {/* Mode Toggle */}
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-[#0B1220]"
              role="group"
              aria-label="Modo de autonomia"
            >
              <button
                type="button"
                disabled={updatingMeta}
                onClick={() => void patchProject({ mode: 'automatico' })}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                  project.mode === 'automatico'
                    ? 'bg-cyan-700 text-white shadow-xs dark:bg-[#00E5FF] dark:text-[#0B1220]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                Automático
              </button>
              <button
                type="button"
                disabled={updatingMeta}
                onClick={() => void patchProject({ mode: 'supervisionado' })}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition ${
                  project.mode === 'supervisionado'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Supervisionado
              </button>
            </div>

            {/* Target */}
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
              <Cpu className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={project.target}
                disabled={updatingMeta}
                onChange={(e) =>
                  void patchProject({ target: e.target.value as ProjectTarget })
                }
                aria-label="Plataforma alvo"
                className="bg-transparent font-semibold outline-none"
              >
                <option value="web">Web / PWA</option>
                <option value="node">Node.js</option>
                <option value="python">Python</option>
                <option value="unity">Unity</option>
                <option value="android">Android</option>
              </select>
            </label>

            {/* Status */}
            <select
              value={project.status}
              disabled={updatingMeta}
              onChange={(e) =>
                void patchProject({
                  status: e.target.value as 'ativo' | 'em_recuperacao' | 'entregue',
                })
              }
              aria-label="Estado do projeto"
              className="min-h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold outline-none dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ativo">Estado: Ativo</option>
              <option value="em_recuperacao">Estado: Em recuperação</option>
              <option value="entregue">Estado: Entregue</option>
            </select>

            {online && pendingCount > 0 && (
              <button
                type="button"
                onClick={() => void handleSyncPending()}
                disabled={syncing}
                className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Sincronizar ({pendingCount})
              </button>
            )}

            <button
              type="button"
              onClick={() => void handlePrepareOffline()}
              disabled={!online || preparingOffline}
              className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <CloudDownload className={`h-3.5 w-3.5 ${preparingOffline ? 'animate-pulse' : ''}`} />
              Guardar Offline
            </button>

            <button
              type="button"
              onClick={() => setShowPermissions((v) => !v)}
              className={`inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition ${
                showPermissions
                  ? 'border-amber-500/50 bg-amber-50 text-amber-900 dark:border-[#E6C26E]/60 dark:bg-[#E6C26E]/15 dark:text-[#E6C26E]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              Permissões
            </button>

            <button
              type="button"
              onClick={() => void handleBackup()}
              className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Backup JSON
            </button>
          </div>
        </div>

        {/* Granular per-action permissions panel */}
        {showPermissions ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1220]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-[#E6C26E]">
                Permissões Granulares por Tipo de Ação
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                auto = executa · ask = pede confirmação · deny = bloqueado
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {(
                [
                  { key: 'readFiles', label: 'Ler ficheiros', fallback: 'auto' },
                  { key: 'writeCode', label: 'Editar código', fallback: project.mode === 'automatico' ? 'auto' : 'ask' },
                  { key: 'runTests', label: 'Correr testes', fallback: 'auto' },
                  { key: 'deleteFiles', label: 'Apagar ficheiros', fallback: 'ask' },
                  { key: 'promoteProd', label: 'Promover Produção', fallback: 'ask' },
                ] as Array<{ key: keyof ProjectPermissions; label: string; fallback: PermissionPolicy }>
              ).map((item) => {
                const value = project.permissions?.[item.key] ?? item.fallback;
                return (
                  <label
                    key={item.key}
                    className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-[#0F1A2E]"
                  >
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {item.label}
                    </span>
                    <select
                      value={value}
                      disabled={updatingMeta}
                      onChange={(e) =>
                        void patchProject({
                          permissions: { [item.key]: e.target.value as PermissionPolicy },
                        })
                      }
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold outline-none dark:border-slate-700 dark:bg-[#0B1220]"
                    >
                      <option value="auto">Auto</option>
                      <option value="ask">Pedir aprovação</option>
                      <option value="deny">Bloquear</option>
                    </select>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      {usingCache && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Modo offline ativo: a apresentar os dados guardados localmente neste dispositivo.
          </span>
        </div>
      )}

      {/* Scrollable 8-Tab Bar (Desktop + Android touch) */}
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div
          className="inline-flex min-w-full gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-[#0F1A2E]"
          role="tablist"
          aria-label="Módulos do projeto"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? 'bg-cyan-700 text-white shadow-xs dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Content */}
      <div>
        {activeTab === 'tasks' ? (
          <TabTasksBrain
            project={project}
            initialBrainPrompt={voiceBrainPrompt}
            onClearVoicePrompt={() => setVoiceBrainPrompt(undefined)}
          />
        ) : null}

        {activeTab === 'files' ? (
          <TabFiles project={project} onWorkspaceImported={bumpFiles} />
        ) : null}

        {activeTab === 'code' ? (
          <TabCode
            project={project}
            refreshSignal={refreshSignal}
            initialRunCommand={voiceRunCmd}
            onClearVoiceRun={() => setVoiceRunCmd(undefined)}
          />
        ) : null}

        {activeTab === 'autopilot' ? (
          <TabAutopilot
            project={project}
            initialGoal={voiceGoal}
            onClearVoiceGoal={() => setVoiceGoal(undefined)}
            onFilesChanged={bumpFiles}
          />
        ) : null}

        {activeTab === 'builder' ? (
          <TabBuilder
            projectId={project.id}
            projectName={project.name}
            onFilesChanged={bumpFiles}
          />
        ) : null}

        {activeTab === 'team' ? (
          <TabTeamCompat projectId={project.id} target={project.target} />
        ) : null}

        {activeTab === 'gamelab' ? (
          <TabGameLab
            projectId={project.id}
            voiceCommand={voiceGameCmd}
            onConsumeVoiceCommand={() => setVoiceGameCmd(null)}
            onFilesChanged={bumpFiles}
          />
        ) : null}

        {activeTab === 'builds' ? (
          <TabBuildsDelivery
            projectId={project.id}
            projectName={project.name}
            environment={activeEnv}
            onChangeEnvironment={(nextEnv) => void patchProject({ environment: nextEnv })}
            refreshSignal={refreshSignal}
            onFilesChanged={bumpFiles}
            autoTriggerBuild={autoBuild}
            onConsumeAutoBuild={() => setAutoBuild(false)}
          />
        ) : null}
      </div>
    </div>
  );
}
