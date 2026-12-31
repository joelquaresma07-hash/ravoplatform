import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CloudDownload,
  Download,
  FileText,
  FileUp,
  FolderPlus,
  HelpCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { ApiError, apiRequest, downloadProtectedFile } from '../lib/api.ts';
import {
  OFFLINE_SYNC_EVENT,
  getCachedProjects,
  getOfflineSnapshotStats,
  prepareOfflineWorkspaceSnapshot,
  saveOfflineProjects,
  syncPendingMemories,
} from '../lib/offlineMemory.ts';
import {
  buildLocalStudioExport,
  createLocalProject,
  deleteLocalProject,
  getLocalFiles,
  getLocalMemories,
  getLocalTasks,
  importDeviceFileToLocalProject,
  isLocalProjectId,
  restoreLocalBackupFromJson,
  studioExportToMarkdown,
  triggerTextDownload,
} from '../lib/localWorkspace.ts';
import { StudioOnboarding, markOnboardingExported } from '../components/StudioOnboarding.tsx';
import {
  ENVIRONMENT_META,
  ENVIRONMENT_ORDER,
  EnvironmentIndicator,
  resolveEnvironment,
} from '../components/EnvironmentBadge.tsx';
import type {
  ProjectEnvironment,
  ProjectSummary,
  ProjectTarget,
} from '../types.ts';

function isOfflineError(err: unknown): boolean {
  return (
    !navigator.onLine ||
    err instanceof TypeError ||
    (err instanceof ApiError && (err.status === 0 || err.status >= 502))
  );
}

interface DashboardPageProps {
  onOpenProject: (projectId: string) => void;
  onOpenNewProject: () => void;
  onNavigate?: (to: string) => void;
}

const TARGET_LABEL: Record<ProjectTarget, string> = {
  web: 'Web App / PWA',
  node: 'Node.js / API',
  python: 'Python Script',
  unity: 'Unity / Game Lab',
  android: 'Android / Mobile',
};

const STATUS_LABEL: Record<ProjectSummary['status'], string> = {
  ativo: 'Ativo',
  em_recuperacao: 'Em recuperação',
  entregue: 'Entregue',
};

