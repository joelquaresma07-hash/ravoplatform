import { apiRequest } from './api';
import type { MemoryEntry, ProjectSummary, TaskItem } from '../types';

export const OFFLINE_SYNC_EVENT = 'ravo:offline-sync';

export interface OfflineSnapshotStats {
  lastPreparedAt: string;
  projectCount: number;
  taskCount: number;
  memoryCount: number;
  sourceFileCount: number;
  importedFileCount: number;
  fileCount: number;
  pendingCount: number;
}

type PendingMemoryOp =
  | {
      opId: string;
      type: 'create';
      projectId: string;
      clientTempId: string;
      tempId: string;
      category: MemoryEntry['category'];
      title: string;
      content: string;
      createdAt: string;
      updatedAt: string;
    }
  | {
      opId: string;
      type: 'update';
      projectId: string;
      memoryId: string;
      payload: {
        category?: MemoryEntry['category'];
        title?: string;
        content?: string;
      };
      updatedAt: string;
    }
  | {
      opId: string;
      type: 'delete';
      projectId: string;
      memoryId: string;
      updatedAt: string;
    };

interface OfflineMetaState {
  lastPreparedAt: string;
  sourceFileCounts: Record<string, number>;
  importedFileCounts: Record<string, number>;
}

const STORAGE_PREFIX = 'ravo_studio_offline_v1';

function safeKey(userId: string, section: string): string {
  const cleanUser = (userId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${STORAGE_PREFIX}:${cleanUser}:${section}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

function emitOfflineSyncEvent(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(OFFLINE_SYNC_EVENT));
    }
  } catch {
    // Ignore environments without CustomEvent dispatch
  }
}

function generateClientId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

/**
 * Standalone client-side mirror of server/memoryPdf.ts redactSecrets().
 * Ensures exported offline backups never leak keys, tokens, or credentials.
 */
function redactSecrets(input: string): string {
  if (!input) return '';
  let out = input;

  // PEM private key blocks
  out = out.replace(
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    '[REDACTED_PRIVATE_KEY]'
  );

  // Known provider API keys / tokens
  out = out.replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, '[REDACTED_GOOGLE_API_KEY]');
  out = out.replace(/\bsk-[0-9A-Za-z\-_]{16,}\b/g, '[REDACTED_API_KEY]');
  out = out.replace(/\bgh[pousr]_[0-9A-Za-z]{20,}\b/g, '[REDACTED_GITHUB_TOKEN]');
  out = out.replace(/\bxox[baprs]-[0-9A-Za-z\-]{10,}\b/g, '[REDACTED_SLACK_TOKEN]');
  out = out.replace(/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED_AWS_KEY]');

  // Bearer tokens & JWTs
  out = out.replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED_TOKEN]');
  out = out.replace(
    /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    '[REDACTED_JWT]'
  );

  // URI credentials (scheme://user:pass@host)
  out = out.replace(
    /([a-z][a-z0-9+.-]*:\/\/)([^:\s/@]+):([^@\s/]+)@/gi,
    '$1[REDACTED_USER]:[REDACTED_PASSWORD]@'
  );

  // Sensitive environment / config assignments
  out = out.replace(
    /\b(GEMINI_API_KEY|API[_-]?KEY|MASTER[_-]?KEY|JWT_SECRET|CLIENT[_-]?SECRET|PRIVATE[_-]?KEY|SECRET|TOKEN|PASSWORD)\s*([:=])\s*(["']?)([^\s"'`,;}\]]{4,})\3/gi,
    '$1$2$3[REDACTED]$3'
  );

  return out;
}

function getProjectsKey(userId: string): string {
  return safeKey(userId, 'projects');
}

function getProjectDetailKey(userId: string, projectId: string): string {
  return safeKey(userId, `project:${projectId}`);
}

function getTasksKey(userId: string, projectId: string): string {
  return safeKey(userId, `tasks:${projectId}`);
}

function getMemoriesKey(userId: string, projectId: string): string {
  return safeKey(userId, `memories:${projectId}`);
}

function getPendingQueueKey(userId: string): string {
  return safeKey(userId, 'pending_memory_ops');
}

function getMetaKey(userId: string): string {
  return safeKey(userId, 'meta');
}

function getPendingQueue(userId: string): PendingMemoryOp[] {
  const queue = readJson<PendingMemoryOp[]>(getPendingQueueKey(userId), []);
  return Array.isArray(queue) ? queue : [];
}

function savePendingQueue(userId: string, queue: PendingMemoryOp[]): void {
  writeJson(getPendingQueueKey(userId), queue);
}

function getMeta(userId: string): OfflineMetaState {
  const meta = readJson<OfflineMetaState>(getMetaKey(userId), {
    lastPreparedAt: '',
    sourceFileCounts: {},
    importedFileCounts: {},
  });
  return {
    lastPreparedAt: typeof meta?.lastPreparedAt === 'string' ? meta.lastPreparedAt : '',
    sourceFileCounts:
      meta?.sourceFileCounts && typeof meta.sourceFileCounts === 'object'
        ? meta.sourceFileCounts
        : {},
    importedFileCounts:
      meta?.importedFileCounts && typeof meta.importedFileCounts === 'object'
        ? meta.importedFileCounts
        : {},
  };
}

function saveMeta(userId: string, meta: OfflineMetaState): void {
  writeJson(getMetaKey(userId), meta);
}

function getCachedServerMemories(userId: string, projectId: string): MemoryEntry[] {
  const memories = readJson<MemoryEntry[]>(getMemoriesKey(userId, projectId), []);
  return Array.isArray(memories) ? memories : [];
}

function extractArray<T>(data: unknown, keys: string[]): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    for (const key of keys) {
      if (Array.isArray(record[key])) {
        return record[key] as T[];
      }
    }
  }
  return [];
}

