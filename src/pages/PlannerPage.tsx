import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { StudyTask } from '../types';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function futureIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function PlannerPage() {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'daily' | 'weekly' | 'pending'>('daily');
  const [selectedDate, setSelectedDate] = useState(todayIso());

  // AI Plan Generator State
  const [aiSubject, setAiSubject] = useState('');
  const [aiTopics, setAiTopics] = useState('');
  const [aiExamDate, setAiExamDate] = useState(futureIso(10));
  const [aiHours, setAiHours] = useState(2.5);
  const [aiPrefTime, setAiPrefTime] = useState<'morning' | 'afternoon' | 'evening' | 'night'>('evening');
  const [aiBreak, setAiBreak] = useState(15);
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [aiPriority, setAiPriority] = useState<'low' | 'medium' | 'high'>('high');
  const [generating, setGenerating] = useState(false);

  // Manual Task Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<StudyTask | null>(null);
  const [tSubject, setTSubject] = useState('');
  const [tTitle, setTTitle] = useState('');
  const [tTopic, setTTopic] = useState('');
  const [tDate, setTDate] = useState(todayIso());
  const [tStart, setTStart] = useState('17:00');
  const [tEnd, setTEnd] = useState('18:00');
  const [tPriority, setTPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [tDifficulty, setTDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [tDeadline, setTDeadline] = useState('');
  const [tNotes, setTNotes] = useState('');
  const [savingTask, setSavingTask] = useState(false);

  const loadTasks = useCallback(async () => {
    try {
      const res = await apiRequest<{ tasks: StudyTask[] }>('/api/planner/tasks');
      setTasks(res.tasks);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load study schedule.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
  const overdueCount = tasks.filter(
    (t) => t.status !== 'completed' && t.scheduled_date < todayIso()
  ).length;

  const dailyTasks = useMemo(
    () => tasks.filter((t) => t.scheduled_date === selectedDate),
    [tasks, selectedDate]
  );

  const weeklyGroups = useMemo(() => {
    const start = new Date(selectedDate + 'T00:00:00');
    const days: Array<{ date: string; label: string; items: StudyTask[] }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      days.push({
        date: iso,
        label,
        items: tasks.filter((t) => t.scheduled_date === iso),
      });
    }
    return days;
  }, [selectedDate, tasks]);

  const pendingTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'completed'),
    [tasks]
  );

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const topicList = aiTopics
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!aiSubject.trim() || topicList.length === 0) {
      showToast('Enter a subject and at least one topic to schedule.', 'error');
      return;
    }

    setGenerating(true);
    try {
      const res = await apiRequest<{ tasks: StudyTask[] }>('/api/planner/generate', {
        method: 'POST',
        body: {
          subject: aiSubject.trim(),
          topics: topicList,
          examDate: aiExamDate,
          hoursPerDay: aiHours,
          preferredTime: aiPrefTime,
          breakMinutes: aiBreak,
          difficulty: aiDifficulty,
          priority: aiPriority,
        },
      });
      await loadTasks();
      setView('weekly');
      showToast(`Generated ${res.tasks.length} conflict-free study blocks.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Study plan generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const openNewTaskModal = () => {
    setEditingTask(null);
    setTSubject('');
    setTTitle('');
    setTTopic('');
    setTDate(selectedDate);
    setTStart('17:00');
    setTEnd('18:00');
    setTPriority('medium');
    setTDifficulty('medium');
    setTDeadline('');
    setTNotes('');
    setModalOpen(true);
  };

  const openEditTaskModal = (task: StudyTask) => {
    setEditingTask(task);
    setTSubject(task.subject);
    setTTitle(task.title);
    setTTopic(task.topic);
    setTDate(task.scheduled_date);
    setTStart(task.start_time);
    setTEnd(task.end_time);
    setTPriority(task.priority);
    setTDifficulty(task.difficulty);
    setTDeadline(task.deadline || '');
    setTNotes(task.notes || '');
    setModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const [sh, sm] = tStart.split(':').map(Number);
    const [eh, em] = tEnd.split(':').map(Number);
    const dur = eh * 60 + em - (sh * 60 + sm);
    if (dur < 10) {
      showToast('End time must be at least 10 minutes after start time.', 'error');
      return;
    }

    setSavingTask(true);
    try {
      const payload = {
        subject: tSubject.trim(),
        title: tTitle.trim(),
        topic: tTopic.trim(),
        scheduledDate: tDate,
        startTime: tStart,
        endTime: tEnd,
        durationMinutes: dur,
        priority: tPriority,
        difficulty: tDifficulty,
        deadline: tDeadline,
        notes: tNotes.trim(),
      };
      if (editingTask) {
        await apiRequest(`/api/planner/tasks/${editingTask.id}`, {
          method: 'PATCH',
          body: payload,
        });
        showToast('Task updated.', 'success');
      } else {
        await apiRequest('/api/planner/tasks', {
          method: 'POST',
          body: payload,
        });
        showToast('Study task added.', 'success');
      }
      setModalOpen(false);
      loadTasks();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save task.', 'error');
    } finally {
      setSavingTask(false);
    }
  };

  const toggleStatus = async (task: StudyTask) => {
    const next = task.status === 'completed' ? 'pending' : 'completed';
    try {
      await apiRequest(`/api/planner/tasks/${task.id}`, {
        method: 'PATCH',
        body: { status: next },
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
      if (next === 'completed') {
        showToast('Task completed and study minutes logged.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update task.', 'error');
    }
  };

  const deleteTask = async (id: string) => {
    try {
      await apiRequest(`/api/planner/tasks/${id}`, { method: 'DELETE' });
      setTasks((prev) => prev.filter((t) => t.id !== id));
      showToast('Task deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete task.', 'error');
    }
  };

  const handleReschedule = async () => {
    try {
      const res = await apiRequest<{ rescheduledCount: number; tasks: StudyTask[] }>(
        '/api/planner/reschedule-incomplete',
        { method: 'POST' }
      );
      setTasks(res.tasks);
      showToast(
        res.rescheduledCount > 0
          ? `Rescheduled ${res.rescheduledCount} incomplete task(s) to tomorrow.`
          : 'No overdue incomplete tasks to reschedule.',
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reschedule tasks.', 'error');
    }
  };

  const renderTaskRow = (task: StudyTask) => {
    const done = task.status === 'completed';
    return (
      <div
        key={task.id}
        className={`rounded-xl border p-4 flex items-start gap-3 transition-colors ${
          done
            ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-[#090E1E]/60 opacity-75'
            : 'border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#090E1E]'
        }`}
      >
        <button
          type="button"
          onClick={() => toggleStatus(task)}
          aria-label={done ? 'Mark pending' : 'Mark completed'}
          className="mt-0.5 text-indigo-600 dark:text-indigo-400 cursor-pointer shrink-0"
        >
          {done ? <CheckCircle2 className="w-5 h-5 text-emerald-600" /> : <Circle className="w-5 h-5" />}
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-semibold ${
              done ? 'line-through text-slate-500' : 'text-[#0B1226] dark:text-white'
            }`}
          >
            {task.title}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            {task.subject} · {task.scheduled_date} · {task.start_time}–{task.end_time} ({task.duration_minutes}m) ·{' '}
            <span className="capitalize">{task.priority} priority</span>
            {task.deadline ? ` · Exam ${task.deadline}` : ''}
          </p>
          {task.notes && (
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">{task.notes}</p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => openEditTaskModal(task)}
            aria-label="Edit task"
            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => deleteTask(task.id)}
            aria-label="Delete task"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Left: AI Timetable Generator */}
      <form
        onSubmit={handleGeneratePlan}
        className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 space-y-4 self-start"
      >
        <div>
          <h2 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
            AI Study Timetable Generator
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Build a realistic, non-overlapping schedule tailored to your exam date
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Subject Name
          </label>
          <input
            type="text"
            required
            value={aiSubject}
            onChange={(e) => setAiSubject(e.target.value)}
            placeholder="e.g., Database Management Systems"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Topics to Complete (comma or line separated)
          </label>
          <textarea
            rows={3}
            required
            value={aiTopics}
            onChange={(e) => setAiTopics(e.target.value)}
            placeholder="ER Modeling, Normalization, SQL Joins, Indexing & B+ Trees, Transactions"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] p-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Exam Date
            </label>
            <input
              type="date"
              required
              value={aiExamDate}
              onChange={(e) => setAiExamDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Hours / Day
            </label>
            <input
              type="number"
              step={0.5}
              min={0.5}
              max={12}
              value={aiHours}
              onChange={(e) => setAiHours(Number(e.target.value) || 2)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Preferred Time
            </label>
            <select
              value={aiPrefTime}
              onChange={(e) =>
                setAiPrefTime(e.target.value as 'morning' | 'afternoon' | 'evening' | 'night')
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-xs"
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
              <option value="night">Night</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Break (min)
            </label>
            <input
              type="number"
              min={5}
              max={60}
              value={aiBreak}
              onChange={(e) => setAiBreak(Number(e.target.value) || 15)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Difficulty
            </label>
            <select
              value={aiDifficulty}
              onChange={(e) => setAiDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-xs"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Priority
            </label>
            <select
              value={aiPriority}
              onChange={(e) => setAiPriority(e.target.value as 'low' | 'medium' | 'high')}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-xs"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={generating}
          className="w-full py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {generating && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{generating ? 'Building Schedule...' : 'Generate AI Timetable'}</span>
        </button>
      </form>

      {/* Right: Schedule Views */}
      <div className="lg:col-span-8 space-y-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 space-y-5">
          {/* Header & Progress */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1226] dark:text-white">
                Your Study Schedule
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {completedCount} of {tasks.length} tasks completed ({progressPct}%)
                {overdueCount > 0 ? ` · ${overdueCount} overdue` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {overdueCount > 0 && (
                <button
                  type="button"
                  onClick={handleReschedule}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reschedule Incomplete</span>
                </button>
              )}
              <button
                type="button"
                onClick={openNewTaskModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1226] dark:bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Task</span>
              </button>
            </div>
          </div>

          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#4F46E5] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* View Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800 w-fit">
              {[
                { id: 'daily', label: 'Daily Schedule' },
                { id: 'weekly', label: 'Weekly Timetable' },
                { id: 'pending', label: `Pending (${pendingTasks.length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id as 'daily' | 'weekly' | 'pending')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                    view === tab.id
                      ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {view !== 'pending' && (
              <div className="flex items-center gap-2">
                {selectedDate !== todayIso() && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayIso())}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Today
                  </button>
                )}
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-1.5 text-xs font-mono w-fit"
                />
              </div>
            )}
          </div>

          {/* Task Content */}
          {loading ? (
            <div className="space-y-3 animate-pulse">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : view === 'daily' ? (
            dailyTasks.length === 0 ? (
              <div className="text-center py-10">
                <CalendarClock className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No tasks scheduled for {selectedDate}. Add one manually or generate an AI timetable.
                </p>
              </div>
            ) : (
              <div className="space-y-3">{dailyTasks.map(renderTaskRow)}</div>
            )
          ) : view === 'weekly' ? (
            <div className="space-y-5">
              {weeklyGroups.map((day) => (
                <div key={day.date}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-display text-xs font-bold text-slate-500 dark:text-slate-400">
                      {day.label} ({day.date})
                    </h3>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {day.items.length} block{day.items.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  {day.items.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-slate-500 py-2 pl-2">
                      Open day
                    </p>
                  ) : (
                    <div className="space-y-2.5">{day.items.map(renderTaskRow)}</div>
                  )}
                </div>
              ))}
            </div>
          ) : pendingTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-10">
              All scheduled study tasks are complete!
            </p>
          ) : (
            <div className="space-y-3">{pendingTasks.map(renderTaskRow)}</div>
          )}
        </div>
      </div>

      {/* Add/Edit Task Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveTask}
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
                {editingTask ? 'Edit Study Task' : 'Add Study Task'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={tSubject}
                  onChange={(e) => setTSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Task Title</label>
                <input
                  type="text"
                  required
                  value={tTitle}
                  onChange={(e) => setTTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={tDate}
                  onChange={(e) => setTDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Start</label>
                <input
                  type="time"
                  required
                  value={tStart}
                  onChange={(e) => setTStart(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">End</label>
                <input
                  type="time"
                  required
                  value={tEnd}
                  onChange={(e) => setTEnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2.5 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Priority</label>
                <select
                  value={tPriority}
                  onChange={(e) => setTPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2.5 py-2 text-xs"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Difficulty</label>
                <select
                  value={tDifficulty}
                  onChange={(e) => setTDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2.5 py-2 text-xs"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Exam Deadline</label>
                <input
                  type="date"
                  value={tDeadline}
                  onChange={(e) => setTDeadline(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2.5 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Notes</label>
              <textarea
                rows={2}
                value={tNotes}
                onChange={(e) => setTNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] p-3 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTask}
                className="px-4 py-2 rounded-xl bg-[#4F46E5] text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-2"
              >
                {savingTask && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{editingTask ? 'Save Changes' : 'Create Task'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </motion.div>
  );
}
