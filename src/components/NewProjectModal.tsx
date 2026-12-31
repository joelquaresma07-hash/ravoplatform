import React, { useEffect, useState } from 'react';
import {
  Cpu,
  FolderPlus,
  Gamepad2,
  Laptop,
  LayoutGrid,
  Monitor,
  Server,
  Smartphone,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  addLocalMemory,
  addLocalTask,
  createLocalProject,
  importDeviceFileToLocalProject,
} from '../lib/localWorkspace.ts';
import { buildStarterFilesForTemplate } from '../lib/templateStarterFiles.ts';
import {
  ENVIRONMENT_META,
  ENVIRONMENT_ORDER,
} from './EnvironmentBadge.tsx';
import type {
  ProjectEnvironment,
  ProjectSummary,
  ProjectTarget,
  ProjectTemplateId,
  WorkMode,
} from '../types.ts';

type PlatformFilter = 'all' | 'android' | 'desktop';

interface QuickTemplate {
  id: string;
  platform: 'android' | 'desktop' | 'both';
  title: string;
  badge: string;
  description: string;
  defaultName: string;
  defaultGoal: string;
  templateId: ProjectTemplateId;
  target: ProjectTarget;
  isRescue?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  starterTasks: Array<{ title: string; priority: 'P0' | 'P1' | 'P2' }>;
  starterNote: string;
}