function extractProject(data: unknown): ProjectSummary | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (record.project && typeof record.project === 'object') {
    return record.project as ProjectSummary;
  }
  if (typeof record.id === 'string') {
    return data as ProjectSummary;
  }
  return null;
}

export function getCachedProjects(userId: string): ProjectSummary[] {
  const list = readJson<ProjectSummary[]>(getProjectsKey(userId), []);
  return Array.isArray(list) ? list : [];
}

export function saveOfflineProjects(userId: string, projects: ProjectSummary[]): void {
  writeJson(getProjectsKey(userId), projects);
  emitOfflineSyncEvent();
}

export function getCachedProjectDetail(
  userId: string,
  projectId: string
): ProjectSummary | null {
  const detail = readJson<ProjectSummary | null>(getProjectDetailKey(userId, projectId), null);
  if (detail && detail.id === projectId) {
    return detail;
  }
  const found = getCachedProjects(userId).find((item) => item.id === projectId);
  return found ?? null;
}

export function saveOfflineProjectDetail(userId: string, project: ProjectSummary): void {
  writeJson(getProjectDetailKey(userId, project.id), project);
  const existing = getCachedProjects(userId);
  const idx = existing.findIndex((item) => item.id === project.id);
  if (idx >= 0) {
    const next = [...existing];
    next[idx] = { ...next[idx], ...project };
    writeJson(getProjectsKey(userId), next);
  }
  emitOfflineSyncEvent();
}

export function getCachedTasks(userId: string, projectId: string): TaskItem[] {
  const tasks = readJson<TaskItem[]>(getTasksKey(userId, projectId), []);
  return Array.isArray(tasks) ? tasks : [];
}

export function saveOfflineTasks(userId: string, projectId: string, tasks: TaskItem[]): void {
  writeJson(getTasksKey(userId, projectId), tasks);
  emitOfflineSyncEvent();
}

export function saveOfflineMemories(
  userId: string,
  projectId: string,
  memories: MemoryEntry[]
): void {
  const cleaned = memories.map((entry) => ({
    ...entry,
    pendingSync: false,
    source: entry.source ?? 'server',
  }));
  writeJson(getMemoriesKey(userId, projectId), cleaned);
  emitOfflineSyncEvent();
}

