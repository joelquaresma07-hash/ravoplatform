import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import type { ProjectTarget } from './types.ts';

function getAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function hasGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

const BrainOutputSchema = z.object({
  diagnosis: z.string().min(1),
  detectedTarget: z.enum(['web', 'node', 'python', 'unity', 'android']),
  risks: z.array(z.string()),
  alternatives: z.array(z.string()),
  memoryNote: z.string(),
  suggestedTasks: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().min(1),
      acceptanceCriteria: z.string().min(1),
      priority: z.enum(['P0', 'P1', 'P2']),
      affectedFiles: z.array(z.string()),
    }),
  ),
});

export type BrainAnalysisOutput = z.infer<typeof BrainOutputSchema>;

const GeneratedFilesSchema = z.object({
  planSummary: z.string().min(1),
  testCommand: z.string().min(1),
  files: z
    .array(
      z.object({
        path: z.string().min(1),
        content: z.string(),
      }),
    )
    .min(1),
});

export type GeneratedFilesOutput = z.infer<typeof GeneratedFilesSchema>;

const CompatibilitySchema = z.object({
  summary: z.string(),
  overallReady: z.boolean(),
  checks: z.array(
    z.object({
      area: z.string(),
      status: z.enum(['aprovado', 'aviso', 'falha']),
      detail: z.string(),
      recommendation: z.string(),
    }),
  ),
});

export type CompatibilityOutput = z.infer<typeof CompatibilitySchema>;

const VoiceIntentSchema = z.object({
  intent: z.enum([
    'criar_projeto',
    'analisar_brain',
    'executar_autopilot',
    'correr_testes',
    'gerar_build',
    'explicar',
    'comando_gamelab',
    'navegar',
  ]),
  argument: z.string(),
  replyPt: z.string(),
});

export type VoiceIntentOutput = z.infer<typeof VoiceIntentSchema>;

async function runJsonInteraction<T>(
  systemInstruction: string,
  userPrompt: string,
  jsonSchema: Record<string, unknown>,
  validator: z.ZodType<T>,
  thinkingLevel: 'low' | 'medium' | 'high' = 'medium',
): Promise<T> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Configure a chave em Settings > Secrets ou selecione o modo offline.',
    );
  }

  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const promptWithRetryNote =
        attempt === 0
          ? userPrompt
          : `${userPrompt}\n\nATENÇÃO: A tentativa anterior falhou na validação JSON (${lastErr?.message}). Devolva estritamente JSON válido conforme o esquema.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptWithRetryNote,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: thinkingLevel },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: jsonSchema,
        },
        store: false,
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        throw new Error('O modelo devolveu resposta vazia.');
      }
      const parsed = JSON.parse(raw);
      return validator.parse(parsed);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastErr ?? new Error('Falha na interação com Gemini.');
}

export async function analyzeWithBrain(params: {
  projectName: string;
  projectDescription: string;
  prompt: string;
  importedSummary: string;
  existingFiles: Array<{ path: string; content: string }>;
  useOfflineFallback?: boolean;
}): Promise<{ data: BrainAnalysisOutput; providerUsed: 'gemini' | 'offline-fallback' }> {
  if (params.useOfflineFallback) {
    return {
      data: offlineBrainFallback(params),
      providerUsed: 'offline-fallback',
    };
  }

  const fileList = params.existingFiles
    .slice(0, 12)
    .map((f) => `--- ${f.path} ---\n${f.content.slice(0, 1800)}`)
    .join('\n\n');

  const systemInstruction = `És o RAVO BRAIN, o orquestrador técnico central da plataforma RAVO STUDIO.
Responde sempre em português claro, objetivo e acionável.
Analisa a ideia, os documentos importados e o código existente (incluindo projetos incompletos ou com erros para recuperação).
Identifica o alvo principal (web, node, python, unity ou android), riscos reais, alternativas técnicas e tarefas concretas com critérios de aceitação verificáveis.
Não traduzas palavras reservadas ou nomes de ficheiros/APIs.`;

  const userPrompt = `Projeto: ${params.projectName}
Descrição: ${params.projectDescription}
Pedido / Objetivo do Utilizador: ${params.prompt}

Materiais Importados:
${params.importedSummary || '(Sem documentos importados)'}

