import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  analyzeCompatibilityWithAi,
  analyzeWithBrain,
  decomposeGameIdeaWithAi,
  explainInPortuguese,
  hasGeminiKey,
  interpretVoiceCommand,
  runAssistantChat,
  runTeamAgent,
  translateTechnicalText,
} from './server/ai.ts';
import { buildAndroidPackageFiles, buildAndroidZipBuffer } from './server/androidPackage.ts';
import { getApiContract } from './server/apiContract.ts';
import { approveSupervisionAndResume, startAutopilotRun } from './server/autopilot.ts';
import { buildBetweenLivesExportFiles } from './server/betweenLives.ts';
import { eventBus } from './server/eventBus.ts';
import { extractFromPublicUrl, extractUploadedFile } from './server/extract.ts';
import { runGameTestSuite } from './server/gameTestLab.ts';
import {
  buildGodot4StarterFiles,
  decomposeGameIdeaOffline,
  evaluateGameMaturity,
  getGameEcosystemOverview,
  recommendEngine,
  runAuthorizedReverseAudit,
} from './server/gameEcosystem.ts';
import {
  buildLifeQuestExportFiles,
  createLifeQuestSnapshot,
  stepLifeQuestSnapshot,
  type LifeQuestSnapshot,
} from './server/lifeQuest.ts';
import { generateProjectMemoryPdf, generateStudioDossierPdf } from './server/memoryPdf.ts';
import { runPreDeliveryAudit } from './server/preDeliveryAudit.ts';
import {
  buildDeliveryZipBuffer,
  createDeliveryPackage,
  detectProjectTarget,
  runInIsolatedWorkspace,
  runProjectBuild,
} from './server/runner.ts';
import {
  checkAndIncrementQuota,
  encryptSecret,
  getSecurityKeyStatus,
  hashPassword,
  PLAN_LIMITS,
  rateLimit,
  refundQuota,
  requireAuth,
  signToken,
  verifyPassword,
  type AuthedRequest,
} from './server/security.ts';
import { store, uid } from './server/store.ts';
import {
  applyStrategyAction,
  buildStrategyExportFiles,
  createStrategyState,
  type StrategySimState,
} from './server/strategySim.ts';
import { getProjectTemplate, listProjectTemplates, type ProjectTemplateId } from './server/templates.ts';
import type { GameLabCommandEntry, GameLabSession, Project, TaskItem } from './server/types.ts';
import { attachWsServer } from './server/ws.ts';
import {
  filterAccessLogs,
  formatAccessLogFromAudit,
  type AccessLogResult,
} from './src/lib/ravo-access-log-domain.ts';
import { canSubmitToStore, EAS_JSON_TEMPLATE } from './src/lib/ravo-build-domain.ts';
import { inferImportType, validateImportFile } from './src/lib/ravo-import-domain.ts';
import {
  createPayoutRequest,
  POCKETSFLOW_HONESTY_COPY,
  validatePayoutAmount,
} from './src/lib/ravo-payout-domain.ts';
import { evaluateProductionReadiness } from './src/lib/ravo-readiness-domain.ts';

const PORT = 3000;
const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

app.disable('x-powered-by');
app.use((req: Request, res: Response, next: NextFunction) => {
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(incomingId)
      ? incomingId
      : `req_${crypto.randomBytes(6).toString('hex')}`;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
  next();
});
app.use(express.json({ limit: '5mb' }));

// Built-in gzip compression for API JSON/text responses >= 1KB (zero extra dependencies)
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const accept = String(req.headers['accept-encoding'] ?? '');
  if (!accept.includes('gzip')) {
    next();
    return;
  }
  const origJson = res.json.bind(res);
  res.json = (body: unknown) => {
    const raw = Buffer.from(JSON.stringify(body), 'utf8');
    if (raw.length < 1024 || res.headersSent) {
      return origJson(body);
    }
    try {
      const zipped = zlib.gzipSync(raw, { level: zlib.constants.Z_BEST_SPEED });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.send(zipped);
      return res;
    } catch {
      return origJson(body);
    }
  };
  next();
});

// Public machine-readable API contract for Expo Mobile MVP & integrations
app.get('/api/contract', (_req, res) => {
  res.json(getApiContract());
});

function validate<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      res.status(400).json({
        error: `Dados inválidos${first?.path?.length ? ` (${first.path.join('.')})` : ''}: ${first?.message ?? 'verifique os campos.'}`,
      });
      return;
    }
    req.body = parsed.data;
    next();
  };
}

function getOwnedProject(req: AuthedRequest, res: Response): Project | null {
  const projectId = String(req.params.id ?? '');
  const project = store.getProject(projectId, req.userId);
  if (!project) {
    res.status(404).json({ error: 'Projeto não encontrado ou sem permissão.' });
    return null;
  }
  return project;
}

// Health & capabilities
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'RAVO STUDIO API',
    version: '4.0.0',
    hasGeminiKey: hasGeminiKey(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/capabilities', (_req, res) => {
  res.json({
    hasGeminiKey: hasGeminiKey(),
    aiModel: 'gemini-4-hydrogen',
    assistantChatModel: 'gemini-helium',
    reasoningModel: 'gemini-4-carbon',
    templatesCount: 6,
    offlineScenarios: 7,
    sandboxLanguages: ['node', 'npm', 'python3', 'html'],
  });
});

app.get('/api/templates', (_req, res) => {
  res.json(listProjectTemplates());
});

app.get('/api/metrics', rateLimit(30, 60_000), (_req, res) => {
  res.json(store.getMetrics());
});

// Auth routes
const RegisterSchema = z.object({
  name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres.').max(80),
  email: z.string().trim().email('Email inválido.'),
  password: z.string().min(8, 'A palavra-passe deve ter pelo menos 8 caracteres.').max(128),
});

const LoginSchema = z.object({
  email: z.string().trim().email('Email inválido.'),
  password: z.string().min(1, 'Indique a palavra-passe.'),
});

app.post('/api/auth/register', rateLimit(20, 60_000), validate(RegisterSchema), async (req, res) => {
  const { name, email, password } = req.body as z.infer<typeof RegisterSchema>;
  if (store.findUserByEmail(email)) {
    res.status(409).json({ error: 'Já existe uma conta registada com este email.' });
    return;
  }
  const passwordHash = await hashPassword(password);
  const user = store.createUser({
    id: uid('usr'),
    name,
    email: email.toLowerCase(),
    passwordHash,
    plan: 'free',
    createdAt: new Date().toISOString(),
  });
  store.addAuditLog(user.id, 'auth.register', `Conta criada: ${user.email}`);
  const token = signToken(user.id);
  res.status(201).json({
    token,
    user: { id: user.id, name: user.name, email: user.email, plan: user.plan, createdAt: user.createdAt },
  });
});

app.post('/api/auth/login', rateLimit(30, 60_000), validate(LoginSchema), async (req, res) => {
  const { email, password } = req.body as z.infer<typeof LoginSchema>;
  const user = store.findUserByEmail(email);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    res.status(401).json({ error: 'Credenciais inválidas. Verifique email e palavra-passe.' });
    return;
  }
  store.addAuditLog(user.id, 'auth.login', `Sessão iniciada: ${user.email}`);
  const token = signToken(user.id);
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, plan: user.plan, createdAt: user.createdAt },
  });
});

app.post('/api/auth/demo', rateLimit(30, 60_000), (_req, res) => {
  const demo = store.findUserByEmail('demo@ravo.dev');
  if (!demo) {
    res.status(404).json({ error: 'Conta demo indisponível.' });
    return;
  }
  store.addAuditLog(demo.id, 'auth.demo', 'Acesso rápido à conta de demonstração.');
  const token = signToken(demo.id);
  res.json({
    token,
    user: { id: demo.id, name: demo.name, email: demo.email, plan: demo.plan, createdAt: demo.createdAt },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const user = store.findUserById(req.userId!);
  if (!user) {
    res.status(404).json({ error: 'Utilizador não encontrado.' });
    return;
  }
  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    plan: user.plan,
    createdAt: user.createdAt,
  });
});

app.post(
  '/api/auth/plan',
  requireAuth,
  validate(z.object({ plan: z.enum(['free', 'pro']) })),
  (req: AuthedRequest, res) => {
    const { plan } = req.body as { plan: 'free' | 'pro' };
    const updated = store.updateUserPlan(req.userId!, plan);
    if (!updated) {
      res.status(404).json({ error: 'Utilizador não encontrado.' });
      return;
    }
    store.addAuditLog(req.userId!, 'account.plan', `Plano alterado para ${plan.toUpperCase()} (modo simulação).`);
    res.json({ id: updated.id, name: updated.name, email: updated.email, plan: updated.plan });
  },
);

// Projects CRUD & Backup
const PermissionPolicySchema = z.enum(['auto', 'ask', 'deny']);
const ProjectPermissionsSchema = z.object({
  readFiles: PermissionPolicySchema.default('auto'),
  writeCode: PermissionPolicySchema.default('auto'),
  runTests: PermissionPolicySchema.default('auto'),
  deleteFiles: PermissionPolicySchema.default('ask'),
  promoteProd: PermissionPolicySchema.default('ask'),
});

const CreateProjectSchema = z.object({
  name: z.string().trim().min(2, 'Nome do projeto muito curto.').max(120),
  description: z.string().trim().max(1500).default(''),
  mode: z.enum(['automatico', 'supervisionado']).default('automatico'),
  target: z.enum(['web', 'node', 'python', 'unity', 'android']).default('web'),
  status: z.enum(['ativo', 'em_recuperacao', 'entregue']).default('ativo'),
  environment: z.enum(['desenvolvimento', 'testes', 'producao']).default('desenvolvimento'),
  permissions: ProjectPermissionsSchema.optional(),
  templateId: z
    .enum(['blank', 'pwa', 'node-api', 'python', 'game-html5', 'strategy-vertical'])
    .optional(),
});

const UpdateProjectSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1500).optional(),
  mode: z.enum(['automatico', 'supervisionado']).optional(),
  target: z.enum(['web', 'node', 'python', 'unity', 'android']).optional(),
  status: z.enum(['ativo', 'em_recuperacao', 'entregue']).optional(),
  environment: z.enum(['desenvolvimento', 'testes', 'producao']).optional(),
  permissions: ProjectPermissionsSchema.partial().optional(),
});

