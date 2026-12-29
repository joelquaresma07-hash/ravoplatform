import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { safeJoin } from './security.ts';
import { store, uid } from './store.ts';
import type { BuildRecord, DeliveryPackage, ProjectTarget, RunRecord } from './types.ts';

const ALLOWED_BINARIES = new Set(['node', 'npm', 'python3', 'python']);

export function detectProjectTarget(projectId: string, fallback: ProjectTarget = 'web'): ProjectTarget {
  const files = store.listSourceFiles(projectId);
  const paths = files.map((f) => f.path.toLowerCase());
  if (paths.some((p) => p.endsWith('.cs') || p.includes('unity'))) return 'unity';
  if (paths.some((p) => p.endsWith('androidmanifest.xml') || p.endsWith('.kt'))) return 'android';
  if (paths.some((p) => p.endsWith('.py'))) return 'python';
  if (paths.some((p) => p === 'index.html' || p.endsWith('.html'))) return 'web';
  if (paths.some((p) => p === 'package.json' || p.endsWith('.js'))) return 'node';
  return fallback;
}

const BLOCKED_FLAGS = new Set([
  '-e',
  '--eval',
  '-p',
  '--print',
  '-r',
  '--require',
  '--import',
  '-c',
  '--loader',
  '--experimental-loader',
]);

const ALLOWED_NPM_SUBCOMMANDS = new Set(['test', 'run', 'check', '-v', '--version']);

export function diagnoseRunnerErrorPt(
  command: string,
  stderr: string,
  stdout: string,
  exitCode: number,
): string | undefined {
  if (exitCode === 0) return undefined;
  const text = `${stderr}\n${stdout}`;
  if (/SyntaxError/i.test(text)) {
    return 'Erro de sintaxe: verifique parênteses, chaves, vírgulas ou aspas em falta no ficheiro indicado.';
  }
  if (/Cannot find module|MODULE_NOT_FOUND|ModuleNotFoundError/i.test(text)) {
    return 'Módulo ou ficheiro importado não encontrado. Confirme o caminho relativo (ex.: ./modulo.js) ou se o ficheiro existe no workspace.';
  }
  if (/ENOENT/i.test(text)) {
    return 'Ficheiro ou diretoria inexistente no workspace isolado. Verifique o nome exato e as maiúsculas/minúsculas.';
  }
  if (/AssertionError/i.test(text)) {
    return 'Um teste falhou na asserção (resultado diferente do esperado). Compare o valor obtido com o valor esperado no ficheiro de testes.';
  }
  if (/ReferenceError/i.test(text)) {
    return 'Variável ou função usada antes de ser definida ou com nome incorreto. Verifique a ortografia do identificador.';
  }
  if (/TypeError/i.test(text)) {
    return 'Erro de tipo: tentou usar uma propriedade ou função num valor undefined, null ou de tipo inesperado.';
  }
  if (/IndentationError/i.test(text)) {
    return 'Erro de indentação em Python: alinhe os espaços de forma consistente (recomendado: 4 espaços por bloco).';
  }
  if (/timed out|ETIMEDOUT|killed/i.test(text)) {
    return 'A execução ultrapassou o limite de 12 segundos no sandbox isolado. Procure ciclos infinitos ou servidores que fiquem abertos.';
  }
  if (exitCode === 126) {
    return 'Comando ou flag bloqueada por segurança no RAVO SHIELD (execução inline e binários não autorizados são impedidos).';
  }
  return `O comando "${command}" terminou com código ${exitCode}. Leia o detalhe técnico acima ou peça uma explicação completa em Português.`;
}