Ficheiros Atuais do Workspace:
${fileList || '(Workspace vazio)'}`;

  const schema = {
    type: 'object',
    properties: {
      diagnosis: { type: 'string' },
      detectedTarget: { type: 'string', enum: ['web', 'node', 'python', 'unity', 'android'] },
      risks: { type: 'array', items: { type: 'string' } },
      alternatives: { type: 'array', items: { type: 'string' } },
      memoryNote: { type: 'string' },
      suggestedTasks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            acceptanceCriteria: { type: 'string' },
            priority: { type: 'string', enum: ['P0', 'P1', 'P2'] },
            affectedFiles: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'description', 'acceptanceCriteria', 'priority', 'affectedFiles'],
        },
      },
    },
    required: [
      'diagnosis',
      'detectedTarget',
      'risks',
      'alternatives',
      'memoryNote',
      'suggestedTasks',
    ],
  };

  const data = await runJsonInteraction(
    systemInstruction,
    userPrompt,
    schema,
    BrainOutputSchema,
    'medium',
  );
  return { data, providerUsed: 'gemini' };
}

export async function generateCodeWithAutopilot(params: {
  projectName: string;
  goal: string;
  importedSummary: string;
  existingFiles: Array<{ path: string; content: string }>;
  useOfflineFallback?: boolean;
}): Promise<{ data: GeneratedFilesOutput; providerUsed: 'gemini' | 'offline-fallback' }> {
  if (params.useOfflineFallback) {
    return {
      data: offlineAutopilotScenario(params.goal),
      providerUsed: 'offline-fallback',
    };
  }

  const fileList = params.existingFiles
    .slice(0, 12)
    .map((f) => `--- ${f.path} ---\n${f.content.slice(0, 3000)}`)
    .join('\n\n');

  const systemInstruction = `És o RAVO AUTOPILOT, engenheiro autónomo do RAVO STUDIO.
Gera código completo, funcional e testável que execute localmente em Node.js v22 ou HTML autónomo no browser.
REGRAS CRÍTICAS:
1. Não uses dependências npm externas que não estejam instaladas; usa apenas módulos nativos do Node.js (node:assert, node:http, node:fs, node:path) ou HTML/CSS/JS puro autónomo.
2. Inclui SEMPRE um ficheiro de teste executável (ex.: test.js ou calculator.test.js) que faça asserções reais com node:assert e imprima "OK" no stdout quando passar.
3. O campo "testCommand" deve ser um comando Node executável diretamente dentro da pasta do projeto, no formato "node <ficheiro_teste>.js".
4. Toda a interface de utilizador e mensagens devem estar em português claro.
5. Se já existirem ficheiros no workspace, preserva/corrige o projeto em vez de apagar trabalho útil sem motivo.`;

  const userPrompt = `Projeto: ${params.projectName}
Objetivo do Autopilot: ${params.goal}

Contexto dos documentos importados:
${params.importedSummary || '(Nenhum)'}

Ficheiros atuais do workspace:
${fileList || '(Workspace vazio)'}

Gera os ficheiros necessários e o testCommand para validar.`;

  const schema = {
    type: 'object',
    properties: {
      planSummary: { type: 'string' },
      testCommand: { type: 'string' },
      files: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            path: { type: 'string' },
            content: { type: 'string' },
          },
          required: ['path', 'content'],
        },
      },
    },
    required: ['planSummary', 'testCommand', 'files'],
  };

  const data = await runJsonInteraction(
    systemInstruction,
    userPrompt,
    schema,
    GeneratedFilesSchema,
    'high',
  );
  return { data, providerUsed: 'gemini' };
}

export async function repairCodeWithAutopilot(params: {
  goal: string;
  testCommand: string;
  stdout: string;
  stderr: string;
  currentFiles: Array<{ path: string; content: string }>;
}): Promise<GeneratedFilesOutput> {
  const fileList = params.currentFiles
    .slice(0, 12)
    .map((f) => `--- ${f.path} ---\n${f.content.slice(0, 4000)}`)
    .join('\n\n');

  const systemInstruction = `És o módulo RAVO REPAIR do RAVO AUTOPILOT.