app.get('/api/projects', requireAuth, (req: AuthedRequest, res) => {
  const projects = store.listProjects(req.userId!).map((p) => ({
    ...p,
    taskCount: store.listTasks(p.id).length,
    doneTaskCount: store.listTasks(p.id).filter((t) => t.status === 'concluida').length,
    fileCount: store.listSourceFiles(p.id).length,
  }));
  res.json(projects);
});

app.post('/api/projects', requireAuth, validate(CreateProjectSchema), (req: AuthedRequest, res) => {
  const body = req.body as z.infer<typeof CreateProjectSchema>;
  const now = new Date().toISOString();
  const templateSpec = body.templateId
    ? getProjectTemplate(body.templateId as ProjectTemplateId, body.name)
    : null;
  const project = store.createProject({
    id: uid('prj'),
    userId: req.userId!,
    name: body.name,
    description: body.description || templateSpec?.description || '',
    mode: body.mode,
    target: templateSpec?.target ?? body.target,
    status: body.status,
    environment: body.environment,
    permissions: body.permissions ?? {
      readFiles: 'auto',
      writeCode: body.mode === 'automatico' ? 'auto' : 'ask',
      runTests: 'auto',
      deleteFiles: 'ask',
      promoteProd: 'ask',
    },
    createdAt: now,
    updatedAt: now,
  });

  if (templateSpec && templateSpec.files.length > 0) {
    for (const f of templateSpec.files) {
      try {
        store.upsertSourceFile(project.id, f.path, f.content);
      } catch {
        // Ignore unexpected unsafe path
      }
    }
    store.createSnapshot(project.id, `Scaffold inicial: template ${templateSpec.name}`, 'sistema');
  }

  store.addMemory({
    projectId: project.id,
    category: body.status === 'em_recuperacao' ? 'recuperacao' : 'decisao',
    title: templateSpec
      ? `Projeto criado com template ${templateSpec.name}`
      : `Projeto criado em modo ${body.mode}`,
    content:
      body.description ||
      templateSpec?.description ||
      `Target inicial definido como ${project.target}.`,
  });
  store.addAuditLog(
    req.userId!,
    'project.create',
    `Projeto "${project.name}" criado${templateSpec ? ` (${templateSpec.id})` : ''}.`,
    project.id,
  );
  res.status(201).json(project);
});

app.get('/api/projects/:id', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json(project);
});

app.patch('/api/projects/:id', requireAuth, validate(UpdateProjectSchema), (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const previousEnv = project.environment ?? 'desenvolvimento';

  // Strict Zero-Ads & Secrets Production Gate
  if (req.body.environment === 'producao' && previousEnv !== 'producao') {
    const files = store.listSourceFiles(project.id);
    const audit = runPreDeliveryAudit(files);
    if (audit.score.critical > 0) {
      store.addAuditLog(
        req.userId!,
        'project.prod_gate_blocked',
        `Promoção para Produção bloqueada: ${audit.score.critical} item(ns) crítico(s) de segredos/Zero-Ads.`,
        project.id,
      );
      res.status(409).json({
        error: `Promoção para Produção bloqueada (${audit.score.critical} item(ns) crítico(s) de segredos ou Zero-Ads). Corrija na auditoria pré-entrega.`,
        blockedBy: 'pre_delivery_audit',
        auditReport: audit,
      });
      return;
    }
  }

  const patchData = { ...req.body };
  if (req.body.permissions) {
    patchData.permissions = {
      readFiles: project.permissions?.readFiles ?? 'auto',
      writeCode: project.permissions?.writeCode ?? (project.mode === 'automatico' ? 'auto' : 'ask'),
      runTests: project.permissions?.runTests ?? 'auto',
      deleteFiles: project.permissions?.deleteFiles ?? 'ask',
      promoteProd: project.permissions?.promoteProd ?? 'ask',
      ...req.body.permissions,
    };
  }

  const updated = store.updateProject(project.id, patchData);
  const envChanged =
    req.body.environment && req.body.environment !== previousEnv
      ? ` Ambiente: ${previousEnv} → ${req.body.environment}.`
      : '';
  const permChanged = req.body.permissions ? ' Permissões granulares atualizadas.' : '';
  store.addAuditLog(
    req.userId!,
    req.body.environment && req.body.environment !== previousEnv
      ? 'project.environment'
      : req.body.permissions
        ? 'project.permissions'
        : 'project.update',
    `Projeto "${project.name}" atualizado.${envChanged}${permChanged}`,
    project.id,
  );
  res.json(updated);
});

app.delete('/api/projects/:id', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  store.deleteProject(project.id);
  store.addAuditLog(req.userId!, 'project.delete', `Projeto "${project.name}" removido.`);
  res.json({ ok: true });
});

app.get('/api/projects/:id/backup', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const bundle = store.exportProjectBundle(project.id, req.userId!);
  store.addAuditLog(req.userId!, 'project.backup', `Backup JSON exportado: ${project.name}`, project.id);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-backup.json"`,
  );
  res.send(JSON.stringify(bundle, null, 2));
});

const ImportBackupSchema = z.object({
  project: z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    mode: z.enum(['automatico', 'supervisionado']).optional(),
    target: z.enum(['web', 'node', 'python', 'unity', 'android']).optional(),
    status: z.enum(['ativo', 'em_recuperacao', 'entregue']).optional(),
    environment: z.enum(['desenvolvimento', 'testes', 'producao']).optional(),
  }),
  tasks: z.array(z.any()).optional(),
  sourceFiles: z.array(z.object({ path: z.string(), content: z.string() })).optional(),
  memories: z.array(z.any()).optional(),
});

app.post('/api/projects/import-backup', requireAuth, validate(ImportBackupSchema), (req: AuthedRequest, res) => {
  const payload = req.body as z.infer<typeof ImportBackupSchema>;
  const now = new Date().toISOString();
  const project = store.createProject({
    id: uid('prj'),
    userId: req.userId!,
    name: `${payload.project.name} (Importado)`,
    description: payload.project.description ?? '',
    mode: payload.project.mode ?? 'automatico',
    target: payload.project.target ?? 'web',
    status: payload.project.status ?? 'ativo',
    environment: payload.project.environment ?? 'desenvolvimento',
    createdAt: now,
    updatedAt: now,
  });

  for (const f of payload.sourceFiles ?? []) {
    try {
      store.upsertSourceFile(project.id, f.path, f.content);
    } catch {
      // Skip unsafe path
    }
  }
  for (const t of payload.tasks ?? []) {
    if (t && typeof t.title === 'string') {
      store.createTask({
        id: uid('tsk'),
        projectId: project.id,
        title: t.title,
        description: String(t.description ?? ''),
        acceptanceCriteria: String(t.acceptanceCriteria ?? 'Validar funcionamento.'),
        priority: t.priority === 'P0' || t.priority === 'P2' ? t.priority : 'P1',
        status: t.status === 'concluida' || t.status === 'em_progresso' || t.status === 'bloqueada' ? t.status : 'pendente',
        origin: t.origin === 'brain' ? 'brain' : 'manual',
        affectedFiles: Array.isArray(t.affectedFiles) ? t.affectedFiles.map(String) : [],
        createdAt: now,
        updatedAt: now,
      });
    }
  }
  store.createSnapshot(project.id, 'Restauro a partir de backup JSON', 'sistema');
  store.addAuditLog(req.userId!, 'project.import_backup', `Backup JSON importado para "${project.name}".`, project.id);
  res.status(201).json(project);
});

// Tasks
const CreateTaskSchema = z.object({
  title: z.string().trim().min(2, 'Título obrigatório.').max(180),
  description: z.string().trim().max(2000).default(''),
  acceptanceCriteria: z.string().trim().max(1000).default('Testes passam sem erros.'),
  priority: z.enum(['P0', 'P1', 'P2']).default('P1'),
  affectedFiles: z.array(z.string()).default([]),
});

const UpdateTaskSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(2000).optional(),
  acceptanceCriteria: z.string().trim().max(1000).optional(),
  priority: z.enum(['P0', 'P1', 'P2']).optional(),
  status: z.enum(['pendente', 'em_progresso', 'concluida', 'bloqueada']).optional(),
  affectedFiles: z.array(z.string()).optional(),
  resultNote: z.string().max(1000).optional(),
});

app.get('/api/projects/:id/tasks', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json(store.listTasks(project.id));
});

app.post('/api/projects/:id/tasks', requireAuth, validate(CreateTaskSchema), (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const body = req.body as z.infer<typeof CreateTaskSchema>;
  const now = new Date().toISOString();
  const task: TaskItem = {
    id: uid('tsk'),
    projectId: project.id,
    title: body.title,
    description: body.description,
    acceptanceCriteria: body.acceptanceCriteria,
    priority: body.priority,
    status: 'pendente',
    origin: 'manual',
    affectedFiles: body.affectedFiles,
    createdAt: now,
    updatedAt: now,
  };
  store.createTask(task);
  store.addAuditLog(req.userId!, 'task.create', `Tarefa criada: ${task.title}`, project.id);
  res.status(201).json(task);
});

app.patch('/api/projects/:id/tasks/:taskId', requireAuth, validate(UpdateTaskSchema), (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const task = store.getTask(String(req.params.taskId));
  if (!task || task.projectId !== project.id) {
    res.status(404).json({ error: 'Tarefa não encontrada.' });
    return;
  }
  const updated = store.updateTask(task.id, req.body);
  res.json(updated);
});

app.delete('/api/projects/:id/tasks/:taskId', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const task = store.getTask(String(req.params.taskId));
  if (!task || task.projectId !== project.id) {
    res.status(404).json({ error: 'Tarefa não encontrada.' });
    return;
  }
  store.deleteTask(task.id);
  res.json({ ok: true });
});

// Imported Files (RAVO IMPORT)
app.get('/api/projects/:id/files', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json(store.listImportedFiles(project.id));
});

