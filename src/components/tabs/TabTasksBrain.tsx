import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useOnlineStatus } from '../../hooks/useOnlineStatus.ts';
import { ApiError, apiRequest, downloadProtectedFile } from '../../lib/api.ts';
import {
  OFFLINE_SYNC_EVENT,
  exportMemoriesOfflineJson,
  exportMemoriesOfflineMarkdown,
  getCachedTasks,
  mergeMemoriesWithPendingQueue,
  queueOfflineMemoryCreate,
  queueOfflineMemoryDelete,
  queueOfflineMemoryUpdate,
  saveOfflineMemories,
  saveOfflineTasks,
} from '../../lib/offlineMemory.ts';
import type {
  BrainAnalysisRecord,
  MemoryEntry,
  ProjectSummary,
  TaskItem,
  TaskStatus,
} from '../../types.ts';

function isOfflineErr(err: unknown): boolean {
  return (
    !navigator.onLine ||
    err instanceof TypeError ||
    (err instanceof ApiError && (err.status === 0 || err.status >= 502))
  );
}

interface TabTasksBrainProps {
  project: ProjectSummary;
  initialBrainPrompt?: string;
  onClearVoicePrompt?: () => void;
}

const STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'pendente', label: 'Pendente' },
  { value: 'em_progresso', label: 'Em progresso' },
  { value: 'concluida', label: 'Concluída' },
  { value: 'bloqueada', label: 'Bloqueada' },
];

