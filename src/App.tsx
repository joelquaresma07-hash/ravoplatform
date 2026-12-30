import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Layout, type AppRoute } from './components/Layout.tsx';
import { NewProjectModal } from './components/NewProjectModal.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { I18nProvider } from './context/I18nContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AssistantHubPage } from './pages/AssistantHubPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { CostsPage } from './pages/CostsPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ProjectWorkspacePage } from './pages/ProjectWorkspacePage.tsx';
import { RoadmapPage } from './pages/RoadmapPage.tsx';
import { SecurityPage } from './pages/SecurityPage.tsx';
import { UsagePage } from './pages/UsagePage.tsx';
import type { VoiceIntentResult } from './types.ts';

function parseRoute(rawPath: string): AppRoute {
  const pathname = rawPath.split('?')[0] || '/';
  if (pathname === '/assistant') return { name: 'assistant' };
  if (pathname === '/roadmap') return { name: 'roadmap' };
  if (pathname === '/usage') return { name: 'usage' };
  if (pathname === '/security') return { name: 'security' };
  if (pathname === '/costs') return { name: 'costs' };
  const match = pathname.match(/^\/projects\/([^/]+)$/);
  if (match) {
    return { name: 'project', projectId: decodeURIComponent(match[1]) };
  }
  return { name: 'dashboard' };
}

function AppShell() {
  const { user, loading, localOnlyMode } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [search, setSearch] = useState<string>(() => window.location.search);
  const [pendingVoiceAction, setPendingVoiceAction] = useState<VoiceIntentResult | null>(null);
  const [newProjectOpen, setNewProjectOpen] = useState(false);

  const navigate = useCallback((to: string) => {
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== to) {
      window.history.pushState({}, '', to);
    }
    const qIdx = to.indexOf('?');
    setSearch(qIdx >= 0 ? to.slice(qIdx) : '');
    setRoute(parseRoute(to));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setSearch(window.location.search);
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleVoiceAction = useCallback(
    (result: VoiceIntentResult) => {
      if (result.intent === 'criar_projeto') {
        setNewProjectOpen(true);
        return;
      }
      if (result.intent !== 'navegar') {
        setPendingVoiceAction(result);
      }
    },
    [],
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

  return (
    <Layout
      route={route}
      onNavigate={navigate}
      onNewProject={() => setNewProjectOpen(true)}
      onVoiceAction={handleVoiceAction}
    >
      {route.name === 'dashboard' ? (
        <DashboardPage
          onOpenProject={(id) => navigate(`/projects/${encodeURIComponent(id)}`)}
          onNavigate={navigate}
          onOpenNewProject={() => setNewProjectOpen(true)}
        />
      ) : null}

      {route.name === 'assistant' ? (
        <AssistantHubPage
          tabParam={(() => {
            const p = new URLSearchParams(search).get('tab');
            return p === 'chat' || p === 'planner' || p === 'translator' ? p : null;
          })()}
        />
      ) : null}
      {route.name === 'roadmap' ? <RoadmapPage /> : null}

      {(route.name === 'usage' || route.name === 'security' || route.name === 'costs') && localOnlyMode ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs dark:border-slate-800 dark:bg-[#0F1A2E]">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Área disponível apenas com servidor online
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            O RAVO STUDIO está a funcionar em <strong>Modo Local</strong> neste dispositivo. Esta secção exige ligação ao servidor backend.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-11 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Voltar ao Painel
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

      <NewProjectModal
        open={newProjectOpen}
        onClose={() => setNewProjectOpen(false)}
        onCreated={(id) => navigate(`/projects/${encodeURIComponent(id)}`)}
      />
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