Analisa o erro de execução (stderr/stdout) e corrige os ficheiros do projeto para que o comando de teste passe com exitCode 0.
Usa apenas Node.js built-ins (node:assert, node:fs, etc.) ou HTML/JS puro. Devolve todos os ficheiros atualizados.`;

  const userPrompt = `Objetivo original: ${params.goal}
Comando de teste: ${params.testCommand}
STDOUT:
${params.stdout || '(vazio)'}
STDERR:
${params.stderr || '(vazio)'}

Ficheiros atuais:
${fileList}`;

  const schema = {
    type: 'object',
    properties: {
      planSummary: { type: 'string' },
      testCommand: { type: 'string' },
      files: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            path: { type: 'string' },
            content: { type: 'string' },
          },
          required: ['path', 'content'],
        },
      },
    },
    required: ['planSummary', 'testCommand', 'files'],
  };

  return runJsonInteraction(
    systemInstruction,
    userPrompt,
    schema,
    GeneratedFilesSchema,
    'high',
  );
}

export async function explainInPortuguese(params: {
  kind: 'code' | 'error' | 'build' | 'architecture';
  subject: string;
  content: string;
}): Promise<string> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Configure a chave em Settings > Secrets para usar o RAVO EXPLAIN com IA.',
    );
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction: `És o RAVO EXPLAIN. Explica código, erros de terminal, logs de build ou arquitetura em português claro e didático, adequado tanto a iniciantes como a programadores.
Regra do RAVO: não traduzas palavras reservadas de linguagens, comandos ou nomes de APIs; mantém o identificador técnico exato e explica o que faz em português.
Estrutura a resposta com: 1) Resumo direto, 2) Causa ou funcionamento detalhado, 3) Próximo passo prático.`,
    input: `Tipo: ${params.kind}\nAssunto: ${params.subject}\n\nConteúdo:\n${params.content.slice(0, 12000)}`,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  return interaction.output_text?.trim() || 'Não foi possível gerar explicação.';
}

export async function runTeamAgent(params: {
  role: 'arquiteto' | 'programador' | 'design' | 'qa' | 'seguranca' | 'documentacao';
  projectName: string;
  question: string;
  files: Array<{ path: string; content: string }>;
}): Promise<string> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Configure a chave em Settings > Secrets para consultar a equipa RAVO TEAM.',
    );
  }

  const roleInstructions: Record<string, string> = {
    arquiteto: 'Especialista em arquitetura modular, separação de responsabilidades e escalabilidade.',
    programador: 'Engenheiro de software focado em código limpo, correção de bugs e performance.',
    design: 'Especialista em UX/UI responsiva para telefone Android e desktop, acessibilidade e clareza em português.',
    qa: 'Engenheiro de qualidade focado em casos de teste, validação de requisitos e prevenção de regressões.',
    seguranca: 'Auditor RAVO SHIELD focado em segredos, validação de entradas, isolamento e proteção de dados.',
    documentacao: 'Redator técnico focado em guias claros em português e portabilidade do projeto.',
  };

  const fileList = params.files
    .slice(0, 10)
    .map((f) => `--- ${f.path} ---\n${f.content.slice(0, 2200)}`)
    .join('\n\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction: `És o agente "${params.role.toUpperCase()}" da equipa RAVO TEAM.