export function TabTasksBrain({
  project,
  initialBrainPrompt,
  onClearVoicePrompt,
}: TabTasksBrainProps) {
  const { user, capabilities } = useAuth();
  const { notify, confirm } = useToast();
  const online = useOnlineStatus();

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [analyses, setAnalyses] = useState<BrainAnalysisRecord[]>([]);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [brainPrompt, setBrainPrompt] = useState('');
  const [useOffline, setUseOffline] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCriteria, setNewCriteria] = useState('Testes passam sem erros no runner isolado.');
  const [newPriority, setNewPriority] = useState<'P0' | 'P1' | 'P2'>('P1');
  const [creatingTask, setCreatingTask] = useState(false);

  const [showMemForm, setShowMemForm] = useState(false);
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [memCategory, setMemCategory] = useState<MemoryEntry['category']>('decisao');
  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [savingMem, setSavingMem] = useState(false);

  useEffect(() => {
    if (initialBrainPrompt) {
      setBrainPrompt(initialBrainPrompt);
      onClearVoicePrompt?.();
    }
  }, [initialBrainPrompt, onClearVoicePrompt]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [t, b, m] = await Promise.all([
        apiRequest<TaskItem[]>(`/api/projects/${project.id}/tasks`),
        apiRequest<BrainAnalysisRecord[]>(`/api/projects/${project.id}/brain`),
        apiRequest<MemoryEntry[]>(`/api/projects/${project.id}/memories`),
      ]);
      setTasks(t);
      setAnalyses(b);
      if (user) {
        saveOfflineTasks(user.id, project.id, t);
        saveOfflineMemories(user.id, project.id, m);
        setMemories(mergeMemoriesWithPendingQueue(user.id, project.id));
      } else {
        setMemories(m);
      }
    } catch (err) {
      if (user && isOfflineErr(err)) {
        setTasks(getCachedTasks(user.id, project.id));
        setMemories(mergeMemoriesWithPendingQueue(user.id, project.id));
      } else {
        notify('error', 'Erro ao carregar tarefas e Brain', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setLoading(false);
    }
  }, [notify, project.id, user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!user) return;
    const onSync = () => {
      setMemories(mergeMemoriesWithPendingQueue(user.id, project.id));
    };
    window.addEventListener(OFFLINE_SYNC_EVENT, onSync);
    return () => window.removeEventListener(OFFLINE_SYNC_EVENT, onSync);
  }, [project.id, user]);

  const resetMemForm = () => {
    setShowMemForm(false);
    setEditingMemId(null);
    setMemCategory('decisao');
    setMemTitle('');
    setMemContent('');
  };

  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    setSavingMem(true);
    const payload = {
      category: memCategory,
      title: memTitle.trim(),
      content: memContent.trim(),
    };

    try {
      if (editingMemId) {
        if (!online && user) {
          queueOfflineMemoryUpdate(user.id, project.id, editingMemId, payload);
          setMemories(mergeMemoriesWithPendingQueue(user.id, project.id));
          notify('info', 'Alteração guardada offline', 'Será sincronizada ao voltar a ligação.');
          resetMemForm();
          return;
        }
        const updated = await apiRequest<MemoryEntry>(
          `/api/projects/${project.id}/memories/${editingMemId}`,
          { method: 'PATCH', body: payload },
        );
        const nextList = memories.map((m) => (m.id === editingMemId ? updated : m));
        setMemories(nextList);
        if (user) saveOfflineMemories(user.id, project.id, nextList);
        notify('success', 'Memória atualizada');
      } else {
        if (!online && user) {
          queueOfflineMemoryCreate(user.id, { projectId: project.id, ...payload });
          setMemories(mergeMemoriesWithPendingQueue(user.id, project.id));
          notify('info', 'Nota guardada offline', 'Entrou na fila de sincronização automática.');
          resetMemForm();
          return;
        }
        const created = await apiRequest<MemoryEntry>(`/api/projects/${project.id}/memories`, {
          method: 'POST',
          body: payload,
        });
        const nextList = [created, ...memories];
        setMemories(nextList);
        if (user) saveOfflineMemories(user.id, project.id, nextList);
        notify('success', 'Nota adicionada à memória');
      }
      resetMemForm();
    } catch (err) {
      if (user && isOfflineErr(err)) {
        if (editingMemId) {
          queueOfflineMemoryUpdate(user.id, project.id, editingMemId, payload);
        } else {
          queueOfflineMemoryCreate(user.id, { projectId: project.id, ...payload });
        }
        setMemories(mergeMemoriesWithPendingQueue(user.id, project.id));
        notify('info', 'Sem ligação: nota guardada na fila offline');
        resetMemForm();
      } else {
        notify('error', 'Erro ao guardar memória', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setSavingMem(false);
    }
  };

  const handleDeleteMemory = async (m: MemoryEntry) => {
    const ok = await confirm({
      title: 'Remover nota de memória?',
      description: `"${m.title}" será removida do histórico deste projeto.`,
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    if (!online && user) {
      queueOfflineMemoryDelete(user.id, project.id, m.id);
      setMemories(mergeMemoriesWithPendingQueue(user.id, project.id));
      notify('info', 'Remoção colocada na fila offline');
      return;
    }
    try {
      await apiRequest(`/api/projects/${project.id}/memories/${m.id}`, { method: 'DELETE' });
      const nextList = memories.filter((item) => item.id !== m.id);
      setMemories(nextList);
      if (user) saveOfflineMemories(user.id, project.id, nextList);
      notify('success', 'Memória removida');
    } catch (err) {
      if (user && isOfflineErr(err)) {
        queueOfflineMemoryDelete(user.id, project.id, m.id);
        setMemories(mergeMemoriesWithPendingQueue(user.id, project.id));
        notify('info', 'Remoção colocada na fila offline');
      } else {
        notify('error', 'Erro ao remover memória', err instanceof Error ? err.message : undefined);
      }
    }
  };

  const handleDownloadMemoryPdf = async () => {
    try {
      const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto-ravo';
      await downloadProtectedFile(`/api/projects/${project.id}/memory/pdf`, `${slug}-memoria.pdf`);
      notify('success', 'Memória PDF descarregada');
    } catch (err) {
      notify('error', 'Erro ao gerar PDF', err instanceof Error ? err.message : undefined);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brainPrompt.trim()) return;
    setAnalyzing(true);
    try {
      const res = await apiRequest<{
        analysis: BrainAnalysisRecord;
        createdTasks: TaskItem[];
        appliedAutomatically: boolean;
      }>(`/api/projects/${project.id}/brain/analyze`, {
        method: 'POST',
        body: {
          prompt: brainPrompt.trim(),
          useOfflineFallback: useOffline,
        },
      });
      setAnalyses((prev) => [res.analysis, ...prev]);
      if (res.createdTasks.length > 0) {
        setTasks((prev) => [...res.createdTasks, ...prev]);
      }
      const mems = await apiRequest<MemoryEntry[]>(`/api/projects/${project.id}/memories`);
      setMemories(mems);
      setBrainPrompt('');
      notify(
        'success',
        'RAVO BRAIN concluiu a análise',
        res.appliedAutomatically
          ? `${res.createdTasks.length} tarefas adicionadas em modo Automático.`
          : 'Plano pronto abaixo para sua aprovação (modo Supervisionado).',
      );
    } catch (err) {
      notify('error', 'Falha no RAVO BRAIN', err instanceof Error ? err.message : undefined);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApproveAnalysis = async (analysisId: string) => {
    setApplyingId(analysisId);
    try {
      const res = await apiRequest<{ createdTasks: TaskItem[] }>(
        `/api/projects/${project.id}/brain/apply/${analysisId}`,
        { method: 'POST' },
      );
      setTasks((prev) => [...res.createdTasks, ...prev]);
      notify('success', 'Plano aprovado', `${res.createdTasks.length} tarefas criadas no projeto.`);
    } catch (err) {
      notify('error', 'Erro ao aprovar plano', err instanceof Error ? err.message : undefined);
    } finally {
      setApplyingId(null);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreatingTask(true);
    try {
      const created = await apiRequest<TaskItem>(`/api/projects/${project.id}/tasks`, {
        method: 'POST',
        body: {
          title: newTitle.trim(),
          description: newDesc.trim(),
          acceptanceCriteria: newCriteria.trim() || 'Testes passam sem erros.',
          priority: newPriority,
          affectedFiles: [],
        },
      });
      setTasks((prev) => [created, ...prev]);
      setNewTitle('');
      setNewDesc('');
      notify('success', 'Tarefa registada');
    } catch (err) {
      notify('error', 'Não foi possível criar tarefa', err instanceof Error ? err.message : undefined);
    } finally {
      setCreatingTask(false);
    }
  };

  const handleStatusChange = async (task: TaskItem, status: TaskStatus) => {
    try {
      const updated = await apiRequest<TaskItem>(`/api/projects/${project.id}/tasks/${task.id}`, {
        method: 'PATCH',
        body: { status },
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
    } catch (err) {
      notify('error', 'Erro ao atualizar estado', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDeleteTask = async (task: TaskItem) => {
    const ok = await confirm({
      title: 'Remover tarefa?',
      description: `A tarefa "${task.title}" será apagada deste projeto.`,
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/projects/${project.id}/tasks/${task.id}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      notify('success', 'Tarefa removida');
    } catch (err) {
      notify('error', 'Erro ao remover tarefa', err instanceof Error ? err.message : undefined);
    }
  };

  const doneCount = tasks.filter((t) => t.status === 'concluida').length;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: RAVO BRAIN + Diagnostics */}
      <div className="space-y-5 lg:col-span-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                RAVO BRAIN · Orquestração Central
              </p>
              <h2 className="font-display mt-1 text-lg font-bold">Analisar Ideia ou Projeto</h2>
            </div>
            <Brain className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
          </div>

          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            Lê o código do workspace e ficheiros importados (PDF, DOCX, ZIP) para diagnosticar falhas,
            riscos e gerar tarefas com critérios de aceitação.
          </p>

          <form onSubmit={(e) => void handleAnalyze(e)} className="mt-4 space-y-3">
            <textarea
              rows={4}
              value={brainPrompt}
              onChange={(e) => setBrainPrompt(e.target.value)}
              placeholder="Ex.: Diagnosticar projeto importado e listar tarefas prioritárias para corrigir erros e lançar PWA em português..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm outline-none focus:border-emerald-600 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus:bg-slate-950"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex cursor-pointer items-center gap-2 text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={useOffline}
                  onChange={(e) => setUseOffline(e.target.checked)}
                  className="h-4 w-4 accent-emerald-700"
                />
                Forçar motor determinístico offline ($0)
              </label>
              <span className="text-slate-500">
                {capabilities?.hasGeminiKey && !useOffline ? capabilities.aiModel : 'Heurística PT'}
              </span>
            </div>

            <button
              type="submit"
              disabled={analyzing || brainPrompt.trim().length < 3}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {analyzing ? 'A analisar arquitetura e requisitos...' : 'Analisar com RAVO BRAIN'}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {[
              'Diagnosticar projeto e propor plano de recuperação',
              'Converter documento importado em requisitos técnicos',
              'Planear MVP web em português com testes automáticos',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setBrainPrompt(sample)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400"
              >
                {sample}
              </button>
            ))}
          </div>
        </section>

        {/* Latest Brain Analyses */}
        {analyses.length > 0 ? (
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Diagnósticos recentes ({analyses.length})
            </h3>
            {analyses.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Target: {item.detectedTarget.toUpperCase()} · {item.providerUsed}
                  </span>
                  <span>{new Date(item.createdAt).toLocaleTimeString('pt-PT')}</span>
                </div>
                <p className="mt-2 font-medium text-slate-900 dark:text-slate-100">{item.diagnosis}</p>

                {item.risks.length > 0 ? (
                  <div className="mt-3 rounded-xl bg-amber-50/80 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5" /> Riscos detetados
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {item.risks.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {item.alternatives.length > 0 ? (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    <strong className="text-slate-700 dark:text-slate-300">Alternativas:</strong>{' '}
                    {item.alternatives.join(' · ')}
                  </p>
                ) : null}

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="text-xs text-slate-500">
                    {item.suggestedTasks.length} tarefas sugeridas
                  </span>
                  <button
                    type="button"
                    disabled={applyingId === item.id}
                    onClick={() => void handleApproveAnalysis(item.id)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {applyingId === item.id ? 'A aplicar...' : 'Aprovar e Criar Tarefas'}
                  </button>
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {/* RAVO MEMORY */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              RAVO MEMORY ({memories.length})
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => exportMemoriesOfflineMarkdown(project, memories, tasks)}
                className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                title="Exportar Markdown offline"
              >
                <Download className="h-3 w-3" /> MD
              </button>
              <button
                type="button"
                onClick={() => exportMemoriesOfflineJson(project, memories, tasks)}
                className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                title="Exportar JSON offline"
              >
                <Download className="h-3 w-3" /> JSON
              </button>
              <button
                type="button"
                disabled={!online}
                onClick={() => void handleDownloadMemoryPdf()}
                className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300"
                title="Exportar PDF da memória"
              >
                <FileText className="h-3 w-3" /> PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingMemId(null);
                  setShowMemForm((v) => !v);
                }}
                className="inline-flex min-h-7 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700 dark:bg-slate-800"
              >
                {showMemForm ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                {showMemForm ? 'Fechar' : 'Nota'}
              </button>
            </div>
          </div>

          {!online ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
              <WifiOff className="h-3 w-3" /> Modo offline: alterações entram na fila de sincronização.
            </p>
          ) : null}

          {showMemForm ? (
            <form
              onSubmit={(e) => void handleSaveMemory(e)}
              className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={memCategory}
                  onChange={(e) => setMemCategory(e.target.value as MemoryEntry['category'])}
                  className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="decisao">Decisão</option>
                  <option value="arquitetura">Arquitetura</option>
                  <option value="risco">Risco</option>
                  <option value="recuperacao">Recuperação</option>
                </select>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  placeholder="Título da nota..."
                  className="min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs outline-none focus:border-emerald-600 sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <textarea
                rows={3}
                required
                minLength={2}
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder="Registe decisões técnicas, riscos ou aprendizados..."
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetMemForm}
                  className="min-h-8 rounded-lg border border-slate-200 px-3 text-xs font-medium dark:border-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingMem}
                  className="min-h-8 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {savingMem ? 'A guardar...' : editingMemId ? 'Atualizar' : 'Guardar Nota'}
                </button>
              </div>
            </form>
          ) : null}

          <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
            {memories.length === 0 ? (
              <p className="text-xs text-slate-500">Ainda sem registos de memória técnica.</p>
            ) : (
              memories.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                      {m.category}
                      {m.pendingSync ? ' · Pendente sync' : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="hidden items-center gap-1 sm:inline-flex">
                        <Clock className="h-3 w-3" />
                        {new Date(m.updatedAt || m.createdAt).toLocaleString('pt-PT')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMemId(m.id);
                          setMemCategory(m.category);
                          setMemTitle(m.title);
                          setMemContent(m.content);
                          setShowMemForm(true);
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
                        title="Editar nota"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMemory(m)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                        title="Remover nota"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {m.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{m.content}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Right: Tasks List + Create Task */}
      <div className="space-y-5 lg:col-span-7">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold">
                Plano de Tarefas ({doneCount}/{tasks.length} concluídas)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cada tarefa inclui objetivo, prioridade e critérios verificáveis de conclusão.
              </p>
            </div>
          </div>

          {/* Quick Add Task */}
          <form
            onSubmit={(e) => void handleCreateTask(e)}
            className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950"
          >
            <input
              type="text"
              required
              minLength={2}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Nova tarefa manual..."
              className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 sm:col-span-6 dark:border-slate-700 dark:bg-slate-900"
            />
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as 'P0' | 'P1' | 'P2')}
              className="min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="P0">P0 Crítica</option>
              <option value="P1">P1 Alta</option>
              <option value="P2">P2 Média</option>
            </select>
            <button
              type="submit"
              disabled={creatingTask}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-emerald-700 sm:col-span-4 dark:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              {creatingTask ? 'A guardar...' : 'Adicionar Tarefa'}
            </button>
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Detalhes técnicos (opcional)"
              className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-emerald-600 sm:col-span-6 dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="text"
              value={newCriteria}
              onChange={(e) => setNewCriteria(e.target.value)}
              placeholder="Critério de aceitação"
              className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-emerald-600 sm:col-span-6 dark:border-slate-700 dark:bg-slate-900"
            />
          </form>

          {/* Task Cards */}
          <div className="mt-4 space-y-3">
            {loading ? (
              <div className="h-32 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            ) : tasks.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Nenhuma tarefa registada. Use o RAVO BRAIN ao lado ou adicione manualmente.
              </p>
            ) : (
              tasks.map((task) => (
                <div
                  key={task.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
                        <span className="text-emerald-700 dark:text-emerald-400">{task.priority}</span>
                        <span>·</span>
                        <span>{task.origin === 'brain' ? 'RAVO BRAIN' : 'Manual'}</span>
                        {task.affectedFiles.length > 0 ? (
                          <>
                            <span>·</span>
                            <span className="font-mono text-[11px]">{task.affectedFiles.join(', ')}</span>
                          </>
                        ) : null}
                      </div>
                      <h3
                        className={`mt-1 text-sm font-semibold ${
                          task.status === 'concluida'
                            ? 'text-slate-400 line-through'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </h3>
                      {task.description ? (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                          {task.description}
                        </p>
                      ) : null}
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        <strong className="text-slate-700 dark:text-slate-300">Critério:</strong>{' '}
                        {task.acceptanceCriteria}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <select
                        value={task.status}
                        onChange={(e) => void handleStatusChange(task, e.target.value as TaskStatus)}
                        className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTask(task)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                        title="Remover tarefa"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
