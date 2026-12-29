import React, { useCallback, useEffect, useState } from 'react';
import {
  FileArchive,
  FileText,
  Globe,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import { IMPORT_LIMITS, inferImportType, validateImportFile } from '../../lib/ravo-import-domain.ts';
import type { ImportedFile, ProjectSummary } from '../../types.ts';

interface TabFilesProps {
  project: ProjectSummary;
  onWorkspaceImported?: () => void;
}

export function TabFiles({ project, onWorkspaceImported }: TabFilesProps) {
  const { notify, confirm } = useToast();

  const [files, setFiles] = useState<ImportedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [importToWorkspace, setImportToWorkspace] = useState(true);

  const [urlInput, setUrlInput] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiRequest<ImportedFile[]>(`/api/projects/${project.id}/files`);
      setFiles(list);
    } catch (err) {
      notify('error', 'Erro ao listar ficheiros importados', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [notify, project.id]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    e.target.value = '';
    if (!selected) return;

    const detectedType = inferImportType(selected.name, selected.type);
    const check = validateImportFile(detectedType, selected.size);
    if (!check.allowed) {
      notify('error', 'Ficheiro fora dos limites RAVO IMPORT', check.error);
      return;
    }
    if (check.warning) {
      notify('warn', 'Aviso de tamanho de upload', check.warning);
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', selected);
      fd.append('importToWorkspace', importToWorkspace ? 'true' : 'false');

      const res = await apiRequest<{ file: ImportedFile; importedToWorkspaceCount: number }>(
        `/api/projects/${project.id}/files/upload`,
        { method: 'POST', formData: fd },
      );

      setFiles((prev) => [res.file, ...prev]);
      if (res.importedToWorkspaceCount > 0) {
        onWorkspaceImported?.();
      }
      notify(
        'success',
        'Ficheiro processado pelo RAVO IMPORT',
        res.importedToWorkspaceCount > 0
          ? `${res.importedToWorkspaceCount} ficheiros de código recuperados para o Workspace.`
          : res.file.summary,
      );
    } catch (err) {
      notify('error', 'Falha no upload', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setImportingUrl(true);
    try {
      const imported = await apiRequest<ImportedFile>(`/api/projects/${project.id}/files/url`, {
        method: 'POST',
        body: { url: urlInput.trim() },
      });
      setFiles((prev) => [imported, ...prev]);
      setUrlInput('');
      notify('success', 'Link analisado e guardado', imported.summary);
    } catch (err) {
      notify('error', 'Não foi possível importar o URL', err instanceof Error ? err.message : undefined);
    } finally {
      setImportingUrl(false);
    }
  };

  const handleDelete = async (file: ImportedFile) => {
    const ok = await confirm({
      title: `Remover "${file.name}"?`,
      description: 'O registo e o texto extraído deste ficheiro serão removidos.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/projects/${project.id}/files/${file.id}`, { method: 'DELETE' });
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
      notify('success', 'Ficheiro removido');
    } catch (err) {
      notify('error', 'Erro ao remover ficheiro', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Upload PDF / DOCX / ZIP / Code / Image */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                RAVO IMPORT · Extração Binária & Project Rescue
              </p>
              <h2 className="font-display mt-1 text-lg font-bold">
                Importar PDF, DOCX, ZIP, Imagem ou Código
              </h2>
            </div>
            <FileArchive className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
          </div>

          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            O conteúdo real é extraído no servidor para que o RAVO BRAIN compreenda requisitos ou
            recupere um projeto existente.
          </p>

          <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
            <input
              type="checkbox"
              checked={importToWorkspace}
              onChange={(e) => setImportToWorkspace(e.target.checked)}
              className="h-4 w-4 accent-emerald-700"
            />
            <Wrench className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>
              <strong>Project Rescue:</strong> importar automaticamente código de ZIPs ou ficheiros
              fonte diretamente para o editor do Workspace
            </span>
          </label>

          <label className="mt-4 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center transition hover:border-emerald-600 hover:bg-emerald-50/30 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-emerald-500">
            <Upload className="h-6 w-6 text-emerald-700 dark:text-emerald-400" />
            <span className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              {uploading ? 'A extrair e indexar ficheiro...' : 'Selecionar ficheiro do Android ou PC'}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              Validação pré-envio por tipo (limite ativo deste servidor: 50 MB por pedido)
            </span>
            <input
              type="file"
              disabled={uploading}
              onChange={(e) => void handleUpload(e)}
              className="hidden"
            />
          </label>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Object.values(IMPORT_LIMITS).map((spec) => (
              <div
                key={spec.type}
                className="rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-950/60"
              >
                <p className="font-semibold text-slate-800 dark:text-slate-200">{spec.label}</p>
                <p className="font-mono text-slate-500 dark:text-slate-400">
                  máx. {spec.maxMb < 1 ? `${Math.round(spec.maxBytes / 1024)} KB` : `${spec.maxMb} MB`}
                  {spec.maxEntries ? ` / ${spec.maxEntries} arq.` : ''}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Import Public URL */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Importação por Link Público
              </p>
              <h2 className="font-display mt-1 text-lg font-bold">Analisar Página ou Documentação</h2>
            </div>
            <Globe className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
          </div>

          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            Extrai título e conteúdo textual de documentação pública, especificações ou artigos web
            com proteção contra endereços internos.
          </p>

          <form onSubmit={(e) => void handleImportUrl(e)} className="mt-5 space-y-3">
            <input
              type="url"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://exemplo.com/especificacao"
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-emerald-600 focus:bg-white dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              disabled={importingUrl || !urlInput.trim()}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-slate-800"
            >
              <Globe className="h-4 w-4" />
              {importingUrl ? 'A extrair conteúdo...' : 'Importar Link'}
            </button>
          </form>
        </section>
      </div>

      {/* Imported Items List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-lg font-bold">
          Material Importado ({files.length})
        </h2>

        {loading ? (
          <div className="mt-4 h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        ) : files.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Nenhum ficheiro ou link importado neste projeto.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {files.map((file) => {
              const expanded = expandedId === file.id;
              return (
                <div
                  key={file.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {file.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {file.kind.toUpperCase()} · {(file.sizeBytes / 1024).toFixed(1)} KB ·{' '}
                          {file.summary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : file.id)}
                        className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {expanded ? 'Ocultar conteúdo' : 'Ver texto extraído'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(file)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
                        title="Remover"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {expanded ? (
                    <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                      {file.entries && file.entries.length > 0 ? (
                        <p className="font-mono text-[11px] text-slate-500">
                          Entradas no ZIP: {file.entries.slice(0, 20).join(', ')}
                        </p>
                      ) : null}
                      <pre className="max-h-64 overflow-auto rounded-xl bg-slate-900 p-3 font-mono text-xs text-slate-100">
                        {file.extractedText || 'Sem texto extraído.'}
                      </pre>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
