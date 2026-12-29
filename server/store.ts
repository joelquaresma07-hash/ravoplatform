import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { inferLanguage, safeJoin } from './security.ts';
import type {
  AssistantRecord,
  AuditLog,
  AutopilotRun,
  BrainAnalysisRecord,
  BuildRecord,
  CostEvent,
  DeliveryPackage,
  GameLabSession,
  ImportedFile,
  MemoryEntry,
  Project,
  RavoDatabase,
  RunRecord,
  SecretEntry,
  Snapshot,
  SourceFile,
  StoredPayoutRequest,
  TaskItem,
  UsageCounter,
  UsageMetricType,
  User,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const WORKSPACES_DIR = path.resolve(process.cwd(), 'workspaces');
const DB_FILE = path.join(DATA_DIR, 'ravo-db.json');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(WORKSPACES_DIR, { recursive: true });
}

export function uid(prefix = 'rv'): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyDb(): RavoDatabase {
  return {
    users: [],
    projects: [],
    tasks: [],
    importedFiles: [],
    sourceFiles: [],
    snapshots: [],
    runRecords: [],
    autopilotRuns: [],
    gameLabSessions: [],
    buildRecords: [],
    deliveryPackages: [],
    secrets: [],
    auditLogs: [],
    usageCounters: [],
    costEvents: [],
    memories: [],
    brainAnalyses: [],
    assistantMessages: [],
    payoutRequests: [],
  };
}

class Store {
  private db: RavoDatabase;
  private saveTimer: NodeJS.Timeout | null = null;
  private writing = false;
  private dirty = false;

  constructor() {
    ensureDirs();
    this.db = this.load();
    this.ensureDemoSeed();
  }

