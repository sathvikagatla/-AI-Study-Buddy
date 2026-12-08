import { GraduationCap } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AboutProjectPage } from './pages/AboutProjectPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { ExamPrepPage } from './pages/ExamPrepPage';
import { FlashcardsPage } from './pages/FlashcardsPage';
import { LandingPage } from './pages/LandingPage';
import { PlannerPage } from './pages/PlannerPage';
import { ProgressPage } from './pages/ProgressPage';
import { QuizPage } from './pages/QuizPage';
import { SettingsPage } from './pages/SettingsPage';
import { SummarizerPage } from './pages/SummarizerPage';
import { TutorPage } from './pages/TutorPage';
import type { AppRoute } from './types';

const VALID_ROUTES: AppRoute[] = [
  'dashboard',
  'tutor',
  'documents',
  'summarizer',
  'quizzes',
  'exam-prep',
  'flashcards',
  'planner',
  'progress',
  'about-project',
  'settings',
];

function readHashRoute(): AppRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as AppRoute;
  return VALID_ROUTES.includes(raw) ? raw : 'dashboard';
}

function WorkspaceRouter() {
  const { isAuthenticated, initializing, loginDemo } = useAuth();
  const { showToast } = useToast();
  const [publicView, setPublicView] = useState<'landing' | 'login' | 'register' | 'about'>(() =>
    window.location.hash.includes('about-project') ? 'about' : 'landing'
  );
  const [route, setRoute] = useState<AppRoute>(() => readHashRoute());
  const [focusedItemId, setFocusedItemId] = useState<string | undefined>(undefined);
  const [workspaceVersion, setWorkspaceVersion] = useState(0);
  const [demoLaunching, setDemoLaunching] = useState(false);

  const navigate = useCallback((nextRoute: AppRoute, itemId?: string) => {
    setRoute(nextRoute);
    setFocusedItemId(itemId);
    const targetHash = `#/${nextRoute}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = readHashRoute();
      setRoute(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleLaunchDemo = useCallback(async () => {
    setDemoLaunching(true);
    try {
      await loginDemo();
      navigate('dashboard');
      showToast('Welcome to the College Demo workspace (Ananya Verma).', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start demo session.', 'error');
    } finally {
      setDemoLaunching(false);
    }
  }, [loginDemo, navigate, showToast]);

  const handleDemoResetDone = useCallback(() => {
    setWorkspaceVersion((v) => v + 1);
  }, []);

  if (initializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FC] px-4 dark:bg-[#090F22]">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F1B3D] text-white shadow-sm dark:bg-[#6D5CE7]">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <p className="font-display text-lg font-bold text-[#0F1B3D] dark:text-white">
              AI Study Buddy
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Restoring your study workspace...
            </p>
          </div>
        </div>
        <div className="mt-6 h-1.5 w-44 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#6D5CE7]" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (publicView === 'about') {
      return (
        <AboutProjectPage
          isPublic
          demoLoading={demoLaunching}
          onBackHome={() => {
            setPublicView('landing');
            window.history.replaceState(null, '', '#/');
          }}
          onLaunchDemo={handleLaunchDemo}
          onOpenAuth={() => setPublicView('register')}
        />
      );
    }
    if (publicView === 'landing') {
      return (
        <LandingPage
          onOpenAuth={(mode) => setPublicView(mode)}
          onOpenAbout={() => setPublicView('about')}
          onLaunchDemo={handleLaunchDemo}
          demoLoading={demoLaunching}
        />
      );
    }
    return (
      <AuthPage
        initialMode={publicView}
        onBack={() => setPublicView('landing')}
        onLaunchDemo={handleLaunchDemo}
        demoLoading={demoLaunching}
      />
    );
  }

  return (
    <AppShell
      currentRoute={route}
      onNavigate={navigate}
      onDemoReset={handleDemoResetDone}
    >
      <div key={`${route}-${workspaceVersion}`}>
        {route === 'dashboard' && <DashboardPage onNavigate={navigate} />}
        {route === 'tutor' && <TutorPage initialConversationId={focusedItemId} />}
        {route === 'documents' && (
          <DocumentsPage onNavigate={navigate} initialDocumentId={focusedItemId} />
        )}
        {route === 'summarizer' && (
          <SummarizerPage onNavigate={navigate} initialSummaryId={focusedItemId} />
        )}
        {route === 'quizzes' && <QuizPage />}
        {route === 'exam-prep' && <ExamPrepPage />}
        {route === 'flashcards' && <FlashcardsPage initialDeckId={focusedItemId} />}
        {route === 'planner' && <PlannerPage />}
        {route === 'progress' && <ProgressPage />}
        {route === 'about-project' && <AboutProjectPage onNavigateModule={navigate} />}
        {route === 'settings' && <SettingsPage onDemoReset={handleDemoResetDone} />}
      </div>
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <WorkspaceRouter />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
