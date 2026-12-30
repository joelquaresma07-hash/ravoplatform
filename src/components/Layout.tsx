import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BellOff,
  Compass,
  DollarSign,
  FolderKanban,
  FolderPlus,
  Globe,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Send,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useI18n } from '../context/I18nContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { VoiceIntentResult } from '../types.ts';
import { OfflineIndicator } from './OfflineIndicator.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export type AppRoute =
  | { name: 'dashboard' }
  | { name: 'assistant' }
  | { name: 'roadmap' }
  | { name: 'usage' }
  | { name: 'security' }
  | { name: 'costs' }
  | { name: 'project'; projectId: string };

interface LayoutProps {
  route: AppRoute;
  onNavigate: (to: string) => void;
  onNewProject?: () => void;
  onVoiceAction?: (result: VoiceIntentResult) => void;
  children: React.ReactNode;
}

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

export function Layout({ route, onNavigate, onNewProject, onVoiceAction, children }: LayoutProps) {
  const { user, localOnlyMode, theme, toggleTheme, logout } = useAuth();
  const { locale, toggleLocale, t } = useI18n();
  const { notify, focusMode, toggleFocusMode } = useToast();

  const [voiceOpen, setVoiceOpen] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceResult, setVoiceResult] = useState<VoiceIntentResult | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const allNavItems: Array<{
    key: AppRoute['name'];
    path: string;
    label: string;
    mobileLabel: string;
    serverOnly?: boolean;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'dashboard', path: '/', label: t('nav.projects'), mobileLabel: t('nav.projectsShort'), icon: FolderKanban },
    { key: 'assistant', path: '/assistant', label: t('nav.assistant'), mobileLabel: t('nav.assistantShort'), icon: MessageSquare },
    { key: 'roadmap', path: '/roadmap', label: t('nav.roadmap'), mobileLabel: t('nav.roadmapShort'), icon: Compass },
    { key: 'usage', path: '/usage', label: t('nav.usage'), mobileLabel: t('nav.usageShort'), serverOnly: true, icon: Activity },
    { key: 'security', path: '/security', label: t('nav.security'), mobileLabel: t('nav.securityShort'), serverOnly: true, icon: Shield },
    { key: 'costs', path: '/costs', label: t('nav.costs'), mobileLabel: t('nav.costsShort'), serverOnly: true, icon: DollarSign },
  ];
  const navItems = localOnlyMode ? allNavItems.filter((item) => !item.serverOnly) : allNavItems;

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const startVoiceCapture = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      notify(
        'info',
        'Microfone indisponível neste navegador',
        'Escreva o comando em português na caixa abaixo para executar.',
      );
      return;
    }

    try {
      const rec = new Rec();
      rec.lang = 'pt-PT';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        let text = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          text += ev.results[i][0]?.transcript ?? '';
        }
        setTranscript(text.trim());
      };
      rec.onerror = () => {
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      notify('warn', 'Não foi possível iniciar a captura de áudio');
    }
  };

  const stopVoiceCapture = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  };

  const submitVoiceCommand = async (e?: React.FormEvent, preset?: string) => {
    e?.preventDefault();
    const cmd = (preset ?? transcript).trim();
    if (!cmd) return;

    if (localOnlyMode) {
      const lower = cmd.toLowerCase();
      let target = '/';
      let replyPt = 'A voltar ao início onde podes criar projetos ou carregar ficheiros.';
      if (lower.includes('gloss') || lower.includes('traduz') || lower.includes('dicion')) {
        target = '/assistant?tab=translator';
        replyPt = 'A abrir o Glossário Técnico Offline.';
      } else if (lower.includes('plane') || lower.includes('solu') || lower.includes('assist')) {
        target = '/assistant?tab=planner';
        replyPt = 'A abrir o Planeador Multi-Solução.';
      } else if (lower.includes('road') || lower.includes('mapa') || lower.includes('estado') || lower.includes('capacidade')) {
        target = '/roadmap';
        replyPt = 'A abrir o Estado Real e Mapa de Capacidades.';
      }
      const localResult: VoiceIntentResult = {
        intent: 'navegar',
        argument: target,
        replyPt,
      };
      setVoiceResult(localResult);
      onNavigate(target);
      notify('success', 'RAVO VOICE', replyPt);
      return;
    }

    setVoiceLoading(true);
    try {
      const result = await apiRequest<VoiceIntentResult>('/api/voice/interpret', {
        method: 'POST',
        body: { transcript: cmd },
      });
      setVoiceResult(result);
      if (result.intent === 'navegar') {
        const arg = result.argument.toLowerCase();
        if (arg.includes('consumo') || arg.includes('usage')) onNavigate('/usage');
        else if (arg.includes('segur') || arg.includes('shield')) onNavigate('/security');
        else if (arg.includes('custo')) onNavigate('/costs');
        else if (arg.includes('assist') || arg.includes('plane')) onNavigate('/assistant?tab=planner');
        else if (arg.includes('gloss') || arg.includes('traduz')) onNavigate('/assistant?tab=translator');
        else if (arg.includes('road') || arg.includes('mapa')) onNavigate('/roadmap');
        else onNavigate('/');
      }
      onVoiceAction?.(result);
      notify('success', 'RAVO VOICE', result.replyPt);
    } catch (err) {
      notify('error', 'Falha no RAVO VOICE', err instanceof Error ? err.message : undefined);
    } finally {
      setVoiceLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-[calc(4.75rem+env(safe-area-inset-bottom))] text-slate-900 dark:bg-[#0B1220] dark:text-[#F1F5F9] md:pb-8">
      <OfflineIndicator />

      {/* Desktop + Mobile Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0F1A2E]/95">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6">
          {/* Left: Official R + spark brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex shrink-0 items-center gap-2.5 text-left"
            title="RAVO STUDIO — Engenharia inteligente, onde estiveres."
          >
            <img
              src="/brand/ravo-icon-256.png"
              alt="RAVO STUDIO"
              className="h-8 w-8 rounded-lg border border-cyan-500/20 bg-[#0B1220] object-contain shadow-xs dark:border-[#00E5FF]/25"
            />
            <div className="leading-tight">
              <span className="font-display block whitespace-nowrap text-base font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
                RAVO STUDIO
              </span>
              <span className="hidden whitespace-nowrap text-[10px] font-medium text-cyan-700 dark:text-[#00E5FF]/85 xl:block">
                {t('brand.slogan')}
              </span>
            </div>
          </button>

          {/* Center: Desktop links */}
          <nav className="hidden items-center gap-0.5 md:flex" aria-label="Navegação principal">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                route.name === item.key ||
                (route.name === 'project' && item.key === 'dashboard');
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition lg:text-[13px] ${
                    active
                      ? 'bg-cyan-50 text-cyan-900 ring-1 ring-cyan-200 dark:bg-[#00E5FF]/12 dark:text-[#00E5FF] dark:ring-[#00E5FF]/25'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: New Project + Voice + PWA + Theme + Account */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {onNewProject ? (
              <button
                type="button"
                onClick={onNewProject}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-cyan-700 px-2.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-cyan-800 dark:bg-[#00E5FF] dark:text-[#0B1220] dark:hover:bg-cyan-300"
                title="Criar Novo Projeto com templates rápidos"
              >
                <FolderPlus className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Novo Projeto</span>
                <span className="sm:hidden">Novo</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B1220] dark:text-[#F1F5F9] dark:hover:border-[#00E5FF]/50"
              title="RAVO VOICE — Comandos em português"
            >
              <Mic className="h-3.5 w-3.5 text-cyan-700 dark:text-[#00E5FF]" />
              <span className="hidden sm:inline">{t('action.voice')}</span>
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              data-testid="locale-toggle"
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B1220] dark:text-[#00E5FF] dark:hover:border-[#00E5FF]/50"
              aria-label={locale === 'pt-PT' ? 'Switch language to English' : 'Mudar idioma para Português'}
              title={locale === 'pt-PT' ? 'Idioma: Português (mudar para EN)' : 'Language: English (switch to PT)'}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{locale === 'pt-PT' ? 'PT' : 'EN'}</span>
            </button>

            <PWAInstallButton />

            <button
              type="button"
              onClick={toggleFocusMode}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                focusMode
                  ? 'border-amber-500/50 bg-amber-50 text-amber-800 dark:border-[#E6C26E]/60 dark:bg-[#E6C26E]/15 dark:text-[#E6C26E]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B1220] dark:text-slate-300 dark:hover:border-[#00E5FF]/50'
              }`}
              aria-label={focusMode ? 'Desativar Modo Foco' : 'Ativar Modo Foco (sem interrupções)'}
              title={
                focusMode
                  ? 'Modo Foco ATIVO — popups de aviso leve silenciados'
                  : 'Ativar Modo Foco (silenciar popups não críticos)'
              }
            >
              {focusMode ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B1220] dark:text-[#E6C26E] dark:hover:border-[#E6C26E]/50"
              aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
              title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <div className="hidden shrink-0 items-center gap-2 pl-1 xl:flex">
                <div className="text-right leading-tight">
                  <p className="whitespace-nowrap text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {user.name}
                  </p>
                  <p className="whitespace-nowrap text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('account.planLabel')} {user.plan}
                  </p>
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => {
                logout();
                onNavigate('/');
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
              aria-label={localOnlyMode ? 'Voltar ao ecrã inicial' : t('action.logout')}
              title={localOnlyMode ? 'Voltar ao ecrã inicial' : t('action.logout')}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl py-5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 sm:py-6">{children}</main>

      {/* Android / Mobile Bottom Thumb Navigation */}
      <nav
        aria-label="Navegação móvel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] backdrop-blur-md dark:border-slate-800 dark:bg-[#0F1A2E]/95 md:hidden"
      >
        <div className={`grid gap-1 px-2 py-1.5 ${localOnlyMode ? 'grid-cols-3' : 'grid-cols-6'}`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              route.name === item.key ||
              (route.name === 'project' && item.key === 'dashboard');
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.path)}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-cyan-50 text-cyan-900 dark:bg-[#00E5FF]/12 dark:text-[#00E5FF]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-[#F1F5F9]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* RAVO VOICE Modal */}
      {voiceOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-t-3xl border border-slate-200 bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl sm:pb-5 dark:border-slate-800 dark:bg-[#0F1A2E]">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 text-cyan-800 dark:bg-[#00E5FF]/15 dark:text-[#00E5FF]">
                  <Mic className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold">RAVO VOICE</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Comandos de desenvolvimento por voz ou texto em português
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopVoiceCapture();
                  setVoiceOpen(false);
                }}
                aria-label="Fechar RAVO VOICE"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 sm:h-9 sm:w-9"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {(localOnlyMode
                ? [
                    'Abrir Planeador Multi-Solução',
                    'Abrir Glossário Offline',
                    'Ver Mapa de Capacidades',
                    'Voltar aos Projetos',
                  ]
                : [
                    'Criar calculadora que soma dois números',
                    'Correr testes agora',
                    'Gerar build do projeto',
                    'Abrir página de custos',
                  ]
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setTranscript(preset);
                    void submitVoiceCommand(undefined, preset);
                  }}
                  className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  {preset}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void submitVoiceCommand(e)} className="mt-4 space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={listening ? stopVoiceCapture : startVoiceCapture}
                  className={`flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
                    listening
                      ? 'bg-rose-600 text-white'
                      : 'border border-cyan-500/30 bg-cyan-50 text-cyan-900 hover:bg-cyan-100 dark:border-[#00E5FF]/30 dark:bg-[#00E5FF]/12 dark:text-[#00E5FF]'
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {listening ? 'Parar' : 'Falar PT'}
                </button>
                <input
                  type="text"
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Ex.: Executar autopilot para criar lista de tarefas..."
                  className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-cyan-600 dark:border-slate-700 dark:bg-[#0B1220] dark:focus:border-[#00E5FF]"
                />
              </div>

              <button
                type="submit"
                disabled={voiceLoading || !transcript.trim()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-cyan-700 px-4 text-sm font-semibold text-white hover:bg-cyan-800 disabled:opacity-50 dark:bg-[#00E5FF] dark:font-bold dark:text-[#0B1220] dark:hover:bg-cyan-300"
              >
                <Send className="h-4 w-4" />
                {voiceLoading ? 'A interpretar comando...' : 'Interpretar e Executar'}
              </button>
            </form>

            {voiceResult ? (
              <div className="mt-4 rounded-xl border border-cyan-200 bg-cyan-50/70 p-3.5 text-sm dark:border-[#00E5FF]/30 dark:bg-[#0B1220]">
                <p className="font-semibold text-cyan-900 dark:text-[#00E5FF]">
                  Intenção: {voiceResult.intent}
                </p>
                <p className="mt-1 text-slate-700 dark:text-slate-300">{voiceResult.replyPt}</p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
