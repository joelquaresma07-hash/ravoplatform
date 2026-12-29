export type PlanTier = 'free' | 'pro';
export type WorkMode = 'automatico' | 'supervisionado';
export type TaskStatus = 'pendente' | 'em_progresso' | 'concluida' | 'bloqueada';
export type TaskOrigin = 'manual' | 'brain';
export type ProjectTarget = 'web' | 'node' | 'python' | 'unity' | 'android';
export type ProjectEnvironment = 'desenvolvimento' | 'testes' | 'producao';
export type PermissionPolicy = 'auto' | 'ask' | 'deny';

export interface ProjectPermissions {
  readFiles: PermissionPolicy;
  writeCode: PermissionPolicy;
  runTests: PermissionPolicy;
  deleteFiles: PermissionPolicy;
  promoteProd: PermissionPolicy;
}

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  plan: PlanTier;
  createdAt: string;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  description: string;
  mode: WorkMode;
  target: ProjectTarget;
  status: 'ativo' | 'em_recuperacao' | 'entregue';
  environment?: ProjectEnvironment;
  permissions?: ProjectPermissions;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  projectId: string;
  title: string;
  description: string;
  acceptanceCriteria: string;
  priority: 'P0' | 'P1' | 'P2';
  status: TaskStatus;
  origin: TaskOrigin;
  affectedFiles: string[];
  resultNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ImportedFile {
  id: string;
  projectId: string;
  name: string;
  kind: 'pdf' | 'docx' | 'zip' | 'image' | 'url' | 'text' | 'code';
  mimeType: string;
  sizeBytes: number;
  extractedText: string;
  summary: string;
  entries?: string[];
  createdAt: string;
}

export interface SourceFile {
  id: string;
  projectId: string;
  path: string;
  content: string;
  language: string;
  updatedAt: string;
}

export interface Snapshot {
  id: string;
  projectId: string;
  message: string;
  author: 'utilizador' | 'autopilot' | 'sistema';
  files: Array<{ path: string; content: string; language: string }>;
  createdAt: string;
}

export interface RunRecord {
  id: string;
  projectId: string;
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  diagnosisPt?: string;
  durationMs: number;
  environment: 'sandbox-isolado';
  createdAt: string;
}

export interface AutopilotLog {
  timestamp: string;
  step: string;
  iteration: number;
  message: string;
  level: 'info' | 'ok' | 'warn' | 'error';
}

export interface AutopilotRun {
  id: string;
  projectId: string;
  goal: string;
  mode: WorkMode;
  status: 'queued' | 'running' | 'awaiting_approval' | 'done' | 'failed' | 'stopped';
  currentStep: string;
  iteration: number;
  maxIterations: number;
  maxDurationMs: number;
  stopRequested: boolean;
  providerUsed: 'gemini' | 'offline-fallback';
  planSummary?: string;
  plannedFiles?: string[];
  testCommand?: string;
  filesWritten: string[];
  lastStdout?: string;
  lastStderr?: string;
  errorExplanation?: string;
  logs: AutopilotLog[];
  startedAt: string;
  finishedAt?: string;
}

export interface GameLabCommandEntry {
  id: string;
  commandPt: string;
  translatedAction: string;
  output: string;
  status: 'ok' | 'warn';
  timestamp: string;
}

export interface GameLabSession {
  id: string;
  projectId: string;
  engine: 'unity' | 'unreal' | 'godot';
  provider: 'mock-local' | 'cloud-gpu';
  estimatedHourlyUsd: number;
  status: 'stopped' | 'running';
  resolution: string;
  fps: number;
  sceneName: string;
  lastBuildTarget?: string;
  commands: GameLabCommandEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface BuildRecord {
  id: string;
  projectId: string;
  target: ProjectTarget;
  status: 'success' | 'failed';
  version: string;
  logs: string;
  durationMs: number;
  createdAt: string;
}

export interface DeliveryPackage {
  id: string;
  projectId: string;
  version: string;
  target: ProjectTarget;
  filesIncluded: string[];
  limitations: string[];
  reportMarkdown: string;
  createdAt: string;
}

export interface SecretEntry {
  id: string;
  userId: string;
  projectId?: string;
  name: string;
  encryptedValue: string;
  iv: string;
  authTag: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  projectId?: string;
  action: string;
  detail: string;
  createdAt: string;
}

export type UsageMetricType =
  | 'autopilot_runs'
  | 'builds'
  | 'ai_calls'
  | 'deliveries'
  | 'uploads';

export interface UsageCounter {
  id: string;
  userId: string;
  dateKey: string;
  autopilot_runs: number;
  builds: number;
  ai_calls: number;
  deliveries: number;
  uploads: number;
}

export interface CostEvent {
  id: string;
  userId: string;
  projectId: string;
  category: 'ai_call' | 'exec_time' | 'storage';
  label: string;
  units: number;
  estimatedUsd: number;
  createdAt: string;
}

export interface MemoryEntry {
  id: string;
  projectId: string;
  category: 'decisao' | 'arquitetura' | 'risco' | 'recuperacao';
  title: string;
  content: string;
  clientTempId?: string;
  source?: 'server' | 'offline';
  createdAt: string;
  updatedAt?: string;
  pendingSync?: boolean;
}

export interface BrainAnalysisRecord {
  id: string;
  projectId: string;
  prompt: string;
  diagnosis: string;
  detectedTarget: ProjectTarget;
  providerUsed: 'gemini' | 'offline-fallback';
  risks: string[];
  alternatives: string[];
  suggestedTasks: Array<{
    title: string;
    description: string;
    acceptanceCriteria: string;
    priority: 'P0' | 'P1' | 'P2';
    affectedFiles: string[];
  }>;
  memoryNote: string;
  createdAt: string;
}

export interface AssistantRecord {
  id: string;
  userId: string;
  projectId?: string;
  role: 'user' | 'assistant';
  mode: 'chat' | 'reasoning';
  content: string;
  thinkingSummary?: string;
  nextAction?: string;
  model?: string;
  latencyMs?: number;
  createdAt: string;
}

export interface StoredPayoutRequest {
  id: string;
  userId: string;
  amountUSD: number;
  method: 'airtm' | 'bank_transfer' | 'mobile_money';
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  mode: 'preparation_only';
  honestyNote: string;
  createdAt: string;
}

export interface RavoDatabase {
  users: User[];
  projects: Project[];
  tasks: TaskItem[];
  importedFiles: ImportedFile[];
  sourceFiles: SourceFile[];
  snapshots: Snapshot[];
  runRecords: RunRecord[];
  autopilotRuns: AutopilotRun[];
  gameLabSessions: GameLabSession[];
  buildRecords: BuildRecord[];
  deliveryPackages: DeliveryPackage[];
  secrets: SecretEntry[];
  auditLogs: AuditLog[];
  usageCounters: UsageCounter[];
  costEvents: CostEvent[];
  memories: MemoryEntry[];
  brainAnalyses: BrainAnalysisRecord[];
  assistantMessages?: AssistantRecord[];
  payoutRequests?: StoredPayoutRequest[];
}