app.post('/api/projects/:id/files/upload', requireAuth, upload.single('file'), async (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const quota = checkAndIncrementQuota(req.userId!, 'uploads');
  if (!quota.allowed) {
    res.status(429).json({ error: `Quota diária de uploads atingida (${quota.used}/${quota.limit}).` });
    return;
  }
  if (!req.file) {
    refundQuota(req.userId!, 'uploads');
    res.status(400).json({ error: 'Nenhum ficheiro foi enviado.' });
    return;
  }

  const importType = inferImportType(req.file.originalname, req.file.mimetype);
  const preCheck = validateImportFile(importType, req.file.size);
  if (!preCheck.allowed) {
    refundQuota(req.userId!, 'uploads');
    res.status(400).json({ error: preCheck.error ?? 'Ficheiro rejeitado pelos limites de importação.' });
    return;
  }

  try {
    const extracted = await extractUploadedFile({
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      buffer: req.file.buffer,
    });

    const record = store.addImportedFile({
      id: uid('imp'),
      projectId: project.id,
      name: req.file.originalname,
      kind: extracted.kind,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      extractedText: extracted.extractedText,
      summary: extracted.summary,
      entries: extracted.entries,
      createdAt: new Date().toISOString(),
    });

    let importedToWorkspaceCount = 0;
    const importToWorkspace = req.body?.importToWorkspace === 'true' || req.body?.importToWorkspace === true;
    if (importToWorkspace && extracted.codeFilesToImport?.length) {
      for (const cf of extracted.codeFilesToImport) {
        try {
          store.upsertSourceFile(project.id, cf.path, cf.content);
          importedToWorkspaceCount += 1;
        } catch {
          // Ignore unsafe path
        }
      }
      if (importedToWorkspaceCount > 0) {
        store.updateProject(project.id, { status: 'em_recuperacao' });
        store.createSnapshot(project.id, `Importação de projeto: ${req.file.originalname}`, 'sistema');
      }
    }

    store.addCostEvent({
      userId: req.userId!,
      projectId: project.id,
      category: 'storage',
      label: `Upload ${req.file.originalname} (${Math.max(1, Math.round(req.file.size / 1024))} KB)`,
      units: Math.max(1, Math.round(req.file.size / 1024)),
      estimatedUsd: 0.00005,
    });

    store.addAuditLog(req.userId!, 'file.upload', `Ficheiro importado: ${req.file.originalname}`, project.id);
    res.status(201).json({ file: record, importedToWorkspaceCount });
  } catch (err) {
    refundQuota(req.userId!, 'uploads');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao processar ficheiro.' });
  }
});

app.post(
  '/api/projects/:id/files/url',
  requireAuth,
  validate(z.object({ url: z.string().url('Indique um URL público válido (http/https).') })),
  async (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const quota = checkAndIncrementQuota(req.userId!, 'uploads');
    if (!quota.allowed) {
      res.status(429).json({ error: `Quota diária de uploads atingida (${quota.used}/${quota.limit}).` });
      return;
    }

    const { url } = req.body as { url: string };
    try {
      const extracted = await extractFromPublicUrl(url);
      const record = store.addImportedFile({
        id: uid('imp'),
        projectId: project.id,
        name: extracted.title.slice(0, 120),
        kind: 'url',
        mimeType: 'text/html',
        sizeBytes: extracted.extractedText.length,
        extractedText: extracted.extractedText,
        summary: extracted.summary,
        createdAt: new Date().toISOString(),
      });
      store.addAuditLog(req.userId!, 'file.url', `URL importado: ${url}`, project.id);
      res.status(201).json(record);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Falha ao importar URL.' });
    }
  },
);

app.delete('/api/projects/:id/files/:fileId', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const file = store.getImportedFile(String(req.params.fileId));
  if (!file || file.projectId !== project.id) {
    res.status(404).json({ error: 'Ficheiro importado não encontrado neste projeto.' });
    return;
  }
  store.deleteImportedFile(file.id);
  store.addAuditLog(req.userId!, 'file.delete', `Ficheiro importado removido: ${file.name}`, project.id);
  res.json({ ok: true });
});

// RAVO BRAIN & MEMORY
app.get('/api/projects/:id/brain', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json(store.listBrainAnalyses(project.id));
});

app.get('/api/projects/:id/memories', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json(store.listMemories(project.id));
});

const MemoryCategorySchema = z.enum(['decisao', 'arquitetura', 'risco', 'recuperacao']);

app.post(
  '/api/projects/:id/memories',
  requireAuth,
  validate(
    z.object({
      category: MemoryCategorySchema.default('decisao'),
      title: z.string().trim().min(2).max(160),
      content: z.string().trim().min(2).max(4000),
      clientTempId: z.string().trim().max(120).optional(),
      source: z.enum(['server', 'offline']).optional(),
    }),
  ),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const body = req.body as {
      category: 'decisao' | 'arquitetura' | 'risco' | 'recuperacao';
      title: string;
      content: string;
      clientTempId?: string;
      source?: 'server' | 'offline';
    };
    const created = store.addMemory({
      projectId: project.id,
      category: body.category,
      title: body.title,
      content: body.content,
      clientTempId: body.clientTempId,
      source: body.source ?? 'server',
    });
    store.addAuditLog(req.userId!, 'memory.create', `Memória registada: ${created.title}`, project.id);
    res.status(201).json(created);
  },
);

app.post(
  '/api/projects/:id/memories/sync',
  requireAuth,
  validate(
    z.object({
      entries: z
        .array(
          z.object({
            category: MemoryCategorySchema.default('decisao'),
            title: z.string().trim().min(1).max(160),
            content: z.string().trim().min(1).max(4000),
            clientTempId: z.string().trim().min(1).max(120),
            createdAt: z.string().optional(),
            source: z.enum(['server', 'offline']).optional(),
          }),
        )
        .max(100),
    }),
  ),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { entries } = req.body as {
      entries: Array<{
        category: 'decisao' | 'arquitetura' | 'risco' | 'recuperacao';
        title: string;
        content: string;
        clientTempId: string;
        createdAt?: string;
        source?: 'server' | 'offline';
      }>;
    };
    const result = store.syncOfflineMemories(project.id, entries);
    store.addAuditLog(
      req.userId!,
      'memory.sync',
      `Sincronização offline: ${result.syncedCount} novos registos sincronizados.`,
      project.id,
    );
    res.json({
      syncedCount: result.syncedCount,
      memories: result.memories,
    });
  },
);

app.patch(
  '/api/projects/:id/memories/:memoryId',
  requireAuth,
  validate(
    z.object({
      category: MemoryCategorySchema.optional(),
      title: z.string().trim().min(2).max(160).optional(),
      content: z.string().trim().min(2).max(4000).optional(),
    }),
  ),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const memory = store.getMemory(String(req.params.memoryId));
    if (!memory || memory.projectId !== project.id) {
      res.status(404).json({ error: 'Registo de memória não encontrado.' });
      return;
    }
    const updated = store.updateMemory(memory.id, req.body);
    store.addAuditLog(req.userId!, 'memory.update', `Memória atualizada: ${updated?.title ?? memory.title}`, project.id);
    res.json(updated);
  },
);

app.delete('/api/projects/:id/memories/:memoryId', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const memory = store.getMemory(String(req.params.memoryId));
  if (!memory || memory.projectId !== project.id) {
    res.status(404).json({ error: 'Registo de memória não encontrado.' });
    return;
  }
  store.deleteMemory(memory.id);
  store.addAuditLog(req.userId!, 'memory.delete', `Memória removida: ${memory.title}`, project.id);
  res.json({ ok: true });
});

app.get('/api/projects/:id/memory/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  try {
    const buffer = await generateProjectMemoryPdf({
      project,
      tasks: store.listTasks(project.id),
      memories: store.listMemories(project.id),
      sourceFiles: store.listSourceFiles(project.id),
    });
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto-ravo';
    store.addAuditLog(req.userId!, 'memory.pdf', `Memória PDF exportada: ${project.name}`, project.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${slug}-memoria.pdf"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Falha ao gerar PDF da memória.' });
  }
});

app.get('/api/dossier/pdf', requireAuth, async (req: AuthedRequest, res) => {
  const user = store.findUserById(req.userId!);
  try {
    const projects = store.listProjects(req.userId!).map((project) => ({
      project,
      tasks: store.listTasks(project.id),
      memories: store.listMemories(project.id),
      fileCount: store.listSourceFiles(project.id).length,
    }));
    const buffer = await generateStudioDossierPdf({
      userName: user?.name ?? 'Engenheiro RAVO',
      projects,
    });
    store.addAuditLog(req.userId!, 'dossier.pdf', `Dossiê PDF consolidado exportado (${projects.length} projetos).`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="ravo-studio-dossie.pdf"');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Falha ao gerar Dossiê PDF.' });
  }
});

app.post(
  '/api/projects/:id/brain/analyze',
  requireAuth,
  validate(
    z.object({
      prompt: z.string().trim().min(3, 'Descreva o pedido ou diagnóstico pretendido.').max(4000),
      useOfflineFallback: z.boolean().optional(),
      autoCreateTasks: z.boolean().optional(),
    }),
  ),
  async (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;

    const quota = checkAndIncrementQuota(req.userId!, 'ai_calls');
    if (!quota.allowed) {
      res.status(429).json({ error: `Quota diária de chamadas IA atingida (${quota.used}/${quota.limit}).` });
      return;
    }

    const { prompt, useOfflineFallback, autoCreateTasks } = req.body as {
      prompt: string;
      useOfflineFallback?: boolean;
      autoCreateTasks?: boolean;
    };

    try {
      const existingFiles = store
        .listSourceFiles(project.id)
        .map((f) => ({ path: f.path, content: f.content }));
      const importedSummary = store
        .listImportedFiles(project.id)
        .slice(0, 6)
        .map((f) => `[${f.name} (${f.kind})]: ${f.extractedText.slice(0, 1500)}`)
        .join('\n\n');

      const result = await analyzeWithBrain({
        projectName: project.name,
        projectDescription: project.description,
        prompt,
        importedSummary,
        existingFiles,
        useOfflineFallback: Boolean(useOfflineFallback),
      });

      const analysis = store.addBrainAnalysis({
        id: uid('brn'),
        projectId: project.id,
        prompt,
        diagnosis: result.data.diagnosis,
        detectedTarget: result.data.detectedTarget,
        providerUsed: result.providerUsed,
        risks: result.data.risks,
        alternatives: result.data.alternatives,
        suggestedTasks: result.data.suggestedTasks,
        memoryNote: result.data.memoryNote,
        createdAt: new Date().toISOString(),
      });

      store.addMemory({
        projectId: project.id,
        category: project.status === 'em_recuperacao' ? 'recuperacao' : 'arquitetura',
        title: `RAVO BRAIN (${result.providerUsed})`,
        content: result.data.memoryNote || result.data.diagnosis,
      });

      store.addCostEvent({
        userId: req.userId!,
        projectId: project.id,
        category: 'ai_call',
        label: `RAVO BRAIN análise (${result.providerUsed})`,
        units: 1,
        estimatedUsd: result.providerUsed === 'gemini' ? 0.0008 : 0,
      });

      let createdTasks: TaskItem[] = [];
      const shouldApplyNow = autoCreateTasks ?? project.mode === 'automatico';
      if (shouldApplyNow) {
        const now = new Date().toISOString();
        createdTasks = result.data.suggestedTasks.map((st) =>
          store.createTask({
            id: uid('tsk'),
            projectId: project.id,
            title: st.title,
            description: st.description,
            acceptanceCriteria: st.acceptanceCriteria,
            priority: st.priority,
            status: 'pendente',
            origin: 'brain',
            affectedFiles: st.affectedFiles,
            createdAt: now,
            updatedAt: now,
          }),
        );
      }

      store.addAuditLog(
        req.userId!,
        'brain.analyze',
        `Análise Brain (${result.providerUsed}): ${result.data.suggestedTasks.length} tarefas sugeridas.`,
        project.id,
      );

      res.json({ analysis, createdTasks, appliedAutomatically: shouldApplyNow });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Erro ao executar análise RAVO BRAIN.',
      });
    }
  },
);