export function mergeMemoriesWithPendingQueue(
  userId: string,
  projectId: string
): MemoryEntry[] {
  const base = getCachedServerMemories(userId, projectId);
  const ops = getPendingQueue(userId).filter((op) => op.projectId === projectId);

  const map = new Map<string, MemoryEntry>();
  const existingClientTempIds = new Set<string>();

  for (const item of base) {
    map.set(item.id, {
      ...item,
      source: item.source ?? 'server',
      pendingSync: false,
    });
    if (item.clientTempId) {
      existingClientTempIds.add(item.clientTempId);
    }
  }

  for (const op of ops) {
    if (op.type === 'create') {
      if (existingClientTempIds.has(op.clientTempId)) {
        continue;
      }
      map.set(op.tempId, {
        id: op.tempId,
        projectId: op.projectId,
        category: op.category,
        title: op.title,
        content: op.content,
        clientTempId: op.clientTempId,
        source: 'offline',
        createdAt: op.createdAt,
        updatedAt: op.updatedAt,
        pendingSync: true,
      });
    } else if (op.type === 'update') {
      const current = map.get(op.memoryId);
      if (current) {
        map.set(op.memoryId, {
          ...current,
          category: op.payload.category ?? current.category,
          title: op.payload.title ?? current.title,
          content: op.payload.content ?? current.content,
          updatedAt: op.updatedAt,
          pendingSync: true,
        });
      }
    } else if (op.type === 'delete') {
      map.delete(op.memoryId);
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt)
  );
}

export function queueOfflineMemoryCreate(
  userId: string,
  input: {
    projectId: string;
    category: MemoryEntry['category'];
    title: string;
    content: string;
  }
): MemoryEntry {
  const now = new Date().toISOString();
  const clientTempId = generateClientId('mem');
  const tempId = `offline-${clientTempId}`;

  const op: PendingMemoryOp = {
    opId: generateClientId('op'),
    type: 'create',
    projectId: input.projectId,
    clientTempId,
    tempId,
    category: input.category,
    title: input.title,
    content: input.content,
    createdAt: now,
    updatedAt: now,
  };

  const queue = getPendingQueue(userId);
  queue.push(op);
  savePendingQueue(userId, queue);
  emitOfflineSyncEvent();

  return {
    id: tempId,
    projectId: input.projectId,
    category: input.category,
    title: input.title,
    content: input.content,
    clientTempId,
    source: 'offline',
    createdAt: now,
    updatedAt: now,
    pendingSync: true,
  };
}

export function queueOfflineMemoryUpdate(
  userId: string,
  projectId: string,
  memoryId: string,
  payload: {
    category?: MemoryEntry['category'];
    title?: string;
    content?: string;
  }
): void {
  const now = new Date().toISOString();
  const queue = getPendingQueue(userId);

  const createIdx = queue.findIndex(
    (op) =>
      op.type === 'create' &&
      op.projectId === projectId &&
      (op.tempId === memoryId || op.clientTempId === memoryId)
  );

  if (createIdx >= 0) {
    const createOp = queue[createIdx];
    if (createOp.type === 'create') {
      queue[createIdx] = {
        ...createOp,
        category: payload.category ?? createOp.category,
        title: payload.title ?? createOp.title,
        content: payload.content ?? createOp.content,
        updatedAt: now,
      };
      savePendingQueue(userId, queue);
      emitOfflineSyncEvent();
      return;
    }
  }

  const updateIdx = queue.findIndex(
    (op) => op.type === 'update' && op.projectId === projectId && op.memoryId === memoryId
  );

  if (updateIdx >= 0) {
    const existing = queue[updateIdx];
    if (existing.type === 'update') {
      queue[updateIdx] = {
        ...existing,
        payload: {
          ...existing.payload,
          ...payload,
        },
        updatedAt: now,
      };
    }
  } else {
    queue.push({
      opId: generateClientId('op'),
      type: 'update',
      projectId,
      memoryId,
      payload,
      updatedAt: now,
    });
  }

  savePendingQueue(userId, queue);
  emitOfflineSyncEvent();
}

export function queueOfflineMemoryDelete(
  userId: string,
  projectId: string,
  memoryId: string
): void {
  const now = new Date().toISOString();
  const queue = getPendingQueue(userId);

  const createIdx = queue.findIndex(
    (op) =>
      op.type === 'create' &&
      op.projectId === projectId &&
      (op.tempId === memoryId || op.clientTempId === memoryId)
  );

  if (createIdx >= 0) {
    const next = queue.filter((_, idx) => idx !== createIdx);
    savePendingQueue(userId, next);
    emitOfflineSyncEvent();
    return;
  }

  const filtered = queue.filter(
    (op) => !(op.type === 'update' && op.projectId === projectId && op.memoryId === memoryId)
  );

  const alreadyQueuedDelete = filtered.some(
    (op) => op.type === 'delete' && op.projectId === projectId && op.memoryId === memoryId
  );

  if (!alreadyQueuedDelete) {
    filtered.push({
      opId: generateClientId('op'),
      type: 'delete',
      projectId,
      memoryId,
      updatedAt: now,
    });
  }

  savePendingQueue(userId, filtered);
  emitOfflineSyncEvent();
}

