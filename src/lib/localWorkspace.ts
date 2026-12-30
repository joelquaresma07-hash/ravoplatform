import type {
  ImportedFile,
  MemoryEntry,
  ProjectEnvironment,
  ProjectSummary,
  ProjectTarget,
  TaskItem,
  TaskStatus,
  WorkMode,
} from '../types.ts';
import { getCachedProjects, saveOfflineProjects } from './offlineMemory.ts';
import { deleteLocalFileBlob, getLocalFileBlob, putLocalFileBlob } from './localBlobStore.ts';

export const LOCAL_PROJECT_PREFIX = 'local-';
const LOCAL_WORKSPACE_PREFIX = 'ravo_local_ws_v1';
const GUIDE_DISMISSED_KEY = 'ravo_intro_guide_collapsed';

export interface LocalFileRecord extends ImportedFile {
  /** Small text content or base64 data URL fallback when stored locally */
  rawDataUrl?: string;
  /** True when the exact original binary file is stored in IndexedDB */
  hasBlob?: boolean;
}

export interface LocalProjectBundle {
  project: ProjectSummary;
  tasks: TaskItem[];
  files: LocalFileRecord[];
  memories: MemoryEntry[];
}

export interface LocalStudioExport {
  format: 'ravo-studio-local-backup';
  version: 1;
  exportedAt: string;
  projects: LocalProjectBundle[];
}

const MAX_TEXT_STORAGE_CHARS = 150_000;
const MAX_IMAGE_DATAURL_BYTES = 250_000;

export function isLocalProjectId(id: string): boolean {
  return id.startsWith(LOCAL_PROJECT_PREFIX);
}