export function DashboardPage({ onOpenProject, onOpenNewProject, onNavigate }: DashboardPageProps) {
  const { user, localOnlyMode, capabilities } = useAuth();
  const { notify, confirm } = useToast();
  const online = useOnlineStatus();

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [usingCache, setUsingCache] = useState(false);
  const [preparingOffline, setPreparingOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [offlineStats, setOfflineStats] = useState(() =>
    user
      ? getOfflineSnapshotStats(user.id)
      : {
          lastPreparedAt: '',
          projectCount: 0,
          taskCount: 0,
          memoryCount: 0,
          sourceFileCount: 0,
          importedFileCount: 0,
          pendingCount: 0,
        },
  );
  const [query, setQuery] = useState('');
  const [envFilter, setEnvFilter] = useState<'all' | ProjectEnvironment>('all');
  const [exportingDossier, setExportingDossier] = useState(false);
  const [importingFile, setImportingFile] = useState(false);
  const [tourSignal, setTourSignal] = useState(0);
  const [backupReminderDismissed, setBackupReminderDismissed] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string>(() => {
    try {
      return window.localStorage.getItem('ravo_last_backup_exported_at') ?? '';
    } catch {
      return '';
    }
  });

  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const refreshOfflineStats = useCallback(() => {
    if (!user) return;
    setOfflineStats(getOfflineSnapshotStats(user.id));
  }, [user]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    if (localOnlyMode) {
      if (user) {
        setProjects(getCachedProjects(user.id));
        refreshOfflineStats();
      }
      setUsingCache(true);
      setLoading(false);
      return;
    }
    try {
      const list = await apiRequest<ProjectSummary[]>('/api/projects');
      setProjects(list);
      setUsingCache(false);
      if (user) {
        saveOfflineProjects(user.id, list);
        refreshOfflineStats();
      }
    } catch (err) {
      if (user && isOfflineError(err)) {
        const cached = getCachedProjects(user.id);
        setProjects(cached);
        setUsingCache(true);
        refreshOfflineStats();
        if (cached.length === 0) {
          notify('error', 'Sem ligação e sem projetos em cache local', err instanceof Error ? err.message : undefined);
        }
      } else {
        notify('error', 'Erro ao carregar projetos', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setLoading(false);
    }
  }, [localOnlyMode, notify, refreshOfflineStats, user]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const handleExportDossier = async () => {
    if (localOnlyMode) {
      if (!user) return;
      const exp = buildLocalStudioExport(user.id);
      triggerTextDownload(
        'ravo-studio-dossie.md',
        studioExportToMarkdown(exp),
        'text/markdown;charset=utf-8',
      );
      markOnboardingExported();
      notify('success', 'Dossiê Markdown descarregado', `${exp.projects.length} projeto(s) incluído(s).`);
      return;
    }
    setExportingDossier(true);
    try {
      await downloadProtectedFile('/api/dossier/pdf', 'ravo-studio-dossie.pdf');
      markOnboardingExported();
      notify('success', 'Dossiê PDF consolidado descarregado');
    } catch (err) {
      notify('error', 'Erro ao exportar Dossiê PDF', err instanceof Error ? err.message : undefined);
    } finally {
      setExportingDossier(false);
    }
  };

  const handleExportAllJson = () => {
    if (!user) return;
    const exp = buildLocalStudioExport(user.id);
    triggerTextDownload(
      'ravo-studio-backup.json',
      JSON.stringify(exp, null, 2),
      'application/json;charset=utf-8',
    );
    markOnboardingExported();
    const nowIso = new Date().toISOString();
    try {
      window.localStorage.setItem('ravo_last_backup_exported_at', nowIso);
    } catch {
      // ignore storage errors
    }
    setLastBackupAt(nowIso);
    setBackupReminderDismissed(false);
    notify(
      'success',
      'Backup JSON exportado',
      `${exp.projects.length} projeto(s) guardado(s) nas transferências.`,
    );
  };

  useEffect(() => {
    refreshOfflineStats();
    const onSyncEvent = () => refreshOfflineStats();
    window.addEventListener(OFFLINE_SYNC_EVENT, onSyncEvent);
    return () => window.removeEventListener(OFFLINE_SYNC_EVENT, onSyncEvent);
  }, [refreshOfflineStats]);

  const handlePrepareOffline = async () => {
    if (!user) return;
    setPreparingOffline(true);
    try {
      const stats = await prepareOfflineWorkspaceSnapshot(user.id);
      refreshOfflineStats();
      notify(
        'success',
        'Memória offline atualizada',
        `${stats.projectCount} projeto(s), ${stats.taskCount} tarefa(s), ${stats.memoryCount} memória(s) e ${stats.fileCount} ficheiro(s) guardados localmente.`,
      );
    } catch (err) {
      notify(
        'error',
        'Falha ao preparar cópia offline',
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
      refreshOfflineStats();
      if (result.synced > 0) {
        await loadProjects();
      }
      if (result.failed > 0) {
        notify(
          'warn',
          'Sincronização parcial',
          `${result.synced} sincronizado(s), ${result.failed} falha(s), ${result.remaining} pendente(s).`,
        );
      } else {
        notify(
          'success',
          'Alterações sincronizadas',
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

  const handleDelete = async (project: ProjectSummary) => {
    const ok = await confirm({
      title: `Remover "${project.name}"?`,
      description:
        'Esta ação apaga tarefas, ficheiros do workspace e histórico deste projeto. Exporte antes um backup JSON se quiser guardar uma cópia.',
      confirmLabel: 'Apagar Projeto',
      danger: true,
    });
    if (!ok) return;
    if (localOnlyMode || isLocalProjectId(project.id)) {
      if (!user) return;
      deleteLocalProject(user.id, project.id);
      setProjects(getCachedProjects(user.id));
      refreshOfflineStats();
      notify('success', 'Projeto removido');
      return;
    }
    try {
      await apiRequest(`/api/projects/${project.id}`, { method: 'DELETE' });
      const next = projects.filter((p) => p.id !== project.id);
      setProjects(next);
      if (user) {
        saveOfflineProjects(user.id, next);
        refreshOfflineStats();
      }
      notify('success', 'Projeto removido');
    } catch (err) {
      notify('error', 'Falha ao remover', err instanceof Error ? err.message : undefined);
    }
  };

  const handleImportDeviceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0 || !user) return;

    setImportingFile(true);
    try {
      // First check if a single JSON file is a RAVO STUDIO backup
      if (picked.length === 1 && picked[0].name.toLowerCase().endsWith('.json')) {
        const raw = await picked[0].text();
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = null;
        }
        const looksLikeBackup =
          parsed &&
          typeof parsed === 'object' &&
          ((parsed as Record<string, unknown>).format === 'ravo-studio-local-backup' ||
            'project' in (parsed as Record<string, unknown>));

        if (looksLikeBackup) {
          if (localOnlyMode) {
            const res = restoreLocalBackupFromJson(user.id, parsed);
            setProjects(getCachedProjects(user.id));
            refreshOfflineStats();
            notify(
              'success',
              'Backup restaurado no dispositivo',
              `${res.importedCount} projeto(s) recuperado(s) com sucesso.`,
            );
            if (res.firstProjectId) onOpenProject(res.firstProjectId);
          } else {
            const imported = await apiRequest<ProjectSummary>('/api/projects/import-backup', {
              method: 'POST',
              body: parsed,
            });
            notify('success', 'Backup restaurado', `Projeto "${imported.name}" importado com sucesso.`);
            await loadProjects();
          }
          return;
        }
      }

      // Otherwise treat as any file(s) from phone storage -> create a local project and attach!
      const baseTitle = picked[0].name.replace(/\.[^.]+$/, '') || 'Ficheiro Importado';
      const created = createLocalProject(user.id, {
        name: picked.length === 1 ? baseTitle : `Importação (${picked.length} ficheiros)`,
        description: `Ficheiro(s) carregado(s) do armazenamento do dispositivo em ${new Date().toLocaleDateString('pt-PT')}.`,
        mode: 'supervisionado',
        target: 'web',
        environment: 'desenvolvimento',
        isRescue: true,
      });

      let anyWarn = false;
      for (const file of picked) {
        const res = await importDeviceFileToLocalProject(user.id, created.id, file);
        if (res.truncated || res.storageFull) anyWarn = true;
      }

      setProjects(getCachedProjects(user.id));
      refreshOfflineStats();
      notify(
        anyWarn ? 'warn' : 'success',
        `${picked.length} ficheiro(s) carregado(s)`,
        `A abrir "${created.name}" no espaço de trabalho.`,
      );
      onOpenProject(created.id);
    } catch (err) {
      notify(
        'error',
        'Não foi possível carregar o ficheiro',
        err instanceof Error ? err.message : 'Escolha outro ficheiro no armazenamento do telefone.',
      );
    } finally {
      setImportingFile(false);
    }
  };

  const filtered = projects.filter((p) => {
    const matchesQuery =
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.description.toLowerCase().includes(query.toLowerCase());
    const matchesEnv =
      envFilter === 'all' || resolveEnvironment(p.environment) === envFilter;
    return matchesQuery && matchesEnv;
  });

  const totalFiles = projects.reduce((sum, p) => sum + (p.fileCount ?? 0), 0);
  const totalTasks = projects.reduce((sum, p) => sum + (p.taskCount ?? 0), 0);
  const totalDoneTasks = projects.reduce((sum, p) => sum + (p.doneTaskCount ?? 0), 0);

  const trimmedQuery = query.trim().toLowerCase();
  const globalMatches: Array<{
    key: string;
    projectId: string;
    projectName: string;
    kind: 'Ficheiro' | 'Tarefa' | 'Nota';
    label: string;
  }> = [];

  if (localOnlyMode && user && trimmedQuery.length >= 2) {
    for (const proj of projects) {
      for (const f of getLocalFiles(user.id, proj.id)) {
        if (
          f.name.toLowerCase().includes(trimmedQuery) ||
          f.summary.toLowerCase().includes(trimmedQuery)
        ) {
          globalMatches.push({
            key: `f-${f.id}`,
            projectId: proj.id,
            projectName: proj.name,
            kind: 'Ficheiro',
            label: f.name,
          });
        }
      }
      for (const t of getLocalTasks(user.id, proj.id)) {
        if (
          t.title.toLowerCase().includes(trimmedQuery) ||
          t.description.toLowerCase().includes(trimmedQuery)
        ) {
          globalMatches.push({
            key: `t-${t.id}`,
            projectId: proj.id,
            projectName: proj.name,
            kind: 'Tarefa',
            label: t.title,
          });
        }
      }
      for (const m of getLocalMemories(user.id, proj.id)) {
        if (
          m.title.toLowerCase().includes(trimmedQuery) ||
          m.content.toLowerCase().includes(trimmedQuery)
        ) {
          globalMatches.push({
            key: `m-${m.id}`,
            projectId: proj.id,
            projectName: proj.name,
            kind: 'Nota',
            label: m.title,
          });
        }
      }
      if (globalMatches.length >= 12) break;
    }
  }

  return (
    <div className="space-y-6">
      {/* Reception / Welcome Panel */}
      <section className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 via-[#0F1A2E] to-[#0B1220] p-5 text-white shadow-sm sm:p-6">
        <input
          ref={backupInputRef}
          type="file"
          multiple
          onChange={(e) => void handleImportDeviceFile(e)}
          className="hidden"
        />

        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#00E5FF]">
              Painel de Boas-Vindas · RAVO STUDIO
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Olá, {user?.name ?? 'Criador'} — o que vamos construir hoje?
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Este é o teu estúdio pessoal para <strong className="text-white">criar projetos</strong>, <strong className="text-white">carregar ficheiros do telefone</strong>, organizar tarefas e notas, e <strong className="text-white">exportar tudo</strong> em JSON ou Markdown sempre que quiseres.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setTourSignal((n) => n + 1)}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 text-xs font-semibold text-slate-100 hover:bg-slate-700"
          >
            <HelpCircle className="h-4 w-4 text-[#00E5FF]" />
            Introdução guiada
          </button>
        </div>

        {/* Live studio summary strip */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 px-3.5 py-2.5">
            <p className="tabular-nums font-display text-xl font-bold text-white">{projects.length}</p>
            <p className="text-[11px] font-medium text-slate-400">Projetos</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 px-3.5 py-2.5">
            <p className="tabular-nums font-display text-xl font-bold text-[#00E5FF]">{totalFiles}</p>
            <p className="text-[11px] font-medium text-slate-400">Ficheiros</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1220]/70 px-3.5 py-2.5">
            <p className="tabular-nums font-display text-xl font-bold text-[#E6C26E]">
              {totalDoneTasks}/{totalTasks}
            </p>
            <p className="text-[11px] font-medium text-slate-400">Tarefas feitas</p>
          </div>
        </div>

        {/* Big clear primary actions that ALWAYS work */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={onOpenNewProject}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 text-sm font-bold text-[#0B1220] transition hover:bg-cyan-300"
          >
            <FolderPlus className="h-4 w-4 shrink-0" />
            Novo Projeto
          </button>

          <button
            type="button"
            disabled={importingFile}
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-cyan-400/50 bg-[#00E5FF]/15 px-4 text-sm font-bold text-white transition hover:bg-[#00E5FF]/25 disabled:opacity-60"
          >
            <FileUp className="h-4 w-4 shrink-0 text-[#00E5FF]" />
            {importingFile ? 'A carregar...' : 'Carregar Ficheiro'}
          </button>

          <button
            type="button"
            onClick={localOnlyMode ? handleExportAllJson : () => void handleExportDossier()}
            disabled={!localOnlyMode && (!online || exportingDossier)}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4 shrink-0 text-[#E6C26E]" />
            {localOnlyMode
              ? 'Exportar Backup JSON'
              : exportingDossier
                ? 'A gerar PDF...'
                : 'Exportar Dossiê PDF'}
          </button>

          {localOnlyMode ? (
            <button
              type="button"
              onClick={() => void handleExportDossier()}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-4 text-sm font-semibold text-white transition hover:bg-slate-700"
            >
              <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
              Exportar Dossiê (.md)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handlePrepareOffline()}
              disabled={!online || preparingOffline}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
            >
              <CloudDownload className={`h-4 w-4 shrink-0 ${preparingOffline ? 'animate-pulse' : ''}`} />
              Guardar Offline
            </button>
          )}
        </div>

        {!localOnlyMode && online && offlineStats.pendingCount > 0 ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => void handleSyncPending()}
              disabled={syncing}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sincronizar alterações pendentes ({offlineStats.pendingCount})
            </button>
          </div>
        ) : null}
      </section>

      {/* Soft Backup Reminder Banner (local mode, >= 1 project, no backup in > 7 days) */}
      {localOnlyMode &&
      !loading &&
      projects.length > 0 &&
      !backupReminderDismissed &&
      (!lastBackupAt || Date.now() - new Date(lastBackupAt).getTime() > 7 * 24 * 60 * 60 * 1000) ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/40 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-[#E6C26E]/35 dark:bg-[#E6C26E]/10 dark:text-amber-100">
          <div className="flex min-w-0 items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-[#E6C26E]" />
            <p className="leading-relaxed">
              <strong>Protege o teu trabalho local:</strong>{' '}
              {lastBackupAt
                ? `O último backup JSON foi em ${new Date(lastBackupAt).toLocaleDateString('pt-PT')}.`
                : 'Ainda não exportaste um backup JSON dos teus projetos.'}{' '}
              Guarda uma cópia de segurança para nunca perderes ficheiros ou notas ao limpar o navegador.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleExportAllJson}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-700 dark:bg-[#E6C26E] dark:text-[#0B1220] dark:hover:bg-amber-300"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar agora
            </button>
            <button
              type="button"
              onClick={() => setBackupReminderDismissed(true)}
              aria-label="Fechar aviso de backup"
              className="flex min-h-9 w-9 items-center justify-center rounded-xl text-amber-800 hover:bg-amber-200/60 dark:text-amber-200 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Guided Walkthrough & Live Onboarding Checklist */}
      <StudioOnboarding
        localOnlyMode={localOnlyMode}
        projectCount={projects.length}
        totalFiles={totalFiles}
        totalTasks={totalTasks}
        openTourSignal={tourSignal}
        onCreateProject={onOpenNewProject}
        onImportFile={() => backupInputRef.current?.click()}
        onExportBackup={localOnlyMode ? handleExportAllJson : () => void handleExportDossier()}
        onNavigate={onNavigate}
        onOpenFirstProject={projects.length > 0 ? () => onOpenProject(projects[0].id) : undefined}
      />

      {/* Next Decision Card (Operational Trust: what needs action now) */}
      {!loading && projects.length > 0 ? (() => {
        const totalOpenTasks = projects.reduce(
          (sum, p) => sum + Math.max(0, (p.taskCount ?? 0) - (p.doneTaskCount ?? 0)),
          0,
        );
        const rescueCount = projects.filter((p) => p.status === 'em_recuperacao').length;
        const devCount = projects.filter((p) => resolveEnvironment(p.environment) === 'desenvolvimento').length;
        const testCount = projects.filter((p) => resolveEnvironment(p.environment) === 'testes').length;
        const prodCount = projects.filter((p) => resolveEnvironment(p.environment) === 'producao').length;
        const urgentProject =
          projects.find((p) => p.status === 'em_recuperacao') ??
          [...projects].sort(
            (a, b) =>
              ((b.taskCount ?? 0) - (b.doneTaskCount ?? 0)) -
              ((a.taskCount ?? 0) - (a.doneTaskCount ?? 0)),
          )[0];

        return (
          <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:px-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-[#E6C26E]">
                Próxima Decisão
              </p>
              <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                {totalOpenTasks > 0
                  ? `${totalOpenTasks} tarefa(s) aberta(s) em ${projects.length} projeto(s)`
                  : `Todos os ${projects.length} projeto(s) sem tarefas abertas pendentes`}
                {rescueCount > 0 ? ` · ${rescueCount} em recuperação` : ''}
              </p>
              <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-cyan-700 dark:text-[#00E5FF]">{devCount} DEV</span>
                {' · '}
                <span className="font-semibold text-amber-700 dark:text-[#E6C26E]">{testCount} TESTE</span>
                {' · '}
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">{prodCount} PROD</span>
              </p>
            </div>

            {urgentProject ? (
              <button
                type="button"
                onClick={() => onOpenProject(urgentProject.id)}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-50 px-4 text-xs font-bold text-cyan-900 transition hover:bg-cyan-100 dark:border-[#00E5FF]/40 dark:bg-[#00E5FF]/12 dark:text-[#00E5FF] dark:hover:bg-[#00E5FF]/20"
              >
                <span>Retomar: {urgentProject.name}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </section>
        );
      })() : null}

      {/* Search Bar & Environment Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Pesquisar projeto, ficheiro, tarefa ou nota..."
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm outline-none focus:border-cyan-600 dark:border-slate-800 dark:bg-[#0F1A2E] dark:focus:border-[#00E5FF]"
            />
          </div>

          <div
            className="inline-flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar por ambiente"
          >
            <button
              type="button"
              onClick={() => setEnvFilter('all')}
              className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition ${
                envFilter === 'all'
                  ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-[#00E5FF]/50 dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0F1A2E] dark:text-slate-300'
              }`}
            >
              Todos ({projects.length})
            </button>
            {ENVIRONMENT_ORDER.map((envId) => {
              const meta = ENVIRONMENT_META[envId];
              const count = projects.filter(
                (p) => resolveEnvironment(p.environment) === envId,
              ).length;
              const active = envFilter === envId;
              return (
                <button
                  key={envId}
                  type="button"
                  onClick={() => setEnvFilter(envId)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                    active
                      ? meta.activeButtonClass
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0F1A2E] dark:text-slate-300'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                  <span>{meta.label}</span>
                  <span className="tabular-nums opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {globalMatches.length > 0 ? (
          <div className="rounded-2xl border border-cyan-500/30 bg-white p-3.5 shadow-xs dark:border-[#00E5FF]/30 dark:bg-[#0F1A2E]">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
              Encontrado dentro dos teus projetos ({globalMatches.length})
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {globalMatches.slice(0, 9).map((hit) => (
                <button
                  key={hit.key}
                  type="button"
                  onClick={() => onOpenProject(hit.projectId)}
                  className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs transition hover:border-cyan-500 dark:border-slate-800 dark:bg-[#0B1220] dark:hover:border-[#00E5FF]/60"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-900 dark:text-white">{hit.label}</p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {hit.projectName}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-700 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-[#00E5FF]">
                    {hit.kind}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {(offlineStats.lastPreparedAt || offlineStats.pendingCount > 0) && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {offlineStats.lastPreparedAt
              ? `Memória offline guardada em ${new Date(offlineStats.lastPreparedAt).toLocaleString('pt-PT')} · ${offlineStats.projectCount} projeto(s), ${offlineStats.taskCount} tarefa(s), ${offlineStats.memoryCount} memória(s).`
              : 'Sem cópia completa preparada ainda.'}
            {offlineStats.pendingCount > 0
              ? ` ${offlineStats.pendingCount} alteração(ões) pendente(s) de sincronização.`
              : ''}
          </p>
        )}

        {!localOnlyMode && usingCache && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              A mostrar projetos da memória offline local. As alterações à memória técnica ficam em fila para sincronizar quando voltar a ligação.
            </span>
          </div>
        )}
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center sm:p-10 dark:border-slate-700 dark:bg-[#0F1A2E]">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Ainda não tens projetos aqui
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Comece criando o teu primeiro projeto ou carregue um ficheiro (código, documento, PDF, ZIP ou backup JSON) direto do teu telefone.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenNewProject}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-cyan-700 px-5 text-sm font-bold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:text-[#0B1220] dark:hover:bg-cyan-300"
            >
              <FolderPlus className="h-4 w-4" />
              Criar Primeiro Projeto
            </button>
            <button
              type="button"
              disabled={importingFile}
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-100"
            >
              <FileUp className="h-4 w-4 text-cyan-700 dark:text-[#00E5FF]" />
              {importingFile ? 'A carregar...' : 'Carregar do Telefone'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => {
            const envMeta = ENVIRONMENT_META[resolveEnvironment(project.environment)];
            return (
              <div
                key={project.id}
                className={`group flex flex-col justify-between rounded-2xl border border-t-2 border-slate-200 bg-white p-5 transition hover:border-cyan-500/50 hover:shadow-sm dark:border-slate-800 dark:bg-[#0F1A2E] dark:hover:border-[#00E5FF]/40 ${envMeta.edgeClass}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <EnvironmentIndicator environment={project.environment} />
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        className="block text-left"
                      >
                        <h2 className="font-display text-lg font-bold text-slate-900 group-hover:text-cyan-700 dark:text-[#F1F5F9] dark:group-hover:text-[#00E5FF]">
                          {project.name}
                        </h2>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(project)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                      title="Apagar projeto"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {TARGET_LABEL[project.target]} · {project.mode === 'automatico' ? 'Automático' : 'Supervisionado'} · {STATUS_LABEL[project.status]}
                  </p>

                  <p className="mt-3 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                    {project.description || 'Sem descrição adicionada.'}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 dark:border-slate-800">
                  <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {project.doneTaskCount ?? 0}/{project.taskCount ?? 0} tarefas · {project.fileCount ?? 0} ficheiros
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenProject(project.id)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-cyan-700 dark:bg-[#0B1220] dark:ring-1 dark:ring-slate-700 dark:hover:bg-[#00E5FF] dark:hover:text-[#0B1220]"
                  >
                    Abrir Studio
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
