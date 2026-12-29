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
  plan: PlanTier;
  createdAt: string;
}

export interface Capabilities {
  hasGeminiKey: boolean;
  aiModel: string;
  offlineScenarios: number;
  sandboxLanguages: string[];
}

export interface ProjectSummary {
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
  taskCount?: number;
  doneTaskCount?: number;
  fileCount?: number;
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

export interface UsageResponse {
  plan: PlanTier;
  dateKey: string;
  usage: {
    autopilot_runs: number;
    builds: number;
    ai_calls: number;
    deliveries: number;
    uploads: number;
  };
  limits: {
    autopilot_runs: number;
    builds: number;
    ai_calls: number;
    deliveries: number;
    uploads: number;
  };
}

export interface SecretSummary {
  id: string;
  name: string;
  projectId?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  projectId?: string;
  action: string;
  detail: string;
  createdAt: string;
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

export interface CostsResponse {
  projects: Array<{ id: string; name: string }>;
  summary: {
    totalEstimatedUsd: number;
    aiCalls: number;
    execSeconds: number;
    storageKb: number;
  };
  events: CostEvent[];
  disclaimer: string;
}

export interface CompatibilityReport {
  mode: string;
  overallReady: boolean;
  summary: string;
  checks: Array<{
    area: string;
    status: 'aprovado' | 'aviso' | 'falha';
    detail: string;
    recommendation: string;
  }>;
}

export interface VoiceIntentResult {
  intent:
    | 'criar_projeto'
    | 'analisar_brain'
    | 'executar_autopilot'
    | 'correr_testes'
    | 'gerar_build'
    | 'explicar'
    | 'comando_gamelab'
    | 'navegar';
  argument: string;
  replyPt: string;
}

export type ProjectTemplateId =
  | 'blank'
  | 'pwa'
  | 'node-api'
  | 'python'
  | 'game-html5'
  | 'strategy-vertical';

export interface ProjectTemplateInfo {
  id: ProjectTemplateId;
  name: string;
  target: ProjectTarget;
  description: string;
  filesCount: number;
  testCommand: string;
}

export interface AuditFinding {
  id: string;
  category: 'segredos' | 'zero_ads' | 'android' | 'estrutura' | 'seguranca' | 'portabilidade';
  severity: 'critico' | 'aviso' | 'info' | 'ok';
  title: string;
  detail: string;
  file?: string;
  line?: number;
  recommendation: string;
}

export interface PreDeliveryAuditReport {
  generatedAt: string;
  overallStatus: 'aprovado' | 'atencao' | 'bloqueado';
  summary: string;
  score: {
    passed: number;
    warnings: number;
    critical: number;
    total: number;
  };
  zeroAdsCompliant: boolean;
  secretsClean: boolean;
  findings: AuditFinding[];
}

export interface SecurityKeyStatus {
  jwtSource: 'env' | 'ephemeral' | 'weak';
  masterKeySource: 'env' | 'ephemeral' | 'weak';
  warningPt: string | null;
}

export interface SecurityReadinessResponse {
  score: number;
  passed: number;
  warnings: number;
  actionRequired: number;
  readyForProduction: boolean;
  checks: Array<{
    id: string;
    category: 'security' | 'persistence' | 'ai' | 'billing' | 'mobile';
    title: string;
    status: 'pass' | 'warn' | 'action_required';
    summary: string;
    recommendation: string;
  }>;
  checkedAt: string;
  storageBackend: string;
  storageSizeBytes: number;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: 'chat' | 'reasoning';
  thinkingSummary?: string;
  nextAction?: string;
  latencyMs?: number;
  model?: string;
  timestamp: string;
}

export interface GameTestCheck {
  id: string;
  suite: 'life_quest' | 'strategy_6x6' | 'workspace';
  name: string;
  passed: boolean;
  detail: string;
}

export interface GameTestSuiteReport {
  generatedAt: string;
  durationMs: number;
  passed: number;
  failed: number;
  total: number;
  allPassed: boolean;
  checks: GameTestCheck[];
}

export interface GameModuleSpec {
  id: string;
  order: number;
  name: string;
  layer: 'Fundacao' | 'Core' | 'Narrativa & IA' | 'Producao' | 'Entrega';
  status: 'implementado' | 'em_desenvolvimento' | 'planeado' | 'mock_prototipo';
  description: string;
  deliverables: string[];
}

export interface ReferenceGameSpec {
  id: string;
  title: string;
  genre: string;
  pillars: string[];
  originalTwist: string;
  recommendedEngine: string;
  maturityGoal: string;
}

export interface GameEcosystemOverview {
  modules: GameModuleSpec[];
  referenceGames: ReferenceGameSpec[];
  creationFlow: string[];
  engines: Array<{
    id: string;
    name: string;
    bestFor: string;
    androidExport: string;
    localRequirement: string;
    honestyNote: string;
  }>;
}

export interface MaturityEvaluation {
  level: string;
  label: string;
  verifiedInRavo: boolean;
  hardenedRuleApplied: boolean;
  summary: string;
  checklist: Array<{ item: string; met: boolean; note: string }>;
  nextSteps: string[];
}

export interface LifeQuestNpc {
  id: string;
  name: string;
  role: string;
  faction: string;
  mood: number;
  trust: number;
  energy: number;
  location: string;
  schedule: string;
  lastAction: string;
}

export interface LifeQuestNode {
  id: string;
  title: string;
  description: string;
  status: 'ativa' | 'concluida' | 'bloqueada';
  choices: Array<{
    id: string;
    label: string;
    effect: string;
    nextNodeId: string | null;
    deltaTrust: number;
    deltaMood: number;
  }>;
}

export interface LifeQuestSnapshot {
  seed: number;
  day: number;
  hour: number;
  weather: string;
  worldTension: number;
  npcs: LifeQuestNpc[];
  activeNodeId: string;
  questNodes: LifeQuestNode[];
  history: string[];
}

export interface ReverseAuditReport {
  subject: string;
  authorized: boolean;
  generatedAt: string;
  sections: Array<{
    title: string;
    status: 'aprovado' | 'aviso' | 'critico';
    findings: string[];
  }>;
  summary: string;
}

export interface StrategyTile {
  x: number;
  y: number;
  terrain: 'planicie' | 'floresta' | 'colina' | 'agua' | 'ruina';
  owner: 'player' | 'rival' | 'neutro';
  resource: 'nenhum' | 'ouro' | 'comida' | 'ciencia';
  building: 'nenhum' | 'vila' | 'quartel' | 'mercado';
  garrison: number;
}

export interface StrategySimState {
  seed: number;
  turn: number;
  gold: number;
  food: number;
  science: number;
  diplomacy: number;
  status: 'em_curso' | 'vitoria' | 'derrota';
  map: StrategyTile[];
  log: string[];
}

export interface AccessLogItem {
  id: string;
  timestampUtc: string;
  pseudoUserId: string;
  eventType: string;
  result: 'success' | 'failure' | 'blocked';
  appVersion: string;
  correlationId: string;
  summary: string;
}

export interface AccessLogsResponse {
  events: AccessLogItem[];
  total: number;
  privacyNote: string;
}

export interface PayoutRequestItem {
  id: string;
  userId: string;
  amountUSD: number;
  method: 'airtm' | 'bank_transfer' | 'mobile_money';
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  mode: 'preparation_only';
  honestyNote: string;
  createdAt: string;
}

export interface PayoutsResponse {
  requests: PayoutRequestItem[];
  mode: 'preparation_only';
  honestyNote: string;
}

export interface StoreSubmissionCheckResponse {
  allowed: boolean;
  reason: string;
  requiredFormat: 'aab' | 'ipa';
  storeName: 'Google Play Store' | 'Apple App Store';
}
