import type { ProjectEnvironment } from '../types.ts';

export interface EnvironmentMeta {
  id: ProjectEnvironment;
  label: string;
  short: string;
  description: string;
  dotClass: string;
  textClass: string;
  edgeClass: string;
  borderClass: string;
  activeButtonClass: string;
}

export const ENVIRONMENT_ORDER: ProjectEnvironment[] = [
  'desenvolvimento',
  'testes',
  'producao',
];

export const ENVIRONMENT_META: Record<ProjectEnvironment, EnvironmentMeta> = {
  desenvolvimento: {
    id: 'desenvolvimento',
    label: 'Desenvolvimento',
    short: 'DEV',
    description: 'Iteração rápida, edição e prototipagem.',
    dotClass: 'bg-[#00E5FF] shadow-[0_0_8px_rgba(0,229,255,0.65)]',
    textClass: 'text-cyan-700 dark:text-[#00E5FF]',
    edgeClass: 'border-t-[#00E5FF]',
    borderClass: 'border-cyan-500/40 dark:border-[#00E5FF]/40',
    activeButtonClass:
      'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-[#00E5FF]/60 dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]',
  },
  testes: {
    id: 'testes',
    label: 'Testes',
    short: 'TESTE',
    description: 'Verificação, QA e auditoria pré-entrega.',
    dotClass: 'bg-[#E6C26E] shadow-[0_0_8px_rgba(230,194,110,0.6)]',
    textClass: 'text-amber-700 dark:text-[#E6C26E]',
    edgeClass: 'border-t-[#E6C26E]',
    borderClass: 'border-amber-500/40 dark:border-[#E6C26E]/40',
    activeButtonClass:
      'border-amber-500 bg-amber-50 text-amber-900 dark:border-[#E6C26E]/60 dark:bg-[#E6C26E]/15 dark:text-[#E6C26E]',
  },
  producao: {
    id: 'producao',
    label: 'Produção',
    short: 'PROD',
    description: 'Versão controlada pronta para entrega.',
    dotClass: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    edgeClass: 'border-t-emerald-500',
    borderClass: 'border-emerald-500/40 dark:border-emerald-500/40',
    activeButtonClass:
      'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500/60 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
};

export function resolveEnvironment(env?: ProjectEnvironment): ProjectEnvironment {
  if (env === 'testes' || env === 'producao' || env === 'desenvolvimento') {
    return env;
  }
  return 'desenvolvimento';
}

export function EnvironmentIndicator({
  environment,
  compact = false,
}: {
  environment?: ProjectEnvironment;
  compact?: boolean;
}) {
  const meta = ENVIRONMENT_META[resolveEnvironment(environment)];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider ${meta.textClass}`}>
      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      <span>{compact ? meta.short : meta.label}</span>
    </span>
  );
}