export async function runInIsolatedWorkspace(
  projectId: string,
  rawCommand: string,
): Promise<RunRecord> {
  store.syncWorkspaceFilesToDisk(projectId);
  const workspaceDir = store.getWorkspaceDir(projectId);

  const tokens = rawCommand
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const bin = tokens[0] ?? 'node';
  const args = tokens.slice(1);

  const started = Date.now();

  const reject = (message: string): RunRecord => {
    const rec: RunRecord = {
      id: uid('run'),
      projectId,
      command: rawCommand,
      exitCode: 126,
      stdout: '',
      stderr: message,
      diagnosisPt: diagnoseRunnerErrorPt(rawCommand, message, '', 126),
      durationMs: Date.now() - started,
      environment: 'sandbox-isolado',
      createdAt: new Date().toISOString(),
    };
    return store.addRun(rec);
  };

  if (!ALLOWED_BINARIES.has(bin)) {
    return reject(
      `Comando "${bin}" não permitido no ambiente isolado. Comandos autorizados: node, npm, python3.`,
    );
  }

  if (/[;&|`$<>]/.test(rawCommand)) {
    return reject('Operadores de shell (;, &, |, `, $, <, >) são bloqueados no runner isolado.');
  }

  for (const arg of args) {
    if (BLOCKED_FLAGS.has(arg) || /^-(e|p|c|r)./.test(arg) || /^--(eval|print|require|import)=/.test(arg)) {
      return reject(`Flag "${arg}" bloqueada pelo RAVO SHIELD (execução inline desativada).`);
    }
    if (!arg.startsWith('-') && (arg.includes('/') || arg.includes('\\') || arg.includes('..'))) {
      try {
        safeJoin(workspaceDir, arg);
      } catch (err) {
        return reject(err instanceof Error ? err.message : 'Caminho fora do workspace bloqueado.');
      }
    }
  }

  if (bin === 'npm') {
    const sub = args[0] ?? '';
    if (!ALLOWED_NPM_SUBCOMMANDS.has(sub)) {
      return reject(
        `Subcomando npm "${sub}" não permitido. Permitidos: ${Array.from(ALLOWED_NPM_SUBCOMMANDS).join(', ')}.`,
      );
    }
  }

  // Strip sensitive secrets from child environment
  const cleanEnv: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: workspaceDir,
    NODE_ENV: 'sandbox',
    PYTHONDONTWRITEBYTECODE: '1',
  };

  return new Promise((resolve) => {
    execFile(
      bin,
      args,
      {
        cwd: workspaceDir,
        env: cleanEnv,
        shell: false,
        timeout: 12_000,
        maxBuffer: 256 * 1024,
      },
      (error, stdout, stderr) => {
        let exitCode = 0;
        if (error) {
          exitCode = typeof error.code === 'number' ? error.code : 1;
        }
        const outText = (stdout ?? '').toString().slice(0, 20_000);
        const errText = ((stderr ?? '').toString() || (error ? error.message : '')).slice(0, 20_000);
        const rec: RunRecord = {
          id: uid('run'),
          projectId,
          command: rawCommand,
          exitCode,
          stdout: outText,
          stderr: errText,
          diagnosisPt: diagnoseRunnerErrorPt(rawCommand, errText, outText, exitCode),
          durationMs: Date.now() - started,
          environment: 'sandbox-isolado',
          createdAt: new Date().toISOString(),
        };
        store.addRun(rec);
        resolve(rec);
      },
    );
  });
}

export async function runProjectBuild(projectId: string, userId: string): Promise<BuildRecord> {
  const project = store.getProject(projectId, userId);
  if (!project) {
    throw new Error('Projeto não encontrado.');
  }

  const started = Date.now();
  const target = detectProjectTarget(projectId, project.target);
  const files = store.listSourceFiles(projectId);
  const logs: string[] = [
    `[RAVO DEPLOY] Target detetado: ${target.toUpperCase()}`,
    `[RAVO DEPLOY] Ficheiros no workspace: ${files.length}`,
  ];

  let status: 'success' | 'failed' = files.length > 0 ? 'success' : 'failed';

  if (files.length === 0) {
    logs.push('[ERRO] O workspace está vazio. Crie código ou execute o Autopilot antes de compilar.');
  } else {
    // Check syntax of JS files using node --check
    for (const f of files) {
      if (f.path.endsWith('.js') || f.path.endsWith('.mjs')) {
        const checkRun = await runInIsolatedWorkspace(projectId, `node --check ${f.path}`);
        if (checkRun.exitCode !== 0) {
          status = 'failed';
          logs.push(`[FALHA SINTAXE] ${f.path}: ${checkRun.stderr}`);
        } else {
          logs.push(`[OK] Verificação de sintaxe aprovada: ${f.path}`);
        }
      }
      if (f.path.endsWith('.json')) {
        try {
          JSON.parse(f.content);
          logs.push(`[OK] JSON válido: ${f.path}`);
        } catch (err) {
          status = 'failed';
          logs.push(`[FALHA JSON] ${f.path}: ${err instanceof Error ? err.message : 'inválido'}`);
        }
      }
    }

    // If a test file exists, run it during build verification
    const testFile = files.find((f) => f.path.endsWith('.test.js') || f.path === 'test.js');
    if (testFile && status === 'success') {
      const testRun = await runInIsolatedWorkspace(projectId, `node ${testFile.path}`);
      logs.push(`[TESTE] node ${testFile.path} -> código ${testRun.exitCode}`);
      if (testRun.stdout.trim()) logs.push(testRun.stdout.trim());
      if (testRun.exitCode !== 0) {
        status = 'failed';
        logs.push(`[ERRO TESTE] ${testRun.stderr.trim()}`);
      }
    }
  }

  // Generate structural documentation automatically (README, ARCHITECTURE, CHANGELOG)
  if (status === 'success') {
    const readme = `# ${project.name}\n\n${project.description}\n\n## Como Executar\n\nTarget detetado: \`${target}\`\n\n\`\`\`bash\n${
      files.some((f) => f.path.endsWith('test.js'))
        ? `node ${files.find((f) => f.path.endsWith('test.js'))?.path}`
        : files.some((f) => f.path === 'index.html')
          ? '# Abrir index.html num navegador web'
          : 'node index.js'
    }\n\`\`\`\n\nGerado automaticamente pelo RAVO AUTO DOC.\n`;

    const arch = `# Arquitetura — ${project.name}\n\n- **Target:** ${target}\n- **Modo:** ${project.mode}\n- **Total de ficheiros:** ${files.length}\n\n## Ficheiros\n${files.map((f) => `- \`${f.path}\` (${f.language})`).join('\n')}\n`;

    const tasks = store.listTasks(projectId);
    const changelog = `# Histórico de Alterações\n\n- [${new Date().toISOString().slice(0, 10)}] Build verificado (${status}) com ${tasks.filter((t) => t.status === 'concluida').length}/${tasks.length} tarefas concluídas.\n`;

    store.upsertSourceFile(projectId, 'README.md', readme);
    store.upsertSourceFile(projectId, 'ARCHITECTURE.md', arch);
    store.upsertSourceFile(projectId, 'CHANGELOG.md', changelog);
    logs.push('[AUTO DOC] README.md, ARCHITECTURE.md e CHANGELOG.md atualizados.');
  }

  const version = `1.0.${store.listBuilds(projectId).length + 1}`;
  const buildRecord: BuildRecord = {
    id: uid('bld'),
    projectId,
    target,
    status,
    version,
    logs: logs.join('\n'),
    durationMs: Date.now() - started,
    createdAt: new Date().toISOString(),
  };

  store.addBuild(buildRecord);
  store.addCostEvent({
    userId,
    projectId,
    category: 'exec_time',
    label: `Build ${version} (${target})`,
    units: Math.max(1, Math.round(buildRecord.durationMs / 1000)),
    estimatedUsd: 0.0002,
  });

  return buildRecord;
}

