import { useCallback, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Layout, type AppRoute } from './components/Layout.tsx';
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

function parseRoute(pathname: string): AppRoute {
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
  const { user, loading } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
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

  return (
    <Layout route={route} onNavigate={navigate} onVoiceAction={handleVoiceAction}>
      {route.name === 'dashboard' ? (
        <DashboardPage onOpenProject={(id) => navigate(`/projects/${encodeURIComponent(id)}`)} />
      ) : null}

      {route.name === 'assistant' ? <AssistantHubPage /> : null}
      {route.name === 'roadmap' ? <RoadmapPage /> : null}
      {route.name === 'usage' ? <UsagePage /> : null}
      {route.name === 'security' ? <SecurityPage /> : null}
      {route.name === 'costs' ? <CostsPage /> : null}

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