  private load(): RavoDatabase {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<RavoDatabase>;
        return { ...emptyDb(), ...parsed };
      }
    } catch {
      // Recover cleanly if file was corrupted
    }
    return emptyDb();
  }

  save(): void {
    this.dirty = true;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.flushAsync();
    }, 120);
    this.saveTimer.unref?.();
  }

  private async flushAsync(): Promise<void> {
    if (this.writing || !this.dirty) return;
    this.writing = true;
    this.dirty = false;
    try {
      ensureDirs();
      const tmp = `${DB_FILE}.tmp`;
      const payload = JSON.stringify(this.db);
      await fs.promises.writeFile(tmp, payload, 'utf8');
      await fs.promises.rename(tmp, DB_FILE);
    } catch {
      this.dirty = true;
    } finally {
      this.writing = false;
      if (this.dirty) {
        this.save();
      }
    }
  }

  flushSync(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.dirty && fs.existsSync(DB_FILE)) return;
    try {
      ensureDirs();
      const tmp = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.db), 'utf8');
      fs.renameSync(tmp, DB_FILE);
      this.dirty = false;
    } catch {
      // Ignore shutdown write errors
    }
  }

  getWorkspaceDir(projectId: string): string {
    const dir = path.join(WORKSPACES_DIR, projectId);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  syncWorkspaceFilesToDisk(projectId: string): void {
    const dir = this.getWorkspaceDir(projectId);
    const files = this.listSourceFiles(projectId);
    for (const file of files) {
      try {
        const target = safeJoin(dir, file.path);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, file.content, 'utf8');
      } catch {
        // Ignore unsafe paths
      }
    }
  }

  private ensureDemoSeed(): void {
    if (this.db.users.length > 0) {
      for (const proj of this.db.projects) {
        this.syncWorkspaceFilesToDisk(proj.id);
      }
      return;
    }

    const now = new Date().toISOString();
    const demoUserId = 'usr_demo_ravo';
    const demoProjectId = 'prj_demo_gestor';

    const passwordHash = bcrypt.hashSync('demo12345', 10);
    this.db.users.push({
      id: demoUserId,
      name: 'Utilizador Demo',
      email: 'demo@ravo.dev',
      passwordHash,
      plan: 'free',
      createdAt: now,
    });

    this.db.projects.push({
      id: demoProjectId,
      userId: demoUserId,
      name: 'Gestor de Projetos RAVO',
      description:
        'Aplicação web de demonstração em português com módulo de cálculos verificáveis e interface responsiva para Android e desktop.',
      mode: 'automatico',
      target: 'web',
      status: 'ativo',
      environment: 'desenvolvimento',
      permissions: {
        readFiles: 'auto',
        writeCode: 'auto',
        runTests: 'auto',
        deleteFiles: 'ask',
        promoteProd: 'ask',
      },
      createdAt: now,
      updatedAt: now,
    });

    const seedFiles: Array<{ path: string; content: string }> = [
      {
        path: 'package.json',
        content: JSON.stringify(
          {
            name: 'gestor-projetos-ravo',
            version: '1.0.0',
            description: 'Projeto de referência criado no RAVO STUDIO',
            scripts: {
              test: 'node calculator.test.js',
            },
          },
          null,
          2,
        ),
      },
      {
        path: 'calculator.js',
        content: `function somar(a, b) {
  return Number(a) + Number(b);
}

function subtrair(a, b) {
  return Number(a) - Number(b);
}

function calcularProgresso(concluidas, total) {
  if (!total || total <= 0) return 0;
  return Math.round((concluidas / total) * 100);
}

module.exports = { somar, subtrair, calcularProgresso };
`,
      },
      {
        path: 'calculator.test.js',
        content: `const assert = require('node:assert');
const { somar, subtrair, calcularProgresso } = require('./calculator.js');

assert.strictEqual(somar(2, 3), 5, '2 + 3 deve ser 5');
assert.strictEqual(subtrair(10, 4), 6, '10 - 4 deve ser 6');
assert.strictEqual(calcularProgresso(3, 4), 75, '3 de 4 deve ser 75%');

console.log('OK: Todos os testes do projeto passaram (3/3).');
`,
      },
      {
        path: 'index.html',
        content: `<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gestor de Projetos RAVO</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; padding: 24px; }
    .wrap { max-width: 680px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
    h1 { margin: 0 0 8px; font-size: 22px; color: #064e3b; }
    p { margin: 0 0 16px; color: #475569; font-size: 14px; }
    .row { display: flex; gap: 8px; margin-bottom: 16px; }
    input { flex: 1; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; }
    button { background: #047857; color: #fff; border: 0; border-radius: 8px; padding: 10px 16px; font-weight: 600; cursor: pointer; }
    ul { list-style: none; padding: 0; margin: 0; }
    li { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid #f1f5f9; }
    .done { text-decoration: line-through; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Gestor Rápido de Entregas</h1>
    <p>Protótipo funcional gerado e testado em português no RAVO STUDIO.</p>
    <div class="row">
      <input id="nova" type="text" placeholder="Escreva uma nova tarefa..." />
      <button onclick="adicionar()">Adicionar</button>
    </div>
    <ul id="lista"></ul>
  </div>
  <script>
    const itens = [
      { texto: 'Validar estrutura inicial', feita: true },
      { texto: 'Executar testes automáticos', feita: false }
    ];
    function render() {
      const ul = document.getElementById('lista');
      ul.innerHTML = '';
      itens.forEach((item, i) => {
        const li = document.createElement('li');
        const span = document.createElement('span');
        span.className = item.feita ? 'done' : '';
        span.textContent = item.texto;
        const btn = document.createElement('button');
        btn.textContent = item.feita ? 'Reabrir' : 'Concluir';
        btn.style.cssText = 'background:#0f172a;padding:6px 10px;font-size:12px;';
        btn.addEventListener('click', () => alternar(i));
        li.appendChild(span);
        li.appendChild(btn);
        ul.appendChild(li);
      });
    }
    function adicionar() {
      const inp = document.getElementById('nova');
      if (!inp.value.trim()) return;
      itens.unshift({ texto: inp.value.trim(), feita: false });
      inp.value = '';
      render();
    }
    function alternar(i) {
      itens[i].feita = !itens[i].feita;
      render();
    }
    render();
  </script>
</body>
</html>`,
      },
    ];

    for (const f of seedFiles) {
      this.db.sourceFiles.push({
        id: uid('src'),
        projectId: demoProjectId,
        path: f.path,
        content: f.content,
        language: inferLanguage(f.path),
        updatedAt: now,
      });
    }

    this.db.tasks.push(
      {
        id: uid('tsk'),
        projectId: demoProjectId,
        title: 'Validar módulo de cálculos e testes unitários',
        description: 'Confirmar que calculator.js passa todas as asserções em ambiente isolado.',
        acceptanceCriteria: 'Comando node calculator.test.js termina com código 0 e stdout OK.',
        priority: 'P0',
        status: 'concluida',
        origin: 'brain',
        affectedFiles: ['calculator.js', 'calculator.test.js'],
        resultNote: 'Validado no arranque inicial (3/3 asserções aprovadas).',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: uid('tsk'),
        projectId: demoProjectId,
        title: 'Melhorar interface web responsiva para Android',
        description: 'Garantir pré-visualização limpa e botões com área mínima de toque de 44px.',
        acceptanceCriteria: 'index.html carrega sem erros em ecrãs de 375px e 1440px.',
        priority: 'P1',
        status: 'pendente',
        origin: 'brain',
        affectedFiles: ['index.html'],
        createdAt: now,
        updatedAt: now,
      },
    );

    this.db.snapshots.push({
      id: uid('snp'),
      projectId: demoProjectId,
      message: 'Snapshot inicial do projeto de referência',
      author: 'sistema',
      files: seedFiles.map((f) => ({
        path: f.path,
        content: f.content,
        language: inferLanguage(f.path),
      })),
      createdAt: now,
    });

    this.db.memories.push({
      id: uid('mem'),
      projectId: demoProjectId,
      category: 'arquitetura',
      title: 'Idioma Português e Portabilidade Sem Lock-in',
      content:
        'Projeto estruturado com Node.js + HTML autónomo para execução imediata em qualquer computador ou navegador Android, com pacote de entrega ZIP independente.',
      createdAt: now,
    });

    this.db.auditLogs.push({
      id: uid('aud'),
      userId: demoUserId,
      projectId: demoProjectId,
      action: 'project.seed',
      detail: 'Projeto de demonstração RAVO STUDIO inicializado.',
      createdAt: now,
    });

    this.save();
    this.syncWorkspaceFilesToDisk(demoProjectId);
  }

  // Users
  findUserByEmail(email: string): User | undefined {
    return this.db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  findUserById(id: string): User | undefined {
    return this.db.users.find((u) => u.id === id);
  }

  createUser(user: User): User {
    this.db.users.push(user);
    this.save();
    return user;
  }

  updateUserPlan(userId: string, plan: 'free' | 'pro'): User | undefined {
    const user = this.findUserById(userId);
    if (!user) return undefined;
    user.plan = plan;
    this.save();
    return user;
  }

  // Projects
  listProjects(userId: string): Project[] {
    return this.db.projects
      .filter((p) => p.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getProject(id: string, userId?: string): Project | undefined {
    const p = this.db.projects.find((item) => item.id === id);
    if (!p) return undefined;
    if (userId && p.userId !== userId) return undefined;
    return p;
  }

  createProject(project: Project): Project {
    this.db.projects.push(project);
    this.getWorkspaceDir(project.id);
    this.save();
    return project;
  }

  updateProject(id: string, patch: Partial<Project>): Project | undefined {
    const p = this.db.projects.find((item) => item.id === id);
    if (!p) return undefined;
    Object.assign(p, patch, { updatedAt: new Date().toISOString() });
    this.save();
    return p;
  }

  deleteProject(id: string): void {
    this.db.projects = this.db.projects.filter((p) => p.id !== id);
    this.db.tasks = this.db.tasks.filter((t) => t.projectId !== id);
    this.db.importedFiles = this.db.importedFiles.filter((f) => f.projectId !== id);
    this.db.sourceFiles = this.db.sourceFiles.filter((f) => f.projectId !== id);
    this.db.snapshots = this.db.snapshots.filter((s) => s.projectId !== id);
    this.db.runRecords = this.db.runRecords.filter((r) => r.projectId !== id);
    this.db.autopilotRuns = this.db.autopilotRuns.filter((r) => r.projectId !== id);
    this.db.gameLabSessions = this.db.gameLabSessions.filter((g) => g.projectId !== id);
    this.db.buildRecords = this.db.buildRecords.filter((b) => b.projectId !== id);
    this.db.deliveryPackages = this.db.deliveryPackages.filter((d) => d.projectId !== id);
    this.db.memories = this.db.memories.filter((m) => m.projectId !== id);
    this.db.brainAnalyses = this.db.brainAnalyses.filter((b) => b.projectId !== id);
    this.save();
    const dir = path.join(WORKSPACES_DIR, id);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // Tasks
  listTasks(projectId: string): TaskItem[] {
    return this.db.tasks
      .filter((t) => t.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getTask(taskId: string): TaskItem | undefined {
    return this.db.tasks.find((t) => t.id === taskId);
  }

  createTask(task: TaskItem): TaskItem {
    this.db.tasks.push(task);
    this.save();
    return task;
  }

  updateTask(taskId: string, patch: Partial<TaskItem>): TaskItem | undefined {
    const task = this.getTask(taskId);
    if (!task) return undefined;
    Object.assign(task, patch, { updatedAt: new Date().toISOString() });
    this.save();
    return task;
  }

  deleteTask(taskId: string): void {
    this.db.tasks = this.db.tasks.filter((t) => t.id !== taskId);
    this.save();
  }

  // Imported Files
  listImportedFiles(projectId: string): ImportedFile[] {
    return this.db.importedFiles
      .filter((f) => f.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getImportedFile(id: string): ImportedFile | undefined {
    return this.db.importedFiles.find((f) => f.id === id);
  }

  addImportedFile(file: ImportedFile): ImportedFile {
    this.db.importedFiles.push(file);
    this.save();
    return file;
  }

  deleteImportedFile(id: string): void {
    this.db.importedFiles = this.db.importedFiles.filter((f) => f.id !== id);
    this.save();
  }

  // Source Files
  listSourceFiles(projectId: string): SourceFile[] {
    return this.db.sourceFiles
      .filter((f) => f.projectId === projectId)
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  upsertSourceFile(projectId: string, filePath: string, content: string): SourceFile {
    const cleanPath = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const workspaceDir = this.getWorkspaceDir(projectId);
    const absPath = safeJoin(workspaceDir, cleanPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, 'utf8');

    const now = new Date().toISOString();
    const existing = this.db.sourceFiles.find(
      (f) => f.projectId === projectId && f.path === cleanPath,
    );
    if (existing) {
      existing.content = content;
      existing.language = inferLanguage(cleanPath);
      existing.updatedAt = now;
      this.save();
      return existing;
    }

    const created: SourceFile = {
      id: uid('src'),
      projectId,
      path: cleanPath,
      content,
      language: inferLanguage(cleanPath),
      updatedAt: now,
    };
    this.db.sourceFiles.push(created);
    this.save();
    return created;
  }

  deleteSourceFile(projectId: string, filePath: string): void {
    const cleanPath = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
    this.db.sourceFiles = this.db.sourceFiles.filter(
      (f) => !(f.projectId === projectId && f.path === cleanPath),
    );
    const workspaceDir = this.getWorkspaceDir(projectId);
    try {
      const absPath = safeJoin(workspaceDir, cleanPath);
      if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
    } catch {
      // Ignore
    }
    this.save();
  }

  // Snapshots (Version Control)
  listSnapshots(projectId: string): Snapshot[] {
    return this.db.snapshots
      .filter((s) => s.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  createSnapshot(
    projectId: string,
    message: string,
    author: 'utilizador' | 'autopilot' | 'sistema',
  ): Snapshot {
    const files = this.listSourceFiles(projectId).map((f) => ({
      path: f.path,
      content: f.content,
      language: f.language,
    }));
    const snap: Snapshot = {
      id: uid('snp'),
      projectId,
      message,
      author,
      files,
      createdAt: new Date().toISOString(),
    };
    this.db.snapshots.push(snap);
    this.save();
    return snap;
  }

  revertToSnapshot(projectId: string, snapshotId: string): Snapshot | undefined {
    const snap = this.db.snapshots.find(
      (s) => s.id === snapshotId && s.projectId === projectId,
    );
    if (!snap) return undefined;
    // Clear existing source files in project & disk
    this.db.sourceFiles = this.db.sourceFiles.filter((f) => f.projectId !== projectId);
    const dir = this.getWorkspaceDir(projectId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    fs.mkdirSync(dir, { recursive: true });
    for (const f of snap.files) {
      this.upsertSourceFile(projectId, f.path, f.content);
    }
    this.save();
    return snap;
  }

  // Run records
  listRuns(projectId: string): RunRecord[] {
    return this.db.runRecords
      .filter((r) => r.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30);
  }

  addRun(run: RunRecord): RunRecord {
    this.db.runRecords.push(run);
    this.save();
    return run;
  }

  // Autopilot
  listAutopilotRuns(projectId: string): AutopilotRun[] {
    return this.db.autopilotRuns
      .filter((r) => r.projectId === projectId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  getAutopilotRun(runId: string): AutopilotRun | undefined {
    return this.db.autopilotRuns.find((r) => r.id === runId);
  }

  createAutopilotRun(run: AutopilotRun): AutopilotRun {
    this.db.autopilotRuns.push(run);
    this.save();
    return run;
  }

  updateAutopilotRun(runId: string, patch: Partial<AutopilotRun>): AutopilotRun | undefined {
    const run = this.getAutopilotRun(runId);
    if (!run) return undefined;
    Object.assign(run, patch);
    this.save();
    return run;
  }

  // Game Lab
  listGameLabSessions(projectId: string): GameLabSession[] {
    return this.db.gameLabSessions
      .filter((s) => s.projectId === projectId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getGameLabSession(sessionId: string): GameLabSession | undefined {
    return this.db.gameLabSessions.find((s) => s.id === sessionId);
  }

  upsertGameLabSession(session: GameLabSession): GameLabSession {
    const idx = this.db.gameLabSessions.findIndex((s) => s.id === session.id);
    if (idx >= 0) {
      this.db.gameLabSessions[idx] = session;
    } else {
      this.db.gameLabSessions.push(session);
    }
    this.save();
    return session;
  }

  // Builds & Deliveries
  listBuilds(projectId: string): BuildRecord[] {
    return this.db.buildRecords
      .filter((b) => b.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addBuild(build: BuildRecord): BuildRecord {
    this.db.buildRecords.push(build);
    this.save();
    return build;
  }

  listDeliveries(projectId: string): DeliveryPackage[] {
    return this.db.deliveryPackages
      .filter((d) => d.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getDelivery(deliveryId: string): DeliveryPackage | undefined {
    return this.db.deliveryPackages.find((d) => d.id === deliveryId);
  }

  addDelivery(pkg: DeliveryPackage): DeliveryPackage {
    this.db.deliveryPackages.push(pkg);
    this.save();
    return pkg;
  }

  // Secrets
  listSecrets(userId: string): Array<Omit<SecretEntry, 'encryptedValue' | 'iv' | 'authTag'>> {
    return this.db.secrets
      .filter((s) => s.userId === userId)
      .map(({ encryptedValue: _e, iv: _iv, authTag: _tag, ...rest }) => rest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addSecret(secret: SecretEntry): void {
    this.db.secrets.push(secret);
    this.save();
  }

  deleteSecret(id: string, userId: string): boolean {
    const before = this.db.secrets.length;
    this.db.secrets = this.db.secrets.filter((s) => !(s.id === id && s.userId === userId));
    const removed = this.db.secrets.length < before;
    if (removed) this.save();
    return removed;
  }

  // Audit
  listAuditLogs(userId: string): AuditLog[] {
    return this.db.auditLogs
      .filter((a) => a.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
  }

  addAuditLog(userId: string, action: string, detail: string, projectId?: string): void {
    this.db.auditLogs.push({
      id: uid('aud'),
      userId,
      projectId,
      action,
      detail,
      createdAt: new Date().toISOString(),
    });
    if (this.db.auditLogs.length > 2000) {
      this.db.auditLogs = this.db.auditLogs.slice(-1500);
    }
    this.save();
  }

  // Usage
  getTodayUsage(userId: string): UsageCounter {
    const dk = todayKey();
    let counter = this.db.usageCounters.find((c) => c.userId === userId && c.dateKey === dk);
    if (!counter) {
      counter = {
        id: uid('usg'),
        userId,
        dateKey: dk,
        autopilot_runs: 0,
        builds: 0,
        ai_calls: 0,
        deliveries: 0,
        uploads: 0,
      };
      this.db.usageCounters.push(counter);
      this.save();
    }
    return counter;
  }

  incrementUsage(userId: string, metric: UsageMetricType): UsageCounter {
    const counter = this.getTodayUsage(userId);
    counter[metric] += 1;
    this.save();
    return counter;
  }

  decrementUsage(userId: string, metric: UsageMetricType): UsageCounter {
    const counter = this.getTodayUsage(userId);
    counter[metric] = Math.max(0, counter[metric] - 1);
    this.save();
    return counter;
  }

  // Payout preparation requests (server-side preparation only)
  listPayoutRequests(userId: string): StoredPayoutRequest[] {
    return (this.db.payoutRequests ?? [])
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addPayoutRequest(req: StoredPayoutRequest): StoredPayoutRequest {
    if (!this.db.payoutRequests) {
      this.db.payoutRequests = [];
    }
    this.db.payoutRequests.push(req);
    this.save();
    return req;
  }

  // Costs
  listCostEvents(userId: string, projectId?: string): CostEvent[] {
    return this.db.costEvents
      .filter((c) => c.userId === userId && (!projectId || c.projectId === projectId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addCostEvent(event: Omit<CostEvent, 'id' | 'createdAt'>): CostEvent {
    const item: CostEvent = {
      ...event,
      id: uid('cst'),
      createdAt: new Date().toISOString(),
    };
    this.db.costEvents.push(item);
    this.save();
    return item;
  }

  // Memory & Brain Analyses
  listMemories(projectId: string): MemoryEntry[] {
    return this.db.memories
      .filter((m) => m.projectId === projectId)
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }

  getMemory(memoryId: string): MemoryEntry | undefined {
    return this.db.memories.find((m) => m.id === memoryId);
  }

  addMemory(entry: Omit<MemoryEntry, 'id' | 'createdAt'>): MemoryEntry {
    const now = new Date().toISOString();
    const item: MemoryEntry = {
      ...entry,
      source: entry.source ?? 'server',
      id: uid('mem'),
      createdAt: now,
      updatedAt: now,
    };
    this.db.memories.push(item);
    this.save();
    return item;
  }

  updateMemory(
    memoryId: string,
    patch: Partial<Pick<MemoryEntry, 'category' | 'title' | 'content'>>,
  ): MemoryEntry | undefined {
    const item = this.getMemory(memoryId);
    if (!item) return undefined;
    if (patch.category !== undefined) item.category = patch.category;
    if (patch.title !== undefined) item.title = patch.title;
    if (patch.content !== undefined) item.content = patch.content;
    item.updatedAt = new Date().toISOString();
    this.save();
    return item;
  }

  deleteMemory(memoryId: string): boolean {
    const before = this.db.memories.length;
    this.db.memories = this.db.memories.filter((m) => m.id !== memoryId);
    const removed = this.db.memories.length < before;
    if (removed) this.save();
    return removed;
  }

  syncOfflineMemories(
    projectId: string,
    entries: Array<{
      clientTempId: string;
      category: MemoryEntry['category'];
      title: string;
      content: string;
      createdAt?: string;
      source?: 'offline' | 'server';
    }>,
  ): { syncedCount: number; memories: MemoryEntry[] } {
    let syncedCount = 0;
    for (const entry of entries) {
      const existing = this.db.memories.find(
        (m) => m.projectId === projectId && m.clientTempId === entry.clientTempId,
      );
      if (existing) {
        continue;
      }
      const createdAt = entry.createdAt && !Number.isNaN(Date.parse(entry.createdAt))
        ? entry.createdAt
        : new Date().toISOString();
      this.db.memories.push({
        id: uid('mem'),
        projectId,
        category: entry.category,
        title: entry.title,
        content: entry.content,
        clientTempId: entry.clientTempId,
        source: entry.source ?? 'offline',
        createdAt,
        updatedAt: createdAt,
      });
      syncedCount += 1;
    }
    if (syncedCount > 0) this.save();
    return { syncedCount, memories: this.listMemories(projectId) };
  }

  listBrainAnalyses(projectId: string): BrainAnalysisRecord[] {
    return this.db.brainAnalyses
      .filter((b) => b.projectId === projectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addBrainAnalysis(record: BrainAnalysisRecord): BrainAnalysisRecord {
    this.db.brainAnalyses.push(record);
    this.save();
    return record;
  }

  // Persisted Assistant messages (capped at 200 per user for fast queries)
  listAssistantMessages(userId: string, projectId?: string): AssistantRecord[] {
    const all = this.db.assistantMessages ?? [];
    return all
      .filter((m) => m.userId === userId && (!projectId || m.projectId === projectId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-100);
  }

  addAssistantMessage(record: AssistantRecord): AssistantRecord {
    if (!this.db.assistantMessages) {
      this.db.assistantMessages = [];
    }
    this.db.assistantMessages.push(record);
    // Prune oldest records for this user beyond 200
    const userMsgs = this.db.assistantMessages.filter((m) => m.userId === record.userId);
    if (userMsgs.length > 200) {
      const dropIds = new Set(userMsgs.slice(0, userMsgs.length - 200).map((m) => m.id));
      this.db.assistantMessages = this.db.assistantMessages.filter((m) => !dropIds.has(m.id));
    }
    this.save();
    return record;
  }

  clearAssistantMessages(userId: string, projectId?: string): number {
    const before = (this.db.assistantMessages ?? []).length;
    this.db.assistantMessages = (this.db.assistantMessages ?? []).filter((m) => {
      if (m.userId !== userId) return true;
      if (projectId) return m.projectId !== projectId;
      return false;
    });
    const removed = before - this.db.assistantMessages.length;
    if (removed > 0) this.save();
    return removed;
  }

  // Export & Import portable JSON backup
  exportProjectBundle(projectId: string, userId: string): Record<string, unknown> | undefined {
    const project = this.getProject(projectId, userId);
    if (!project) return undefined;
    return {
      format: 'ravo-studio-backup-v4',
      exportedAt: new Date().toISOString(),
      project,
      tasks: this.listTasks(projectId),
      sourceFiles: this.listSourceFiles(projectId),
      importedFiles: this.listImportedFiles(projectId),
      snapshots: this.listSnapshots(projectId),
      memories: this.listMemories(projectId),
    };
  }

  // Global metrics
  getMetrics() {
    return {
      users: this.db.users.length,
      projects: this.db.projects.length,
      tasks: this.db.tasks.length,
      sourceFiles: this.db.sourceFiles.length,
      autopilotRuns: this.db.autopilotRuns.length,
      builds: this.db.buildRecords.length,
      deliveries: this.db.deliveryPackages.length,
      assistantMessages: (this.db.assistantMessages ?? []).length,
      timestamp: new Date().toISOString(),
    };
  }
}

export const store = new Store();