Perfil: ${roleInstructions[params.role]}
Responde em português claro, com recomendações práticas diretamente ligadas aos ficheiros do projeto.`,
    input: `Projeto: ${params.projectName}\nPedido ao agente: ${params.question}\n\nFicheiros:\n${fileList || '(Sem ficheiros)'}`,
    generation_config: { thinking_level: 'medium' },
    store: false,
  });

  return interaction.output_text?.trim() || 'Sem resposta do agente.';
}

export async function analyzeCompatibilityWithAi(params: {
  projectName: string;
  target: ProjectTarget;
  files: Array<{ path: string; content: string }>;
}): Promise<CompatibilityOutput> {
  const fileList = params.files
    .slice(0, 12)
    .map((f) => `--- ${f.path} ---\n${f.content.slice(0, 2000)}`)
    .join('\n\n');

  const schema = {
    type: 'object',
    properties: {
      summary: { type: 'string' },
      overallReady: { type: 'boolean' },
      checks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            area: { type: 'string' },
            status: { type: 'string', enum: ['aprovado', 'aviso', 'falha'] },
            detail: { type: 'string' },
            recommendation: { type: 'string' },
          },
          required: ['area', 'status', 'detail', 'recommendation'],
        },
      },
    },
    required: ['summary', 'overallReady', 'checks'],
  };

  return runJsonInteraction(
    `És o módulo RAVO COMPATIBILITY. Avalia a compatibilidade real dos ficheiros do projeto para Android (ecrã pequeno/toque), Desktop, Node.js/Browser, PWA e Segurança.`,
    `Projeto: ${params.projectName}\nTarget atual: ${params.target}\n\nFicheiros:\n${fileList || '(Sem ficheiros)'}`,
    schema,
    CompatibilitySchema,
    'low',
  );
}

export async function interpretVoiceCommand(transcript: string): Promise<VoiceIntentOutput> {
  const schema = {
    type: 'object',
    properties: {
      intent: {
        type: 'string',
        enum: [
          'criar_projeto',
          'analisar_brain',
          'executar_autopilot',
          'correr_testes',
          'gerar_build',
          'explicar',
          'comando_gamelab',
          'navegar',
        ],
      },
      argument: { type: 'string' },
      replyPt: { type: 'string' },
    },
    required: ['intent', 'argument', 'replyPt'],
  };

  if (!hasGeminiKey()) {
    const lower = transcript.toLowerCase();
    if (lower.includes('custo') || lower.includes('consumo') || lower.includes('segur') || lower.includes('abrir página')) {
      return {
        intent: 'navegar',
        argument: lower.includes('custo')
          ? 'custos'
          : lower.includes('consumo')
            ? 'consumo'
            : lower.includes('segur')
              ? 'seguranca'
              : 'projetos',
        replyPt: 'A abrir a secção pedida.',
      };
    }
    if (lower.includes('autopilot') || lower.includes('construir') || lower.includes('criar calculadora') || lower.includes('criar app')) {
      return {
        intent: 'executar_autopilot',
        argument: transcript,
        replyPt: 'Vou preparar o Autopilot com o seu pedido.',
      };
    }
    if (lower.includes('novo projeto') || lower.includes('criar projeto')) {
      return {
        intent: 'criar_projeto',
        argument: transcript.replace(/novo projeto|criar projeto/gi, '').trim() || transcript,
        replyPt: 'A abrir o painel de projetos para criar um novo projeto.',
      };
    }
    if (lower.includes('unity') || lower.includes('unreal') || lower.includes('gamelab') || lower.includes('compilar android')) {
      return {
        intent: 'comando_gamelab',
        argument: transcript,
        replyPt: 'A enviar comando para o RAVO GAME LAB.',
      };
    }
    if (lower.includes('executar') || lower.includes('correr') || lower.includes('testar') || lower.includes('testes')) {
      return {
        intent: 'correr_testes',
        argument: 'node calculator.test.js',
        replyPt: 'A abrir o terminal para executar os testes do projeto.',
      };
    }
    if (lower.includes('build') || lower.includes('compilar') || lower.includes('entrega') || lower.includes('empacotar')) {
      return {
        intent: 'gerar_build',
        argument: '',
        replyPt: 'A iniciar build e documentação em Builds & Entrega.',
      };
    }
    if (lower.includes('explic')) {
      return {
        intent: 'explicar',
        argument: transcript,
        replyPt: 'A abrir o editor para explicar o código em português.',
      };
    }
    return {
      intent: 'analisar_brain',
      argument: transcript,
      replyPt: 'Vou enviar o comando para análise do RAVO BRAIN.',
    };
  }

  return runJsonInteraction(
    `És o interpretador de voz RAVO VOICE em português. Converte uma instrução falada numa intenção exata do estúdio:
- criar_projeto: abrir criação de novo projeto (argument = nome ou descrição)
- analisar_brain: analisar ideia, documento ou plano de tarefas (argument = texto do pedido)
- executar_autopilot: gerar/reparar código com Autopilot (argument = objetivo completo)
- correr_testes: correr testes/código no sandbox (argument = comando ex: "node calculator.test.js" ou vazio)
- gerar_build: compilar/gerar build do projeto (argument = vazio)
- explicar: explicar erro ou ficheiro no editor (argument = pergunta)
- comando_gamelab: enviar comando para o Unity/Unreal/Godot Game Lab (argument = comando em português)
- navegar: abrir página do estúdio (argument = "projetos" | "consumo" | "seguranca" | "custos")`,
    `Transcrição em português: "${transcript}"`,
    schema,
    VoiceIntentSchema,
    'low',
  );
}

export async function extractPdfWithGemini(base64Data: string, fileName: string): Promise<string> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY necessária para extração inteligente de PDF.');
  }
  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: [
      {
        type: 'document',
        mime_type: 'application/pdf',
        data: base64Data,
      },
      {
        type: 'text',
        text: `Extrai e resume fielmente em português os requisitos técnicos, funcionalidades, decisões, módulos e estrutura do documento "${fileName}".`,
      },
    ],
    generation_config: { thinking_level: 'low' },
    store: false,
  });
  return interaction.output_text?.trim() || 'Sem texto extraído do PDF.';
}

export async function extractImageWithGemini(
  base64Data: string,
  mimeType: string,
  fileName: string,
): Promise<string> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY necessária para análise visual de imagens.');
  }
  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: `Analisa esta imagem ("${fileName}") para engenharia de software em português: descreve a interface, textos visíveis, fluxos, erros ou especificações que o RAVO deve construir ou corrigir.`,
      },
    ],
    generation_config: { thinking_level: 'low' },
    store: false,
  });
  return interaction.output_text?.trim() || 'Imagem recebida.';
}

// Deterministic offline fallbacks aligned with Session 12 (7 scenarios)
function offlineBrainFallback(params: {
  projectName: string;
  prompt: string;
  existingFiles: Array<{ path: string }>;
}): BrainAnalysisOutput {
  const lower = `${params.projectName} ${params.prompt}`.toLowerCase();
  let detectedTarget: ProjectTarget = 'node';
  if (lower.includes('unity') || lower.includes('unreal') || lower.includes('jogo')) {
    detectedTarget = 'unity';
  } else if (lower.includes('android') || lower.includes('apk')) {
    detectedTarget = 'android';
  } else if (lower.includes('python') || lower.includes('.py')) {
    detectedTarget = 'python';
  } else if (
    lower.includes('site') ||
    lower.includes('web') ||
    lower.includes('landing') ||
    lower.includes('todo') ||
    lower.includes('interface')
  ) {
    detectedTarget = 'web';
  }

  return {
    diagnosis: `Análise local (modo offline) para "${params.projectName}". Pedido interpretado: "${params.prompt}". Ficheiros atuais no workspace: ${params.existingFiles.length}.`,
    detectedTarget,
    risks: [
      'Execução em modo offline heurístico; ative o Gemini AI para raciocínio arquitetural completo.',
      'Validar testes automáticos após cada alteração antes da entrega final.',
    ],
    alternatives: [
      'Arquitetura autónoma HTML + Node.js sem dependências externas pesadas (recomendada para prototipagem rápida).',
      'Estrutura modular com testes unitários nativos node:assert.',
    ],
    memoryNote: `Plano inicial gerado em modo offline para objetivo: ${params.prompt.slice(0, 140)}`,
    suggestedTasks: [
      {
        title: 'Estruturar núcleo e lógica principal',
        description: `Implementar a base funcional para: ${params.prompt}`,
        acceptanceCriteria: 'Ficheiros principais gravados no workspace sem erros de sintaxe.',
        priority: 'P0',
        affectedFiles: ['index.js', 'index.html'],
      },
      {
        title: 'Criar suite de testes automáticos',
        description: 'Adicionar testes automatizados executáveis em ambiente isolado.',
        acceptanceCriteria: 'Comando de teste devolve exitCode 0 e stdout OK.',
        priority: 'P0',
        affectedFiles: ['test.js'],
      },
      {
        title: 'Validar build e pacote portátil ZIP',
        description: 'Gerar documentação automática e exportar entrega verificável.',
        acceptanceCriteria: 'REPORT.md e MANIFEST.json incluídos no ZIP.',
        priority: 'P1',
        affectedFiles: ['README.md', 'REPORT.md'],
      },
    ],
  };
}

export function offlineAutopilotScenario(goal: string): GeneratedFilesOutput {
  const g = goal.toLowerCase();

  if (g.includes('calculadora') || g.includes('soma') || g.includes('calculator')) {
    return {
      planSummary: 'Cenário offline (calculator): criar módulo calculator.js, package.json e calculator.test.js.',
      testCommand: 'node calculator.test.js',
      files: [
        {
          path: 'package.json',
          content: JSON.stringify({ name: 'ravo-calculator', version: '1.0.0', scripts: { test: 'node calculator.test.js' } }, null, 2),
        },
        {
          path: 'calculator.js',
          content: `function add(a, b) {\n  return Number(a) + Number(b);\n}\nfunction subtract(a, b) {\n  return Number(a) - Number(b);\n}\nmodule.exports = { add, subtract, somar: add, subtrair: subtract };\n`,
        },
        {
          path: 'calculator.test.js',
          content: `const assert = require('node:assert');\nconst { add, subtract } = require('./calculator.js');\nassert.strictEqual(add(2, 3), 5);\nassert.strictEqual(subtract(9, 4), 5);\nconsole.log('OK');\n`,
        },
      ],
    };
  }

  if (g.includes('todo') || g.includes('tarefa') || g.includes('checklist')) {
    return {
      planSummary: 'Cenário offline (todo): criar aplicação web de lista de tarefas em index.html + test.js.',
      testCommand: 'node test.js',
      files: [
        {
          path: 'index.html',
          content: `<!DOCTYPE html><html lang="pt"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lista de Tarefas RAVO</title><style>body{font-family:system-ui;max-width:600px;margin:2rem auto;padding:0 1rem;background:#f8fafc}button{background:#047857;color:#fff;border:0;padding:10px 14px;border-radius:8px;cursor:pointer}input{padding:10px;border:1px solid #cbd5e1;border-radius:8px;width:70%}</style></head><body><h1>Checklist RAVO</h1><input id="t" placeholder="Nova tarefa"><button onclick="add()">Adicionar</button><ul id="l"></ul><script>function add(){const v=document.getElementById('t').value.trim();if(!v)return;const li=document.createElement('li');li.textContent=v;document.getElementById('l').appendChild(li);document.getElementById('t').value='';}</script></body></html>`,
        },
        {
          path: 'test.js',
          content: `const fs = require('node:fs');\nconst assert = require('node:assert');\nconst html = fs.readFileSync('index.html', 'utf8');\nassert.ok(html.includes('Checklist RAVO'));\nconsole.log('OK');\n`,
        },
      ],
    };
  }

  if (g.includes('landing') || g.includes('página') || g.includes('pagina') || g.includes('site')) {
    return {
      planSummary: 'Cenário offline (landing): criar página de apresentação responsiva em português + test.js.',
      testCommand: 'node test.js',
      files: [
        {
          path: 'index.html',
          content: `<!DOCTYPE html><html lang="pt"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Produto Digital RAVO</title><style>body{font-family:system-ui;margin:0;color:#0f172a;background:#fff}header{padding:48px 24px;max-width:960px;margin:0 auto}h1{font-size:36px;margin:0 0 12px}p{color:#475569;font-size:18px;max-width:60ch}.cta{display:inline-block;margin-top:16px;background:#047857;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600}</style></head><body><header><h1>Transforme ideias em produtos reais</h1><p>Página responsiva criada automaticamente em português no RAVO STUDIO.</p><a class="cta" href="#comecar">Começar agora</a></header></body></html>`,
        },
        {
          path: 'test.js',
          content: `const fs = require('node:fs');\nconst assert = require('node:assert');\nconst html = fs.readFileSync('index.html', 'utf8');\nassert.ok(html.includes('<html lang="pt">'));\nconsole.log('OK');\n`,
        },
      ],
    };
  }

  if (g.includes('api') || g.includes('rest') || g.includes('endpoint')) {
    return {
      planSummary: 'Cenário offline (api): criar servidor HTTP nativo Node.js em server.js + test.js.',
      testCommand: 'node test.js',
      files: [
        {
          path: 'package.json',
          content: JSON.stringify({ name: 'ravo-api', version: '1.0.0', scripts: { start: 'node server.js', test: 'node test.js' } }, null, 2),
        },
        {
          path: 'server.js',
          content: `const http = require('node:http');\nfunction createApp() {\n  return http.createServer((req, res) => {\n    res.setHeader('Content-Type', 'application/json');\n    if (req.url === '/health') return res.end(JSON.stringify({ ok: true }));\n    res.end(JSON.stringify({ message: 'API RAVO ativa' }));\n  });\n}\nmodule.exports = { createApp };\nif (require.main === module) createApp().listen(4100);\n`,
        },
        {
          path: 'test.js',
          content: `const assert = require('node:assert');\nconst { createApp } = require('./server.js');\nassert.strictEqual(typeof createApp, 'function');\nconsole.log('OK');\n`,
        },
      ],
    };
  }

  if (g.includes('cli') || g.includes('linha de comando')) {
    return {
      planSummary: 'Cenário offline (cli): criar utilitário CLI Node.js + test.js.',
      testCommand: 'node test.js',
      files: [
        {
          path: 'package.json',
          content: JSON.stringify({ name: 'ravo-cli', version: '1.0.0', scripts: { test: 'node test.js' } }, null, 2),
        },
        {
          path: 'cli.js',
          content: `function formatGreeting(nome) {\n  return 'Olá, ' + (nome || 'RAVO') + '!';\n}\nmodule.exports = { formatGreeting };\nif (require.main === module) console.log(formatGreeting(process.argv[2]));\n`,
        },
        {
          path: 'test.js',
          content: `const assert = require('node:assert');\nconst { formatGreeting } = require('./cli.js');\nassert.strictEqual(formatGreeting('Portugal'), 'Olá, Portugal!');\nconsole.log('OK');\n`,
        },
      ],
    };
  }

  if (g.includes('hello') || g.includes('olá') || g.includes('ola')) {
    return {
      planSummary: 'Cenário offline (hello): criar index.js de saudação verificável.',
      testCommand: 'node index.js',
      files: [
        {
          path: 'index.js',
          content: `console.log('Olá do RAVO STUDIO! Execução concluída com sucesso. OK');\n`,
        },
      ],
    };
  }

  return {
    planSummary: 'Cenário offline (generic): criar módulo index.js executável com verificação.',
    testCommand: 'node index.js',
    files: [
      {
        path: 'index.js',
        content: `// Objetivo: ${goal.replace(/\n/g, ' ')}\nconst assert = require('node:assert');\nfunction executar() {\n  return { status: 'OK', mensagem: 'Projeto inicializado em português no RAVO STUDIO.' };\n}\nconst res = executar();\nassert.strictEqual(res.status, 'OK');\nconsole.log('OK:', res.mensagem);\n`,
      },
    ],
  };
}