app.post('/api/projects/:id/brain/apply/:analysisId', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const analysis = store
    .listBrainAnalyses(project.id)
    .find((a) => a.id === String(req.params.analysisId));
  if (!analysis) {
    res.status(404).json({ error: 'Análise não encontrada.' });
    return;
  }
  const now = new Date().toISOString();
  const created = analysis.suggestedTasks.map((st) =>
    store.createTask({
      id: uid('tsk'),
      projectId: project.id,
      title: st.title,
      description: st.description,
      acceptanceCriteria: st.acceptanceCriteria,
      priority: st.priority,
      status: 'pendente',
      origin: 'brain',
      affectedFiles: st.affectedFiles,
      createdAt: now,
      updatedAt: now,
    }),
  );
  store.addAuditLog(req.userId!, 'brain.apply', `${created.length} tarefas aprovadas e criadas.`, project.id);
  res.json({ createdTasks: created });
});

// RAVO CODE, VERSION CONTROL & ISOLATED RUNNER
app.get('/api/projects/:id/code', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json({
    files: store.listSourceFiles(project.id),
    snapshots: store.listSnapshots(project.id),
    runs: store.listRuns(project.id),
  });
});

app.put(
  '/api/projects/:id/code/file',
  requireAuth,
  validate(z.object({ path: z.string().trim().min(1).max(200), content: z.string() })),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { path: filePath, content } = req.body as { path: string; content: string };
    try {
      const saved = store.upsertSourceFile(project.id, filePath, content);
      store.addAuditLog(req.userId!, 'code.save', `Ficheiro guardado: ${saved.path}`, project.id);
      res.json(saved);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Caminho inválido.' });
    }
  },
);

app.delete(
  '/api/projects/:id/code/file',
  requireAuth,
  validate(z.object({ path: z.string().trim().min(1) })),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { path: filePath } = req.body as { path: string };
    store.deleteSourceFile(project.id, filePath);
    store.addAuditLog(req.userId!, 'code.delete', `Ficheiro removido: ${filePath}`, project.id);
    res.json({ ok: true });
  },
);

app.post(
  '/api/projects/:id/code/run',
  requireAuth,
  validate(z.object({ command: z.string().trim().min(1).max(300) })),
  async (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { command } = req.body as { command: string };
    try {
      const run = await runInIsolatedWorkspace(project.id, command);
      store.addCostEvent({
        userId: req.userId!,
        projectId: project.id,
        category: 'exec_time',
        label: `Execução: ${command}`,
        units: Math.max(1, Math.round(run.durationMs / 1000)),
        estimatedUsd: 0.0001,
      });
      store.addAuditLog(req.userId!, 'code.run', `${command} -> exitCode ${run.exitCode}`, project.id);
      res.json(run);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro de execução.' });
    }
  },
);

app.get('/api/projects/:id/snapshots', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json(store.listSnapshots(project.id));
});

app.post(
  '/api/projects/:id/snapshots',
  requireAuth,
  validate(z.object({ message: z.string().trim().min(2).max(200) })),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { message } = req.body as { message: string };
    const snap = store.createSnapshot(project.id, message, 'utilizador');
    store.addAuditLog(req.userId!, 'version.snapshot', `Snapshot criado: ${message}`, project.id);
    res.status(201).json(snap);
  },
);

app.post('/api/projects/:id/snapshots/:snapshotId/revert', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const reverted = store.revertToSnapshot(project.id, String(req.params.snapshotId));
  if (!reverted) {
    res.status(404).json({ error: 'Snapshot não encontrado.' });
    return;
  }
  store.addAuditLog(req.userId!, 'version.revert', `Revertido para snapshot: ${reverted.message}`, project.id);
  res.json({ ok: true, snapshot: reverted, files: store.listSourceFiles(project.id) });
});

// RAVO AUTOPILOT
app.get('/api/projects/:id/autopilot', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json(store.listAutopilotRuns(project.id));
});

app.post(
  '/api/projects/:id/autopilot/start',
  requireAuth,
  validate(
    z.object({
      goal: z.string().trim().min(3, 'Descreva o objetivo para o Autopilot.').max(2000),
      useOfflineFallback: z.boolean().optional(),
      maxIterations: z.number().int().min(1).max(6).optional(),
    }),
  ),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;

    const quota = checkAndIncrementQuota(req.userId!, 'autopilot_runs');
    if (!quota.allowed) {
      res.status(429).json({ error: `Quota diária de Autopilot atingida (${quota.used}/${quota.limit}).` });
      return;
    }

    const body = req.body as { goal: string; useOfflineFallback?: boolean; maxIterations?: number };
    const run = startAutopilotRun({
      projectId: project.id,
      userId: req.userId!,
      goal: body.goal,
      mode: project.mode,
      useOfflineFallback: body.useOfflineFallback,
      maxIterations: body.maxIterations,
    });
    store.addAuditLog(req.userId!, 'autopilot.start', `Autopilot iniciado: ${body.goal}`, project.id);
    res.status(202).json(run);
  },
);

app.post('/api/projects/:id/autopilot/:runId/approve', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const existing = store.getAutopilotRun(String(req.params.runId));
  if (!existing || existing.projectId !== project.id) {
    res.status(404).json({ error: 'Execução Autopilot não encontrada.' });
    return;
  }
  const resumed = approveSupervisionAndResume(existing.id, req.userId!);
  if (!resumed) {
    res.status(400).json({ error: 'Esta execução não está a aguardar aprovação.' });
    return;
  }
  store.addAuditLog(req.userId!, 'autopilot.approve', `Aprovação supervisionada concedida.`, project.id);
  res.json(resumed);
});

app.post('/api/projects/:id/autopilot/:runId/stop', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const existing = store.getAutopilotRun(String(req.params.runId));
  if (!existing || existing.projectId !== project.id) {
    res.status(404).json({ error: 'Execução Autopilot não encontrada.' });
    return;
  }
  const updated = store.updateAutopilotRun(existing.id, { stopRequested: true });
  store.addAuditLog(req.userId!, 'autopilot.stop', `Stop cooperativo solicitado.`, project.id);
  res.json(updated);
});

// RAVO EXPLAIN, RAVO TEAM, RAVO COMPATIBILITY & RAVO VOICE
app.post(
  '/api/projects/:id/explain',
  requireAuth,
  validate(
    z.object({
      kind: z.enum(['code', 'error', 'build', 'architecture']).default('code'),
      subject: z.string().trim().min(1).max(200),
      content: z.string().trim().min(1).max(20000),
    }),
  ),
  async (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const quota = checkAndIncrementQuota(req.userId!, 'ai_calls');
    if (!quota.allowed) {
      res.status(429).json({ error: `Quota diária de chamadas IA atingida (${quota.used}/${quota.limit}).` });
      return;
    }

    const body = req.body as { kind: 'code' | 'error' | 'build' | 'architecture'; subject: string; content: string };
    try {
      const explanation = await explainInPortuguese(body);
      store.addCostEvent({
        userId: req.userId!,
        projectId: project.id,
        category: 'ai_call',
        label: `RAVO EXPLAIN (${body.kind})`,
        units: 1,
        estimatedUsd: 0.0004,
      });
      res.json({ explanation });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Erro no RAVO EXPLAIN.' });
    }
  },
);

app.post(
  '/api/projects/:id/team',
  requireAuth,
  validate(
    z.object({
      role: z.enum(['arquiteto', 'programador', 'design', 'qa', 'seguranca', 'documentacao']),
      question: z.string().trim().min(3).max(2000),
    }),
  ),
  async (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const quota = checkAndIncrementQuota(req.userId!, 'ai_calls');
    if (!quota.allowed) {
      res.status(429).json({ error: `Quota diária de chamadas IA atingida (${quota.used}/${quota.limit}).` });
      return;
    }

    const body = req.body as {
      role: 'arquiteto' | 'programador' | 'design' | 'qa' | 'seguranca' | 'documentacao';
      question: string;
    };
    try {
      const files = store.listSourceFiles(project.id).map((f) => ({ path: f.path, content: f.content }));
      const reply = await runTeamAgent({
        role: body.role,
        projectName: project.name,
        question: body.question,
        files,
      });
      store.addCostEvent({
        userId: req.userId!,
        projectId: project.id,
        category: 'ai_call',
        label: `RAVO TEAM (${body.role})`,
        units: 1,
        estimatedUsd: 0.0006,
      });
      store.addAuditLog(req.userId!, 'team.consult', `Agente ${body.role} consultado.`, project.id);
      res.json({ role: body.role, reply });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Erro ao consultar agente.' });
    }
  },
);

