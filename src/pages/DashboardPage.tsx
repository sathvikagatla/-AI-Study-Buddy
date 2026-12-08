import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  Flame,
  HelpCircle,
  Layers,
  MessageSquare,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, formatBytes } from '../lib/api';
import type { AppRoute, DashboardData } from '../types';

interface DashboardPageProps {
  onNavigate: (route: AppRoute, itemId?: string) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCompleteTask = async (taskId: string) => {
    try {
      await apiRequest(`/api/planner/tasks/${taskId}`, {
        method: 'PATCH',
        body: { status: 'completed' },
      });
      showToast('Task marked completed and study session logged.', 'success');
      loadDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update task.', 'error');
    }
  };

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-76 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
          <div className="lg:col-span-4 h-76 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-[#111B36] p-8 text-center">
        <p className="text-sm text-rose-600 dark:text-rose-400 mb-4">
          {error || 'Could not load dashboard metrics.'}
        </p>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-4 py-2 rounded-xl bg-[#4F46E5] text-white text-sm font-medium cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Study Hours',
      value: `${data.stats.totalStudyHours}h`,
      sub: `${data.stats.totalStudyMinutes} min logged`,
      icon: Clock,
    },
    {
      label: 'Completed Sessions',
      value: String(data.stats.completedSessions),
      sub: 'Across all modules',
      icon: CheckCircle2,
    },
    {
      label: 'Quizzes Completed',
      value: String(data.stats.quizzesCompleted),
      sub: 'Validated attempts',
      icon: HelpCircle,
    },
    {
      label: 'Average Quiz Score',
      value: data.stats.quizzesCompleted > 0 ? `${data.stats.averageQuizScore}%` : '—',
      sub: data.stats.quizzesCompleted > 0 ? 'Overall accuracy' : 'Take your first quiz',
      icon: TrendingUp,
    },
    {
      label: 'Study Streak',
      value: `${data.stats.studyStreak}d`,
      sub: data.stats.studyStreak > 0 ? 'Active daily habit' : 'Study today to start',
      icon: Flame,
    },
  ];

  const quickActions: Array<{
    route: AppRoute;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { route: 'tutor', title: 'AI Chat Tutor', desc: 'Ask concept & coding questions', icon: MessageSquare },
    { route: 'documents', title: 'Upload PDF', desc: 'Study & query your lecture notes', icon: FileText },
    { route: 'summarizer', title: 'Smart Notes', desc: 'Generate revision summaries', icon: BookOpen },
    { route: 'quizzes', title: 'Quiz Generator', desc: 'Practice timed MCQs & review', icon: HelpCircle },
    { route: 'exam-prep', title: 'Exam Prep', desc: '2, 5, and 10-mark Q&A guides', icon: ClipboardList },
    { route: 'flashcards', title: 'Flashcards', desc: 'Flip & drill active recall decks', icon: Layers },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-7"
    >
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-[#1E2E5E]/20 bg-gradient-to-br from-[#0B1226] via-[#15224B] to-[#272060] p-6 sm:p-7 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300 mb-1.5">
            {todayFormatted}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {getGreeting()}, {user?.name?.split(' ')[0] || 'Student'}
          </h2>
          <p className="text-sm text-slate-300 mt-1.5">
            {user?.academicLevel}
            {user?.preferredSubjects?.length
              ? ` · Focusing on ${user.preferredSubjects.slice(0, 3).join(', ')}`
              : ' · Ready for today’s study session'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('tutor')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D5CE7] hover:bg-[#5B4AD4] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Ask AI Tutor</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('documents')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Upload PDF</span>
          </button>
        </div>
      </section>

      {/* KPI Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111B36] p-5 shadow-2xs transition-colors hover:border-indigo-300 dark:hover:border-indigo-700/70"
            >
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-3">
                <span className="text-xs font-medium">{card.label}</span>
                <div className="w-7 h-7 rounded-lg bg-[#EEF0FF] dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </div>
              </div>
              <p className="font-mono text-2xl font-bold tabular-nums text-[#0B1226] dark:text-white">
                {card.value}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.sub}</p>
            </div>
          );
        })}
      </section>

      {/* Activity Chart & Upcoming Deadlines */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
                7-Day Study Activity
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Minutes recorded across tutoring, PDF study, quizzes, flashcards, and planner tasks
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Full analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weeklyActivity} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="studyBarGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6D5CE7" stopOpacity={1} />
                    <stop offset="100%" stopColor="#4F46E5" stopOpacity={0.78} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(109,92,231,0.08)' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid rgba(148,163,184,0.25)',
                    backgroundColor: '#0B1226',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [`${value} min`, 'Study Time']}
                />
                <Bar dataKey="minutes" fill="url(#studyBarGradient)" radius={[6, 6, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
              Upcoming Deadlines
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
            >
              Open Planner
            </button>
          </div>

          {data.upcomingDeadlines.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <CalendarClock className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No upcoming deadlines yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                Add your exam date in Study Planner to generate a daily schedule.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="px-3.5 py-2 rounded-lg bg-[#EEF0FF] dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
              >
                Create Study Plan
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.upcomingDeadlines.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="w-full text-left py-3 first:pt-0 last:pb-0 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                >
                  <p className="text-sm font-medium truncate">{item.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {item.subject} · Due {item.deadline || item.scheduled_date} ·{' '}
                    <span className="capitalize">{item.priority} priority</span>
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Pending Tasks, Recent Docs, Recent Topics */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pending Tasks */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
              Pending Study Tasks
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
          {data.pendingTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              All clear! Add tasks or generate a plan in Study Planner.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.pendingTasks.map((task) => (
                <div key={task.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleCompleteTask(task.id)}
                    aria-label={`Mark ${task.title} as completed`}
                    className="mt-0.5 w-4 h-4 rounded border border-slate-300 dark:border-slate-600 hover:border-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950 shrink-0 transition-colors cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#0B1226] dark:text-white truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {task.subject} · {task.scheduled_date} · {task.start_time}–{task.end_time}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Documents */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
              Recent Documents
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          {data.recentDocuments.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
                No PDFs uploaded yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="px-3.5 py-2 rounded-lg bg-[#EEF0FF] dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
              >
                Upload First PDF
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentDocuments.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onNavigate('documents', doc.id)}
                  className="w-full text-left py-3 first:pt-0 last:pb-0 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                >
                  <p className="text-sm font-medium truncate">{doc.file_name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {doc.page_count} pages · {formatBytes(doc.file_size)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recently Studied Topics */}
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
              Recently Studied
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
            >
              History
            </button>
          </div>
          {data.recentTopics.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              Start chatting with AI Tutor, taking a quiz, or reviewing flashcards to log your topics.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentTopics.map((item, idx) => (
                <div key={`${item.created_at}_${idx}`} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-[#0B1226] dark:text-white truncate">
                    {item.topic || item.subject}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {item.subject} · {item.duration_minutes} min
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Quick Access Feature Cards */}
      <section>
        <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-4">
          Quick Access
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.route}
                type="button"
                onClick={() => onNavigate(act.route)}
                className="group text-left rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111B36] p-5 shadow-2xs hover:border-indigo-400 dark:hover:border-indigo-500 transition-all flex items-start gap-4 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EEF0FF] dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0 transition-colors group-hover:bg-[#4F46E5] group-hover:text-white">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#0B1226] dark:text-white">
                    {act.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{act.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </motion.div>
  );
}