const QUICK_TEMPLATES: QuickTemplate[] = [
  {
    id: 'android-pwa',
    platform: 'android',
    title: 'App Android (PWA)',
    badge: 'Android / Móvel',
    description: 'Aplicação instalável no telemóvel, pensada para toque e uso offline.',
    defaultName: 'App Android PWA',
    defaultGoal: 'Criar uma aplicação móvel leve, instalável no Android e pronta para funcionar offline.',
    templateId: 'pwa',
    target: 'android',
    icon: Smartphone,
    starterTasks: [
      { title: 'Definir ecrãs principais para uso com uma mão', priority: 'P0' },
      { title: 'Configurar ícone, nome curto e modo offline', priority: 'P1' },
      { title: 'Testar navegação e leitura no telemóvel', priority: 'P1' },
    ],
    starterNote: 'Foco em botões com altura mínima de 44px, boa leitura ao sol/escuro e carregamento rápido em redes móveis.',
  },
  {
    id: 'android-game',
    platform: 'android',
    title: 'Jogo Móvel 2D',
    badge: 'Android / Jogo',
    description: 'Base leve para prototipar mecânicas, ecrãs e regras de um jogo móvel.',
    defaultName: 'Novo Jogo Móvel',
    defaultGoal: 'Estruturar o ciclo principal, controlos de toque e primeiro nível jogável.',
    templateId: 'game-html5',
    target: 'unity',
    icon: Gamepad2,
    starterTasks: [
      { title: 'Escrever o objetivo principal e regras em 5 linhas', priority: 'P0' },
      { title: 'Mapear controlos de toque confortáveis', priority: 'P1' },
      { title: 'Registar referências visuais e áudio', priority: 'P2' },
    ],
    starterNote: 'Começa pelo protótipo jogável mais simples possível antes de investir em arte final ou múltiplos níveis.',
  },
  {
    id: 'android-rescue',
    platform: 'android',
    title: 'Recuperar Ficheiros do Telefone',
    badge: 'Android / Rescue',
    description: 'Reúne PDFs, ZIPs, código ou documentos guardados no armazenamento móvel.',
    defaultName: 'Projeto em Recuperação',
    defaultGoal: 'Organizar ficheiros antigos do telefone, identificar pendências e preparar a próxima entrega.',
    templateId: 'blank',
    target: 'android',
    isRescue: true,
    icon: Wrench,
    starterTasks: [
      { title: 'Carregar os ficheiros do armazenamento do telefone', priority: 'P0' },
      { title: 'Listar o que já funciona e o que precisa correção', priority: 'P1' },
      { title: 'Exportar backup JSON limpo após organizar', priority: 'P2' },
    ],
    starterNote: 'Usa o separador Ficheiros dentro do projeto para anexar documentos, imagens, código ou ZIPs originais.',
  },
  {
    id: 'desktop-web',
    platform: 'desktop',
    title: 'Web App / Painel PC',
    badge: 'Computador / Web',
    description: 'Painel ou plataforma completa responsiva para ecrãs grandes e portáteis.',
    defaultName: 'Painel Web Desktop',
    defaultGoal: 'Construir uma interface web rápida para gestão, consulta e exportação de dados no computador.',
    templateId: 'pwa',
    target: 'web',
    icon: Monitor,
    starterTasks: [
      { title: 'Desenhar barra de navegação e secções principais', priority: 'P0' },
      { title: 'Definir fluxos de criação, pesquisa e exportação', priority: 'P1' },
      { title: 'Rever adaptação entre PC e telemóvel', priority: 'P1' },
    ],
    starterNote: 'Prioriza clareza visual, atalhos de teclado e leitura confortável em ecrãs de computador.',
  },
  {
    id: 'desktop-node',
    platform: 'desktop',
    title: 'API / Servidor Node.js',
    badge: 'Computador / Backend',
    description: 'Serviço backend estruturado com endpoints, validações e testes.',
    defaultName: 'API Node.js',
    defaultGoal: 'Estruturar rotas REST, validação de dados e plano de testes automatizados.',
    templateId: 'node-api',
    target: 'node',
    icon: Server,
    starterTasks: [
      { title: 'Listar endpoints necessários e formatos de resposta', priority: 'P0' },
      { title: 'Definir autenticação e validação de entradas', priority: 'P0' },
      { title: 'Preparar testes de integração principais', priority: 'P1' },
    ],
    starterNote: 'Mantém chaves e segredos apenas em variáveis de ambiente do servidor (nunca no código cliente).',
  },
  {
    id: 'desktop-python',
    platform: 'desktop',
    title: 'Automação Python',
    badge: 'Computador / Script',
    description: 'Script prático para processar ficheiros, relatórios ou rotinas locais.',
    defaultName: 'Script Python',
    defaultGoal: 'Automatizar leitura, transformação e exportação de ficheiros no computador.',
    templateId: 'python',
    target: 'python',
    icon: Cpu,
    starterTasks: [
      { title: 'Definir ficheiros de entrada e resultado esperado', priority: 'P0' },
      { title: 'Separar lógica principal em funções testáveis', priority: 'P1' },
      { title: 'Documentar como executar no PC', priority: 'P2' },
    ],
    starterNote: 'Ideal para ferramentas internas rápidas, análise de CSV/JSON e organização em lote.',
  },
  {
    id: 'desktop-strategy',
    platform: 'desktop',
    title: 'Simulador & Lógica 6×6',
    badge: 'Computador / Estratégia',
    description: 'Projeto de simulação e regras determinísticas para testar decisões.',
    defaultName: 'Simulação Estratégia 6×6',
    defaultGoal: 'Modelar tabuleiro, turnos e critérios de vitória de forma determinística.',
    templateId: 'strategy-vertical',
    target: 'web',
    icon: LayoutGrid,
    starterTasks: [
      { title: 'Definir regras de turno e pontuação', priority: 'P0' },
      { title: 'Garantir resultados reproduzíveis por seed', priority: 'P1' },
    ],
    starterNote: 'Testar regras fora da interface facilita corrigir equilíbrio antes de publicar.',
  },
  {
    id: 'blank-universal',
    platform: 'both',
    title: 'Projeto em Branco',
    badge: 'Android & PC',
    description: 'Começa do zero sem estrutura pré-definida para organizar à tua maneira.',
    defaultName: '',
    defaultGoal: '',
    templateId: 'blank',
    target: 'web',
    icon: Sparkles,
    starterTasks: [],
    starterNote: '',
  },
];

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (projectId: string) => void;
}

