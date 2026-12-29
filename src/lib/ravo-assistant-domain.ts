export type HonestyLabel = 'based_on_local' | 'suggestion' | 'planned_not_implemented';

export interface HonestyBadgeMeta {
  code: HonestyLabel;
  labelPt: string;
  labelEn: string;
  descriptionPt: string;
}

export const HONESTY_LABELS: Record<HonestyLabel, HonestyBadgeMeta> = {
  based_on_local: {
    code: 'based_on_local',
    labelPt: 'Baseado em dados locais',
    labelEn: 'Based on local data',
    descriptionPt: 'Resultado calculado a partir de ficheiros, tarefas ou registos reais do teu workspace.',
  },
  suggestion: {
    code: 'suggestion',
    labelPt: 'Sugestão',
    labelEn: 'Suggestion',
    descriptionPt: 'Proposta de engenharia para decisão humana antes de aplicar alterações.',
  },
  planned_not_implemented: {
    code: 'planned_not_implemented',
    labelPt: 'Planeado, não implementado',
    labelEn: 'Planned, not implemented',
    descriptionPt: 'Capacidade desenhada na arquitetura mas ainda não ativa em produção real.',
  },
};

export function honestyLabelFor(code: HonestyLabel): HonestyBadgeMeta {
  return HONESTY_LABELS[code];
}

export type PlanRisk = 'low' | 'medium' | 'high';

export interface PlanOption {
  id: string;
  code: 'A' | 'B' | 'C' | 'A+B';
  title: string;
  scope: string;
  estimatedQuota: number;
  risk: PlanRisk;
  dependencies: string[];
  honestyLabel: HonestyLabel;
  steps: string[];
}

export interface ProactiveSuggestion {
  id: string;
  projectId: string;
  projectName: string;
  reasonCode: 'no_tasks' | 'no_test_task' | 'in_recovery';
  title: string;
  description: string;
  suggestedTaskTitle: string;
  suggestedTaskPriority: 'P0' | 'P1' | 'P2';
  honestyLabel: HonestyLabel;
}

export interface ProjectSnapshotLike {
  id: string;
  name: string;
  status: 'ativo' | 'em_recuperacao' | 'entregue';
  taskCount?: number;
  doneTaskCount?: number;
  fileCount?: number;
}

export interface TimelineStep {
  id: 'read' | 'analyze' | 'options' | 'done';
  labelPt: string;
  status: 'pending' | 'active' | 'done';
}

export function generatePlanOptions(goal: string, projectName?: string): PlanOption[] {
  const cleanGoal = goal.trim() || 'Evoluir o projeto atual';
  const contextSuffix = projectName ? ` em "${projectName}"` : '';

  return [
    {
      id: 'opt-conservador',
      code: 'A',
      title: 'Conservador — Correção Mínima Segura',
      scope: `Aplicar o ajuste essencial para "${cleanGoal}"${contextSuffix} sem alterar a arquitetura existente.`,
      estimatedQuota: 1,
      risk: 'low',
      dependencies: ['Nenhuma dependência nova', 'Requer apenas revisão local'],
      honestyLabel: 'suggestion',
      steps: [
        'Rever ficheiros diretamente envolvidos no pedido',
        'Aplicar alteração localizada mantendo contratos atuais',
        'Validar comportamento com testes existentes',
      ],
    },
    {
      id: 'opt-equilibrado',
      code: 'B',
      title: 'Equilibrado — Qualidade + Testes',
      scope: `Resolver "${cleanGoal}"${contextSuffix} com refatoração leve, validação de entradas e testes unitários.`,
      estimatedQuota: 2,
      risk: 'medium',
      dependencies: ['Suite de testes local', 'Atualização de documentação curta'],
      honestyLabel: 'suggestion',
      steps: [
        'Separar regra pura de domínio da interface',
        'Implementar validação explícita e tratamento de erros PT',
        'Adicionar testes automáticos e validar build',
      ],
    },
    {
      id: 'opt-ambicioso',
      code: 'C',
      title: 'Ambicioso — Módulo Completo Escalável',
      scope: `Estruturar uma solução completa para "${cleanGoal}"${contextSuffix} preparada para Android, desktop e auditoria.`,
      estimatedQuota: 4,
      risk: 'high',
      dependencies: ['Revisão de arquitetura', 'Verificação móvel (390px)', 'Auditoria pré-entrega'],
      honestyLabel: 'suggestion',
      steps: [
        'Desenhar contrato completo e estados de erro/offline',
        'Implementar backend + UI responsiva PT/EN',
        'Cobrir fluxos críticos com testes e auditoria Zero-Ads',
      ],
    },
  ];
}

