import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Layout, type AppRoute } from './components/Layout.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { I18nProvider } from './context/I18nContext.tsx';
import { ToastProvider, useToast } from './context/ToastContext.tsx';
import { AssistantHubPage } from './pages/AssistantHubPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { CostsPage } from './pages/CostsPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ProjectWorkspacePage } from './pages/ProjectWorkspacePage.tsx';
import { RoadmapPage } from './pages/RoadmapPage.tsx';
import { SecurityPage } from './pages/SecurityPage.tsx';
import { UsagePage } from './pages/UsagePage.tsx';
import { BetweenLivesGame } from './game/betweenLives/BetweenLivesGame.tsx';
import type { VoiceIntentResult } from './types.ts';

type ExtendedRoute = AppRoute | { name: 'game' };

function parseRoute(pathname: string): ExtendedRoute {
  if (pathname === '/assistant') return { name: 'assistant' };
  if (pathname === '/roadmap') return { name: 'roadmap' };
  if (pathname === '/usage') return { name: 'usage' };
  if (pathname === '/security') return { name: 'security' };
  if (pathname === '/costs') return { name: 'costs' };
  if (pathname === '/jogo' || pathname === '/between-lives') return { name: 'game' };
  const match = pathname.match(/^\/projects\/([^/]+)$/);
  if (match) {
    return { name: 'project', projectId: decodeURIComponent(match[1]) };
  }
  return { name: 'dashboard' };
}

function AppShell() {
  const { user, loading, localOnlyMode } = useAuth();
  const { notify } = useToast();
  const [route, setRoute] = useState<ExtendedRoute>(() => parseRoute(window.location.pathname));
  const [pendingVoiceAction, setPendingVoiceAction] = useState<VoiceIntentResult | null>(null);

  const navigate = useCallback((to: string) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
    }
    setRoute(parseRoute(to));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleVoiceAction = useCallback(
    (result: VoiceIntentResult) => {
      if (result.intent === 'criar_projeto') {
        navigate('/');
        return;
      }
      if (result.intent !== 'navegar') {
        setPendingVoiceAction(result);
      }
    },
    [navigate],
  );

  const consumeVoiceAction = useCallback(() => {
    setPendingVoiceAction(null);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-700 dark:bg-slate-950 dark:text-slate-300">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-emerald-700 border-t-transparent" />
        <p className="text-sm font-medium">A iniciar RAVO STUDIO...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const layoutRoute: AppRoute = route.name === 'game' ? { name: 'dashboard' } : route;

  return (
    <Layout route={layoutRoute} onNavigate={navigate} onVoiceAction={handleVoiceAction}>
      {route.name === 'dashboard' ? (
        <DashboardPage
          onOpenProject={(id) => navigate(`/projects/${encodeURIComponent(id)}`)}
          onOpenGame={() => navigate('/jogo')}
        />
      ) : null}

      {route.name === 'game' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F1A2E] dark:text-slate-200"
            >
              ← Voltar ao Painel
            </button>
          </div>
          <BetweenLivesGame projectId="between-lives-standalone" onNotify={notify} />
        </div>
      ) : null}

      {route.name === 'assistant' ? <AssistantHubPage /> : null}
      {route.name === 'roadmap' ? <RoadmapPage /> : null}

      {(route.name === 'usage' || route.name === 'security' || route.name === 'costs') && localOnlyMode ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs dark:border-slate-800 dark:bg-[#0F1A2E]">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Área disponível apenas com servidor online
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Esta app está a funcionar no <strong>Modo Local</strong> no teu dispositivo. Podes voltar ao painel ou jogar <strong>Between Lives</strong> diretamente offline.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-11 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Voltar ao Painel
            </button>
            <button
              type="button"
              onClick={() => navigate('/jogo')}
              className="min-h-11 rounded-xl bg-[#D4A373] px-5 text-sm font-bold text-[#141414] hover:bg-[#e1b78d]"
            >
              Jogar Between Lives
            </button>
          </div>
        </div>
      ) : (
        <>
          {route.name === 'usage' ? <UsagePage /> : null}
          {route.name === 'security' ? <SecurityPage /> : null}
          {route.name === 'costs' ? <CostsPage /> : null}
        </>
      )}

      {route.name === 'project' ? (
        <ProjectWorkspacePage
          projectId={route.projectId}
          onBack={() => navigate('/')}
          voiceAction={pendingVoiceAction}
          onConsumeVoiceAction={consumeVoiceAction}
        />
      ) : null}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <ToastProvider>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </ToastProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