export function getProjectPendingSyncCount(userId: string, projectId: string): number {
  return getPendingQueue(userId).filter((op) => op.projectId === projectId).length;
}

export function getOfflineSnapshotStats(userId: string): OfflineSnapshotStats {
  const projects = getCachedProjects(userId);
  const meta = getMeta(userId);
  const pendingCount = getPendingQueue(userId).length;

  const projectIds = new Set<string>(projects.map((p) => p.id));
  for (const id of Object.keys(meta.sourceFileCounts)) projectIds.add(id);
  for (const id of Object.keys(meta.importedFileCounts)) projectIds.add(id);

  let taskCount = 0;
  let memoryCount = 0;
  let sourceFileCount = 0;
  let importedFileCount = 0;

  for (const id of projectIds) {
    taskCount += getCachedTasks(userId, id).length;
    memoryCount += mergeMemoriesWithPendingQueue(userId, id).length;
    sourceFileCount += meta.sourceFileCounts[id] ?? 0;
    importedFileCount += meta.importedFileCounts[id] ?? 0;
  }

  return {
    lastPreparedAt: meta.lastPreparedAt,
    projectCount: projects.length,
    taskCount,
    memoryCount,
    sourceFileCount,
    importedFileCount,
    fileCount: sourceFileCount + importedFileCount,
    pendingCount,
  };
}

export async function prepareOfflineWorkspaceSnapshot(
  userId: string,
  projectId?: string
): Promise<OfflineSnapshotStats> {
  let targetProjects: ProjectSummary[] = [];

  if (projectId) {
    const res = await apiRequest<unknown>(`/api/projects/${projectId}`);
    const detail = extractProject(res);
    if (detail) {
      writeJson(getProjectDetailKey(userId, detail.id), detail);
      const cachedList = getCachedProjects(userId);
      const idx = cachedList.findIndex((p) => p.id === detail.id);
      if (idx >= 0) {
        const nextList = [...cachedList];
        nextList[idx] = { ...nextList[idx], ...detail };
        writeJson(getProjectsKey(userId), nextList);
      } else {
        writeJson(getProjectsKey(userId), [detail, ...cachedList]);
      }
      targetProjects = [detail];
    }
  } else {
    const res = await apiRequest<unknown>('/api/projects');
    targetProjects = extractArray<ProjectSummary>(res, ['projects', 'items']);
    writeJson(getProjectsKey(userId), targetProjects);
  }

  const meta = getMeta(userId);

  for (const project of targetProjects) {
    const id = project.id;
    writeJson(getProjectDetailKey(userId, id), project);

    try {
      const tasksRes = await apiRequest<unknown>(`/api/projects/${id}/tasks`);
      const tasks = extractArray<TaskItem>(tasksRes, ['tasks', 'items']);
      writeJson(getTasksKey(userId, id), tasks);
    } catch {
      // Keep existing cached tasks if endpoint fails transiently
    }

    try {
      const memRes = await apiRequest<unknown>(`/api/projects/${id}/memories`);
      const memories = extractArray<MemoryEntry>(memRes, ['memories', 'items']).map((m) => ({
        ...m,
        pendingSync: false,
        source: m.source ?? 'server',
      }));
      writeJson(getMemoriesKey(userId, id), memories);
    } catch {
      // Keep existing cached memories if endpoint fails transiently
    }

    try {
      const filesRes = await apiRequest<unknown>(`/api/projects/${id}/files`);
      const files = extractArray<unknown>(filesRes, ['files', 'items']);
      meta.sourceFileCounts[id] = files.length;
    } catch {
      if (typeof project.fileCount === 'number' && meta.sourceFileCounts[id] === undefined) {
        meta.sourceFileCounts[id] = project.fileCount;
      }
    }

    try {
      const importsRes = await apiRequest<unknown>(`/api/projects/${id}/imports`);
      const imports = extractArray<unknown>(importsRes, ['imports', 'files', 'items']);
      meta.importedFileCounts[id] = imports.length;
    } catch {
      meta.importedFileCounts[id] = meta.importedFileCounts[id] ?? 0;
    }
  }

  meta.lastPreparedAt = new Date().toISOString();
  saveMeta(userId, meta);
  emitOfflineSyncEvent();

  return getOfflineSnapshotStats(userId);
}

