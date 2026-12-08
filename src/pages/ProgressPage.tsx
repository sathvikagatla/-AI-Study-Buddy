import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Flame, TrendingUp } from 'lucide-react';
import { motion } from 'motion/react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import type { AnalyticsData } from '../types';

export function ProgressPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<AnalyticsData>('/api/analytics');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load progress analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#111B36] p-8 text-center">
        <p className="text-sm text-rose-600 dark:text-rose-400 mb-4">{error}</p>
        <button
          type="button"
          onClick={loadAnalytics}
          className="px-4 py-2 rounded-xl bg-[#4F46E5] text-white text-sm font-medium cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const quizChartData = data.quizHistory.map((q, idx) => ({
    label: `#${idx + 1} ${q.subject.slice(0, 12)}`,
    percentage: Math.round(q.percentage),
    title: q.title,
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {/* Top KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Study Time',
            value: `${data.summary.totalStudyHours}h`,
            sub: `${data.summary.totalSessions} logged sessions`,
            icon: Clock,
          },
          {
            label: 'Completed Tasks',
            value: `${data.summary.completedTasks}/${data.summary.totalTasks}`,
            sub: 'Study planner progress',
            icon: CheckCircle2,
          },
          {
            label: 'Average Quiz Marks',
            value: data.summary.quizAttempts > 0 ? `${data.summary.averageMarks}%` : '—',
            sub: `${data.summary.quizAttempts} attempt(s)`,
            icon: TrendingUp,
          },
          {
            label: 'Learning Streak',
            value: `${data.summary.studyStreak}d`,
            sub: 'Consecutive active days',
            icon: Flame,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111B36] p-5 shadow-2xs"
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

      {/* 14-Day Study Trend */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6">
        <div className="mb-5">
          <h2 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
            Daily &amp; Weekly Study Activity (Last 14 Days)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Actual minutes logged from focus timer, tutoring, document study, quizzes, flashcards, and completed tasks
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.daily14} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="studyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid rgba(148,163,184,0.25)',
                  backgroundColor: '#0B1226',
                  color: '#F8FAFC',
                  fontSize: '12px',
                }}
                formatter={(v: unknown) => [`${v} min`, 'Study Time']}
              />
              <Area type="monotone" dataKey="minutes" stroke="#4F46E5" strokeWidth={2.5} fill="url(#studyGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Subject Progress & Quiz Performance */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6">
          <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-1">
            Subject-Wise Study Time
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Total minutes spent per subject area
          </p>
          {data.subjectProgress.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-12">
              Complete a study session or quiz to populate subject breakdown.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.subjectProgress}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="subject"
                    width={110}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      backgroundColor: '#0B1226',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                    formatter={(v: unknown) => [`${v} min`, 'Time']}
                  />
                  <Bar dataKey="minutes" fill="#6366F1" radius={[0, 6, 6, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6">
          <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-1">
            Quiz Performance Trend
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Percentage accuracy across saved quiz attempts
          </p>
          {quizChartData.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-12">
              Take your first practice quiz to track score trends.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={quizChartData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      backgroundColor: '#0B1226',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                    formatter={(v: unknown) => [`${v}%`, 'Score']}
                  />
                  <Line
                    type="monotone"
                    dataKey="percentage"
                    stroke="#4F46E5"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#4F46E5' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Frequently Studied Topics & Areas Needing Improvement */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6">
          <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-4">
            Frequently Studied Topics
          </h3>
          {data.frequentTopics.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
              No study topics recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.frequentTopics.map((item, i) => (
                <div key={i} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0B1226] dark:text-white truncate">
                      {item.topicName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.subject}</p>
                  </div>
                  <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                    {item.count}x · {item.minutes}m
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6">
          <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-4">
            Areas Needing Improvement
          </h3>
          {data.areasToImprove.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
              No weak areas flagged yet. Quiz scores under 75% and flashcards rated Difficult will appear here automatically.
            </p>
          ) : (
            <div className="space-y-3">
              {data.areasToImprove.map((item, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 p-4 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-[#0B1226] dark:text-white">
                        {item.area}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {item.reason}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-amber-800 dark:text-amber-300 shrink-0">
                    {item.metric}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </motion.div>
  );
}