export function combinePlanOptions(optA: PlanOption, optB: PlanOption): PlanOption {
  const riskOrder: Record<PlanRisk, number> = { low: 1, medium: 2, high: 3 };
  const highestRisk: PlanRisk = riskOrder[optA.risk] >= riskOrder[optB.risk] ? optA.risk : optB.risk;
  const deps = Array.from(new Set([...optA.dependencies, ...optB.dependencies]));
  const steps = Array.from(new Set([...optA.steps, ...optB.steps]));

  return {
    id: `combo-${optA.id}-${optB.id}`,
    code: 'A+B',
    title: `Combinado (${optA.code} + ${optB.code})`,
    scope: `Junta a segurança de "${optA.title}" com os ganhos de "${optB.title}".`,
    estimatedQuota: optA.estimatedQuota + optB.estimatedQuota,
    risk: highestRisk,
    dependencies: deps,
    honestyLabel: 'suggestion',
    steps,
  };
}

export function detectProactiveSuggestions(projects: ProjectSnapshotLike[]): ProactiveSuggestion[] {
  const suggestions: ProactiveSuggestion[] = [];

  for (const p of projects) {
    const taskCount = p.taskCount ?? 0;
    const fileCount = p.fileCount ?? 0;

    if (p.status === 'em_recuperacao') {
      suggestions.push({
        id: `proactive-recovery-${p.id}`,
        projectId: p.id,
        projectName: p.name,
        reasonCode: 'in_recovery',
        title: `Projeto em recuperação: ${p.name}`,
        description: `Este projeto tem ${fileCount} ficheiro(s) no workspace e está marcado em recuperação.`,
        suggestedTaskTitle: `Validar arranque e integridade dos ficheiros em ${p.name}`,
        suggestedTaskPriority: 'P0',
        honestyLabel: 'based_on_local',
      });
    } else if (taskCount === 0) {
      suggestions.push({
        id: `proactive-notasks-${p.id}`,
        projectId: p.id,
        projectName: p.name,
        reasonCode: 'no_tasks',
        title: `Sem tarefas registadas em ${p.name}`,
        description: 'Criar um plano inicial ajuda o Autopilot e reduz desperdício de quota.',
        suggestedTaskTitle: `Definir requisitos mínimos e plano de testes para ${p.name}`,
        suggestedTaskPriority: 'P1',
        honestyLabel: 'based_on_local',
      });
    } else if (p.doneTaskCount === 0 && taskCount > 0) {
      suggestions.push({
        id: `proactive-tests-${p.id}`,
        projectId: p.id,
        projectName: p.name,
        reasonCode: 'no_test_task',
        title: `Nenhuma tarefa concluída em ${p.name}`,
        description: `Existem ${taskCount} tarefa(s) abertas. Vale confirmar critérios de teste antes de avançar.`,
        suggestedTaskTitle: `Executar verificação de testes base em ${p.name}`,
        suggestedTaskPriority: 'P1',
        honestyLabel: 'based_on_local',
      });
    }

    if (suggestions.length >= 4) break;
  }

  return suggestions;
}

export function buildTimelineSteps(stage: 'idle' | 'read' | 'analyze' | 'options' | 'done'): TimelineStep[] {
  const order: Array<{ id: TimelineStep['id']; labelPt: string }> = [
    { id: 'read', labelPt: 'A ler workspace e contexto local' },
    { id: 'analyze', labelPt: 'A analisar riscos e dependências' },
    { id: 'options', labelPt: 'A gerar opções de plano (A / B / C)' },
    { id: 'done', labelPt: 'Pronto para decisão humana' },
  ];

  const rank: Record<string, number> = { idle: -1, read: 0, analyze: 1, options: 2, done: 4 };
  const current = rank[stage] ?? -1;

  return order.map((item, idx) => ({
    ...item,
    status: idx < current ? 'done' : idx === current ? 'active' : 'pending',
  }));
}
