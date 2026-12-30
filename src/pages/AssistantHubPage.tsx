import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  GitBranch,
  Languages,
  ListPlus,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { OFFLINE_TECH_GLOSSARY } from '../lib/offlineGlossary.ts';
import { getCachedProjects } from '../lib/offlineMemory.ts';
import {
  buildTimelineSteps,
  combinePlanOptions,
  detectProactiveSuggestions,
  generatePlanOptions,
  honestyLabelFor,
  type PlanOption,
  type ProactiveSuggestion,
} from '../lib/ravo-assistant-domain.ts';
import type { AssistantMessage, ProjectSummary } from '../types.ts';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SavedLocalPlan {
  id: string;
  code: string;
  title: string;
  goal: string;
  scope: string;
  estimatedQuota: number;
  steps: string[];
  savedAt: string;
}

const LOCAL_PLANS_KEY = 'ravo_local_plan_choices';

function loadLocalPlans(): SavedLocalPlan[] {
  try {
    const raw = localStorage.getItem(LOCAL_PLANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLocalPlan[]) : [];
  } catch {
    return [];
  }
}

function saveLocalPlans(plans: SavedLocalPlan[]): void {
  try {
    localStorage.setItem(LOCAL_PLANS_KEY, JSON.stringify(plans));
  } catch {
    // ignore storage quota errors
  }
}

function resolveInitialTab(localOnlyMode: boolean): 'chat' | 'planner' | 'translator' {
  try {
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param === 'chat' || param === 'planner' || param === 'translator') {
      return param;
    }
  } catch {
    // ignore URL parsing issues
  }
  return localOnlyMode ? 'planner' : 'chat';
}

interface AssistantHubPageProps {
  tabParam?: 'chat' | 'planner' | 'translator' | null;
}