app.post(
  '/api/projects/:id/compatibility',
  requireAuth,
  validate(z.object({ deepAi: z.boolean().optional() }).optional().default({})),
  async (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const files = store.listSourceFiles(project.id).map((f) => ({ path: f.path, content: f.content }));
    const body = (req.body ?? {}) as { deepAi?: boolean };

    if (body.deepAi && hasGeminiKey()) {
      const quota = checkAndIncrementQuota(req.userId!, 'ai_calls');
      if (!quota.allowed) {
        res.status(429).json({ error: `Quota diária de IA atingida (${quota.used}/${quota.limit}).` });
        return;
      }
      try {
        const aiAudit = await analyzeCompatibilityWithAi({
          projectName: project.name,
          target: project.target,
          files,
        });
        store.addCostEvent({
          userId: req.userId!,
          projectId: project.id,
          category: 'ai_call',
          label: 'RAVO COMPATIBILITY (Gemini)',
          units: 1,
          estimatedUsd: 0.0005,
        });
        res.json({ ...aiAudit, mode: 'gemini' });
        return;
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : 'Falha na auditoria Gemini.' });
        return;
      }
    }

    // Deterministic static compatibility audit
    const htmlFile = files.find((f) => f.path.endsWith('.html'));
    const hasViewport = htmlFile ? /name=["']viewport["']/i.test(htmlFile.content) : false;
    const hasLangPt = htmlFile ? /lang=["']pt/i.test(htmlFile.content) : false;
    const hasTests = files.some((f) => f.path.endsWith('test.js'));
    const hasPackageJson = files.some((f) => f.path === 'package.json');
    const potentialSecrets = files.some((f) =>
      /(sk-[a-zA-Z0-9]{16,}|AIza[0-9A-Za-z-_]{20,}|password\s*=\s*["'][^"']{6,})/i.test(f.content),
    );

    const checks = [
      {
        area: 'Android & Ecrãs Pequenos',
        status: !htmlFile ? 'aviso' : hasViewport ? 'aprovado' : 'falha',
        detail: !htmlFile
          ? 'Sem ficheiro HTML de interface para validar viewport.'
          : hasViewport
            ? 'Meta tag viewport presente para adaptação móvel.'
            : 'Falta <meta name="viewport"> para ecrãs Android.',
        recommendation: hasViewport
          ? 'Testar na pré-visualização móvel (375px).'
          : 'Adicionar meta viewport ao <head> do index.html.',
      },
      {
        area: 'Idioma Português',
        status: !htmlFile || hasLangPt ? 'aprovado' : 'aviso',
        detail: hasLangPt
          ? 'Atributo lang="pt" detetado no documento principal.'
          : 'Documento HTML sem lang="pt" explícito.',
        recommendation: 'Manter textos, erros e etiquetas principais em português.',
      },
      {
        area: 'Testes & Node.js',
        status: hasTests ? 'aprovado' : 'aviso',
        detail: hasTests
          ? 'Suite de testes executáveis presente no workspace.'
          : 'Nenhum ficheiro *.test.js ou test.js detetado.',
        recommendation: hasTests
          ? 'Executar regularmente no runner isolado.'
          : 'Usar Autopilot ou criar test.js para garantir verificabilidade.',
      },
      {
        area: 'Portabilidade & Manifest',
        status: hasPackageJson || Boolean(htmlFile) ? 'aprovado' : 'falha',
        detail: 'Estrutura verificada para exportação independente sem lock-in.',
        recommendation: 'Gerar pacote ZIP em Entrega para validar MANIFEST.json.',
      },
      {
        area: 'Segurança RAVO SHIELD',
        status: potentialSecrets ? 'falha' : 'aprovado',
        detail: potentialSecrets
          ? 'Possível segredo/chave em texto simples detetado no código!'
          : 'Nenhuma chave ou token exposto detetado nos ficheiros fonte.',
        recommendation: potentialSecrets
          ? 'Mover credenciais para o cofre AES-256-GCM em Segurança.'
          : 'Continuar a usar variáveis de ambiente ou cofre cifrado.',
      },
    ];

    const overallReady = checks.every((c) => c.status !== 'falha');
    res.json({
      mode: 'estatico',
      overallReady,
      summary: overallReady
        ? 'Projeto compatível com execução Android + Desktop e pronto para verificação de build.'
        : 'Foram encontrados pontos críticos que requerem correção antes da entrega.',
      checks,
    });
  },
);

app.post(
  '/api/voice/interpret',
  requireAuth,
  validate(z.object({ transcript: z.string().trim().min(1).max(1000) })),
  async (req: AuthedRequest, res) => {
    const { transcript } = req.body as { transcript: string };
    try {
      const intent = await interpretVoiceCommand(transcript);
      store.addAuditLog(req.userId!, 'voice.command', `Comando de voz: "${transcript}" -> ${intent.intent}`);
      res.json(intent);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Erro ao interpretar voz.' });
    }
  },
);

// RAVO GAME LAB
app.get('/api/projects/:id/gamelab/session', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const sessions = store.listGameLabSessions(project.id);
  res.json(sessions);
});

app.post(
  '/api/projects/:id/gamelab/session',
  requireAuth,
  validate(
    z.object({
      engine: z.enum(['unity', 'unreal', 'godot']).default('unity'),
      provider: z.enum(['mock-local', 'cloud-gpu']).default('mock-local'),
      confirmPaid: z.boolean().default(false),
    }),
  ),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { engine, provider, confirmPaid } = req.body as {
      engine: 'unity' | 'unreal' | 'godot';
      provider: 'mock-local' | 'cloud-gpu';
      confirmPaid: boolean;
    };

    const estimatedHourlyUsd = provider === 'cloud-gpu' ? 0.68 : 0;
    if (estimatedHourlyUsd > 0 && !confirmPaid) {
      res.status(402).json({
        requiresConfirmation: true,
        estimatedHourlyUsd,
        error: 'Sessão Cloud GPU tem custo estimado de $0.68/h. Confirme explicitamente antes de iniciar.',
      });
      return;
    }

    const now = new Date().toISOString();
    const session: GameLabSession = {
      id: uid('glb'),
      projectId: project.id,
      engine,
      provider,
      estimatedHourlyUsd,
      status: 'running',
      resolution: '1280x720',
      fps: 60,
      sceneName: 'CenaPrincipal',
      commands: [
        {
          id: uid('cmd'),
          commandPt: 'iniciar sessão remota',
          translatedAction: `${engine.toUpperCase()} Editor Bridge (${provider})`,
          output: `Estação ${engine.toUpperCase()} iniciada em modo ${provider === 'mock-local' ? 'simulação local ($0)' : 'Cloud GPU confirmada'}.`,
          status: 'ok',
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    store.upsertGameLabSession(session);
    store.addAuditLog(req.userId!, 'gamelab.start', `Game Lab ${engine} (${provider}) iniciado.`, project.id);
    res.status(201).json(session);
  },
);

function parsePortugueseGameCommand(commandPt: string, session: GameLabSession): GameLabCommandEntry {
  const lower = commandPt.toLowerCase();
  const timestamp = new Date().toISOString();
  let translatedAction = 'scene.inspect()';
  let output = `Comando interpretado no motor ${session.engine.toUpperCase()}.`;
  let status: 'ok' | 'warn' = 'ok';

  if (lower.includes('compilar android') || lower.includes('apk')) {
    translatedAction = `BuildPipeline.BuildPlayer(BuildTarget.Android)`;
    session.lastBuildTarget = 'Android APK (ARM64)';
    output =
      'Pipeline Android verificado em modo simulação. Nota honesta: geração binária real de APK requer estação com Android SDK + NDK configurados.';
  } else if (lower.includes('iniciar cena') || lower.includes('play') || lower.includes('testar')) {
    translatedAction = `EditorApplication.EnterPlaymode("${session.sceneName}")`;
    session.fps = 60;
    output = `Cena "${session.sceneName}" em execução a 60 FPS no viewport remoto.`;
  } else if (lower.includes('parar') || lower.includes('stop')) {
    translatedAction = `EditorApplication.ExitPlaymode()`;
    output = `Execução da cena "${session.sceneName}" pausada no editor.`;
  } else if (lower.includes('luz') || lower.includes('iluminação')) {
    translatedAction = `Lightmapping.BakeAsync()`;
    output = 'Iluminação global recalculada para pré-visualização móvel.';
  } else if (lower.includes('qualidade') || lower.includes('baixo consumo')) {
    translatedAction = `QualitySettings.SetQualityLevel(MobileLowPower)`;
    session.resolution = '960x540';
    output = 'Perfil de baixo consumo ativado para streaming estável em rede móvel.';
  } else if (lower.includes('exportar pc') || lower.includes('local')) {
    translatedAction = `ProjectExporter.CreatePortableArchive()`;
    output = 'Projeto preparado para abertura direta no Unity/Unreal/Godot num PC local sem lock-in.';
  } else {
    status = 'warn';
    translatedAction = `AssistantCommand("${commandPt}")`;
    output = `Comando recebido em português ("${commandPt}"). Experimente: "iniciar cena", "compilar android", "baixo consumo" ou "exportar pc".`;
  }

  return {
    id: uid('cmd'),
    commandPt,
    translatedAction,
    output,
    status,
    timestamp,
  };
}

app.post(
  '/api/projects/:id/gamelab/:sessionId/command',
  requireAuth,
  validate(z.object({ commandPt: z.string().trim().min(1).max(300) })),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const session = store.getGameLabSession(String(req.params.sessionId));
    if (!session || session.projectId !== project.id) {
      res.status(404).json({ error: 'Sessão Game Lab não encontrada.' });
      return;
    }

    const { commandPt } = req.body as { commandPt: string };
    const entry = parsePortugueseGameCommand(commandPt, session);
    session.commands.unshift(entry);
    session.commands = session.commands.slice(0, 40);
    session.updatedAt = new Date().toISOString();
    store.upsertGameLabSession(session);

    eventBus.emitLive('gamelab', session.id, 'command', { session, entry });
    res.json({ session, entry });
  },
);

app.post('/api/projects/:id/gamelab/:sessionId/stop', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const session = store.getGameLabSession(String(req.params.sessionId));
  if (!session || session.projectId !== project.id) {
    res.status(404).json({ error: 'Sessão Game Lab não encontrada.' });
    return;
  }
  session.status = 'stopped';
  session.updatedAt = new Date().toISOString();
  store.upsertGameLabSession(session);
  eventBus.emitLive('gamelab', session.id, 'stopped', { session });
  res.json(session);
});

// BUILDS & DELIVERY (RAVO DEPLOY + AUTO DOC)
app.get('/api/projects/:id/builds', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json({
    detectedTarget: detectProjectTarget(project.id, project.target),
    builds: store.listBuilds(project.id),
  });
});

