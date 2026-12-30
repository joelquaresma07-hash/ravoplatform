import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  FileText,
  FileUp,
  ListChecks,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { getLocalFileBlob } from '../lib/localBlobStore.ts';
import {
  addLocalMemory,
  addLocalTask,
  buildLocalProjectBundle,
  bundleToMarkdown,
  deleteLocalFile,
  deleteLocalMemory,
  deleteLocalProject,
  deleteLocalTask,
  downloadLocalFileRecord,
  getLocalFiles,
  getLocalMemories,
  getLocalTasks,
  importDeviceFileToLocalProject,
  triggerTextDownload,
  updateLocalProject,
  updateLocalTaskStatus,
  type LocalFileRecord,
} from '../lib/localWorkspace.ts';
import { AndroidApkSimulatorPanel } from './AndroidApkSimulatorPanel.tsx';
import type { MemoryEntry, ProjectEnvironment, ProjectSummary, TaskItem, TaskStatus } from '../types.ts';

interface LocalProjectWorkspaceProps {
  userId: string;
  initialProject: ProjectSummary;
  initialTab?: 'files' | 'tasks' | 'notes' | 'apk';
  onBack: () => void;
}

type LocalTab = 'files' | 'tasks' | 'notes' | 'apk';

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'projeto-ravo'
  );
}