function keyFor(userId: string, projectId: string, part: 'tasks' | 'files' | 'memories'): string {
  const safeUser = (userId || 'local-device').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeProj = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${LOCAL_WORKSPACE_PREFIX}:${safeUser}:${safeProj}:${part}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function isIntroGuideCollapsed(): boolean {
  try {
    return localStorage.getItem(GUIDE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setIntroGuideCollapsed(collapsed: boolean): void {
  try {
    if (collapsed) {
      localStorage.setItem(GUIDE_DISMISSED_KEY, '1');
    } else {
      localStorage.removeItem(GUIDE_DISMISSED_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function createLocalProject(
  userId: string,
  input: {
    name: string;
    description?: string;
    mode?: WorkMode;
    target?: ProjectTarget;
    environment?: ProjectEnvironment;
    isRescue?: boolean;
  },
): ProjectSummary {
  const now = new Date().toISOString();
  const project: ProjectSummary = {
    id: makeId('local'),
    userId,
    name: input.name.trim() || 'Novo Projeto',
    description: input.description?.trim() || '',
    mode: input.mode ?? 'supervisionado',
    target: input.target ?? 'web',
    status: input.isRescue ? 'em_recuperacao' : 'ativo',
    environment: input.environment ?? 'desenvolvimento',
    createdAt: now,
    updatedAt: now,
    taskCount: 0,
    doneTaskCount: 0,
    fileCount: 0,
  };
  const current = getCachedProjects(userId);
  saveOfflineProjects(userId, [project, ...current]);
  return project;
}

export function updateLocalProject(
  userId: string,
  projectId: string,
  patch: Partial<Pick<ProjectSummary, 'name' | 'description' | 'status' | 'environment' | 'target' | 'mode'>>,
): ProjectSummary | null {
  const current = getCachedProjects(userId);
  let updated: ProjectSummary | null = null;
  const next = current.map((p) => {
    if (p.id !== projectId) return p;
    updated = { ...p, ...patch, updatedAt: new Date().toISOString() };
    return updated;
  });
  if (updated) {
    saveOfflineProjects(userId, next);
  }
  return updated;
}

export function deleteLocalProject(userId: string, projectId: string): void {
  const existingFiles = getLocalFiles(userId, projectId);
  for (const f of existingFiles) {
    if (f.hasBlob) {
      void deleteLocalFileBlob(f.id);
    }
  }
  const next = getCachedProjects(userId).filter((p) => p.id !== projectId);
  saveOfflineProjects(userId, next);
  try {
    localStorage.removeItem(keyFor(userId, projectId, 'tasks'));
    localStorage.removeItem(keyFor(userId, projectId, 'files'));
    localStorage.removeItem(keyFor(userId, projectId, 'memories'));
  } catch {
    // ignore
  }
}

export function getLocalTasks(userId: string, projectId: string): TaskItem[] {
  return readJson<TaskItem[]>(keyFor(userId, projectId, 'tasks'), []);
}

export function saveLocalTasks(userId: string, projectId: string, tasks: TaskItem[]): void {
  writeJson(keyFor(userId, projectId, 'tasks'), tasks);
  syncProjectCounts(userId, projectId, tasks, getLocalFiles(userId, projectId));
}

export function addLocalTask(
  userId: string,
  projectId: string,
  input: { title: string; description?: string; priority?: 'P0' | 'P1' | 'P2' },
): TaskItem {
  const now = new Date().toISOString();
  const task: TaskItem = {
    id: makeId('task'),
    projectId,
    title: input.title.trim(),
    description: input.description?.trim() || '',
    acceptanceCriteria: 'Validar conclusão no dispositivo.',
    priority: input.priority ?? 'P1',
    status: 'pendente',
    origin: 'manual',
    affectedFiles: [],
    createdAt: now,
    updatedAt: now,
  };
  const next = [task, ...getLocalTasks(userId, projectId)];
  saveLocalTasks(userId, projectId, next);
  return task;
}

export function updateLocalTaskStatus(
  userId: string,
  projectId: string,
  taskId: string,
  status: TaskStatus,
): TaskItem[] {
  const now = new Date().toISOString();
  const next = getLocalTasks(userId, projectId).map((t) =>
    t.id === taskId ? { ...t, status, updatedAt: now } : t,
  );
  saveLocalTasks(userId, projectId, next);
  return next;
}

export function deleteLocalTask(userId: string, projectId: string, taskId: string): TaskItem[] {
  const next = getLocalTasks(userId, projectId).filter((t) => t.id !== taskId);
  saveLocalTasks(userId, projectId, next);
  return next;
}

export function getLocalFiles(userId: string, projectId: string): LocalFileRecord[] {
  return readJson<LocalFileRecord[]>(keyFor(userId, projectId, 'files'), []);
}

export function saveLocalFiles(userId: string, projectId: string, files: LocalFileRecord[]): boolean {
  const ok = writeJson(keyFor(userId, projectId, 'files'), files);
  syncProjectCounts(userId, projectId, getLocalTasks(userId, projectId), files);
  return ok;
}

export function getLocalMemories(userId: string, projectId: string): MemoryEntry[] {
  return readJson<MemoryEntry[]>(keyFor(userId, projectId, 'memories'), []);
}

export function saveLocalMemories(userId: string, projectId: string, memories: MemoryEntry[]): void {
  writeJson(keyFor(userId, projectId, 'memories'), memories);
}

export function addLocalMemory(
  userId: string,
  projectId: string,
  input: { category: MemoryEntry['category']; title: string; content: string },
): MemoryEntry {
  const now = new Date().toISOString();
  const entry: MemoryEntry = {
    id: makeId('mem'),
    projectId,
    category: input.category,
    title: input.title.trim(),
    content: input.content.trim(),
    createdAt: now,
    updatedAt: now,
  };
  const next = [entry, ...getLocalMemories(userId, projectId)];
  saveLocalMemories(userId, projectId, next);
  return entry;
}

export function deleteLocalMemory(userId: string, projectId: string, memoryId: string): MemoryEntry[] {
  const next = getLocalMemories(userId, projectId).filter((m) => m.id !== memoryId);
  saveLocalMemories(userId, projectId, next);
  return next;
}

function syncProjectCounts(
  userId: string,
  projectId: string,
  tasks: TaskItem[],
  files: LocalFileRecord[],
): void {
  const current = getCachedProjects(userId);
  const doneCount = tasks.filter((t) => t.status === 'concluida').length;
  const next = current.map((p) =>
    p.id === projectId
      ? {
          ...p,
          taskCount: tasks.length,
          doneTaskCount: doneCount,
          fileCount: files.length,
          updatedAt: new Date().toISOString(),
        }
      : p,
  );
  saveOfflineProjects(userId, next);
}

function inferKind(name: string, mime: string): ImportedFile['kind'] {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (lower.endsWith('.docx') || lower.endsWith('.doc') || mime.includes('word')) return 'docx';
  if (lower.endsWith('.zip') || lower.endsWith('.rar') || lower.endsWith('.7z') || mime.includes('zip')) {
    return 'zip';
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return 'image';
  if (/\.(js|jsx|ts|tsx|mjs|cjs|py|cs|java|kt|html|css|scss|sql|xml|yml|yaml|sh|json)$/.test(lower)) {
    return 'code';
  }
  return 'text';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Falha ao ler ficheiro'));
    reader.readAsDataURL(file);
  });
}

/**
 * Reads any file picked from phone or desktop storage completely inside the browser
 * and stores it in the local project (with graceful truncation when large).
 */
export async function importDeviceFileToLocalProject(
  userId: string,
  projectId: string,
  file: File,
): Promise<{ record: LocalFileRecord; truncated: boolean; storageFull: boolean }> {
  const kind = inferKind(file.name, file.type);
  const now = new Date().toISOString();
  let extractedText = '';
  let rawDataUrl: string | undefined;
  let truncated = false;
  let summary = `${kind.toUpperCase()} · ${formatBytes(file.size)}`;

  const fileId = makeId('file');
  const hasBlob = await putLocalFileBlob(fileId, file);

  if (kind === 'text' || kind === 'code') {
    const raw = await file.text();
    if (raw.length > MAX_TEXT_STORAGE_CHARS) {
      extractedText = raw.slice(0, MAX_TEXT_STORAGE_CHARS);
      truncated = !hasBlob;
      summary = `${kind.toUpperCase()} · ${formatBytes(file.size)}${hasBlob ? ' · Ficheiro original guardado' : ' (resumo guardado localmente)'}`;
    } else {
      extractedText = raw;
      const lines = raw.split(/\r?\n/).length;
      summary = `${kind.toUpperCase()} · ${lines} linha(s) · ${formatBytes(file.size)}`;
    }
  } else if (kind === 'image') {
    if (hasBlob) {
      summary = `Imagem original guardada · ${formatBytes(file.size)}`;
    } else if (file.size <= MAX_IMAGE_DATAURL_BYTES) {
      rawDataUrl = await readAsDataUrl(file);
      summary = `Imagem guardada localmente · ${formatBytes(file.size)}`;
    } else {
      truncated = true;
      summary = `Imagem registada (${formatBytes(file.size)}). Sem espaço para guardar a cópia completa.`;
    }
  } else if (hasBlob) {
    extractedText = `Ficheiro original "${file.name}" (${formatBytes(file.size)}) guardado integralmente neste dispositivo.\n\nToca em Descarregar para recuperar o ficheiro exato. Para extrair texto automaticamente de PDF/DOCX/ZIP, liga o servidor online do RAVO STUDIO.`;
    summary = `${kind.toUpperCase()} original guardado · ${formatBytes(file.size)}`;
  } else {
    // Fallback if IndexedDB is blocked (e.g. strict private browsing)
    extractedText = `Ficheiro "${file.name}" (${formatBytes(file.size)}, tipo: ${file.type || 'binário'}) anexado como registo. Este navegador restringiu o armazenamento binário local.`;
    summary = `${kind.toUpperCase()} registado · ${formatBytes(file.size)} (apenas metadados)`;
  }

  const record: LocalFileRecord = {
    id: fileId,
    projectId,
    name: file.name,
    kind,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    extractedText,
    summary,
    rawDataUrl,
    hasBlob,
    createdAt: now,
  };

  const current = getLocalFiles(userId, projectId);
  let saved = saveLocalFiles(userId, projectId, [record, ...current]);
  let storageFull = false;

  // Retry once without heavy data URL if browser storage quota is tight
  if (!saved && rawDataUrl) {
    record.rawDataUrl = undefined;
    record.summary = `Imagem registada (${formatBytes(file.size)}) — espaço local cheio para guardar miniatura.`;
    truncated = true;
    saved = saveLocalFiles(userId, projectId, [record, ...current]);
  }
  if (!saved) {
    storageFull = true;
  }

  return { record, truncated, storageFull };
}

export async function downloadLocalFileRecord(file: LocalFileRecord): Promise<boolean> {
  if (file.hasBlob) {
    const blob = await getLocalFileBlob(file.id);
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return true;
    }
  }
  if (file.rawDataUrl) {
    const a = document.createElement('a');
    a.href = file.rawDataUrl;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }
  triggerTextDownload(file.name, file.extractedText || file.summary, 'text/plain;charset=utf-8');
  return false;
}

export function deleteLocalFile(userId: string, projectId: string, fileId: string): LocalFileRecord[] {
  const existing = getLocalFiles(userId, projectId).find((f) => f.id === fileId);
  if (existing?.hasBlob) {
    void deleteLocalFileBlob(fileId);
  }
  const next = getLocalFiles(userId, projectId).filter((f) => f.id !== fileId);
  saveLocalFiles(userId, projectId, next);
  return next;
}

export function buildLocalProjectBundle(userId: string, projectId: string): LocalProjectBundle | null {
  const project = getCachedProjects(userId).find((p) => p.id === projectId);
  if (!project) return null;
  return {
    project,
    tasks: getLocalTasks(userId, projectId),
    files: getLocalFiles(userId, projectId),
    memories: getLocalMemories(userId, projectId),
  };
}

export function buildLocalStudioExport(userId: string): LocalStudioExport {
  const projects = getCachedProjects(userId);
  const bundles: LocalProjectBundle[] = projects.map((project) => ({
    project,
    tasks: getLocalTasks(userId, project.id),
    files: getLocalFiles(userId, project.id),
    memories: getLocalMemories(userId, project.id),
  }));
  return {
    format: 'ravo-studio-local-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    projects: bundles,
  };
}

export function restoreLocalBackupFromJson(userId: string, rawJson: unknown): {
  importedCount: number;
  firstProjectId: string | null;
} {
  if (!rawJson || typeof rawJson !== 'object') {
    throw new Error('O ficheiro JSON não contém um backup válido do RAVO STUDIO.');
  }
  const obj = rawJson as Record<string, unknown>;
  const existing = getCachedProjects(userId);

  const importBundle = (bundle: {
    project: Partial<ProjectSummary>;
    tasks?: TaskItem[];
    files?: LocalFileRecord[];
    memories?: MemoryEntry[];
  }): ProjectSummary => {
    const now = new Date().toISOString();
    const id = makeId('local');
    const tasks = Array.isArray(bundle.tasks)
      ? bundle.tasks.map((t) => ({ ...t, id: makeId('task'), projectId: id }))
      : [];
    const files = Array.isArray(bundle.files)
      ? bundle.files.map((f) => ({ ...f, id: makeId('file'), projectId: id }))
      : [];
    const memories = Array.isArray(bundle.memories)
      ? bundle.memories.map((m) => ({ ...m, id: makeId('mem'), projectId: id }))
      : [];

    const proj: ProjectSummary = {
      id,
      userId,
      name: String(bundle.project.name || 'Projeto Importado'),
      description: String(bundle.project.description || ''),
      mode: bundle.project.mode === 'automatico' ? 'automatico' : 'supervisionado',
      target:
        bundle.project.target === 'node' ||
        bundle.project.target === 'python' ||
        bundle.project.target === 'unity' ||
        bundle.project.target === 'android'
          ? bundle.project.target
          : 'web',
      status:
        bundle.project.status === 'em_recuperacao' || bundle.project.status === 'entregue'
          ? bundle.project.status
          : 'ativo',
      environment:
        bundle.project.environment === 'testes' || bundle.project.environment === 'producao'
          ? bundle.project.environment
          : 'desenvolvimento',
      createdAt: bundle.project.createdAt || now,
      updatedAt: now,
      taskCount: tasks.length,
      doneTaskCount: tasks.filter((t) => t.status === 'concluida').length,
      fileCount: files.length,
    };

    writeJson(keyFor(userId, id, 'tasks'), tasks);
    writeJson(keyFor(userId, id, 'files'), files);
    writeJson(keyFor(userId, id, 'memories'), memories);
    return proj;
  };

  if (obj.format === 'ravo-studio-local-backup' && Array.isArray(obj.projects)) {
    const imported: ProjectSummary[] = [];
    for (const item of obj.projects) {
      if (item && typeof item === 'object' && 'project' in item) {
        imported.push(
          importBundle(
            item as {
              project: Partial<ProjectSummary>;
              tasks?: TaskItem[];
              files?: LocalFileRecord[];
              memories?: MemoryEntry[];
            },
          ),
        );
      }
    }
    if (imported.length === 0) {
      throw new Error('O backup não contém projetos.');
    }
    saveOfflineProjects(userId, [...imported, ...existing]);
    return { importedCount: imported.length, firstProjectId: imported[0].id };
  }

  if (obj.project && typeof obj.project === 'object') {
    const proj = importBundle({
      project: obj.project as Partial<ProjectSummary>,
      tasks: Array.isArray(obj.tasks) ? (obj.tasks as TaskItem[]) : [],
      files: Array.isArray(obj.importedFiles)
        ? (obj.importedFiles as LocalFileRecord[])
        : Array.isArray(obj.files)
          ? (obj.files as LocalFileRecord[])
          : [],
      memories: Array.isArray(obj.memories) ? (obj.memories as MemoryEntry[]) : [],
    });
    saveOfflineProjects(userId, [proj, ...existing]);
    return { importedCount: 1, firstProjectId: proj.id };
  }

  throw new Error('Formato JSON não reconhecido como backup do RAVO STUDIO.');
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function bundleToMarkdown(bundle: LocalProjectBundle): string {
  const lines: string[] = [
    `# ${bundle.project.name}`,
    '',
    `- **Objetivo:** ${bundle.project.description || 'Sem descrição'}`,
    `- **Plataforma:** ${bundle.project.target}`,
    `- **Estado:** ${bundle.project.status}`,
    `- **Ambiente:** ${bundle.project.environment ?? 'desenvolvimento'}`,
    `- **Atualizado em:** ${new Date(bundle.project.updatedAt).toLocaleString('pt-PT')}`,
    '',
    `## Tarefas (${bundle.tasks.length})`,
  ];

  if (bundle.tasks.length === 0) {
    lines.push('_Sem tarefas registadas ainda._');
  } else {
    for (const t of bundle.tasks) {
      const box = t.status === 'concluida' ? '[x]' : '[ ]';
      lines.push(`- ${box} **${t.title}** (${t.priority} · ${t.status})${t.description ? ` — ${t.description}` : ''}`);
    }
  }

  lines.push('', `## Notas & Memória (${bundle.memories.length})`);
  if (bundle.memories.length === 0) {
    lines.push('_Sem notas registadas ainda._');
  } else {
    for (const m of bundle.memories) {
      lines.push(`### ${m.title} (${m.category})`, m.content, '');
    }
  }

  lines.push('', `## Ficheiros Anexados (${bundle.files.length})`);
  if (bundle.files.length === 0) {
    lines.push('_Sem ficheiros anexados ainda._');
  } else {
    for (const f of bundle.files) {
      lines.push(`- **${f.name}** — ${f.summary}`);
    }
  }

  return lines.join('\n');
}

export function studioExportToMarkdown(exp: LocalStudioExport): string {
  const header = [
    '# RAVO STUDIO — Dossiê de Projetos',
    `Exportado em ${new Date(exp.exportedAt).toLocaleString('pt-PT')}`,
    `Total de projetos: ${exp.projects.length}`,
    '',
    '---',
    '',
  ].join('\n');

  if (exp.projects.length === 0) {
    return `${header}_Sem projetos guardados neste dispositivo._\n`;
  }

  return header + exp.projects.map(bundleToMarkdown).join('\n\n---\n\n');
}
