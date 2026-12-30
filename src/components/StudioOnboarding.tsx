import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Compass,
  GitBranch,
  Play,
  Sparkles,
  X,
} from 'lucide-react';

const ONBOARDING_STORAGE_KEY = 'ravo_studio_onboarding_v1';

interface OnboardingState {
  tourDismissed: boolean;
  visitedAssistant: boolean;
  exportedOnce: boolean;
}

const DEFAULT_STATE: OnboardingState = {
  tourDismissed: false,
  visitedAssistant: false,
  exportedOnce: false,
};

function readState(): OnboardingState {
  try {
    const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return {
      tourDismissed: Boolean(parsed.tourDismissed),
      visitedAssistant: Boolean(parsed.visitedAssistant),
      exportedOnce: Boolean(parsed.exportedOnce),
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function writeState(next: OnboardingState): void {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function markOnboardingExported(): void {
  const cur = readState();
  if (!cur.exportedOnce) {
    writeState({ ...cur, exportedOnce: true });
  }
}

interface StudioOnboardingProps {
  localOnlyMode: boolean;
  projectCount: number;
  totalFiles: number;
  totalTasks: number;
  openTourSignal: number;
  onCreateProject: () => void;
  onImportFile: () => void;
  onExportBackup: () => void;
  onNavigate?: (to: string) => void;
  onOpenFirstProject?: () => void;
}

interface TourStep {
  stepNumber: string;
  eyebrow: string;
  title: string;
  body: string;
  highlight: string;
  ctaLabel: string;
  onCta: () => void;
}

export function StudioOnboarding({
  localOnlyMode,
  projectCount,
  totalFiles,
  totalTasks,
  openTourSignal,
  onCreateProject,
  onImportFile,
  onExportBackup,
  onNavigate,
  onOpenFirstProject,
}: StudioOnboardingProps) {
  const [state, setState] = useState<OnboardingState>(() => readState());
  const [tourOpen, setTourOpen] = useState<boolean>(() => !readState().tourDismissed);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (openTourSignal > 0) {
      setStepIdx(0);
      setTourOpen(true);
    }
  }, [openTourSignal]);

  const update = (patch: Partial<OnboardingState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      writeState(next);
      return next;
    });
  };

  const closeTour = () => {
    setTourOpen(false);
    update({ tourDismissed: true });
  };

  const handleGoAssistant = (tab: 'planner' | 'translator') => {
    update({ visitedAssistant: true });
    onNavigate?.(`/assistant?tab=${tab}`);
  };

  const handleExportAction = () => {
    update({ exportedOnce: true });
    onExportBackup();
  };

  const steps: TourStep[] = [
    {
      stepNumber: '01',
      eyebrow: 'Receção RAVO STUDIO',
      title: 'Um espaço simples para tirar as tuas ideias do papel',
      body: localOnlyMode
        ? 'Estás a usar o RAVO STUDIO diretamente no teu dispositivo. Tudo o que crias, carregas ou escreves fica guardado aqui — sem precisar de conta nem de servidor externo.'
        : 'Estás ligado ao servidor do RAVO STUDIO. Podes criar projetos, importar ficheiros, organizar tarefas e executar testes num só lugar.',
      highlight:
        'Começa sempre pelo essencial: um projeto com nome claro e o primeiro ficheiro ou tarefa.',
      ctaLabel: projectCount > 0 && onOpenFirstProject ? 'Abrir o meu projeto' : 'Criar primeiro projeto',
      onCta: () => {
        if (projectCount > 0 && onOpenFirstProject) {
          onOpenFirstProject();
        } else {
          onCreateProject();
        }
      },
    },
    {
      stepNumber: '02',
      eyebrow: 'Armazenamento do telefone',
      title: 'Carrega ficheiros reais direto do teu telemóvel',
      body: 'Podes importar PDF, ZIP, DOCX, imagens, código ou notas (.txt / .md) e até restaurar backups JSON antigos. O ficheiro original fica guardado dentro do projeto para poderes consultar ou descarregar quando quiseres.',
      highlight:
        'Dica: se escolheres um backup JSON do RAVO, a app restaura o projeto completo automaticamente.',
      ctaLabel: 'Carregar ficheiro agora',
      onCta: onImportFile,
    },
    {
      stepNumber: '03',
      eyebrow: 'Planeamento & organização',
      title: 'Organiza tarefas, notas e compara soluções antes de agir',
      body: 'Dentro de cada projeto podes acompanhar tarefas por prioridade e guardar decisões. No separador Assistente tens o Planeador Multi-Solução (compara opções A, B e C) e o Glossário Técnico PT ↔ EN offline.',
      highlight:
        'Tudo foi pensado para ler e usar confortavelmente no telemóvel com uma mão.',
      ctaLabel: 'Abrir Planeador Multi-Solução',
      onCta: () => handleGoAssistant('planner'),
    },
    {
      stepNumber: '04',
      eyebrow: 'Segurança & exportação',
      title: 'O teu trabalho é sempre teu — exporta em 1 toque',
      body: 'A qualquer momento podes descarregar um Backup JSON completo (para guardar ou passar para outro dispositivo) ou um Dossiê Markdown pronto para abrir, imprimir ou partilhar.',
      highlight:
        'Faz uma cópia de segurança sempre que adicionares ficheiros ou decisões importantes.',
      ctaLabel: 'Exportar cópia agora',
      onCta: handleExportAction,
    },
  ];

  const checklist = [
    {
      id: 'project',
      done: projectCount > 0,
      title: 'Criar ou importar um projeto',
      detail:
        projectCount > 0
          ? `${projectCount} projeto(s) pronto(s) no painel.`
          : 'Comece um projeto novo em poucos segundos.',
      actionLabel: projectCount > 0 ? 'Novo' : 'Criar',
      onAction: onCreateProject,
    },
    {
      id: 'files',
      done: totalFiles > 0 || totalTasks > 0,
      title: 'Adicionar um ficheiro ou tarefa',
      detail:
        totalFiles > 0 || totalTasks > 0
          ? `${totalFiles} ficheiro(s) · ${totalTasks} tarefa(s) registada(s).`
          : 'Carregue algo do telefone ou crie a primeira tarefa.',
      actionLabel: 'Carregar',
      onAction: onImportFile,
    },
    {
      id: 'assistant',
      done: state.visitedAssistant,
      title: 'Explorar Planeador ou Glossário',
      detail: state.visitedAssistant
        ? 'Ferramentas de planeamento já exploradas.'
        : 'Compare planos A/B/C ou pesquise termos técnicos PT ↔ EN.',
      actionLabel: 'Abrir',
      onAction: () => handleGoAssistant('planner'),
    },
    {
      id: 'export',
      done: state.exportedOnce,
      title: 'Guardar uma exportação de segurança',
      detail: state.exportedOnce
        ? 'Já guardaste uma cópia de segurança.'
        : 'Descarregue um Backup JSON ou Dossiê legível.',
      actionLabel: 'Exportar',
      onAction: handleExportAction,
    },
  ];

  const doneCount = checklist.filter((item) => item.done).length;
  const pct = Math.round((doneCount / checklist.length) * 100);
  const currentStep = steps[stepIdx];

  return (
    <div className="space-y-4">
      {/* Guided Interactive Walkthrough */}
      {tourOpen ? (
        <section
          aria-label="Introdução guiada ao RAVO STUDIO"
          className="rounded-2xl border border-cyan-500/35 bg-white p-4 shadow-xs sm:p-5 dark:border-[#00E5FF]/30 dark:bg-[#0F1A2E]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  Passo {currentStep.stepNumber} de 0{steps.length} · {currentStep.eyebrow}
                </span>
              </div>
              <h2 className="font-display mt-1 text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
                {currentStep.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={closeTour}
              aria-label="Fechar introdução guiada"
              className="flex min-h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-[#0B1220]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {currentStep.body}
          </p>

          <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-[#0B1220] dark:text-slate-300">
            {currentStep.highlight}
          </p>

          {/* Step progress indicators */}
          <div className="mt-4 flex items-center gap-1.5" role="tablist" aria-label="Etapas do guia">
            {steps.map((s, idx) => (
              <button
                key={s.stepNumber}
                type="button"
                role="tab"
                aria-selected={idx === stepIdx}
                aria-label={`Ir para passo ${idx + 1}: ${s.title}`}
                onClick={() => setStepIdx(idx)}
                className={`h-2 flex-1 rounded-full transition ${
                  idx === stepIdx
                    ? 'bg-cyan-700 dark:bg-[#00E5FF]'
                    : idx < stepIdx
                      ? 'bg-cyan-400/60 dark:bg-[#00E5FF]/40'
                      : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={currentStep.onCta}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-4 text-sm font-bold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:text-[#0B1220] dark:hover:bg-cyan-300"
            >
              <Play className="h-4 w-4" />
              {currentStep.ctaLabel}
            </button>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Anterior
              </button>

              {stepIdx < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-900 bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  Próximo
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={closeTour}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Concluir guia
                </button>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* Onboarding Progress Checklist */}
      {doneCount < checklist.length || tourOpen ? (
        <section
          aria-label="Primeiros passos"
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Primeiros Passos
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Concluíste {doneCount} de {checklist.length} etapas essenciais para dominar o estúdio.
              </p>
            </div>
            <span className="tabular-nums font-mono text-xs font-bold text-cyan-700 dark:text-[#00E5FF]">
              {pct}% pronto
            </span>
          </div>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-[#0B1220]">
            <div
              className="h-full rounded-full bg-cyan-700 transition-all duration-300 dark:bg-[#00E5FF]"
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {checklist.map((item) => (
              <div
                key={item.id}
                className={`flex items-start gap-3 rounded-xl border p-3 ${
                  item.done
                    ? 'border-emerald-300/60 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                    : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#0B1220]'
                }`}
              >
                {item.done ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-400 dark:text-slate-600" />
                )}
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-semibold ${
                      item.done
                        ? 'text-emerald-900 dark:text-emerald-200'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{item.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={item.onAction}
                  className="min-h-9 shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-slate-200"
                >
                  {item.actionLabel}
                </button>
              </div>
            ))}
          </div>

          {onNavigate ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Explorar:
              </span>
              <button
                type="button"
                onClick={() => handleGoAssistant('planner')}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <GitBranch className="h-3.5 w-3.5 text-cyan-700 dark:text-[#00E5FF]" />
                Multi-Solução
              </button>
              <button
                type="button"
                onClick={() => handleGoAssistant('translator')}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <BookOpen className="h-3.5 w-3.5 text-amber-700 dark:text-[#E6C26E]" />
                Glossário Offline
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/roadmap')}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
              >
                <Compass className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                Mapa de Capacidades
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