app.post('/api/projects/:id/builds', requireAuth, async (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const quota = checkAndIncrementQuota(req.userId!, 'builds');
  if (!quota.allowed) {
    res.status(429).json({ error: `Quota diária de builds atingida (${quota.used}/${quota.limit}).` });
    return;
  }

  try {
    const build = await runProjectBuild(project.id, req.userId!);
    let quotaRefunded = false;
    if (build.status === 'failed') {
      // Transparent quota rule: failed builds do not consume user quota
      refundQuota(req.userId!, 'builds');
      quotaRefunded = true;
    }
    store.addAuditLog(
      req.userId!,
      'build.run',
      `Build ${build.version} (${build.status})${quotaRefunded ? ' — quota devolvida' : ''}`,
      project.id,
    );
    res.status(201).json({ ...build, quotaRefunded });
  } catch (err) {
    refundQuota(req.userId!, 'builds');
    res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao executar build.' });
  }
});

// Store submission readiness validation (Android .aab / iOS .ipa) & EAS template
app.post(
  '/api/builds/validate-store',
  requireAuth,
  validate(
    z.object({
      platform: z.enum(['android', 'ios']),
      artifactFormat: z.enum(['aab', 'apk', 'ipa']),
      version: z.string().trim().min(1).max(40),
      status: z.enum([
        'queued',
        'building',
        'built',
        'submitted',
        'in_review',
        'approved',
        'rejected',
        'failed',
      ]),
    }),
  ),
  (req: AuthedRequest, res) => {
    const payload = req.body as {
      platform: 'android' | 'ios';
      artifactFormat: 'aab' | 'apk' | 'ipa';
      version: string;
      status: 'queued' | 'building' | 'built' | 'submitted' | 'in_review' | 'approved' | 'rejected' | 'failed';
    };
    const check = canSubmitToStore({ id: 'check', ...payload });
    res.json(check);
  },
);

app.get('/api/builds/eas-config', requireAuth, (_req: AuthedRequest, res) => {
  res.json(EAS_JSON_TEMPLATE);
});

app.get('/api/projects/:id/deliveries', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  res.json(store.listDeliveries(project.id));
});

app.post('/api/projects/:id/deliveries', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const quota = checkAndIncrementQuota(req.userId!, 'deliveries');
  if (!quota.allowed) {
    res.status(429).json({ error: `Quota diária de entregas atingida (${quota.used}/${quota.limit}).` });
    return;
  }

  const pkg = createDeliveryPackage(project.id, req.userId!);
  store.updateProject(project.id, { status: 'entregue' });
  store.addAuditLog(req.userId!, 'delivery.create', `Pacote de entrega ${pkg.version} criado.`, project.id);
  res.status(201).json(pkg);
});

app.get('/api/projects/:id/deliveries/:deliveryId/zip', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const delivery = store.getDelivery(String(req.params.deliveryId));
  if (!delivery || delivery.projectId !== project.id) {
    res.status(404).json({ error: 'Pacote de entrega não encontrado.' });
    return;
  }
  const zipBuffer = buildDeliveryZipBuffer(project.id, delivery);
  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto-ravo';
  store.addAuditLog(req.userId!, 'delivery.download', `ZIP portátil descarregado (${delivery.version}).`, project.id);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${slug}-v${delivery.version}.zip"`);
  res.send(zipBuffer);
});

// PRE-DELIVERY AUDIT & ANDROID PACKAGE (CAPACITOR + GITHUB ACTIONS)
app.post('/api/projects/:id/audit', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const report = runPreDeliveryAudit(store.listSourceFiles(project.id));
  store.addAuditLog(
    req.userId!,
    'project.audit',
    `Auditoria pré-entrega: ${report.overallStatus.toUpperCase()} (${report.score.passed}/${report.score.total} aprovados).`,
    project.id,
  );
  res.json(report);
});

app.post(
  '/api/projects/:id/android-package',
  requireAuth,
  validate(z.object({ saveToWorkspace: z.boolean().optional() }).optional().default({})),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { saveToWorkspace } = (req.body ?? {}) as { saveToWorkspace?: boolean };
    const files = buildAndroidPackageFiles(project);
    let savedCount = 0;
    if (saveToWorkspace) {
      for (const f of files) {
        try {
          store.upsertSourceFile(project.id, f.path, f.content);
          savedCount += 1;
        } catch {
          // ignore unsafe path
        }
      }
      store.createSnapshot(project.id, 'Adicionado pacote Android (Capacitor + GitHub Actions)', 'sistema');
      store.addAuditLog(
        req.userId!,
        'android.package_save',
        `${savedCount} ficheiros Android gravados no workspace.`,
        project.id,
      );
    }
    res.json({
      files: files.map((f) => ({ path: f.path, size: f.content.length })),
      savedCount,
      note: 'Configuração Capacitor + workflow GitHub Actions gerados. A compilação binária real de APK ocorre no runner GitHub Actions ou no PC local com Android SDK.',
    });
  },
);

app.get('/api/projects/:id/android-package/zip', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const zipBuffer = buildAndroidZipBuffer(project, store.listSourceFiles(project.id));
  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto-ravo';
  store.addAuditLog(req.userId!, 'android.package_zip', `Pacote Android ZIP descarregado: ${project.name}`, project.id);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${slug}-android-kit.zip"`);
  res.send(zipBuffer);
});

// ASSISTANT HUB (PERSISTED CHAT, REASONING & ZERO-ADS TRANSLATOR)
app.get('/api/assistant/messages', requireAuth, (req: AuthedRequest, res) => {
  const projectId =
    typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : undefined;
  if (projectId && !store.getProject(projectId, req.userId!)) {
    res.status(404).json({ error: 'Projeto não encontrado.' });
    return;
  }
  const records = store.listAssistantMessages(req.userId!, projectId).map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    mode: m.mode,
    thinkingSummary: m.thinkingSummary,
    nextAction: m.nextAction,
    model: m.model,
    latencyMs: m.latencyMs,
    timestamp: m.createdAt,
  }));
  res.json(records);
});

app.delete('/api/assistant/messages', requireAuth, (req: AuthedRequest, res) => {
  const projectId =
    typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : undefined;
  const removed = store.clearAssistantMessages(req.userId!, projectId);
  res.json({ ok: true, removed });
});

app.post(
  '/api/assistant/chat',
  requireAuth,
  validate(
    z.object({
      mode: z.enum(['chat', 'reasoning']).default('chat'),
      message: z.string().trim().min(1).max(6000),
      projectId: z.string().optional(),
      history: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            content: z.string().max(4000),
          }),
        )
        .max(12)
        .optional(),
    }),
  ),
  async (req: AuthedRequest, res) => {
    const quota = checkAndIncrementQuota(req.userId!, 'ai_calls');
    if (!quota.allowed) {
      res.status(429).json({ error: `Quota diária de IA atingida (${quota.used}/${quota.limit}).` });
      return;
    }
    const body = req.body as {
      mode: 'chat' | 'reasoning';
      message: string;
      projectId?: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    };
    let projectContext: string | undefined;
    let validProjectId: string | undefined;
    if (body.projectId) {
      const owned = store.getProject(body.projectId, req.userId!);
      if (owned) {
        validProjectId = owned.id;
        const files = store
          .listSourceFiles(owned.id)
          .slice(0, 12)
          .map((f) => f.path)
          .join(', ');
        const tasks = store
          .listTasks(owned.id)
          .slice(0, 8)
          .map((t) => `[${t.status}] ${t.title}`)
          .join('; ');
        projectContext = `Nome: ${owned.name} | Ambiente: ${owned.environment ?? 'desenvolvimento'} | Target: ${owned.target} | Modo: ${owned.mode}\nFicheiros: ${files || '(nenhum)'}\nTarefas: ${tasks || '(nenhuma)'}`;
      }
    }
    const nowUser = new Date().toISOString();
    store.addAssistantMessage({
      id: uid('msg'),
      userId: req.userId!,
      projectId: validProjectId,
      role: 'user',
      mode: body.mode,
      content: body.message,
      createdAt: nowUser,
    });
    try {
      const result = await runAssistantChat({
        mode: body.mode,
        message: body.message,
        history: body.history,
        projectContext,
      });
      const savedReply = store.addAssistantMessage({
        id: uid('msg'),
        userId: req.userId!,
        projectId: validProjectId,
        role: 'assistant',
        mode: body.mode,
        content: result.reply,
        thinkingSummary: result.thinkingSummary,
        nextAction: result.nextAction,
        model: result.model,
        latencyMs: result.latencyMs,
        createdAt: new Date().toISOString(),
      });
      store.addCostEvent({
        userId: req.userId!,
        projectId: validProjectId || 'global-assistant',
        category: 'ai_call',
        label: `Assistente RAVO (${body.mode})`,
        units: 1,
        estimatedUsd: body.mode === 'reasoning' ? 0.0012 : 0.0003,
      });
      res.json({ ...result, messageId: savedReply.id });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Erro no Assistente RAVO.' });
    }
  },
);