export function NewProjectModal({ open, onClose, onCreated }: NewProjectModalProps) {
  const { user, localOnlyMode } = useAuth();
  const { notify } = useToast();

  const [filter, setFilter] = useState<PlatformFilter>('all');
  const [selectedId, setSelectedId] = useState<string>('android-pwa');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<WorkMode>('supervisionado');
  const [target, setTarget] = useState<ProjectTarget>('android');
  const [environment, setEnvironment] = useState<ProjectEnvironment>('desenvolvimento');
  const [isRescue, setIsRescue] = useState(false);
  const [creating, setCreating] = useState(false);

  const selectedTemplate =
    QUICK_TEMPLATES.find((t) => t.id === selectedId) ?? QUICK_TEMPLATES[0];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const visibleTemplates = QUICK_TEMPLATES.filter((t) => {
    if (filter === 'all') return true;
    return t.platform === filter || t.platform === 'both';
  });

  const handleSelectTemplate = (tpl: QuickTemplate) => {
    const prevDefault = selectedTemplate.defaultName;
    const prevGoal = selectedTemplate.defaultGoal;
    setSelectedId(tpl.id);
    setTarget(tpl.target);
    setIsRescue(Boolean(tpl.isRescue));
    if (!name.trim() || name === prevDefault) {
      setName(tpl.defaultName);
    }
    if (!description.trim() || description === prevGoal) {
      setDescription(tpl.defaultGoal);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || selectedTemplate.defaultName || 'Novo Projeto';
    const finalDesc = description.trim() || selectedTemplate.defaultGoal;

    if (localOnlyMode) {
      if (!user) return;
      const created = createLocalProject(user.id, {
        name: finalName,
        description: finalDesc,
        mode,
        target,
        environment,
        isRescue,
      });

      for (const task of selectedTemplate.starterTasks) {
        addLocalTask(user.id, created.id, {
          title: task.title,
          priority: task.priority,
        });
      }
      if (selectedTemplate.starterNote) {
        addLocalMemory(user.id, created.id, {
          category: isRescue ? 'recuperacao' : 'arquitetura',
          title: `Guia inicial: ${selectedTemplate.title}`,
          content: selectedTemplate.starterNote,
        });
      }

      const starterFiles = buildStarterFilesForTemplate({
        templateId: selectedTemplate.id,
        projectName: finalName,
        description: finalDesc,
        target,
      });
      if (starterFiles.length > 0) {
        setCreating(true);
        try {
          for (const spec of starterFiles) {
            const fileObj = new File([spec.content], spec.name, { type: spec.mimeType });
            await importDeviceFileToLocalProject(user.id, created.id, fileObj);
          }
        } finally {
          setCreating(false);
        }
      }

      notify(
        'success',
        'Projeto criado neste dispositivo',
        starterFiles.length > 0
          ? `"${created.name}" inclui ${starterFiles.length} ficheiro(s) base e ${selectedTemplate.starterTasks.length} tarefa(s).`
          : `"${created.name}" já inclui ${selectedTemplate.starterTasks.length} tarefa(s) inicial(is).`,
      );
      setName('');
      setDescription('');
      setFilter('all');
      setSelectedId('android-pwa');
      setIsRescue(false);
      onClose();
      onCreated(created.id);
      return;
    }

    setCreating(true);
    try {
      const created = await apiRequest<ProjectSummary>('/api/projects', {
        method: 'POST',
        body: {
          name: finalName,
          description: finalDesc,
          mode,
          target,
          environment,
          status: isRescue ? 'em_recuperacao' : 'ativo',
          templateId: selectedTemplate.templateId,
        },
      });
      notify('success', 'Projeto criado', `"${created.name}" está pronto no workspace.`);
      setName('');
      setDescription('');
      setFilter('all');
      setSelectedId('android-pwa');
      setIsRescue(false);
      onClose();
      onCreated(created.id);
    } catch (err) {
      notify('error', 'Não foi possível criar', err instanceof Error ? err.message : undefined);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700/80 dark:bg-[#0F1A2E]">
        {/* Mobile sheet handle */}
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-800 dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="new-project-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                Novo Projeto
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Escolhe um template rápido para Android ou computador e começa já estruturado.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de novo projeto"
            className="flex min-h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {/* Platform filter tabs */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1 · Template rápido
                </p>
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-[#0B1220]">
                  {(
                    [
                      { id: 'all', label: 'Todos', icon: LayoutGrid },
                      { id: 'android', label: 'Android', icon: Smartphone },
                      { id: 'desktop', label: 'Computador', icon: Laptop },
                    ] as Array<{
                      id: PlatformFilter;
                      label: string;
                      icon: React.ComponentType<{ className?: string }>;
                    }>
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = filter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFilter(item.id)}
                        className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                          active
                            ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {visibleTemplates.map((tpl) => {
                  const Icon = tpl.icon;
                  const active = selectedId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectTemplate(tpl)}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                        active
                          ? 'border-cyan-600 bg-cyan-50/80 ring-1 ring-cyan-500/40 dark:border-[#00E5FF] dark:bg-[#00E5FF]/12 dark:ring-[#00E5FF]/30'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B1220] dark:hover:border-slate-600'
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          active
                            ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:text-[#0B1220]'
                            : 'bg-white text-slate-600 dark:bg-[#0F1A2E] dark:text-[#00E5FF]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {tpl.title}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[11px] font-semibold text-cyan-700 dark:text-[#E6C26E]">
                          {tpl.badge}
                        </p>
                        <p className="mt-1 text-xs leading-snug text-slate-500 dark:text-slate-400">
                          {tpl.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Project details */}
            <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2 · Detalhes do projeto
              </p>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nome do projeto
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={selectedTemplate.defaultName || 'Ex.: App de Gestão Clínica'}
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#00E5FF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Objetivo ou contexto
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descreva em poucas palavras o que queres construir ou organizar..."
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#00E5FF]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Plataforma principal
                  </label>
                  <select
                    value={target}
                    onChange={(e) => setTarget(e.target.value as ProjectTarget)}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#00E5FF]"
                  >
                    <option value="android">Android / Móvel</option>
                    <option value="web">Web App / Computador</option>
                    <option value="node">Node.js / API</option>
                    <option value="python">Python Script</option>
                    <option value="unity">Jogo / Engine</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Modo de trabalho
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as WorkMode)}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-white dark:focus:border-[#00E5FF]"
                  >
                    <option value="supervisionado">Supervisionado (pede aprovação)</option>
                    <option value="automatico">Automático (executa e testa)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ambiente inicial
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ENVIRONMENT_ORDER.map((envId) => {
                    const meta = ENVIRONMENT_META[envId];
                    const active = environment === envId;
                    return (
                      <button
                        key={envId}
                        type="button"
                        onClick={() => setEnvironment(envId)}
                        className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition ${
                          active
                            ? meta.activeButtonClass
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0B1220] dark:text-slate-300'
                        }`}
                      >
                        <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                        <span>{meta.short}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-[#0B1220]">
                <input
                  type="checkbox"
                  checked={isRescue}
                  onChange={(e) => setIsRescue(e.target.checked)}
                  className="h-4 w-4 accent-[#00E5FF]"
                />
                <Wrench className="h-4 w-4 shrink-0 text-cyan-700 dark:text-[#00E5FF]" />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Recuperar projeto existente a partir de ficheiros (Project Rescue)
                </span>
              </label>
            </div>
          </div>

          {/* Sticky footer actions */}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-white px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:pb-4 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-6 text-sm font-bold text-white hover:bg-cyan-800 disabled:opacity-60 dark:bg-[#00E5FF] dark:text-[#0B1220] dark:hover:bg-cyan-300"
            >
              <FolderPlus className="h-4 w-4" />
              {creating ? 'A criar projeto...' : 'Criar e Abrir Projeto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
