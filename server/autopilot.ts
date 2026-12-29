import {
  explainInPortuguese,
  generateCodeWithAutopilot,
  hasGeminiKey,
  repairCodeWithAutopilot,
} from './ai.ts';
import { eventBus } from './eventBus.ts';
import { runInIsolatedWorkspace } from './runner.ts';
import { store, uid } from './store.ts';
import type { AutopilotLog, AutopilotRun, WorkMode } from './types.ts';

function appendLog(
  run: AutopilotRun,
  step: string,
  iteration: number,
  message: string,
  level: AutopilotLog['level'] = 'info',
): void {
  const entry: AutopilotLog = {
    timestamp: new Date().toISOString(),
    step,
    iteration,
    message,
    level,
  };
  run.logs.push(entry);
  run.currentStep = step;
  run.iteration = iteration;
  store.updateAutopilotRun(run.id, {
    logs: run.logs,
    currentStep: step,
    iteration,
  });
  eventBus.emitLive('autopilot', run.id, 'step', {
    status: run.status,
    step,
    iteration,
    log: entry,
  });
}

function isCancelledOrExpired(runId: string): 'stop' | 'timeout' | null {
  const latest = store.getAutopilotRun(runId);
  if (!latest) return 'stop';
  if (latest.stopRequested) return 'stop';
  const elapsed = Date.now() - new Date(latest.startedAt).getTime();
  if (elapsed > latest.maxDurationMs) return 'timeout';
  return null;
}

export function startAutopilotRun(params: {
  projectId: string;
  userId: string;
  goal: string;
  mode: WorkMode;
  useOfflineFallback?: boolean;
  maxIterations?: number;
  maxDurationMs?: number;
}): AutopilotRun {
  const run: AutopilotRun = {
    id: uid('apl'),
    projectId: params.projectId,
    goal: params.goal,
    mode: params.mode,
    status: 'running',
    currentStep: 'plan',
    iteration: 0,
    maxIterations: params.maxIterations ?? 4,
    maxDurationMs: params.maxDurationMs ?? 300_000,
    stopRequested: false,
    providerUsed: params.useOfflineFallback || !hasGeminiKey() ? 'offline-fallback' : 'gemini',
    filesWritten: [],
    logs: [],
    startedAt: new Date().toISOString(),
  };

  store.createAutopilotRun(run);

  // Fire-and-forget async loop
  void executeAutopilotLoop(run.id, params.userId, Boolean(params.useOfflineFallback));
  return run;
}

export function approveSupervisionAndResume(runId: string, userId: string): AutopilotRun | undefined {
  const run = store.getAutopilotRun(runId);
  if (!run || run.status !== 'awaiting_approval') return undefined;
  store.updateAutopilotRun(runId, { status: 'running' });
  void continueFromWriteAndTest(runId, userId);
  return store.getAutopilotRun(runId);
}

const pendingGeneratedMap = new Map<
  string,
  {
    files: Array<{ path: string; content: string }>;
    testCommand: string;
  }
>();