app.post(
  '/api/assistant/translate',
  requireAuth,
  validate(
    z.object({
      text: z.string().trim().min(1).max(15000),
      direction: z.enum(['en-to-pt', 'pt-to-en']).default('en-to-pt'),
    }),
  ),
  async (req: AuthedRequest, res) => {
    const quota = checkAndIncrementQuota(req.userId!, 'ai_calls');
    if (!quota.allowed) {
      res.status(429).json({ error: `Quota diária de IA atingida (${quota.used}/${quota.limit}).` });
      return;
    }
    const { text, direction } = req.body as { text: string; direction: 'en-to-pt' | 'pt-to-en' };
    try {
      const result = await translateTechnicalText({ text, direction });
      store.addCostEvent({
        userId: req.userId!,
        projectId: 'global-translator',
        category: 'ai_call',
        label: `Tradutor Técnico (${direction})`,
        units: 1,
        estimatedUsd: 0.0003,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Erro no Tradutor Técnico.' });
    }
  },
);

// GAME ECOSYSTEM, MATURITY, REVERSE AUDIT, LIFE+QUEST, STRATEGY 6x6 & TEST LAB
app.get('/api/gamelab/ecosystem', requireAuth, (_req: AuthedRequest, res) => {
  res.json(getGameEcosystemOverview());
});

app.post('/api/projects/:id/gamelab/test-suite', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const files = store.listSourceFiles(project.id);
  const report = runGameTestSuite(files);
  store.addAuditLog(
    req.userId!,
    'gamelab.test_suite',
    `RAVO TEST LAB: ${report.passed}/${report.total} testes aprovados (${report.durationMs}ms).`,
    project.id,
  );
  res.json(report);
});

app.post(
  '/api/gamelab/maturity',
  requireAuth,
  validate(
    z.object({
      engine: z.enum(['html5', 'godot4', 'unity', 'unreal']),
      hasDesignDoc: z.boolean(),
      hasRunnableCode: z.boolean(),
      hasPassingTests: z.boolean(),
      testedOnRealAndroid: z.boolean(),
      hasZeroAdsAudit: z.boolean(),
      hasExternalBuildVerified: z.boolean(),
    }),
  ),
  (req: AuthedRequest, res) => {
    res.json(evaluateGameMaturity(req.body));
  },
);

app.post(
  '/api/gamelab/recommend-engine',
  requireAuth,
  validate(
    z.object({
      dimension: z.enum(['2d', '3d']),
      priority: z.enum(['rapidez', 'qualidade', 'open_source']),
      mobileFirst: z.boolean(),
    }),
  ),
  (req: AuthedRequest, res) => {
    res.json(recommendEngine(req.body));
  },
);

app.post(
  '/api/gamelab/decompose',
  requireAuth,
  validate(
    z.object({
      idea: z.string().trim().min(5).max(2000),
      platforms: z.string().trim().max(200).default('Android + Web'),
      scope: z.enum(['prototipo', 'indie', 'ambicioso']).default('prototipo'),
      useOffline: z.boolean().optional(),
    }),
  ),
  async (req: AuthedRequest, res) => {
    const body = req.body as {
      idea: string;
      platforms: string;
      scope: 'prototipo' | 'indie' | 'ambicioso';
      useOffline?: boolean;
    };
    if (body.useOffline || !hasGeminiKey()) {
      res.json({
        providerUsed: 'offline',
        data: decomposeGameIdeaOffline(body.idea, body.scope),
      });
      return;
    }
    const quota = checkAndIncrementQuota(req.userId!, 'ai_calls');
    if (!quota.allowed) {
      res.status(429).json({ error: `Quota diária de IA atingida (${quota.used}/${quota.limit}).` });
      return;
    }
    try {
      const data = await decomposeGameIdeaWithAi({
        idea: body.idea,
        platforms: body.platforms,
        scope: body.scope,
      });
      store.addCostEvent({
        userId: req.userId!,
        projectId: 'global-gamelab',
        category: 'ai_call',
        label: 'Game Lab: Ideia -> GDD (Gemini)',
        units: 1,
        estimatedUsd: 0.0007,
      });
      res.json({ providerUsed: 'gemini', data });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Erro ao decompor ideia.' });
    }
  },
);

app.post('/api/projects/:id/gamelab/godot-starter', requireAuth, (req: AuthedRequest, res) => {
  const project = getOwnedProject(req, res);
  if (!project) return;
  const files = buildGodot4StarterFiles(project.name);
  for (const f of files) {
    store.upsertSourceFile(project.id, f.path, f.content);
  }
  store.createSnapshot(project.id, 'Scaffold Godot 4 gerado pelo Game Lab', 'sistema');
  store.addAuditLog(req.userId!, 'gamelab.godot_starter', `Starter Godot 4 adicionado (${files.length} ficheiros).`, project.id);
  res.status(201).json({ files: files.map((f) => f.path), count: files.length });
});

app.post(
  '/api/projects/:id/gamelab/reverse-audit',
  requireAuth,
  validate(
    z.object({
      subject: z.string().trim().min(2).max(160).optional(),
      authorized: z.boolean(),
    }),
  ),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const body = req.body as { subject?: string; authorized: boolean };
    if (!body.authorized) {
      res.status(400).json({
        error: 'É obrigatório confirmar propriedade ou autorização explícita antes da auditoria.',
      });
      return;
    }
    const fileNames = [
      ...store.listSourceFiles(project.id).map((f) => f.path),
      ...store.listImportedFiles(project.id).map((f) => f.name),
    ];
    const report = runAuthorizedReverseAudit({
      subject: body.subject || project.name,
      authorized: true,
      fileNames,
    });
    store.addAuditLog(req.userId!, 'gamelab.reverse_audit', `Auditoria ética autorizada: ${report.subject}`, project.id);
    res.json(report);
  },
);

app.post(
  '/api/gamelab/lifequest/init',
  requireAuth,
  validate(z.object({ seed: z.number().int().min(1).max(999999).optional() }).optional().default({})),
  (req: AuthedRequest, res) => {
    const seed = (req.body as { seed?: number } | undefined)?.seed ?? 2026;
    res.json(createLifeQuestSnapshot(seed));
  },
);

app.post(
  '/api/gamelab/lifequest/step',
  requireAuth,
  validate(z.object({ snapshot: z.any(), choiceId: z.string().optional() })),
  (req: AuthedRequest, res) => {
    const { snapshot, choiceId } = req.body as { snapshot: LifeQuestSnapshot; choiceId?: string };
    if (!snapshot || !Array.isArray(snapshot.npcs) || !Array.isArray(snapshot.questNodes)) {
      res.status(400).json({ error: 'Snapshot LIFE+QUEST inválido.' });
      return;
    }
    res.json(stepLifeQuestSnapshot(snapshot, choiceId));
  },
);

app.post(
  '/api/projects/:id/gamelab/lifequest/export',
  requireAuth,
  validate(z.object({ snapshot: z.any() })),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { snapshot } = req.body as { snapshot: LifeQuestSnapshot };
    if (!snapshot || !Array.isArray(snapshot.npcs)) {
      res.status(400).json({ error: 'Snapshot inválido para exportação.' });
      return;
    }
    const files = buildLifeQuestExportFiles(snapshot);
    for (const f of files) {
      store.upsertSourceFile(project.id, f.path, f.content);
    }
    store.createSnapshot(project.id, 'Exportado snapshot RAVO LIFE + QUEST', 'sistema');
    store.addAuditLog(req.userId!, 'gamelab.lifequest_export', 'Snapshot LIFE+QUEST gravado no workspace.', project.id);
    res.status(201).json({ files: files.map((f) => f.path), count: files.length });
  },
);

app.post(
  '/api/projects/:id/gamelab/between-lives/export',
  requireAuth,
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const files = buildBetweenLivesExportFiles();
    for (const f of files) {
      store.upsertSourceFile(project.id, f.path, f.content);
    }
    store.createSnapshot(project.id, 'Exportado kit Unity URP Between Lives', 'sistema');
    store.addAuditLog(
      req.userId!,
      'gamelab.between_lives_export',
      'Kit Between Lives (GDD + 15 scripts Unity C#) gravado no workspace.',
      project.id,
    );
    res.status(201).json({ files: files.map((f) => f.path), count: files.length });
  },
);

app.post(
  '/api/gamelab/strategy/init',
  requireAuth,
  validate(z.object({ seed: z.number().int().min(1).max(999999).optional() }).optional().default({})),
  (req: AuthedRequest, res) => {
    const seed = (req.body as { seed?: number } | undefined)?.seed ?? 777;
    res.json(createStrategyState(seed));
  },
);

app.post(
  '/api/gamelab/strategy/action',
  requireAuth,
  validate(
    z.object({
      state: z.any(),
      action: z.object({
        type: z.enum(['claim', 'build_market', 'diplomacy', 'end_turn']),
        x: z.number().int().min(0).max(5).optional(),
        y: z.number().int().min(0).max(5).optional(),
      }),
    }),
  ),
  (req: AuthedRequest, res) => {
    const { state, action } = req.body as {
      state: StrategySimState;
      action: { type: 'claim' | 'build_market' | 'diplomacy' | 'end_turn'; x?: number; y?: number };
    };
    if (!state || !Array.isArray(state.map)) {
      res.status(400).json({ error: 'Estado da simulação de estratégia inválido.' });
      return;
    }
    res.json(applyStrategyAction(state, action));
  },
);

app.post(
  '/api/projects/:id/gamelab/strategy/export',
  requireAuth,
  validate(z.object({ state: z.any() })),
  (req: AuthedRequest, res) => {
    const project = getOwnedProject(req, res);
    if (!project) return;
    const { state } = req.body as { state: StrategySimState };
    if (!state || !Array.isArray(state.map)) {
      res.status(400).json({ error: 'Estado de estratégia inválido para exportação.' });
      return;
    }
    const files = buildStrategyExportFiles(state);
    for (const f of files) {
      store.upsertSourceFile(project.id, f.path, f.content);
    }
    store.createSnapshot(project.id, 'Exportado estado Estratégia 6x6', 'sistema');
    store.addAuditLog(req.userId!, 'gamelab.strategy_export', 'Estado Estratégia 6x6 gravado no workspace.', project.id);
    res.status(201).json({ files: files.map((f) => f.path), count: files.length });
  },
);

// USAGE, SHIELD (SECRETS + AUDIT) & COSTS
app.get('/api/usage', requireAuth, (req: AuthedRequest, res) => {
  const user = store.findUserById(req.userId!);
  const plan = user?.plan ?? 'free';
  const counter = store.getTodayUsage(req.userId!);
  res.json({
    plan,
    dateKey: counter.dateKey,
    usage: {
      autopilot_runs: counter.autopilot_runs,
      builds: counter.builds,
      ai_calls: counter.ai_calls,
      deliveries: counter.deliveries,
      uploads: counter.uploads,
    },
    limits: PLAN_LIMITS[plan],
  });
});

app.get('/api/security/status', requireAuth, (_req: AuthedRequest, res) => {
  res.json(getSecurityKeyStatus());
});