function isNotFoundError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'object' && 'status' in err && (err as { status?: unknown }).status === 404) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /\b404\b|not\s+found|não\s+encontrad/i.test(msg);
}

export async function syncPendingMemories(
  userId: string
): Promise<{ synced: number; failed: number; remaining: number }> {
  const queue = getPendingQueue(userId);
  if (queue.length === 0) {
    return { synced: 0, failed: 0, remaining: 0 };
  }

  const byProject = new Map<string, PendingMemoryOp[]>();
  for (const op of queue) {
    const group = byProject.get(op.projectId) ?? [];
    group.push(op);
    byProject.set(op.projectId, group);
  }

  const succeededOpIds = new Set<string>();
  const touchedProjects = new Set<string>();
  let synced = 0;
  let failed = 0;

  for (const [projectId, ops] of byProject.entries()) {
    const creates = ops.filter(
      (op): op is Extract<PendingMemoryOp, { type: 'create' }> => op.type === 'create'
    );
    const updates = ops.filter(
      (op): op is Extract<PendingMemoryOp, { type: 'update' }> => op.type === 'update'
    );
    const deletes = ops.filter(
      (op): op is Extract<PendingMemoryOp, { type: 'delete' }> => op.type === 'delete'
    );

    if (creates.length > 0) {
      let batchHandled = false;
      try {
        await apiRequest<unknown>(`/api/projects/${projectId}/memories/sync`, {
          method: 'POST',
          body: {
            entries: creates.map((op) => ({
              clientTempId: op.clientTempId,
              category: op.category,
              title: op.title,
              content: op.content,
              source: 'offline',
              createdAt: op.createdAt,
            })),
          },
        });
        for (const op of creates) {
          succeededOpIds.add(op.opId);
          synced += 1;
        }
        touchedProjects.add(projectId);
        batchHandled = true;
      } catch (err) {
        if (!isNotFoundError(err)) {
          failed += creates.length;
          batchHandled = true;
        }
      }

      if (!batchHandled) {
        for (const op of creates) {
          try {
            await apiRequest<unknown>(`/api/projects/${projectId}/memories`, {
              method: 'POST',
              body: {
                clientTempId: op.clientTempId,
                category: op.category,
                title: op.title,
                content: op.content,
                source: 'offline',
              },
            });
            succeededOpIds.add(op.opId);
            synced += 1;
            touchedProjects.add(projectId);
          } catch {
            failed += 1;
          }
        }
      }
    }

    for (const op of updates) {
      try {
        await apiRequest<unknown>(`/api/projects/${projectId}/memories/${op.memoryId}`, {
          method: 'PATCH',
          body: op.payload,
        });
        succeededOpIds.add(op.opId);
        synced += 1;
        touchedProjects.add(projectId);
      } catch {
        failed += 1;
      }
    }

    for (const op of deletes) {
      try {
        await apiRequest<unknown>(`/api/projects/${projectId}/memories/${op.memoryId}`, {
          method: 'DELETE',
        });
        succeededOpIds.add(op.opId);
        synced += 1;
        touchedProjects.add(projectId);
      } catch (err) {
        if (isNotFoundError(err)) {
          succeededOpIds.add(op.opId);
          synced += 1;
          touchedProjects.add(projectId);
        } else {
          failed += 1;
        }
      }
    }
  }

  const remainingQueue = queue.filter((op) => !succeededOpIds.has(op.opId));
  savePendingQueue(userId, remainingQueue);

  for (const projectId of touchedProjects) {
    try {
      const memRes = await apiRequest<unknown>(`/api/projects/${projectId}/memories`);
      const fresh = extractArray<MemoryEntry>(memRes, ['memories', 'items']).map((m) => ({
        ...m,
        pendingSync: false,
        source: m.source ?? 'server',
      }));
      writeJson(getMemoriesKey(userId, projectId), fresh);
    } catch {
      // Keep local cache intact if refresh fails
    }
  }

  emitOfflineSyncEvent();
  return { synced, failed, remaining: remainingQueue.length };
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'projeto'
  );
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