export function createDeliveryPackage(projectId: string, userId: string): DeliveryPackage {
  const project = store.getProject(projectId, userId);
  if (!project) {
    throw new Error('Projeto não encontrado.');
  }
  const files = store.listSourceFiles(projectId);
  const runs = store.listRuns(projectId);
  const builds = store.listBuilds(projectId);
  const tasks = store.listTasks(projectId);
  const target = detectProjectTarget(projectId, project.target);
  const version = builds[0]?.version ?? '1.0.0';

  const limitations: string[] = [];
  if (builds.length === 0) {
    limitations.push('Nenhum build formal foi executado antes da exportação.');
  } else if (builds[0].status === 'failed') {
    limitations.push('O último build registado falhou e necessita de revisão.');
  }
  if (runs.length === 0) {
    limitations.push('Sem registos de execução recente em ambiente isolado.');
  }
  if (target === 'unity' || target === 'android') {
    limitations.push('Compilação nativa APK/Unity completa requer toolchain local ou estação remota dedicada.');
  }
  if (limitations.length === 0) {
    limitations.push('Nenhuma limitação crítica detetada nos testes locais isolados.');
  }

  const reportMarkdown = `# Relatório de Entrega — ${project.name}

- **Versão:** ${version}
- **Target:** ${target}
- **Data:** ${new Date().toISOString()}
- **Tarefas:** ${tasks.filter((t) => t.status === 'concluida').length} concluídas de ${tasks.length}
- **Ficheiros incluídos:** ${files.length}

## Limitações e Transparência
${limitations.map((l) => `- ${l}`).join('\n')}

## Portabilidade
Este pacote contém o código-fonte completo sem dependência obrigatória do RAVO STUDIO.
`;

  const pkg: DeliveryPackage = {
    id: uid('dlv'),
    projectId,
    version,
    target,
    filesIncluded: files.map((f) => f.path),
    limitations,
    reportMarkdown,
    createdAt: new Date().toISOString(),
  };

  store.addDelivery(pkg);
  return pkg;
}

export function buildDeliveryZipBuffer(projectId: string, delivery: DeliveryPackage): Buffer {
  const zip = new AdmZip();
  const files = store.listSourceFiles(projectId);

  for (const file of files) {
    zip.addFile(file.path, Buffer.from(file.content, 'utf8'));
  }

  zip.addFile('REPORT.md', Buffer.from(delivery.reportMarkdown, 'utf8'));
  zip.addFile(
    'MANIFEST.json',
    Buffer.from(
      JSON.stringify(
        {
          packageId: delivery.id,
          projectId: delivery.projectId,
          version: delivery.version,
          target: delivery.target,
          createdAt: delivery.createdAt,
          filesIncluded: delivery.filesIncluded,
          limitations: delivery.limitations,
        },
        null,
        2,
      ),
      'utf8',
    ),
  );

  // Also ensure workspace disk copy is clean
  const dir = store.getWorkspaceDir(projectId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return zip.toBuffer();
}
