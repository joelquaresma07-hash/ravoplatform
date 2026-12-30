import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Compass,
  Download,
  FileText,
  FileUp,
  FolderPlus,
  GitBranch,
  HelpCircle,
  RefreshCw,
  Search,
  Trash2,
  WifiOff,
  Wrench,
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
  importDeviceFileToLocalProject,
  isIntroGuideCollapsed,
  isLocalProjectId,
  restoreLocalBackupFromJson,
  setIntroGuideCollapsed,
  studioExportToMarkdown,
  triggerTextDownload,
} from '../lib/localWorkspace.ts';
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
  ProjectTemplateId,
  ProjectTemplateInfo,
  WorkMode,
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

export function DashboardPage({ onOpenProject, onNavigate }: DashboardPageProps) {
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
  const [showCreate, setShowCreate] = useState(false);

  const [templates, setTemplates] = useState<ProjectTemplateInfo[]>([]);
  const [templateId, setTemplateId] = useState<ProjectTemplateId>('pwa');
  const [exportingDossier, setExportingDossier] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<WorkMode>('automatico');
  const [target, setTarget] = useState<ProjectTarget>('web');
  const [environment, setEnvironment] = useState<ProjectEnvironment>('desenvolvimento');
  const [isRescue, setIsRescue] = useState(false);
  const [creating, setCreating] = useState(false);
  const [importingFile, setImportingFile] = useState(false);
  const [showGuide, setShowGuide] = useState(() => !isIntroGuideCollapsed());

  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const toggleGuide = () => {
    setShowGuide((prev) => {
      const next = !prev;
      setIntroGuideCollapsed(!next);
      return next;
    });
  };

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
    if (localOnlyMode) return;
    apiRequest<ProjectTemplateInfo[]>('/api/templates')
      .then((list) => setTemplates(list))
      .catch(() => {
        // silent offline fallback
      });
  }, [loadProjects, localOnlyMode]);

  const handleExportDossier = async () => {
    if (localOnlyMode) {
      if (!user) return;
      const exp = buildLocalStudioExport(user.id);
      triggerTextDownload(
        'ravo-studio-dossie.md',
        studioExportToMarkdown(exp),
        'text/markdown;charset=utf-8',
      );
      notify('success', 'Dossiê Markdown descarregado', `${exp.projects.length} projeto(s) incluído(s).`);
      return;
    }
    setExportingDossier(true);
    try {
      await downloadProtectedFile('/api/dossier/pdf', 'ravo-studio-dossie.pdf');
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (localOnlyMode) {
      if (!user) return;
      const created = createLocalProject(user.id, {
        name,
        description,
        mode,
        target,
        environment,
        isRescue,
      });
      notify('success', 'Projeto criado neste dispositivo', `"${created.name}" está pronto para receber ficheiros, tarefas e notas.`);
      setShowCreate(false);
      setName('');
      setDescription('');
      setEnvironment('desenvolvimento');
      setIsRescue(false);
      setTemplateId('pwa');
      onOpenProject(created.id);
      return;
    }
    setCreating(true);
    try {
      const created = await apiRequest<ProjectSummary>('/api/projects', {
        method: 'POST',
        body: {
          name,
          description,
          mode,
          target,
          environment,
          status: isRescue ? 'em_recuperacao' : 'ativo',
          templateId,
        },
      });
      notify('success', 'Projeto criado', `"${created.name}" está pronto no workspace.`);
      setShowCreate(false);
      setName('');
      setDescription('');
      setEnvironment('desenvolvimento');
      setIsRescue(false);
      setTemplateId('pwa');
      onOpenProject(created.id);
    } catch (err) {
      notify('error', 'Não foi possível criar', err instanceof Error ? err.message : undefined);
    } finally {
      setCreating(false);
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

  return (
    <div className="space-y-6">
      {/* Reception / Welcome Header */}
      <section className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 via-[#0F1A2E] to-[#0B1220] p-5 text-white shadow-sm sm:p-6">
        <input
          ref={backupInputRef}
          type="file"
          multiple
          onChange={(e) => void handleImportDeviceFile(e)}
          className="hidden"
        />

        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#00E5FF]">
              Bem-vindo ao RAVO STUDIO
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Olá, {user?.name ?? 'Criador'} — o que vamos construir hoje?
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Este é o teu estúdio pessoal para <strong className="text-white">criar projetos</strong>, <strong className="text-white">carregar ficheiros direto do telemóvel</strong>, organizar tarefas e notas, e <strong className="text-white">exportar tudo</strong> em JSON ou Markdown sempre que quiseres.
            </p>
          </div>

          <button
            type="button"
            onClick={toggleGuide}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 lg:self-center"
          >
            <HelpCircle className="h-4 w-4 text-[#00E5FF]" />
            {showGuide ? 'Esconder guia' : 'Como funciona'}
            {showGuide ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Big clear primary actions that ALWAYS work */}
        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 text-sm font-bold text-[#0B1220] transition hover:bg-cyan-300"
          >
            <FolderPlus className="h-4 w-4 shrink-0" />
            Criar Projeto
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

      {/* Collapsible How It Works Guide */}
      {showGuide ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Como funciona o RAVO STUDIO
            </h2>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
              {localOnlyMode ? 'Modo Local (no teu telemóvel)' : 'Ligado ao servidor'}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B1220]">
              <p className="font-mono text-xs font-bold text-cyan-700 dark:text-[#00E5FF]">1 · CRIAR OU IMPORTAR</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Toque em <strong>Criar Projeto</strong> para começar uma ideia nova, ou em <strong>Carregar Ficheiro</strong> para abrir código, notas, PDF, ZIP ou backups guardados no armazenamento do telefone.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B1220]">
              <p className="font-mono text-xs font-bold text-amber-700 dark:text-[#E6C26E]">2 · ORGANIZAR E PLANEAR</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Abra qualquer projeto para gerir ficheiros, tarefas e notas. No separador <strong>Assistente</strong> tens o Planeador Multi-Solução e o Glossário Técnico PT ↔ EN.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B1220]">
              <p className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">3 · EXPORTAR QUANDO QUISERES</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Use <strong>Exportar Backup JSON</strong> para guardar cópia completa e restaurar depois, ou <strong>Exportar Dossiê (.md)</strong> para ler e partilhar em qualquer app.
              </p>
            </div>
          </div>

          {localOnlyMode ? (
            <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Nota: neste alojamento tudo o que crias ou carregas fica guardado diretamente na memória deste dispositivo (sem precisar de conta ou servidor). Execução de código no terminal e IA online ficam disponíveis apenas quando o servidor estiver ligado.
            </p>
          ) : null}

          {onNavigate ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/assistant?tab=planner')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <GitBranch className="h-3.5 w-3.5 text-cyan-700 dark:text-[#00E5FF]" />
                Planeador Multi-Solução
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/assistant?tab=translator')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-700 dark:text-[#E6C26E]" />
                Glossário Técnico Offline
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/roadmap')}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <Compass className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                Mapa de Capacidades
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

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
              placeholder="Pesquisar projeto por nome ou objetivo..."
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
              onClick={() => setShowCreate(true)}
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

      {/* Create Project Modal */}
      {showCreate ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-t-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Criar Novo Projeto</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="mt-4 space-y-4">
              {templates.length > 0 ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Template inicial (com código e testes reais)
                  </label>
                  <div className="grid max-h-40 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                    {templates.map((tpl) => {
                      const active = templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            setTemplateId(tpl.id);
                            setTarget(tpl.target);
                          }}
                          className={`rounded-xl border p-2.5 text-left text-xs transition ${
                            active
                              ? 'border-cyan-600 bg-cyan-50/80 dark:border-[#00E5FF] dark:bg-[#00E5FF]/12'
                              : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1220]'
                          }`}
                        >
                          <p className="font-bold text-slate-900 dark:text-white">{tpl.name}</p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                            {tpl.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nome do projeto
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: App de Gestão Clínica"
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Objetivo ou contexto
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descreva o produto que pretende construir ou recuperar..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Modo de autonomia
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as WorkMode)}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="automatico">Automático (executa e testa)</option>
                    <option value="supervisionado">Supervisionado (pede aprovação)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Target principal
                  </label>
                  <select
                    value={target}
                    onChange={(e) => setTarget(e.target.value as ProjectTarget)}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
                  >
                    <option value="web">Web App / PWA</option>
                    <option value="node">Node.js / API</option>
                    <option value="python">Python Script</option>
                    <option value="unity">Unity / Game Lab</option>
                    <option value="android">Android / Mobile</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ambiente inicial
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ENVIRONMENT_ORDER.map((envId) => {
                    const meta = ENVIRONMENT_META[envId];
                    const active = environment === envId;
                    return (
                      <button
                        key={envId}
                        type="button"
                        onClick={() => setEnvironment(envId)}
                        className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition ${
                          active
                            ? meta.activeButtonClass
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0B1220] dark:text-slate-300'
                        }`}
                      >
                        <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                        <span>{meta.short}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-[#0B1220]">
                <input
                  type="checkbox"
                  checked={isRescue}
                  onChange={(e) => setIsRescue(e.target.checked)}
                  className="h-4 w-4 accent-[#00E5FF]"
                />
                <Wrench className="h-4 w-4 text-cyan-700 dark:text-[#00E5FF]" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Marcar como Recuperação de Projeto existente (Project Rescue)
                </span>
              </label>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-11 rounded-xl bg-cyan-700 px-5 text-sm font-semibold text-white hover:bg-cyan-800 disabled:opacity-60 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300"
                >
                  {creating ? 'A criar...' : 'Criar e Abrir Studio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