export async function runAssistantChat(params: {
  mode: 'chat' | 'reasoning';
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  projectContext?: string;
}): Promise<{
  reply: string;
  thinkingSummary?: string;
  nextAction?: string;
  model: string;
  latencyMs: number;
}> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Ative a chave para usar o Assistente IA em tempo real.',
    );
  }
  const model = params.mode === 'reasoning' ? 'gemini-4-carbon' : 'gemini-helium';
  const started = Date.now();
  const historyText = (params.history ?? [])
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Utilizador' : 'RAVO'}: ${m.content.slice(0, 1500)}`)
    .join('\n\n');

  const systemInstruction =
    params.mode === 'reasoning'
      ? `És o RAVO ASSISTANT em modo Raciocínio Profundo. Analisa problemas de engenharia, arquitetura, segurança ou jogos passo a passo em português claro (Portugal).
Formata obrigatoriamente a resposta usando exatamente estes 3 marcadores:
[RACIOCINIO]
Resumo curto dos passos lógicos e trade-offs considerados (3 a 5 linhas).
[RESPOSTA]
Resposta clara, direta e técnica com APIs/comandos preservados.
[PROXIMO_PASSO]
Uma única ação prática recomendada para executar a seguir.`
      : `És o RAVO ASSISTANT, copiloto técnico direto e prestável em português (Portugal).
Responde de forma clara, objetiva e prática. Nunca inventes testes ou execuções que não fizeste.`;

  const input = [
    params.projectContext ? `Contexto do projeto selecionado:\n${params.projectContext}` : '',
    historyText ? `Histórico recente:\n${historyText}` : '',
    `Pedido atual:\n${params.message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input,
    generation_config: {
      thinking_level: params.mode === 'reasoning' ? 'high' : 'low',
    },
    store: false,
  });

  const raw = interaction.output_text?.trim() || 'Não foi possível obter resposta do modelo.';
  if (params.mode === 'reasoning' && raw.includes('[RESPOSTA]')) {
    const thinkMatch = raw.match(/\[RACIOCINIO\]([\s\S]*?)(?=\[RESPOSTA\]|$)/i);
    const replyMatch = raw.match(/\[RESPOSTA\]([\s\S]*?)(?=\[PROXIMO_PASSO\]|$)/i);
    const nextMatch = raw.match(/\[PROXIMO_PASSO\]([\s\S]*)$/i);
    return {
      reply: replyMatch?.[1]?.trim() || raw,
      thinkingSummary: thinkMatch?.[1]?.trim() || undefined,
      nextAction: nextMatch?.[1]?.trim() || undefined,
      model,
      latencyMs: Date.now() - started,
    };
  }

  return {
    reply: raw,
    model,
    latencyMs: Date.now() - started,
  };
}

export async function translateTechnicalText(params: {
  text: string;
  direction: 'en-to-pt' | 'pt-to-en';
}): Promise<{ translated: string; model: string; latencyMs: number }> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Configure a chave para traduzir com IA.',
    );
  }
  const started = Date.now();
  const targetLang = params.direction === 'en-to-pt' ? 'português (Portugal)' : 'inglês técnico';
  const model = 'gemini-helium';

  const interaction = await ai.interactions.create({
    model,
    system_instruction: `És o Tradutor Técnico Zero-Ads do RAVO STUDIO. Traduz fielmente para ${targetLang}.
REGRAS OBRIGATÓRIAS:
- Preserva intactos todos os blocos de código, código inline, nomes de ficheiros, caminhos, comandos CLI, flags, variáveis, URLs e identificadores de APIs.
- Sem anúncios, sem rodeios, sem comentários extra fora da tradução.`,
    input: params.text.slice(0, 15000),
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  return {
    translated: interaction.output_text?.trim() || '',
    model,
    latencyMs: Date.now() - started,
  };
}

const GameIdeaSchema = z.object({
  title: z.string(),
  elevatorPitch: z.string(),
  coreLoop: z.array(z.string()),
  recommendedEngine: z.string(),
  engineReason: z.string(),
  mvpModules: z.array(
    z.object({
      name: z.string(),
      priority: z.enum(['P0', 'P1', 'P2']),
      description: z.string(),
    }),
  ),
  risks: z.array(z.string()),
  firstPlayableMilestone: z.string(),
});

export type GameIdeaOutput = z.infer<typeof GameIdeaSchema>;

export async function decomposeGameIdeaWithAi(params: {
  idea: string;
  platforms: string;
  scope: 'prototipo' | 'indie' | 'ambicioso';
}): Promise<GameIdeaOutput> {
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      elevatorPitch: { type: 'string' },
      coreLoop: { type: 'array', items: { type: 'string' } },
      recommendedEngine: { type: 'string' },
      engineReason: { type: 'string' },
      mvpModules: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            priority: { type: 'string', enum: ['P0', 'P1', 'P2'] },
            description: { type: 'string' },
          },
          required: ['name', 'priority', 'description'],
        },
      },
      risks: { type: 'array', items: { type: 'string' } },
      firstPlayableMilestone: { type: 'string' },
    },
    required: [
      'title',
      'elevatorPitch',
      'coreLoop',
      'recommendedEngine',
      'engineReason',
      'mvpModules',
      'risks',
      'firstPlayableMilestone',
    ],
  };

  return runJsonInteraction(
    `És o Arquiteto do RAVO Game Ecosystem v1.0. Decompõe uma ideia de jogo original (nunca copies IP protegida) num plano técnico realista e honesto em português.`,
    `Ideia: ${params.idea}\nPlataformas: ${params.platforms}\nEscala: ${params.scope}`,
    schema,
    GameIdeaSchema,
    'medium',
  );
}