export function AssistantHubPage({ tabParam = null }: AssistantHubPageProps) {
  const { user, localOnlyMode } = useAuth();
  const { notify } = useToast();
  const [activeTab, setActiveTab] = useState<'chat' | 'planner' | 'translator'>(
    () => tabParam ?? resolveInitialTab(localOnlyMode),
  );

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');

  // Chat / Reasoning state (persisted on server)
  const [mode, setMode] = useState<'chat' | 'reasoning'>('chat');
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Translator + Offline Glossary state
  const [direction, setDirection] = useState<'en-to-pt' | 'pt-to-en'>('en-to-pt');
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [translatorMeta, setTranslatorMeta] = useState<{ model: string; latencyMs: number } | null>(
    null,
  );
  const [translating, setTranslating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Multi-Solution / Race Mode Planner + Proactive Suggestions
  const [planGoal, setPlanGoal] = useState('Melhorar resiliência offline e adicionar testes automáticos');
  const [planOptions, setPlanOptions] = useState<PlanOption[]>(() =>
    generatePlanOptions('Melhorar resiliência offline e adicionar testes automáticos'),
  );
  const [timelineStage, setTimelineStage] = useState<'idle' | 'read' | 'analyze' | 'options' | 'done'>('done');
  const [chosenPlanId, setChosenPlanId] = useState<string | null>(null);
  const [savingChoice, setSavingChoice] = useState(false);
  const [dismissedSuggestions, setDismissedSuggestions] = useState<Record<string, boolean>>({});
  const [creatingProactiveId, setCreatingProactiveId] = useState<string | null>(null);
  const [savedLocalPlans, setSavedLocalPlans] = useState<SavedLocalPlan[]>(() => loadLocalPlans());

  const loadProjects = useCallback(async () => {
    if (localOnlyMode) {
      if (user) {
        setProjects(getCachedProjects(user.id));
      }
      return;
    }
    try {
      const data = await apiRequest<ProjectSummary[]>('/api/projects');
      setProjects(data);
    } catch {
      // silent
    }
  }, [localOnlyMode, user]);

  const loadHistory = useCallback(async (projectId: string) => {
    if (localOnlyMode) {
      setLoadingHistory(false);
      return;
    }
    setLoadingHistory(true);
    try {
      const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
      const list = await apiRequest<AssistantMessage[]>(`/api/assistant/messages${qs}`);
      setMessages(list);
    } catch {
      // Keep current list on offline failure
    } finally {
      setLoadingHistory(false);
    }
  }, [localOnlyMode]);

  useEffect(() => {
    void loadProjects();
    return () => {
      try {
        recognitionRef.current?.stop();
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, [loadProjects]);

  useEffect(() => {
    void loadHistory(selectedProjectId);
  }, [loadHistory, selectedProjectId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const speakText = useCallback((id: string, content: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(content.slice(0, 2000));
    utter.lang = 'pt-PT';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utter);
  }, []);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify('success', 'Copiado para a área de transferência');
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      notify('warn', 'Não foi possível copiar automaticamente');
    }
  };

  const toggleDictation = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      notify('info', 'Ditado indisponível neste navegador', 'Escreva a mensagem na caixa de texto.');
      return;
    }
    try {
      const rec = new Rec();
      rec.lang = 'pt-PT';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        let txt = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          txt += ev.results[i][0]?.transcript ?? '';
        }
        setInput(txt.trim());
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      notify('warn', 'Falha ao iniciar o microfone');
    }
  };

  const toggleSpeak = (msg: AssistantMessage) => {
    if (!('speechSynthesis' in window)) {
      notify('info', 'Leitura em voz alta indisponível neste navegador.');
      return;
    }
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    speakText(msg.id, msg.content);
  };

  const handleClearHistory = async () => {
    try {
      const qs = selectedProjectId ? `?projectId=${encodeURIComponent(selectedProjectId)}` : '';
      await apiRequest(`/api/assistant/messages${qs}`, { method: 'DELETE' });
      setMessages([]);
      notify('success', 'Histórico limpo no servidor');
    } catch (err) {
      notify('error', 'Não foi possível limpar histórico', err instanceof Error ? err.message : undefined);
    }
  };

  const sendMessage = async (e?: React.FormEvent, preset?: string) => {
    e?.preventDefault();
    if (localOnlyMode) {
      notify(
        'info',
        'Chat online indisponível em Modo Local',
        'Use o Planeador Multi-Solução ou o Glossário Técnico Offline neste dispositivo.',
      );
      return;
    }
    const text = (preset ?? input).trim();
    if (!text || sending) return;

    const userMsg: AssistantMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: text,
      mode,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{
        messageId?: string;
        reply: string;
        thinkingSummary?: string;
        nextAction?: string;
        model: string;
        latencyMs: number;
      }>('/api/assistant/chat', {
        method: 'POST',
        body: {
          mode,
          message: text,
          projectId: selectedProjectId || undefined,
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        },
      });
      const replyId = res.messageId ?? `ast-${Date.now()}`;
      const replyMsg: AssistantMessage = {
        id: replyId,
        role: 'assistant',
        content: res.reply,
        mode,
        thinkingSummary: res.thinkingSummary,
        nextAction: res.nextAction,
        model: res.model,
        latencyMs: res.latencyMs,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, replyMsg]);
      if (autoSpeak) {
        speakText(replyId, res.reply);
      }
    } catch (err) {
      notify(
        'error',
        'Erro no Assistente RAVO',
        err instanceof Error ? err.message : 'Verifique a configuração do servidor.',
      );
    } finally {
      setSending(false);
    }
  };

  const createTaskFromReply = async (msg: AssistantMessage) => {
    if (localOnlyMode) {
      notify('info', 'Criar tarefas exige servidor online do RAVO STUDIO.');
      return;
    }
    if (!selectedProjectId) {
      notify('warn', 'Selecione primeiro um projeto acima para criar a tarefa.');
      return;
    }
    const baseText = msg.nextAction || msg.content;
    const firstLine = baseText.split('\n').find((l) => l.trim().length > 4) ?? 'Ação do Assistente';
    const title = firstLine.replace(/^[#*\-\d.\s]+/, '').trim().slice(0, 140) || 'Tarefa do Assistente';
    try {
      await apiRequest(`/api/projects/${selectedProjectId}/tasks`, {
        method: 'POST',
        body: {
          title,
          description: msg.content.slice(0, 1800),
          acceptanceCriteria: 'Validar implementação com testes executáveis no sandbox.',
          priority: msg.mode === 'reasoning' ? 'P0' : 'P1',
        },
      });
      notify('success', 'Tarefa criada no projeto', title);
    } catch (err) {
      notify('error', 'Erro ao criar tarefa', err instanceof Error ? err.message : undefined);
    }
  };

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (localOnlyMode) {
      notify(
        'info',
        'Tradutor automático requer servidor online',
        'Use o Glossário Técnico Offline logo abaixo sem internet.',
      );
      return;
    }
    if (!sourceText.trim() || translating) return;
    setTranslating(true);
    try {
      const res = await apiRequest<{ translated: string; model: string; latencyMs: number }>(
        '/api/assistant/translate',
        {
          method: 'POST',
          body: { text: sourceText.trim(), direction },
        },
      );
      setTranslatedText(res.translated);
      setTranslatorMeta({ model: res.model, latencyMs: res.latencyMs });
    } catch (err) {
      notify('error', 'Erro no Tradutor Técnico', err instanceof Error ? err.message : undefined);
    } finally {
      setTranslating(false);
    }
  };

  const filteredGlossary = OFFLINE_TECH_GLOSSARY.filter((item) => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.en.toLowerCase().includes(q) ||
      item.pt.toLowerCase().includes(q) ||
      item.note.toLowerCase().includes(q)
    );
  });

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const proactiveSuggestions = detectProactiveSuggestions(projects).filter(
    (s) => !dismissedSuggestions[s.id],
  );
  const timelineSteps = buildTimelineSteps(timelineStage);

  const handleGeneratePlans = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!planGoal.trim()) return;
    setChosenPlanId(null);
    setTimelineStage('read');
    setTimeout(() => setTimelineStage('analyze'), 120);
    setTimeout(() => setTimelineStage('options'), 240);
    setTimeout(() => {
      setPlanOptions(generatePlanOptions(planGoal.trim(), selectedProject?.name));
      setTimelineStage('done');
    }, 360);
  };

  const handleCombineAB = () => {
    const optA = planOptions.find((o) => o.code === 'A');
    const optB = planOptions.find((o) => o.code === 'B');
    if (!optA || !optB) return;
    const combo = combinePlanOptions(optA, optB);
    setPlanOptions((prev) => [combo, ...prev.filter((p) => p.code !== 'A+B')]);
    notify('info', 'Opções A + B combinadas', `Quota estimada combinada: ${combo.estimatedQuota}`);
  };

  const handleSelectPlan = async (opt: PlanOption) => {
    if (localOnlyMode) {
      const entry: SavedLocalPlan = {
        id: `${opt.id}-${Date.now()}`,
        code: opt.code,
        title: opt.title,
        goal: planGoal.trim() || opt.title,
        scope: opt.scope,
        estimatedQuota: opt.estimatedQuota,
        steps: opt.steps,
        savedAt: new Date().toISOString(),
      };
      const next = [entry, ...savedLocalPlans].slice(0, 20);
      setSavedLocalPlans(next);
      saveLocalPlans(next);
      setChosenPlanId(opt.id);
      notify('success', `Plano guardado localmente: ${opt.code}`, opt.title);
      return;
    }
    setSavingChoice(true);
    try {
      await apiRequest('/api/assistant/plan-choice', {
        method: 'POST',
        body: {
          optionId: opt.id,
          optionTitle: opt.title,
          goal: planGoal.trim() || opt.title,
          estimatedQuota: opt.estimatedQuota,
          projectId: selectedProjectId || undefined,
        },
      });
      setChosenPlanId(opt.id);
      notify('success', `Plano registado: ${opt.code}`, `${opt.title} (sem gasto de quota).`);
    } catch (err) {
      notify('error', 'Falha ao registar plano', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingChoice(false);
    }
  };

  const handleRemoveLocalPlan = (id: string) => {
    const next = savedLocalPlans.filter((p) => p.id !== id);
    setSavedLocalPlans(next);
    saveLocalPlans(next);
    notify('info', 'Plano local removido');
  };

  const handleAcceptProactive = async (suggestion: ProactiveSuggestion) => {
    if (localOnlyMode) {
      notify('info', 'Criar tarefas exige servidor online do RAVO STUDIO.');
      return;
    }
    setCreatingProactiveId(suggestion.id);
    try {
      await apiRequest(`/api/projects/${suggestion.projectId}/tasks`, {
        method: 'POST',
        body: {
          title: suggestion.suggestedTaskTitle,
          description: suggestion.description,
          acceptanceCriteria: 'Validar alteração e registar resultado no workspace.',
          priority: suggestion.suggestedTaskPriority,
        },
      });
      setDismissedSuggestions((prev) => ({ ...prev, [suggestion.id]: true }));
      notify('success', 'Tarefa proativa criada', suggestion.suggestedTaskTitle);
      void loadProjects();
    } catch (err) {
      notify('error', 'Erro ao criar tarefa', err instanceof Error ? err.message : undefined);
    } finally {
      setCreatingProactiveId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-700 dark:text-[#00E5FF]">
            RAVO ASSISTANT · PERSISTENTE · ZERO-ADS
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Assistente, Raciocínio e Tradutor
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Histórico persistente no servidor, modo raciocínio separado (passo a passo + próximo passo), voz mãos-livres PT e glossário técnico offline.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0F1A2E]">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition ${
              activeTab === 'chat'
                ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            Chat & Raciocínio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('planner')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition ${
              activeTab === 'planner'
                ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <GitBranch className="h-4 w-4" />
            Multi-Solução
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('translator')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition ${
              activeTab === 'translator'
                ? 'bg-cyan-700 text-white dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <Languages className="h-4 w-4" />
            Tradutor & Glossário
          </button>
        </div>
      </div>

      {activeTab === 'chat' ? (
        <div className="space-y-4">
          {localOnlyMode ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/30 bg-cyan-50/70 p-4 text-xs dark:border-[#00E5FF]/25 dark:bg-[#0F1A2E]">
              <p className="text-slate-700 dark:text-slate-200">
                <strong>Chat IA indisponível em Modo Local.</strong> Liga o backend do estúdio para conversar com o assistente, ou usa já o Planeador Multi-Solução e o Glossário Offline.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('planner')}
                  className="min-h-10 rounded-xl bg-cyan-700 px-3.5 text-xs font-semibold text-white dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]"
                >
                  Abrir Multi-Solução
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('translator')}
                  className="min-h-10 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200"
                >
                  Ver Glossário Offline
                </button>
              </div>
            </div>
          ) : null}

          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-[#0B1220]">
                <button
                  type="button"
                  onClick={() => setMode('chat')}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    mode === 'chat'
                      ? 'bg-white text-cyan-800 shadow-xs dark:bg-[#0F1A2E] dark:text-[#00E5FF]'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Chat rápido
                </button>
                <button
                  type="button"
                  onClick={() => setMode('reasoning')}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    mode === 'reasoning'
                      ? 'bg-white text-amber-800 shadow-xs dark:bg-[#0F1A2E] dark:text-[#E6C26E]'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Brain className="h-3.5 w-3.5" />
                  Raciocínio profundo
                </button>
              </div>

              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                aria-label="Projeto de contexto"
                className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
              >
                <option value="">Histórico geral (sem projeto)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    Contexto: {p.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                  autoSpeak
                    ? 'border-cyan-500/40 bg-cyan-50 text-cyan-900 dark:border-[#00E5FF]/40 dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]'
                    : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-300'
                }`}
                title="Ler automaticamente em voz alta cada resposta em PT"
              >
                {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                {autoSpeak ? 'Mãos-livres ON' : 'Mãos-livres OFF'}
              </button>
            </div>

            {messages.length > 0 ? (
              <button
                type="button"
                onClick={() => void handleClearHistory()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar histórico
              </button>
            ) : null}
          </div>

          {/* Conversation */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
            {loadingHistory ? (
              <div className="py-10 text-center text-xs text-slate-400">
                A carregar histórico persistente...
              </div>
            ) : messages.length === 0 ? (
              <div className="py-10 text-center">
                <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Em que problema técnico vamos trabalhar agora?
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  As tuas conversas ficam guardadas no servidor por projeto. No modo Raciocínio profundo vês o pensamento separado da resposta e do próximo passo.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {[
                    'Analisa a arquitetura ideal para uma PWA offline em Android',
                    'Ajuda-me a depurar um erro EACCES ou CORS em Express',
                    'Propõe um core loop simples para um jogo 2D de estratégia',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(undefined, prompt)}
                      className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-medium text-slate-700 hover:border-cyan-400 hover:bg-cyan-50/60 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-200 dark:hover:border-[#00E5FF]/50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-h-[480px] space-y-4 overflow-y-auto pr-1">
                {messages.map((msg) => {
                  const showThinking = Boolean(expandedThinking[msg.id]);
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-2xl p-4 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'ml-auto max-w-2xl bg-cyan-700 text-white dark:bg-[#00E5FF] dark:font-medium dark:text-[#0B1220]'
                          : 'border border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-[#0B1220] dark:text-[#F1F5F9]'
                      }`}
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-80">
                        <span className="font-semibold uppercase tracking-wider">
                          {msg.role === 'user'
                            ? 'Tu'
                            : msg.mode === 'reasoning'
                              ? 'RAVO · Raciocínio'
                              : 'RAVO · Chat'}
                        </span>
                        {msg.model ? (
                          <span className="tabular-nums font-mono">
                            {msg.model} · {msg.latencyMs ?? 0}ms
                          </span>
                        ) : null}
                      </div>

                      {msg.thinkingSummary ? (
                        <div className="mb-3 rounded-xl border border-amber-300/60 bg-amber-50/70 p-2.5 text-xs dark:border-[#E6C26E]/35 dark:bg-[#E6C26E]/10">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedThinking((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                            }
                            className="flex w-full items-center justify-between font-semibold text-amber-900 dark:text-[#E6C26E]"
                          >
                            <span>Raciocínio passo a passo</span>
                            {showThinking ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {showThinking ? (
                            <p className="mt-2 whitespace-pre-wrap leading-relaxed text-amber-950 dark:text-slate-200">
                              {msg.thinkingSummary}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      <p className="whitespace-pre-wrap">{msg.content}</p>

                      {msg.nextAction ? (
                        <div className="mt-3 rounded-xl border border-cyan-500/30 bg-cyan-50/70 px-3 py-2 text-xs text-cyan-950 dark:border-[#00E5FF]/30 dark:bg-[#00E5FF]/10 dark:text-cyan-100">
                          <strong className="uppercase tracking-wider text-cyan-800 dark:text-[#00E5FF]">
                            Próximo passo recomendado:
                          </strong>{' '}
                          {msg.nextAction}
                        </div>
                      ) : null}

                      {msg.role === 'assistant' ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.content, msg.id)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-slate-300"
                          >
                            {copiedKey === msg.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Copiar
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSpeak(msg)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-slate-300"
                          >
                            {speakingId === msg.id ? (
                              <VolumeX className="h-3.5 w-3.5 text-rose-500" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                            {speakingId === msg.id ? 'Parar voz' : 'Ouvir PT'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void createTaskFromReply(msg)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-50 px-2.5 text-xs font-semibold text-cyan-900 hover:bg-cyan-100 dark:border-[#00E5FF]/35 dark:bg-[#00E5FF]/12 dark:text-[#00E5FF]"
                          >
                            <ListPlus className="h-3.5 w-3.5" />
                            Criar Tarefa no Projeto
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {sending ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#0B1220]">
                    A pensar em português ({mode === 'reasoning' ? 'raciocínio profundo' : 'resposta rápida'})...
                  </div>
                ) : null}
                <div ref={bottomRef} />
              </div>
            )}

            <form onSubmit={(e) => void sendMessage(e)} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <div className="flex flex-1 gap-2">
                <button
                  type="button"
                  onClick={toggleDictation}
                  className={`flex min-h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                    listening
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-[#00E5FF]'
                  }`}
                  title={listening ? 'Parar ditado' : 'Ditar em português'}
                  aria-label={listening ? 'Parar ditado' : 'Ditar em português'}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Escreva a sua dúvida técnica em português..."
                  className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
                />
              </div>
              <button
                type="submit"
                disabled={localOnlyMode || sending || !input.trim()}
                title={localOnlyMode ? 'Requer servidor online do RAVO STUDIO' : undefined}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-cyan-700 px-5 text-sm font-semibold text-white hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300"
              >
                <Send className="h-4 w-4" />
                Enviar
              </button>
            </form>
          </div>
        </div>
      ) : activeTab === 'planner' ? (
        <div className="space-y-5">
          {/* Proactive Workspace Suggestions */}
          {proactiveSuggestions.length > 0 ? (
            <section className="rounded-2xl border border-cyan-200 bg-cyan-50/60 p-4 dark:border-[#00E5FF]/25 dark:bg-[#0F1A2E]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Sugestões Proativas do Workspace
                </h2>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-800 dark:text-[#00E5FF]">
                  {honestyLabelFor('based_on_local').labelPt}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {proactiveSuggestions.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-[#0B1220]"
                  >
                    <p className="font-bold text-slate-900 dark:text-slate-100">{s.title}</p>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{s.description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={creatingProactiveId === s.id}
                        onClick={() => void handleAcceptProactive(s)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-cyan-700 px-3 text-[11px] font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]"
                      >
                        <ListPlus className="h-3.5 w-3.5" />
                        Sim, criar tarefa
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDismissedSuggestions((prev) => ({ ...prev, [s.id]: true }))
                        }
                        className="min-h-8 rounded-lg border border-slate-200 px-3 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        Não agora
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* Race Mode Planner Input & Construction Timeline */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">
                  Modo Multi-Solução (Race Mode)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Compara 3 planos com escopo, risco e custo estimado de quota antes de gastar recursos.
                </p>
              </div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-[#E6C26E]">
                {honestyLabelFor('suggestion').labelPt}
              </span>
            </div>

            <form onSubmit={handleGeneratePlans} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={planGoal}
                onChange={(e) => setPlanGoal(e.target.value)}
                placeholder="Descreva o objetivo técnico para comparar opções A, B e C..."
                className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
              />
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white hover:bg-cyan-800 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220]"
              >
                Gerar Opções
              </button>
              <button
                type="button"
                onClick={handleCombineAB}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220] dark:text-[#E6C26E]"
              >
                Combinar A + B
              </button>
            </form>

            {/* Construction / Thinking Timeline */}
            <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
              {timelineSteps.map((st, idx) => (
                <div
                  key={st.id}
                  className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                    st.status === 'done'
                      ? 'border-emerald-300/70 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                      : st.status === 'active'
                        ? 'border-cyan-400 bg-cyan-50 text-cyan-900 dark:border-[#00E5FF]/50 dark:bg-[#00E5FF]/10 dark:text-[#00E5FF]'
                        : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#0B1220]'
                  }`}
                >
                  <span className="font-mono font-bold">{idx + 1}.</span> {st.labelPt}
                </div>
              ))}
            </div>

            {planOptions.find((o) => o.code === 'A+B') ? (() => {
              const combo = planOptions.find((o) => o.code === 'A+B')!;
              const isSelected = chosenPlanId === combo.id;
              return (
                <div
                  className={`mt-5 rounded-2xl border p-4 transition ${
                    isSelected
                      ? 'border-cyan-500 bg-cyan-50/70 dark:border-[#00E5FF] dark:bg-[#00E5FF]/12'
                      : 'border-[#E6C26E]/60 bg-amber-50/40 dark:border-[#E6C26E]/45 dark:bg-[#E6C26E]/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-amber-800 dark:text-[#E6C26E]">
                        OPÇÃO COMBINADA · {combo.code}
                      </span>
                      <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                        {combo.title}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Quota estimada: {combo.estimatedQuota} chamada(s)
                      </span>
                      <button
                        type="button"
                        disabled={savingChoice}
                        onClick={() => void handleSelectPlan(combo)}
                        className={`inline-flex min-h-9 items-center justify-center rounded-xl px-4 text-xs font-semibold transition ${
                          isSelected
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-900 text-white hover:bg-cyan-700 dark:bg-[#E6C26E] dark:font-bold dark:text-[#0B1220] dark:hover:bg-[#f0d080]'
                        }`}
                      >
                        {isSelected ? 'Selecionado e Registado' : 'Escolher Opção A+B'}
                      </button>
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{combo.scope}</p>
                </div>
              );
            })() : null}

            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
              {planOptions
                .filter((opt) => opt.code !== 'A+B')
                .map((opt) => {
                  const isSelected = chosenPlanId === opt.id;
                  return (
                    <div
                      key={opt.id}
                      className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                        isSelected
                          ? 'border-cyan-500 bg-cyan-50/60 dark:border-[#00E5FF] dark:bg-[#00E5FF]/10'
                          : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#0B1220]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-cyan-800 dark:text-[#00E5FF]">
                            OPÇÃO {opt.code}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-bold uppercase ${
                              opt.risk === 'low'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : opt.risk === 'medium'
                                  ? 'text-amber-700 dark:text-[#E6C26E]'
                                  : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            Risco {opt.risk === 'low' ? 'baixo' : opt.risk === 'medium' ? 'médio' : 'alto'}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                          {opt.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {opt.scope}
                        </p>
                        <p className="mt-2 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Quota estimada: {opt.estimatedQuota} chamada(s)
                        </p>
                        <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                          {opt.steps.map((step) => (
                            <li key={step}>• {step}</li>
                          ))}
                        </ul>
                        <p className="mt-2.5 text-[10px] text-slate-500">
                          Dependências: {opt.dependencies.join(' · ')}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={savingChoice}
                        onClick={() => void handleSelectPlan(opt)}
                        className={`mt-4 inline-flex min-h-9 w-full items-center justify-center rounded-xl text-xs font-semibold transition ${
                          isSelected
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-900 text-white hover:bg-cyan-700 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300'
                        }`}
                      >
                        {isSelected ? 'Selecionado e Registado' : `Escolher Opção ${opt.code}`}
                      </button>
                    </div>
                  );
                })}
            </div>
          </section>

          {savedLocalPlans.length > 0 ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Planos Guardados neste Dispositivo</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Gravados localmente no navegador sem precisar de servidor.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-cyan-700 dark:text-[#00E5FF]">
                  {savedLocalPlans.length} guardado(s)
                </span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {savedLocalPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-[#0B1220]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-cyan-800 dark:text-[#00E5FF]">
                          OPÇÃO {plan.code}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {new Date(plan.savedAt).toLocaleDateString('pt-PT')}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                        {plan.title}
                      </p>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-400">
                        Objetivo: {plan.goal}
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            `[${plan.code}] ${plan.title}\nObjetivo: ${plan.goal}\n${plan.scope}\n${plan.steps.map((s) => `- ${s}`).join('\n')}`,
                            plan.id,
                          )
                        }
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-slate-200"
                      >
                        {copiedKey === plan.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copiar plano
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveLocalPlan(plan.id)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remover
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <div className="space-y-6">
          {localOnlyMode ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-[#0F1A2E] dark:text-slate-200">
              A tradução automática exige servidor online, mas o <strong>Glossário Técnico Offline</strong> abaixo funciona instantaneamente neste dispositivo.
            </div>
          ) : null}
          <form onSubmit={(e) => void handleTranslate(e)} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1A2E]">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">
                  {direction === 'en-to-pt'
                    ? 'Inglês Técnico → Português (PT)'
                    : 'Português (PT) → Inglês Técnico'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDirection((d) => (d === 'en-to-pt' ? 'pt-to-en' : 'en-to-pt'))
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B1220]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Inverter
                </button>
              </div>
              {translatorMeta ? (
                <span className="tabular-nums font-mono text-xs text-slate-500 dark:text-slate-400">
                  {translatorMeta.model} · {translatorMeta.latencyMs}ms
                </span>
              ) : null}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1A2E]">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Texto original (código, APIs e paths serão preservados)
                </label>
                <textarea
                  rows={9}
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder={
                    direction === 'en-to-pt'
                      ? 'Cole aqui logs, documentação ou stack traces em inglês...'
                      : 'Cole aqui especificações ou pedidos técnicos em português...'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
                />
                <button
                  type="submit"
                  disabled={localOnlyMode || translating || !sourceText.trim()}
                  title={localOnlyMode ? 'Requer servidor online do RAVO STUDIO' : undefined}
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300"
                >
                  <Languages className="h-4 w-4" />
                  {translating ? 'A traduzir...' : 'Traduzir sem anúncios'}
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F1A2E]">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Tradução técnica limpa
                  </span>
                  {translatedText ? (
                    <button
                      type="button"
                      onClick={() => void handleCopy(translatedText, 'translator')}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {copiedKey === 'translator' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copiar
                    </button>
                  ) : null}
                </div>
                <div className="min-h-[224px] whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#0B1220] dark:text-[#F1F5F9]">
                  {translatedText || 'A tradução aparecerá aqui preservando blocos de código e identificadores.'}
                </div>
              </div>
            </div>
          </form>

          {/* Offline technical glossary */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <BookOpen className="h-4 w-4 text-cyan-700 dark:text-[#00E5FF]" />
                  Glossário Técnico Offline (PT ↔ EN)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Consulta instantânea sem internet nem gasto de quota de IA.
                </p>
              </div>
              <input
                type="search"
                value={glossaryQuery}
                onChange={(e) => setGlossaryQuery(e.target.value)}
                placeholder="Pesquisar erro ou termo..."
                className="min-h-11 w-full max-w-xs rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
              />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredGlossary.map((g) => (
                <div
                  key={g.en}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-[#0B1220]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-mono font-bold text-cyan-800 dark:text-[#00E5FF]">{g.en}</p>
                      <button
                        type="button"
                        onClick={() => void handleCopy(`${g.en} — ${g.pt}: ${g.note}`, `gl-${g.en}`)}
                        aria-label={`Copiar ${g.en}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-slate-300"
                      >
                        {copiedKey === `gl-${g.en}` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">{g.pt}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      {g.note}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