export function LocalProjectWorkspace({
  userId,
  initialProject,
  initialTab = 'files',
  onBack,
}: LocalProjectWorkspaceProps) {
  const { notify, confirm } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [project, setProject] = useState<ProjectSummary>(initialProject);
  const [tab, setTab] = useState<LocalTab>(initialTab);
  const [tasks, setTasks] = useState<TaskItem[]>(() => getLocalTasks(userId, initialProject.id));
  const [files, setFiles] = useState<LocalFileRecord[]>(() => getLocalFiles(userId, initialProject.id));
  const [memories, setMemories] = useState<MemoryEntry[]>(() => getLocalMemories(userId, initialProject.id));
  const [expandedFileId, setExpandedFileId] = useState<string | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingProject, setEditingProject] = useState(false);
  const [editName, setEditName] = useState(initialProject.name);
  const [editDesc, setEditDesc] = useState(initialProject.description);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'P0' | 'P1' | 'P2'>('P1');

  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [memCategory, setMemCategory] = useState<MemoryEntry['category']>('decisao');

  const [importing, setImporting] = useState(false);

  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;
    setPreviewBlobUrl(null);
    if (!expandedFileId) return;
    const f = files.find((item) => item.id === expandedFileId);
    if (!f || f.kind !== 'image' || !f.hasBlob) return;
    void getLocalFileBlob(f.id).then((blob) => {
      if (cancelled || !blob) return;
      activeUrl = URL.createObjectURL(blob);
      setPreviewBlobUrl(activeUrl);
    });
    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [expandedFileId, files]);

  const handlePickFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;

    setImporting(true);
    let added = 0;
    let warnMsg: string | null = null;
    try {
      for (const file of picked) {
        const res = await importDeviceFileToLocalProject(userId, project.id, file);
        added += 1;
        if (res.storageFull) {
          warnMsg = 'O armazenamento local do navegador está cheio. Exporte um backup JSON e remova ficheiros antigos.';
        } else if (res.truncated && !warnMsg) {
          warnMsg = 'Alguns ficheiros grandes foram guardados em resumo para poupar espaço no telemóvel.';
        }
      }
      setFiles(getLocalFiles(userId, project.id));
      notify(
        warnMsg ? 'warn' : 'success',
        `${added} ficheiro(s) carregado(s) do dispositivo`,
        warnMsg ?? 'Já podes consultar, copiar ou exportar dentro deste projeto.',
      );
    } catch (err) {
      notify(
        'error',
        'Não foi possível ler o ficheiro',
        err instanceof Error ? err.message : 'Tenta escolher outro ficheiro no telefone.',
      );
    } finally {
      setImporting(false);
    }
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addLocalTask(userId, project.id, {
      title: newTaskTitle,
      description: newTaskDesc,
      priority: newTaskPriority,
    });
    setTasks(getLocalTasks(userId, project.id));
    setNewTaskTitle('');
    setNewTaskDesc('');
    notify('success', 'Tarefa adicionada');
  };

  const handleToggleTask = (task: TaskItem) => {
    const nextStatus: TaskStatus = task.status === 'concluida' ? 'pendente' : 'concluida';
    setTasks(updateLocalTaskStatus(userId, project.id, task.id, nextStatus));
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks(deleteLocalTask(userId, project.id, taskId));
  };

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    addLocalMemory(userId, project.id, {
      category: memCategory,
      title: memTitle,
      content: memContent,
    });
    setMemories(getLocalMemories(userId, project.id));
    setMemTitle('');
    setMemContent('');
    notify('success', 'Nota guardada no projeto');
  };

  const handleDeleteMemory = (id: string) => {
    setMemories(deleteLocalMemory(userId, project.id, id));
  };

  const handleSaveProjectEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    const updated = updateLocalProject(userId, project.id, {
      name: editName.trim(),
      description: editDesc.trim(),
    });
    if (updated) {
      setProject(updated);
      setEditingProject(false);
      notify('success', 'Projeto atualizado');
    }
  };

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      notify('success', 'Texto copiado');
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      notify('warn', 'Não foi possível copiar automaticamente');
    }
  };

  const handleDeleteFile = async (file: LocalFileRecord) => {
    const ok = await confirm({
      title: `Remover "${file.name}"?`,
      description: 'O ficheiro será apagado deste projeto neste dispositivo.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    setFiles(deleteLocalFile(userId, project.id, file.id));
    if (expandedFileId === file.id) setExpandedFileId(null);
    notify('info', 'Ficheiro removido');
  };

  const handleDownloadFile = async (file: LocalFileRecord) => {
    const exact = await downloadLocalFileRecord(file);
    notify(
      'success',
      exact ? 'Ficheiro original descarregado' : 'Registo do ficheiro descarregado',
      file.name,
    );
  };

  const handleExportJson = () => {
    const bundle = buildLocalProjectBundle(userId, project.id);
    if (!bundle) return;
    triggerTextDownload(
      `${slugify(project.name)}-backup.json`,
      JSON.stringify(
        {
          format: 'ravo-studio-local-backup',
          version: 1,
          exportedAt: new Date().toISOString(),
          projects: [bundle],
        },
        null,
        2,
      ),
      'application/json;charset=utf-8',
    );
    notify('success', 'Backup JSON exportado', 'Ficheiro guardado nas transferências do dispositivo.');
  };

  const handleExportMarkdown = () => {
    const bundle = buildLocalProjectBundle(userId, project.id);
    if (!bundle) return;
    triggerTextDownload(
      `${slugify(project.name)}-dossie.md`,
      bundleToMarkdown(bundle),
      'text/markdown;charset=utf-8',
    );
    notify('success', 'Dossiê Markdown exportado', 'Pronto para abrir ou partilhar no telemóvel.');
  };

  const handleChangeEnv = (environment: ProjectEnvironment) => {
    const updated = updateLocalProject(userId, project.id, { environment });
    if (updated) setProject(updated);
  };

  const handleDeleteProject = async () => {
    const ok = await confirm({
      title: `Apagar "${project.name}"?`,
      description: 'Remove este projeto local, os ficheiros anexados, tarefas e notas deste dispositivo.',
      confirmLabel: 'Apagar Projeto',
      danger: true,
    });
    if (!ok) return;
    deleteLocalProject(userId, project.id);
    notify('success', 'Projeto removido');
    onBack();
  };

  const doneCount = tasks.filter((t) => t.status === 'concluida').length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao Início
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-50 px-3.5 text-xs font-bold text-cyan-900 hover:bg-cyan-100 dark:border-[#00E5FF]/40 dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar JSON
            </button>
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
            >
              <FileText className="h-3.5 w-3.5" />
              Exportar Dossiê
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteProject()}
              aria-label="Apagar projeto"
              className="flex min-h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
            Projeto guardado neste dispositivo
          </p>
          {editingProject ? (
            <form onSubmit={handleSaveProjectEdit} className="mt-2 space-y-2.5">
              <input
                type="text"
                required
                minLength={2}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm font-bold outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white"
              />
              <textarea
                rows={2}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder="Descrição ou objetivo do projeto..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-cyan-700 px-4 text-xs font-bold text-white dark:bg-[#00E5FF] dark:text-[#0B1220]"
                >
                  Guardar alterações
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditName(project.name);
                    setEditDesc(project.description);
                    setEditingProject(false);
                  }}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 className="font-display mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {project.name}
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {project.description || 'Sem descrição ainda.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProject(true)}
                aria-label="Editar nome e descrição"
                className="mt-1 flex min-h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#0B1220]"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums font-semibold text-slate-800 dark:text-slate-200">
            {files.length} ficheiro(s) · {doneCount}/{tasks.length} tarefa(s) · {memories.length} nota(s)
          </span>
          <span className="mx-1 opacity-40">|</span>
          {(['desenvolvimento', 'testes', 'producao'] as ProjectEnvironment[]).map((env) => {
            const active = (project.environment ?? 'desenvolvimento') === env;
            const label = env === 'desenvolvimento' ? 'DEV' : env === 'testes' ? 'TESTE' : 'PROD';
            return (
              <button
                key={env}
                type="button"
                onClick={() => handleChangeEnv(env)}
                className={`min-h-8 rounded-lg border px-2.5 text-[11px] font-bold transition ${
                  active
                    ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-[#00E5FF] dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-[#0F1A2E]">
        <button
          type="button"
          onClick={() => setTab('files')}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition sm:text-sm ${
            tab === 'files'
              ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:text-[#0B1220]'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-[#0B1220]'
          }`}
        >
          <FileUp className="h-4 w-4 shrink-0" />
          <span>Ficheiros ({files.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('tasks')}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition sm:text-sm ${
            tab === 'tasks'
              ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:text-[#0B1220]'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-[#0B1220]'
          }`}
        >
          <ListChecks className="h-4 w-4 shrink-0" />
          <span>Tarefas ({tasks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('notes')}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition sm:text-sm ${
            tab === 'notes'
              ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:text-[#0B1220]'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-[#0B1220]'
          }`}
        >
          <BookOpen className="h-4 w-4 shrink-0" />
          <span>Notas ({memories.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('apk')}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition sm:text-sm ${
            tab === 'apk'
              ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:text-[#0B1220]'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-[#0B1220]'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>APK & Diagnóstico</span>
        </button>
      </div>

      {/* Tab Content */}
      {tab === 'files' ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => void handlePickFiles(e)}
            className="hidden"
          />
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Ficheiros do Armazenamento do Dispositivo
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Podes escolher qualquer ficheiro do telemóvel (código, texto, JSON, PDF, DOCX, ZIP ou imagens).
              </p>
            </div>
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-5 text-sm font-bold text-white hover:bg-cyan-800 disabled:opacity-60 dark:bg-[#00E5FF] dark:text-[#0B1220] dark:hover:bg-cyan-300"
            >
              <FileUp className="h-4 w-4" />
              {importing ? 'A carregar...' : 'Carregar Ficheiro'}
            </button>
          </div>

          {files.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center dark:border-slate-700 dark:bg-[#0B1220]">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Ainda sem ficheiros neste projeto
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Carregue no botão acima para escolher documentos, código ou imagens guardados no teu telefone.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {files.map((f) => {
                const expanded = expandedFileId === f.id;
                return (
                  <div
                    key={f.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B1220]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedFileId(expanded ? null : f.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {f.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {f.summary}
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDownloadFile(f)}
                          aria-label={`Descarregar ${f.name}`}
                          className="flex min-h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-slate-300"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFile(f)}
                          aria-label={`Remover ${f.name}`}
                          className="flex min-h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {expanded ? (
                      <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                        {f.kind === 'image' && (previewBlobUrl || f.rawDataUrl) ? (
                          <img
                            src={previewBlobUrl ?? f.rawDataUrl}
                            alt={f.name}
                            className="max-h-64 rounded-lg border border-slate-200 object-contain dark:border-slate-700"
                          />
                        ) : (
                          <div className="space-y-2">
                            {f.extractedText ? (
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyText(f.extractedText, f.id)}
                                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-slate-200"
                                >
                                  {copiedId === f.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                  Copiar conteúdo
                                </button>
                              </div>
                            ) : null}
                            <pre className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#0F1A2E] dark:text-slate-200">
                              {f.extractedText || 'Sem conteúdo textual para pré-visualizar.'}
                            </pre>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {tab === 'tasks' ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <form onSubmit={handleAddTask} className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Nova tarefa (ex.: Definir ecrã inicial)"
                className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
              />
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as 'P0' | 'P1' | 'P2')}
                aria-label="Prioridade"
                className="min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold outline-none dark:border-slate-700 dark:bg-[#0B1220]"
              >
                <option value="P0">Urgente (P0)</option>
                <option value="P1">Normal (P1)</option>
                <option value="P2">Depois (P2)</option>
              </select>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-cyan-700 px-5 text-sm font-bold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:text-[#0B1220]"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
            <input
              type="text"
              value={newTaskDesc}
              onChange={(e) => setNewTaskDesc(e.target.value)}
              placeholder="Detalhe opcional da tarefa..."
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220]"
            />
          </form>

          {tasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-[#0B1220]">
              Ainda sem tarefas. Adicione a primeira tarefa acima para acompanhar o progresso.
            </p>
          ) : (
            <div className="space-y-2">
              {tasks.map((task) => {
                const done = task.status === 'concluida';
                return (
                  <div
                    key={task.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B1220]"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task)}
                      aria-label={done ? 'Marcar como pendente' : 'Marcar como concluída'}
                      className="mt-0.5 shrink-0 text-cyan-700 dark:text-[#00E5FF]"
                    >
                      {done ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <Circle className="h-5 w-5" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold ${done ? 'line-through opacity-60' : 'text-slate-900 dark:text-white'}`}>
                        {task.title}
                      </p>
                      {task.description ? (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{task.description}</p>
                      ) : null}
                      <p className="mt-1 text-[11px] font-mono text-slate-500">{task.priority}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      aria-label="Remover tarefa"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {tab === 'notes' ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <form onSubmit={handleAddMemory} className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                required
                value={memTitle}
                onChange={(e) => setMemTitle(e.target.value)}
                placeholder="Título da nota ou decisão"
                className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220]"
              />
              <select
                value={memCategory}
                onChange={(e) => setMemCategory(e.target.value as MemoryEntry['category'])}
                aria-label="Categoria"
                className="min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none dark:border-slate-700 dark:bg-[#0B1220]"
              >
                <option value="decisao">Decisão</option>
                <option value="arquitetura">Arquitetura</option>
                <option value="erro_resolvido">Erro resolvido</option>
                <option value="objetivo">Objetivo</option>
              </select>
            </div>
            <textarea
              rows={3}
              required
              value={memContent}
              onChange={(e) => setMemContent(e.target.value)}
              placeholder="Escreve aqui ideias, requisitos, links ou decisões importantes do teu projeto..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220]"
            />
            <button
              type="submit"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-cyan-700 px-5 text-sm font-bold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:text-[#0B1220]"
            >
              <Plus className="h-4 w-4" />
              Guardar Nota
            </button>
          </form>

          {memories.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-[#0B1220]">
              Ainda sem notas guardadas neste projeto.
            </p>
          ) : (
            <div className="space-y-3">
              {memories.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B1220]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-[#E6C26E]">
                        {m.category}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{m.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteMemory(m.id)}
                      aria-label="Apagar nota"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {m.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {tab === 'apk' ? (
        <AndroidApkSimulatorPanel
          projectId={project.id}
          projectName={project.name}
          files={files.map((f) => ({ name: f.name, sizeBytes: f.sizeBytes }))}
        />
      ) : null}
    </div>
  );
}