async function executeAutopilotLoop(
  runId: string,
  userId: string,
  forceOffline: boolean,
): Promise<void> {
  const run = store.getAutopilotRun(runId);
  if (!run) return;

  try {
    appendLog(run, 'plan', 0, `A planear objetivo: "${run.goal}"`, 'info');
    if (isCancelledOrExpired(runId)) {
      return finishStopped(run);
    }

    const existingFiles = store
      .listSourceFiles(run.projectId)
      .map((f) => ({ path: f.path, content: f.content }));
    const importedSummary = store
      .listImportedFiles(run.projectId)
      .slice(0, 5)
      .map((f) => `[${f.name}]: ${f.extractedText.slice(0, 1200)}`)
      .join('\n\n');

    appendLog(
      run,
      'generate',
      0,
      forceOffline || !hasGeminiKey()
        ? 'A gerar plano e código com motor offline determinístico (7 cenários)...'
        : 'A gerar arquitetura, código e testes com Gemini 4 Hydrogen...',
      'info',
    );

    const gen = await generateCodeWithAutopilot({
      projectName: store.getProject(run.projectId)?.name ?? 'Projeto RAVO',
      goal: run.goal,
      importedSummary,
      existingFiles,
      useOfflineFallback: forceOffline || !hasGeminiKey(),
    });

    store.addCostEvent({
      userId,
      projectId: run.projectId,
      category: 'ai_call',
      label: `Autopilot geração (${gen.providerUsed})`,
      units: 1,
      estimatedUsd: gen.providerUsed === 'gemini' ? 0.0012 : 0,
    });

    run.providerUsed = gen.providerUsed;
    run.planSummary = gen.data.planSummary;
    run.plannedFiles = gen.data.files.map((f) => f.path);
    run.testCommand = gen.data.testCommand;
    store.updateAutopilotRun(run.id, {
      providerUsed: run.providerUsed,
      planSummary: run.planSummary,
      plannedFiles: run.plannedFiles,
      testCommand: run.testCommand,
    });

    pendingGeneratedMap.set(run.id, {
      files: gen.data.files,
      testCommand: gen.data.testCommand,
    });

    if (run.mode === 'supervisionado') {
      run.status = 'awaiting_approval';
      appendLog(
        run,
        'awaiting_approval',
        0,
        `Modo supervisionado: ${gen.data.files.length} ficheiro(s) prontos para revisão antes de gravar no workspace.`,
        'warn',
      );
      store.updateAutopilotRun(run.id, { status: 'awaiting_approval' });
      eventBus.emitLive('autopilot', run.id, 'awaiting_approval', {
        planSummary: run.planSummary,
        plannedFiles: run.plannedFiles,
        testCommand: run.testCommand,
      });
      return;
    }

    await continueFromWriteAndTest(run.id, userId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendLog(run, 'failed', 0, `Erro no Autopilot: ${msg}`, 'error');
    store.updateAutopilotRun(run.id, {
      status: 'failed',
      lastStderr: msg,
      finishedAt: new Date().toISOString(),
    });
    eventBus.emitLive('autopilot', run.id, 'failed', { error: msg });
  }
}

async function continueFromWriteAndTest(runId: string, userId: string): Promise<void> {
  const run = store.getAutopilotRun(runId);
  if (!run) return;
  const payload = pendingGeneratedMap.get(runId);
  if (!payload) {
    store.updateAutopilotRun(runId, {
      status: 'failed',
      lastStderr: 'Plano pendente expirou em memória.',
      finishedAt: new Date().toISOString(),
    });
    return;
  }

  try {
    // Snapshot before Autopilot writes
    store.createSnapshot(run.projectId, `Antes do Autopilot: ${run.goal.slice(0, 60)}`, 'autopilot');

    let currentFiles = payload.files;
    let testCommand = payload.testCommand;

    for (let iter = 0; iter < run.maxIterations; iter++) {
      const check = isCancelledOrExpired(runId);
      if (check) {
        return finishStopped(run, check === 'timeout' ? 'Tempo máximo do orçamento atingido.' : undefined);
      }

      appendLog(
        run,
        'write',
        iter,
        `A gravar ${currentFiles.length} ficheiro(s) no workspace isolado...`,
        'info',
      );

      const written: string[] = [];
      for (const f of currentFiles) {
        store.upsertSourceFile(run.projectId, f.path, f.content);
        written.push(f.path);
      }
      run.filesWritten = written;
      store.updateAutopilotRun(run.id, { filesWritten: written });

      if (isCancelledOrExpired(runId)) return finishStopped(run);

      appendLog(run, 'run', iter, `A executar teste: ${testCommand}`, 'info');
      const execRes = await runInIsolatedWorkspace(run.projectId, testCommand);

      store.addCostEvent({
        userId,
        projectId: run.projectId,
        category: 'exec_time',
        label: `Execução teste Autopilot (iteração ${iter})`,
        units: Math.max(1, Math.round(execRes.durationMs / 1000)),
        estimatedUsd: 0.0001,
      });

      run.lastStdout = execRes.stdout;
      run.lastStderr = execRes.stderr;
      store.updateAutopilotRun(run.id, {
        lastStdout: execRes.stdout,
        lastStderr: execRes.stderr,
      });

      if (execRes.exitCode === 0) {
        store.createSnapshot(
          run.projectId,
          `Autopilot validado: ${run.goal.slice(0, 60)}`,
          'autopilot',
        );
        appendLog(
          run,
          'done',
          iter,
          `Sucesso verificado! Comando "${testCommand}" passou (exitCode 0).`,
          'ok',
        );
        store.updateAutopilotRun(run.id, {
          status: 'done',
          finishedAt: new Date().toISOString(),
        });
        store.addMemory({
          projectId: run.projectId,
          category: 'decisao',
          title: `Autopilot concluído: ${run.goal.slice(0, 50)}`,
          content: `${run.planSummary ?? ''} | Ficheiros: ${written.join(', ')} | Teste: ${testCommand}`,
        });
        pendingGeneratedMap.delete(runId);
        eventBus.emitLive('autopilot', run.id, 'done', {
          status: 'done',
          filesWritten: written,
          stdout: execRes.stdout,
        });
        return;
      }

      // Failed test -> Repair if iterations remain
      appendLog(
        run,
        'repair',
        iter,
        `Teste falhou (código ${execRes.exitCode}). A diagnosticar e tentar reparação automática...`,
        'warn',
      );

      if (iter + 1 >= run.maxIterations || !hasGeminiKey()) {
        let explanation = '';
        if (hasGeminiKey()) {
          try {
            explanation = await explainInPortuguese({
              kind: 'error',
              subject: testCommand,
              content: execRes.stderr || execRes.stdout,
            });
          } catch {
            explanation = '';
          }
        }
        appendLog(
          run,
          'failed',
          iter,
          `Autopilot parou após ${iter + 1} iteração(ões) sem conseguir validar o teste.`,
          'error',
        );
        store.updateAutopilotRun(run.id, {
          status: 'failed',
          errorExplanation: explanation || undefined,
          finishedAt: new Date().toISOString(),
        });
        pendingGeneratedMap.delete(runId);
        eventBus.emitLive('autopilot', run.id, 'failed', {
          status: 'failed',
          stderr: execRes.stderr,
        });
        return;
      }

      const repaired = await repairCodeWithAutopilot({
        goal: run.goal,
        testCommand,
        stdout: execRes.stdout,
        stderr: execRes.stderr,
        currentFiles,
      });

      store.addCostEvent({
        userId,
        projectId: run.projectId,
        category: 'ai_call',
        label: `Autopilot reparação (iteração ${iter + 1})`,
        units: 1,
        estimatedUsd: 0.0012,
      });

      currentFiles = repaired.files;
      testCommand = repaired.testCommand || testCommand;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendLog(run, 'failed', run.iteration, `Erro durante execução: ${msg}`, 'error');
    store.updateAutopilotRun(run.id, {
      status: 'failed',
      lastStderr: msg,
      finishedAt: new Date().toISOString(),
    });
    pendingGeneratedMap.delete(runId);
    eventBus.emitLive('autopilot', run.id, 'failed', { error: msg });
  }
}

function finishStopped(run: AutopilotRun, reason?: string): void {
  const msg = reason ?? 'Execução interrompida pelo utilizador (stop cooperativo).';
  appendLog(run, 'stopped', run.iteration, msg, 'warn');
  store.updateAutopilotRun(run.id, {
    status: 'stopped',
    finishedAt: new Date().toISOString(),
  });
  pendingGeneratedMap.delete(run.id);
  eventBus.emitLive('autopilot', run.id, 'stopped', { status: 'stopped', reason: msg });
}
