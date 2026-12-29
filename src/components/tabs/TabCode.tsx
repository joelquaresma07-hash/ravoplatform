import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  FilePlus2,
  HelpCircle,
  Play,
  RotateCcw,
  Save,
  Smartphone,
  Monitor,
  Trash2,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { ProjectSummary, RunRecord, Snapshot, SourceFile } from '../../types.ts';

interface TabCodeProps {
  project: ProjectSummary;
  refreshSignal?: number;
  initialRunCommand?: string;
  onClearVoiceRun?: () => void;
}

const MOBILE_SYMBOLS = ['{', '}', '[', ']', '(', ')', '=>', ';', '"', "'", '='];

export function TabCode({
  project,
  refreshSignal = 0,
  initialRunCommand,
  onClearVoiceRun,
}: TabCodeProps) {
  const { notify, confirm } = useToast();

  const [files, setFiles] = useState<SourceFile[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPath, setSelectedPath] = useState<string>('');
  const [draftContent, setDraftContent] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [newFilePath, setNewFilePath] = useState('');
  const [showNewFile, setShowNewFile] = useState(false);

  const [command, setCommand] = useState('node calculator.test.js');
  const [running, setRunning] = useState(false);

  const [snapshotMsg, setSnapshotMsg] = useState('');
  const [creatingSnap, setCreatingSnap] = useState(false);

  const [showPreview, setShowPreview] = useState(false);
  const [previewMobile, setPreviewMobile] = useState(true);

  const [explanation, setExplanation] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{
        files: SourceFile[];
        snapshots: Snapshot[];
        runs: RunRecord[];
      }>(`/api/projects/${project.id}/code`);
      setFiles(data.files);
      setSnapshots(data.snapshots);
      setRuns(data.runs);

      if (data.files.length > 0) {
        const preferred =
          data.files.find((f) => f.path === selectedPath) ??
          data.files.find((f) => f.path === 'index.html' || f.path === 'index.js' || f.path === 'calculator.js') ??
          data.files[0];
        setSelectedPath(preferred.path);
        setDraftContent(preferred.content);
        setDirty(false);

        if (data.files.some((f) => f.path.endsWith('calculator.test.js'))) {
          setCommand('node calculator.test.js');
        } else if (data.files.some((f) => f.path === 'test.js')) {
          setCommand('node test.js');
        } else if (data.files.some((f) => f.path === 'index.js')) {
          setCommand('node index.js');
        }
      } else {
        setSelectedPath('');
        setDraftContent('');
        setDirty(false);
      }
    } catch (err) {
      notify('error', 'Erro ao carregar editor', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [notify, project.id, selectedPath]);

  useEffect(() => {
    void loadWorkspace();
  }, [project.id, refreshSignal]);

  const executeCommand = useCallback(
    async (cmdToRun: string) => {
      const trimmed = cmdToRun.trim();
      if (!trimmed) return;
      setRunning(true);
      try {
        const run = await apiRequest<RunRecord>(`/api/projects/${project.id}/code/run`, {
          method: 'POST',
          body: { command: trimmed },
        });
        setRuns((prev) => [run, ...prev]);
        notify(
          run.exitCode === 0 ? 'success' : 'warn',
          run.exitCode === 0 ? 'Execução concluída (exitCode 0)' : `Execução terminou com código ${run.exitCode}`,
          trimmed,
        );
      } catch (err) {
        notify('error', 'Erro ao executar comando', err instanceof Error ? err.message : undefined);
      } finally {
        setRunning(false);
      }
    },
    [notify, project.id],
  );

  useEffect(() => {
    if (initialRunCommand) {
      setCommand(initialRunCommand);
      onClearVoiceRun?.();
      void executeCommand(initialRunCommand);
    }
  }, [executeCommand, initialRunCommand, onClearVoiceRun]);

  const selectFile = (file: SourceFile) => {
    setSelectedPath(file.path);
    setDraftContent(file.content);
    setDirty(false);
    setExplanation(null);
  };

  const handleSave = async () => {
    if (!selectedPath) return;
    setSaving(true);
    try {
      const saved = await apiRequest<SourceFile>(`/api/projects/${project.id}/code/file`, {
        method: 'PUT',
        body: { path: selectedPath, content: draftContent },
      });
      setFiles((prev) => prev.map((f) => (f.path === saved.path ? saved : f)));
      setDirty(false);
      notify('success', 'Ficheiro guardado', saved.path);
    } catch (err) {
      notify('error', 'Erro ao guardar', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFilePath.trim();
    if (!clean) return;
    try {
      const created = await apiRequest<SourceFile>(`/api/projects/${project.id}/code/file`, {
        method: 'PUT',
        body: { path: clean, content: `// ${clean}\n` },
      });
      setFiles((prev) => {
        const exists = prev.some((f) => f.path === created.path);
        return exists ? prev.map((f) => (f.path === created.path ? created : f)) : [...prev, created];
      });
      setSelectedPath(created.path);
      setDraftContent(created.content);
      setDirty(false);
      setNewFilePath('');
      setShowNewFile(false);
      notify('success', 'Ficheiro criado', created.path);
    } catch (err) {
      notify('error', 'Caminho inválido', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDeleteFile = async (path: string) => {
    const ok = await confirm({
      title: `Apagar "${path}"?`,
      description: 'Pode recuperar depois se tiver criado um snapshot de versão.',
      confirmLabel: 'Apagar Ficheiro',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/projects/${project.id}/code/file`, {
        method: 'DELETE',
        body: { path },
      });
      const remaining = files.filter((f) => f.path !== path);
      setFiles(remaining);
      if (selectedPath === path) {
        const next = remaining[0];
        setSelectedPath(next?.path ?? '');
        setDraftContent(next?.content ?? '');
        setDirty(false);
      }
      notify('success', 'Ficheiro removido');
    } catch (err) {
      notify('error', 'Erro ao remover ficheiro', err instanceof Error ? err.message : undefined);
    }
  };

  const insertSymbol = (sym: string) => {
    const el = editorRef.current;
    if (!el) {
      setDraftContent((prev) => prev + sym);
      setDirty(true);
      return;
    }
    const start = el.selectionStart ?? draftContent.length;
    const end = el.selectionEnd ?? draftContent.length;
    const updated = draftContent.slice(0, start) + sym + draftContent.slice(end);
    setDraftContent(updated);
    setDirty(true);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + sym.length, start + sym.length);
    });
  };

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (snapshotMsg.trim().length < 2) return;
    setCreatingSnap(true);
    try {
      const snap = await apiRequest<Snapshot>(`/api/projects/${project.id}/snapshots`, {
        method: 'POST',
        body: { message: snapshotMsg.trim() },
      });
      setSnapshots((prev) => [snap, ...prev]);
      setSnapshotMsg('');
      notify('success', 'Snapshot criado', snap.message);
    } catch (err) {
      notify('error', 'Erro ao criar snapshot', err instanceof Error ? err.message : undefined);
    } finally {
      setCreatingSnap(false);
    }
  };

  const handleRevertSnapshot = async (snap: Snapshot) => {
    const ok = await confirm({
      title: `Reverter para "${snap.message}"?`,
      description: 'Os ficheiros do workspace serão restaurados para o estado exato deste snapshot.',
      confirmLabel: 'Reverter Versão',
    });
    if (!ok) return;
    try {
      const res = await apiRequest<{ ok: boolean; files: SourceFile[] }>(
        `/api/projects/${project.id}/snapshots/${snap.id}/revert`,
        { method: 'POST' },
      );
      setFiles(res.files);
      const next = res.files.find((f) => f.path === selectedPath) ?? res.files[0];
      setSelectedPath(next?.path ?? '');
      setDraftContent(next?.content ?? '');
      setDirty(false);
      notify('success', 'Workspace revertido', snap.message);
    } catch (err) {
      notify('error', 'Erro ao reverter snapshot', err instanceof Error ? err.message : undefined);
    }
  };

  const handleExplain = async (kind: 'code' | 'error', subject: string, content: string) => {
    if (!content.trim()) return;
    setExplaining(true);
    try {
      const res = await apiRequest<{ explanation: string }>(`/api/projects/${project.id}/explain`, {
        method: 'POST',
        body: { kind, subject, content },
      });
      setExplanation(res.explanation);
    } catch (err) {
      notify('error', 'Falha no RAVO EXPLAIN', err instanceof Error ? err.message : undefined);
    } finally {
      setExplaining(false);
    }
  };

  const htmlPreviewSource =
    (selectedPath.endsWith('.html') ? draftContent : files.find((f) => f.path === 'index.html')?.content) ||
    '';

  return (
    <div className="space-y-6">
      {/* Main Editor + File Tree */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Sidebar: File Explorer */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              RAVO CODE · Ficheiros ({files.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowNewFile((v) => !v)}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Novo
            </button>
          </div>

          {showNewFile ? (
            <form onSubmit={(e) => void handleCreateFile(e)} className="mt-3 flex gap-1.5">
              <input
                type="text"
                required
                value={newFilePath}
                onChange={(e) => setNewFilePath(e.target.value)}
                placeholder="ex: src/app.js"
                className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="min-h-9 rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white"
              >
                Criar
              </button>
            </form>
          ) : null}

          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {loading ? (
              <div className="h-24 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            ) : files.length === 0 ? (
              <p className="text-xs text-slate-500">
                Sem ficheiros. Crie um ou execute o Autopilot.
              </p>
            ) : (
              files.map((file) => {
                const active = file.path === selectedPath;
                return (
                  <div
                    key={file.id}
                    className={`flex shrink-0 items-center justify-between gap-1 rounded-xl px-2.5 py-1.5 text-xs transition ${
                      active
                        ? 'bg-emerald-50 font-semibold text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectFile(file)}
                      className="min-w-0 flex-1 truncate text-left font-mono"
                    >
                      {file.path}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteFile(file.path)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:text-rose-600"
                      title={`Remover ${file.path}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Code Editor Area */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-9 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
              {selectedPath || 'Nenhum ficheiro selecionado'}
              {dirty ? <span className="ml-2 text-amber-600">· não guardado</span> : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {htmlPreviewSource ? (
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Eye className="h-3.5 w-3.5 text-emerald-600" />
                  {showPreview ? 'Ocultar Preview' : 'Pré-visualizar Web'}
                </button>
              ) : null}

              <button
                type="button"
                disabled={!selectedPath || explaining}
                onClick={() => void handleExplain('code', selectedPath, draftContent)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <HelpCircle className="h-3.5 w-3.5 text-emerald-600" />
                {explaining ? 'A explicar...' : 'Explicar em PT'}
              </button>

              <button
                type="button"
                disabled={!selectedPath || saving}
                onClick={() => void handleSave()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'A guardar...' : 'Guardar'}
              </button>
            </div>
          </div>

          {/* Mobile Touch Quick Symbol Toolbar */}
          <div className="mt-2.5 flex items-center gap-1 overflow-x-auto pb-1">
            <span className="mr-1 shrink-0 text-[11px] font-medium text-slate-400">Toque:</span>
            {MOBILE_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => insertSymbol(sym)}
                className="min-h-8 min-w-8 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 font-mono text-xs font-semibold text-slate-700 active:bg-emerald-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {sym}
              </button>
            ))}
          </div>

          <textarea
            ref={editorRef}
            value={draftContent}
            onChange={(e) => {
              setDraftContent(e.target.value);
              setDirty(true);
            }}
            spellCheck={false}
            placeholder="Selecione um ficheiro ou crie um novo para editar código..."
            className="mt-2.5 h-80 w-full rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 outline-none focus:border-emerald-600 dark:border-slate-800"
          />

          {/* RAVO EXPLAIN Drawer */}
          {explanation ? (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  RAVO EXPLAIN · Explicação em Português
                </p>
                <button
                  type="button"
                  onClick={() => setExplanation(null)}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Fechar
                </button>
              </div>
              <pre className="mt-2 whitespace-pre-wrap font-sans leading-relaxed text-slate-700 dark:text-slate-300">
                {explanation}
              </pre>
            </div>
          ) : null}

          {/* Sandboxed HTML Preview */}
          {showPreview && htmlPreviewSource ? (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-100 p-3 dark:border-slate-800 dark:bg-slate-950">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Pré-visualização Isolada (sandbox)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPreviewMobile(true)}
                    className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${
                      previewMobile
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" /> 375px
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMobile(false)}
                    className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${
                      !previewMobile
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" /> Desktop
                  </button>
                </div>
              </div>
              <div className="flex justify-center overflow-x-auto">
                <iframe
                  title="Pré-visualização da aplicação"
                  sandbox="allow-scripts"
                  srcDoc={htmlPreviewSource}
                  className={`h-80 rounded-xl border border-slate-300 bg-white dark:border-slate-700 ${
                    previewMobile ? 'w-[375px]' : 'w-full'
                  }`}
                />
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {/* Bottom Split: Runner Terminal + Version Control */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* RAVO CLOUD / TEST Runner */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                RAVO CLOUD & TEST · Terminal Isolado
              </p>
              <h3 className="font-display mt-0.5 text-base font-bold">
                Executar Código e Testes
              </h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['node calculator.test.js', 'node test.js', 'node index.js'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCommand(preset)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void executeCommand(command);
            }}
            className="mt-3 flex gap-2"
          >
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="Ex: node calculator.test.js"
              className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-xs outline-none focus:border-emerald-600 focus:bg-white dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={running || !command.trim()}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {running ? 'A executar...' : 'Executar'}
            </button>
          </form>

          <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto">
            {runs.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhuma execução registada neste projeto.</p>
            ) : (
              runs.map((run) => (
                <div
                  key={run.id}
                  className="rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-emerald-400">$ {run.command}</span>
                    <span
                      className={run.exitCode === 0 ? 'text-emerald-400' : 'text-rose-400'}
                    >
                      exitCode {run.exitCode} · {run.durationMs}ms
                    </span>
                  </div>
                  {run.stdout ? (
                    <pre className="mt-2 whitespace-pre-wrap text-slate-200">{run.stdout}</pre>
                  ) : null}
                  {run.stderr ? (
                    <div className="mt-2 space-y-1.5">
                      <pre className="whitespace-pre-wrap text-rose-300">{run.stderr}</pre>
                      {run.diagnosisPt ? (
                        <p className="rounded-lg border border-amber-500/30 bg-amber-950/50 px-2.5 py-1.5 font-sans text-[11px] leading-relaxed text-amber-200">
                          <strong>Diagnóstico PT:</strong> {run.diagnosisPt}
                        </p>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void handleExplain('error', run.command, run.stderr)}
                        className="rounded bg-rose-950/70 px-2 py-1 font-sans text-[11px] font-semibold text-rose-200 hover:bg-rose-900"
                      >
                        Explicar erro em Português
                      </button>
                    </div>
                  ) : run.diagnosisPt ? (
                    <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-950/50 px-2.5 py-1.5 font-sans text-[11px] leading-relaxed text-amber-200">
                      <strong>Diagnóstico PT:</strong> {run.diagnosisPt}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>

        {/* RAVO VERSION CONTROL */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            RAVO VERSION CONTROL · Snapshots & Reversão
          </p>
          <h3 className="font-display mt-0.5 text-base font-bold">
            Histórico Seguro ({snapshots.length})
          </h3>

          <form onSubmit={(e) => void handleCreateSnapshot(e)} className="mt-3 flex gap-2">
            <input
              type="text"
              required
              minLength={2}
              value={snapshotMsg}
              onChange={(e) => setSnapshotMsg(e.target.value)}
              placeholder="Mensagem do snapshot..."
              className="min-h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none focus:border-emerald-600 focus:bg-white dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={creatingSnap}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-slate-800"
            >
              <Camera className="h-3.5 w-3.5" />
              Guardar
            </button>
          </form>

          <div className="mt-4 max-h-60 space-y-2 overflow-y-auto">
            {snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                    {snap.message}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {snap.author} · {snap.files.length} ficheiros ·{' '}
                    {new Date(snap.createdAt).toLocaleString('pt-PT')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRevertSnapshot(snap)}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reverter
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
