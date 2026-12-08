import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FileCode2,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { AppRoute, SearchResults } from '../types';

interface AppShellProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, itemId?: string) => void;
  onDemoReset?: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV: Array<{
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'tutor', label: 'AI Tutor', icon: MessageSquare },
  { id: 'documents', label: 'My Documents', icon: FileText },
  { id: 'summarizer', label: 'Summarizer', icon: BookOpen },
  { id: 'quizzes', label: 'Quiz Generator', icon: HelpCircle },
  { id: 'exam-prep', label: 'Exam Preparation', icon: ClipboardList },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'planner', label: 'Study Planner', icon: CalendarClock },
  { id: 'progress', label: 'Progress Tracker', icon: BarChart3 },
];

const SECONDARY_NAV: Array<{
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'about-project', label: 'About Project', icon: FileCode2 },
  { id: 'settings', label: 'Profile & Settings', icon: Settings },
];

const ALL_NAV = [...PRIMARY_NAV, ...SECONDARY_NAV];

export function AppShell({ currentRoute, onNavigate, onDemoReset, children }: AppShellProps) {
  const { user, logout, updateProfile, resetDemo } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Focus Study Timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<SearchResults>(`/api/search?q=${encodeURIComponent(trimmed)}`);
        setSearchResults(res);
        setSearchOpen(true);
      } catch {
        // Ignore transient search errors
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleSaveTimer = async () => {
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    setTimerRunning(false);
    setElapsedSeconds(0);
    try {
      await apiRequest('/api/study-sessions', {
        method: 'POST',
        body: {
          subject: user?.preferredSubjects?.[0] || 'Focused Study',
          topic: 'Focus Timer Session',
          durationMinutes: mins,
        },
      });
      showToast(`Logged ${mins} min study session to your progress tracker.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not log session.', 'error');
    }
  };

  const handleToggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    toggleTheme();
    updateProfile({ theme: next }).catch(() => undefined);
  };

  const handleResetDemo = async () => {
    setResettingDemo(true);
    try {
      await resetDemo();
      onDemoReset?.();
      showToast('Demo workspace restored with fresh sample study records.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reset demo data.', 'error');
    } finally {
      setResettingDemo(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const currentTitle = ALL_NAV.find((i) => i.id === currentRoute)?.label || 'Dashboard';
  const totalSearchHits = searchResults
    ? searchResults.documents.length +
      searchResults.summaries.length +
      searchResults.decks.length +
      searchResults.tasks.length +
      searchResults.conversations.length
    : 0;

  const initials = (user?.name || 'S')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderNavButton = (item: {
    id: AppRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }) => {
    const Icon = item.icon;
    const active = currentRoute === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onNavigate(item.id);
          setMobileOpen(false);
        }}
        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
          active
            ? 'bg-[#EEF0FF] dark:bg-indigo-600/20 text-[#3730A3] dark:text-indigo-200 font-semibold shadow-2xs'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-[#0B1226] dark:hover:text-white'
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${
            active ? 'text-[#4F46E5] dark:text-indigo-300' : 'text-slate-400 dark:text-slate-400'
          }`}
        />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  const renderNavContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-[#0B1226] dark:bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-[#0B1226] dark:text-white whitespace-nowrap">
            AI Study Buddy
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <p className="px-3.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Study Workspace
          </p>
          <div className="space-y-1">{PRIMARY_NAV.map(renderNavButton)}</div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <p className="px-3.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Project &amp; Account
          </p>
          <div className="space-y-1">{SECONDARY_NAV.map(renderNavButton)}</div>
        </div>
      </nav>

      <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-3 px-2 py-2 rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E]">
          {user?.avatarUrl && user.avatarUrl.startsWith('data:image/') ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#0B1226] dark:bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#0B1226] dark:text-white truncate">
              {user?.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user?.isDemo ? 'Demo Account' : user?.academicLevel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            title="Log out"
            aria-label="Log out"
            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8FC] dark:bg-[#090E1E] text-[#0B1226] dark:text-[#F1F4FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D152C] sticky top-0 h-screen">
        {renderNavContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0D152C] h-full shadow-xl z-10">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0D152C]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold text-[#0B1226] dark:text-white truncate">
              {currentTitle}
            </h1>
          </div>

          {/* Global Search */}
          <div ref={searchRef} className="relative flex-1 max-w-md hidden sm:block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => searchResults && setSearchOpen(true)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents, notes, decks, tasks..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] pl-10 pr-4 py-2 text-sm text-[#0B1226] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searchOpen && searchResults && (
              <div className="absolute left-0 right-0 mt-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] shadow-xl max-h-96 overflow-y-auto p-3 space-y-3 z-40">
                {totalSearchHits === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                    No matching documents, notes, or tasks found.
                  </p>
                ) : (
                  <>
                    {searchResults.documents.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-1">
                          Documents
                        </p>
                        {searchResults.documents.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              onNavigate('documents', d.id);
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sm flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="truncate">{d.file_name}</span>
                            <span className="text-xs text-slate-400 shrink-0">{d.page_count}p</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.summaries.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-1">
                          Saved Summaries
                        </p>
                        {searchResults.summaries.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              onNavigate('summarizer', s.id);
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sm truncate cursor-pointer"
                          >
                            {s.title}
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.decks.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-1">
                          Flashcard Decks
                        </p>
                        {searchResults.decks.map((dk) => (
                          <button
                            key={dk.id}
                            type="button"
                            onClick={() => {
                              onNavigate('flashcards', dk.id);
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sm truncate cursor-pointer"
                          >
                            {dk.title} · <span className="text-xs text-slate-400">{dk.subject}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.tasks.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-1">
                          Study Tasks
                        </p>
                        {searchResults.tasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              onNavigate('planner');
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sm flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="truncate">{t.title}</span>
                            <span className="text-xs text-slate-400 shrink-0">{t.scheduled_date}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.conversations.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2 mb-1">
                          Tutor Chats
                        </p>
                        {searchResults.conversations.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              onNavigate('tutor', c.id);
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sm truncate cursor-pointer"
                          >
                            {c.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Controls: Focus Timer & Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2.5 py-1.5">
              <Timer className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="font-mono text-xs font-medium tabular-nums">
                {formatTimer(elapsedSeconds)}
              </span>
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                aria-label={timerRunning ? 'Pause study timer' : 'Start study timer'}
                className="p-1 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              {elapsedSeconds >= 30 && (
                <button
                  type="button"
                  onClick={handleSaveTimer}
                  title="Log study session"
                  aria-label="Log study session"
                  className="p-1 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* College Demo Mode Banner (only shown for isolated demo student account) */}
        {user?.isDemo && (
          <div className="border-b border-indigo-200/70 dark:border-indigo-900/60 bg-[#EEF0FF]/70 dark:bg-indigo-950/35 px-4 sm:px-6 py-2">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-indigo-950 dark:text-indigo-200">
                <span className="font-semibold">College Demo Mode</span> · Exploring isolated sample
                records for Ananya Verma (B.Tech CSE)
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('about-project')}
                  className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  About Project
                </button>
                <button
                  type="button"
                  onClick={handleResetDemo}
                  disabled={resettingDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300/80 dark:border-indigo-800 bg-white dark:bg-[#111B36] px-2.5 py-1 font-semibold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-900/40 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {resettingDemo ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3 h-3" />
                  )}
                  <span>{resettingDemo ? 'Resetting...' : 'Reset Demo Data'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