app.get('/api/security/readiness', requireAuth, (_req: AuthedRequest, res) => {
  const keyStatus = getSecurityKeyStatus();
  const dbPath = path.resolve(process.cwd(), 'data', 'ravo-db.json');
  let storageSizeBytes = 0;
  try {
    if (fs.existsSync(dbPath)) {
      storageSizeBytes = fs.statSync(dbPath).size;
    }
  } catch {
    storageSizeBytes = 0;
  }
  const report = evaluateProductionReadiness({
    jwtSource: keyStatus.jwtSource,
    masterKeySource: keyStatus.masterKeySource,
    geminiConfigured: hasGeminiKey(),
    storageMode: 'json-file',
    securityHeadersEnabled: true,
    requestCorrelationEnabled: true,
    globalErrorHandlerEnabled: true,
    billingMode: 'simulation',
    payoutMode: 'preparation',
    storeValidatorReady: true,
    googlePlayMerchantAngolaSupported: false,
    nodeEnv: process.env.NODE_ENV ?? 'development',
  });
  res.json({
    ...report,
    checkedAt: new Date().toISOString(),
    storageBackend: 'data/ravo-db.json',
    storageSizeBytes,
  });
});

app.get('/api/security/secrets', requireAuth, (req: AuthedRequest, res) => {
  res.json(store.listSecrets(req.userId!));
});

app.post(
  '/api/security/secrets',
  requireAuth,
  validate(
    z.object({
      name: z
        .string()
        .trim()
        .min(2)
        .max(80)
        .regex(/^[A-Z0-9_]+$/i, 'Use apenas letras, números e _ no nome do segredo.'),
      value: z.string().min(1, 'Valor do segredo obrigatório.').max(2000),
      projectId: z.string().optional(),
    }),
  ),
  (req: AuthedRequest, res) => {
    const { name, value, projectId } = req.body as { name: string; value: string; projectId?: string };
    const encrypted = encryptSecret(value);
    const id = uid('sec');
    const createdAt = new Date().toISOString();
    store.addSecret({
      id,
      userId: req.userId!,
      projectId: projectId || undefined,
      name: name.toUpperCase(),
      ...encrypted,
      createdAt,
    });
    store.addAuditLog(req.userId!, 'shield.secret_add', `Segredo cifrado AES-256-GCM adicionado: ${name.toUpperCase()}`, projectId);
    res.status(201).json({ id, name: name.toUpperCase(), projectId, createdAt });
  },
);

app.delete('/api/security/secrets/:secretId', requireAuth, (req: AuthedRequest, res) => {
  const removed = store.deleteSecret(String(req.params.secretId), req.userId!);
  if (!removed) {
    res.status(404).json({ error: 'Segredo não encontrado.' });
    return;
  }
  store.addAuditLog(req.userId!, 'shield.secret_delete', 'Segredo removido do cofre.');
  res.json({ ok: true });
});

app.get('/api/security/audit', requireAuth, (req: AuthedRequest, res) => {
  res.json(store.listAuditLogs(req.userId!));
});

app.get('/api/security/access-logs', requireAuth, (req: AuthedRequest, res) => {
  const rawResult = typeof req.query.result === 'string' ? req.query.result : 'all';
  const resultFilter: AccessLogResult | 'all' =
    rawResult === 'success' || rawResult === 'failure' || rawResult === 'blocked' ? rawResult : 'all';
  const eventType = typeof req.query.eventType === 'string' ? req.query.eventType : '';
  const query = typeof req.query.query === 'string' ? req.query.query : '';

  const formatted = store.listAuditLogs(req.userId!).map(formatAccessLogFromAudit);
  const filtered = filterAccessLogs(formatted, { eventType, result: resultFilter, query });
  res.json({
    events: filtered,
    total: formatted.length,
    privacyNote: 'Registo minimizado com ID pseudonimizado, UTC ISO e redação automática de segredos.',
  });
});

// Assistant Multi-Solution plan selection recorder (no extra quota cost)
app.post(
  '/api/assistant/plan-choice',
  requireAuth,
  validate(
    z.object({
      optionId: z.string().trim().min(1).max(120),
      optionTitle: z.string().trim().min(1).max(180),
      goal: z.string().trim().min(1).max(500),
      estimatedQuota: z.number().int().min(0).max(100),
      projectId: z.string().optional(),
    }),
  ),
  (req: AuthedRequest, res) => {
    const body = req.body as {
      optionId: string;
      optionTitle: string;
      goal: string;
      estimatedQuota: number;
      projectId?: string;
    };
    const safeProjectId =
      body.projectId && store.getProject(body.projectId, req.userId!) ? body.projectId : undefined;
    store.addAuditLog(
      req.userId!,
      'assistant.plan_choice',
      `Plano selecionado (${body.optionId}): ${body.optionTitle} | quota estimada ${body.estimatedQuota}`,
      safeProjectId,
    );
    res.status(201).json({
      ok: true,
      recordedAt: new Date().toISOString(),
      optionId: body.optionId,
    });
  },
);

// Pocketsflow external activation code redemption (honest local preparation / simulation)
app.post(
  '/api/billing/redeem-code',
  requireAuth,
  rateLimit(10, 60 * 1000),
  validate(
    z.object({
      code: z.string().trim().min(6).max(64),
    }),
  ),
  (req: AuthedRequest, res) => {
    const rawCode = (req.body as { code: string }).code.toUpperCase();
    const validFormat = /^RAVO-PRO-[A-Z0-9]{4,12}$/.test(rawCode);
    if (!validFormat) {
      store.addAuditLog(
        req.userId!,
        'billing.code_blocked',
        'Código de ativação rejeitado por formato inválido.',
      );
      res.status(400).json({
        error: 'Formato de código inválido. Use o padrão RAVO-PRO-XXXX recebido após compra no Pocketsflow.',
      });
      return;
    }

    const updated = store.updateUserPlan(req.userId!, 'pro');
    if (!updated) {
      res.status(404).json({ error: 'Utilizador não encontrado.' });
      return;
    }
    // Never log the raw activation code in audit logs
    store.addAuditLog(
      req.userId!,
      'billing.code_redeem',
      'Plano PRO ativado via código (preparação/simulação local sem cobrança real).',
    );
    res.json({
      ok: true,
      plan: updated.plan,
      mode: 'preparation_simulation',
      honestyNote: `${POCKETSFLOW_HONESTY_COPY} Nesta instância de demonstração, a validação é simulada localmente.`,
    });
  },
);

// Angola Payout preparation requests (server-side preparation only)
app.get('/api/payouts', requireAuth, (req: AuthedRequest, res) => {
  res.json({
    requests: store.listPayoutRequests(req.userId!),
    mode: 'preparation_only',
    honestyNote:
      'Área de preparação de pedidos de levantamento. Não efetua transferências bancárias reais automáticas.',
  });
});

app.post(
  '/api/payouts',
  requireAuth,
  rateLimit(15, 60 * 1000),
  validate(
    z.object({
      amountUSD: z.number(),
      method: z.enum(['airtm', 'bank_transfer', 'mobile_money']),
    }),
  ),
  (req: AuthedRequest, res) => {
    const { amountUSD, method } = req.body as {
      amountUSD: number;
      method: 'airtm' | 'bank_transfer' | 'mobile_money';
    };
    const check = validatePayoutAmount(amountUSD);
    if (!check.valid) {
      res.status(400).json({ error: check.error ?? 'Valor inválido.' });
      return;
    }
    const created = createPayoutRequest(req.userId!, check.normalized, method, uid('pay'));
    store.addPayoutRequest(created);
    store.addAuditLog(
      req.userId!,
      'payout.prepare',
      `Pedido de levantamento pendente (preparação): US$${created.amountUSD.toFixed(2)} via ${method}.`,
    );
    res.status(201).json(created);
  },
);

app.get('/api/costs', requireAuth, (req: AuthedRequest, res) => {
  const projectId = typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : undefined;
  const projects = store.listProjects(req.userId!);
  const events = store.listCostEvents(req.userId!, projectId);

  const summary = events.reduce(
    (acc, ev) => {
      acc.totalEstimatedUsd += ev.estimatedUsd;
      if (ev.category === 'ai_call') acc.aiCalls += ev.units;
      if (ev.category === 'exec_time') acc.execSeconds += ev.units;
      if (ev.category === 'storage') acc.storageKb += ev.units;
      return acc;
    },
    { totalEstimatedUsd: 0, aiCalls: 0, execSeconds: 0, storageKb: 0 },
  );

  res.json({
    projects: projects.map((p) => ({ id: p.id, name: p.name })),
    summary,
    events: events.slice(0, 100),
    disclaimer:
      'Estimativa informativa local para transparência de consumo; não representa faturação oficial de fornecedores cloud.',
  });
});

// Unknown API routes return JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint da API RAVO não encontrado.' });
});

// Safe global error handler (never leaks stack traces or internal secrets)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Ficheiro excede o limite máximo de 50 MB permitido pelo servidor.'
        : 'Falha ao processar o ficheiro enviado.';
    res.status(status).json({ error: message });
    return;
  }
  if (err instanceof SyntaxError && 'body' in (err as unknown as Record<string, unknown>)) {
    res.status(400).json({ error: 'Corpo JSON inválido.' });
    return;
  }
  res.status(500).json({
    error: 'Erro interno do servidor. Consulte o Access Log ou tente novamente.',
    requestId: res.getHeader('X-Request-Id'),
  });
});

async function startServer() {
  const httpServer = http.createServer(app);
  attachWsServer(httpServer);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled =
      process.env.DISABLE_HMR === 'true' || Boolean(process.env.K_SERVICE);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(hmrDisabled
          ? { hmr: false, ws: false, watch: null }
          : { ws: { server: httpServer } }),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Aplicação ainda não compilada (dist/index.html ausente).');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      JSON.stringify({
        event: 'ravo_server_started',
        port: PORT,
        mode: process.env.NODE_ENV ?? 'development',
        geminiConfigured: hasGeminiKey(),
      }),
    );
  });
  // Graceful flush so debounced async writes are never lost on shutdown
  const flushOnExit = () => {
    store.flushSync();
  };
  process.once('SIGINT', () => {
    flushOnExit();
    process.exit(0);
  });
  process.once('SIGTERM', () => {
    flushOnExit();
    process.exit(0);
  });
  process.once('beforeExit', flushOnExit);
}

void startServer();