export function exportMemoriesOfflineMarkdown(
  project: ProjectSummary,
  memories: MemoryEntry[],
  tasks: TaskItem[]
): void {
  const safeName = redactSecrets(project.name);
  const safeDesc = redactSecrets(project.description || '');
  const now = new Date().toISOString();

  const lines: string[] = [
    `# RAVO STUDIO — Memória Offline Sanitizada`,
    ``,
    `- **Projeto:** ${safeName}`,
    `- **ID:** ${project.id}`,
    `- **Modo:** ${project.mode}`,
    `- **Alvo:** ${project.target}`,
    `- **Estado:** ${project.status}`,
    `- **Exportado em:** ${now}`,
    `- **Aviso de segurança:** Segredos, chaves e tokens são automaticamente redigidos nesta exportação.`,
    ``,
  ];

  if (safeDesc) {
    lines.push(`## Descrição`, ``, safeDesc, ``);
  }

  lines.push(`## Memórias e Decisões (${memories.length})`, ``);
  if (memories.length === 0) {
    lines.push(`_Nenhuma memória registada._`, ``);
  } else {
    for (const mem of memories) {
      const originLabel = mem.pendingSync ? 'offline · pendente' : (mem.source ?? 'server');
      lines.push(
        `### [${mem.category.toUpperCase()}] ${redactSecrets(mem.title)}`,
        `- **Origem:** ${originLabel}`,
        `- **Data:** ${mem.updatedAt ?? mem.createdAt}`,
        ``,
        redactSecrets(mem.content),
        ``
      );
    }
  }

  lines.push(`## Tarefas (${tasks.length})`, ``);
  if (tasks.length === 0) {
    lines.push(`_Nenhuma tarefa registada._`, ``);
  } else {
    for (const task of tasks) {
      lines.push(
        `- **[${task.priority} · ${task.status}]** ${redactSecrets(task.title)}`,
        `  - ${redactSecrets(task.description)}`
      );
      if (task.acceptanceCriteria) {
        lines.push(`  - Critérios: ${redactSecrets(task.acceptanceCriteria)}`);
      }
      if (task.resultNote) {
        lines.push(`  - Nota: ${redactSecrets(task.resultNote)}`);
      }
    }
    lines.push(``);
  }

  const filename = `ravo-memoria-${slugify(project.name)}-sanitizado.md`;
  triggerDownload(filename, lines.join('\n'), 'text/markdown;charset=utf-8');
}

export function exportMemoriesOfflineJson(
  project: ProjectSummary,
  memories: MemoryEntry[],
  tasks: TaskItem[]
): void {
  const payload = {
    schema: 'ravo-studio.offline-memory.v1',
    sanitized: true,
    exportedAt: new Date().toISOString(),
    project: {
      id: project.id,
      name: redactSecrets(project.name),
      description: redactSecrets(project.description || ''),
      mode: project.mode,
      target: project.target,
      status: project.status,
      updatedAt: project.updatedAt,
    },
    memories: memories.map((m) => ({
      id: m.id,
      projectId: m.projectId,
      category: m.category,
      title: redactSecrets(m.title),
      content: redactSecrets(m.content),
      source: m.source ?? 'server',
      pendingSync: Boolean(m.pendingSync),
      clientTempId: m.clientTempId,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      projectId: t.projectId,
      title: redactSecrets(t.title),
      description: redactSecrets(t.description),
      acceptanceCriteria: redactSecrets(t.acceptanceCriteria || ''),
      priority: t.priority,
      status: t.status,
      origin: t.origin,
      affectedFiles: Array.isArray(t.affectedFiles)
        ? t.affectedFiles.map((f) => redactSecrets(f))
        : [],
      resultNote: t.resultNote ? redactSecrets(t.resultNote) : undefined,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    })),
  };

  const filename = `ravo-memoria-${slugify(project.name)}-sanitizado.json`;
  triggerDownload(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
}
