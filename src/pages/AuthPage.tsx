import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Play, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { ENVIRONMENT_META, ENVIRONMENT_ORDER } from '../components/EnvironmentBadge.tsx';

export function AuthPage() {
  const { login, register, loginDemo, enterLocalMode, apiUnavailable, capabilities } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await login(email, password);
        notify('success', 'Sessão iniciada', 'Bem-vindo de volta ao RAVO STUDIO.');
      } else {
        await register(name, email, password);
        notify('success', 'Conta criada', 'Ambiente RAVO STUDIO pronto a utilizar.');
      }
    } catch (err) {
      notify('error', 'Autenticação falhou', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    if (apiUnavailable) {
      enterLocalMode(name.trim() || 'Criador Local');
      notify('success', 'Bem-vindo ao RAVO STUDIO', 'A app está pronta neste dispositivo.');
      return;
    }
    setSubmitting(true);
    try {
      await loginDemo();
      notify('success', 'Modo demonstração ativo', 'Entrou como demo@ravo.dev com projeto inicial.');
    } catch {
      enterLocalMode('Criador Local');
      notify('info', 'Modo local ativo', 'Sem servidor neste alojamento — a usar armazenamento do dispositivo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0B1220] text-[#F1F5F9]">
      {/* Responsive official workspace backdrop from PDF (entry screen only) */}
      <picture className="pointer-events-none absolute inset-0 select-none">
        <source media="(min-width: 768px)" srcSet="/brand/workspace-desktop.webp" />
        <img
          src="/brand/workspace-android.webp"
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover opacity-55"
        />
      </picture>
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0B1220]/90 via-[#0B1220]/75 to-[#0F1A2E]/88"
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-center gap-10 px-4 py-10 lg:grid-cols-12 lg:px-8">
        {/* Left editorial overview */}
        <div className="space-y-6 lg:col-span-7">
          <div className="flex items-center gap-3.5">
            <img
              src="/brand/ravo-icon-256.png"
              alt="RAVO STUDIO"
              className="h-14 w-14 rounded-2xl border border-[#00E5FF]/25 bg-[#0B1220] shadow-[0_0_24px_rgba(0,229,255,0.22)]"
            />
            <div>
              <p className="font-display text-2xl font-bold tracking-tight text-white">
                RAVO STUDIO
              </p>
              <p className="text-xs font-medium tracking-wide text-[#00E5FF]">
                Engenharia inteligente, onde estiveres.
              </p>
            </div>
          </div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
            Crie, recupere e entregue produtos digitais em português.
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-slate-300">
            Chegue com uma ideia, um PDF, um arquivo ZIP ou um projeto incompleto. O RAVO planeia tarefas, edita código no Android ou computador, executa testes em ambiente isolado e exporta o projeto sem aprisionamento.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-700/70 bg-[#0F1A2E]/85 p-4 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-[#00E5FF]" />
                Automático & Supervisionado
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Execute ciclos completos de código e reparação ou aprove cada plano e risco antes de alterar ficheiros.
              </p>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-[#0F1A2E]/85 p-4 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Smartphone className="h-4 w-4 text-[#E6C26E]" />
                Paridade Android + PC
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Barra de símbolos para toque, pré-visualização mobile/desktop, terminal remoto, voz PT e PWA instalável.
              </p>
            </div>
          </div>

          {/* Environment color key (Precision Tech) */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-800/80 pt-4 text-xs text-slate-300">
            {ENVIRONMENT_ORDER.map((envId) => {
              const meta = ENVIRONMENT_META[envId];
              return (
                <span key={envId} className="inline-flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                  <span className="font-medium text-slate-200">{meta.label}</span>
                </span>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#00E5FF]" />
              {capabilities?.hasGeminiKey
                ? `IA Gemini ativa (${capabilities.aiModel}) + fallback offline`
                : `${capabilities?.offlineScenarios ?? 7} cenários offline prontos a executar`}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#E6C26E]" />
              Cofre AES-256-GCM · Exportação ZIP portável
            </span>
          </div>
        </div>

        {/* Right auth card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-[#00E5FF]/20 bg-[#0F1A2E]/92 p-6 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-7">
            {apiUnavailable ? (
              <div className="mb-4 space-y-3">
                <div className="rounded-xl border border-cyan-400/35 bg-[#00E5FF]/10 p-3.5 text-xs leading-relaxed text-slate-100">
                  Bem-vindo ao <strong>RAVO STUDIO</strong>. Neste alojamento tudo funciona diretamente no teu dispositivo para criar projetos, carregar ficheiros do telefone, organizar tarefas/notas e exportar backups.
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Como queres ser chamado? (opcional)
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: Joel"
                    className="min-h-11 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                  />
                </div>
              </div>
            ) : null}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDemo()}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-3 text-sm font-bold text-[#0B1220] transition hover:bg-cyan-300 disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {apiUnavailable ? 'Entrar no RAVO STUDIO' : 'Entrar em 1 clique (Conta Demo)'}
            </button>
            <p className="mt-2 text-center text-xs text-slate-400">
              {apiUnavailable
                ? 'O teu progresso fica guardado neste dispositivo'
                : 'demo@ravo.dev · Já inclui projeto de calculadora com testes reais'}
            </p>

            {!apiUnavailable ? (
              <>
                <div className="my-5 flex items-center gap-3 text-xs text-slate-500">
                  <div className="h-px flex-1 bg-slate-800" />
                  <span>ou use a sua conta</span>
                  <div className="h-px flex-1 bg-slate-800" />
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-[#0B1220] p-1">
                  <button
                    type="button"
                    onClick={() => setTab('login')}
                    className={`min-h-10 rounded-lg text-sm font-semibold transition ${
                      tab === 'login'
                        ? 'bg-[#0F1A2E] text-white shadow-xs ring-1 ring-[#00E5FF]/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Iniciar Sessão
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('register')}
                    className={`min-h-10 rounded-lg text-sm font-semibold transition ${
                      tab === 'register'
                        ? 'bg-[#0F1A2E] text-white shadow-xs ring-1 ring-[#00E5FF]/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
                  {tab === 'register' ? (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Nome
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="O seu nome"
                        className="min-h-11 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                      />
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nome@exemplo.com"
                      className="min-h-11 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-300">
                      Palavra-passe
                    </label>
                    <input
                      type="password"
                      required
                      minLength={tab === 'register' ? 8 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
                      className="min-h-11 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#00E5FF]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E6C26E]/40 bg-[#0B1220] px-4 text-sm font-semibold text-[#F1F5F9] transition hover:border-[#E6C26E] hover:bg-[#132038] disabled:opacity-60"
                  >
                    {submitting
                      ? 'A processar...'
                      : tab === 'login'
                        ? 'Entrar no Studio'
                        : 'Registar e Começar'}
                    <ArrowRight className="h-4 w-4 text-[#E6C26E]" />
                  </button>
                </form>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
