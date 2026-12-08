import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HelpCircle,
  Loader2,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { QuizAttempt, QuizRecord, StudyDocument } from '../types';

interface SubmissionBreakdown {
  questionId: string;
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
}

export function QuizPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [quizzes, setQuizzes] = useState<QuizRecord[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  // Generator Form
  const [subject, setSubject] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [numQuestions, setNumQuestions] = useState<5 | 10 | 15 | 20>(5);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [questionType, setQuestionType] = useState<'mcq' | 'true_false' | 'mixed'>('mcq');
  const [useTimer, setUseTimer] = useState(true);
  const [timerMinutes, setTimerMinutes] = useState(10);
  const [generating, setGenerating] = useState(false);

  // Active Quiz Session
  const [activeQuiz, setActiveQuiz] = useState<QuizRecord | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    attempt: QuizAttempt;
    breakdown: SubmissionBreakdown[];
  } | null>(null);

  const loadQuizzes = useCallback(async () => {
    try {
      const [docRes, quizRes] = await Promise.all([
        apiRequest<{ documents: StudyDocument[] }>('/api/documents'),
        apiRequest<{ quizzes: QuizRecord[]; attempts: QuizAttempt[] }>('/api/quizzes'),
      ]);
      setDocuments(docRes.documents);
      setQuizzes(quizRes.quizzes);
      setAttempts(quizRes.attempts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load quizzes.', 'error');
    } finally {
      setLoadingList(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadQuizzes();
  }, [loadQuizzes]);

  const startQuiz = (quiz: QuizRecord) => {
    setActiveQuiz(quiz);
    setCurrentIdx(0);
    setAnswers({});
    setResult(null);
    setConfirmSubmit(false);
    setStartedAt(Date.now());
    setSecondsLeft(useTimer ? timerMinutes * 60 : null);
  };

  const submitQuiz = useCallback(async () => {
    if (!activeQuiz || submitting) return;
    setSubmitting(true);
    setConfirmSubmit(false);
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    try {
      const res = await apiRequest<{
        attempt: QuizAttempt;
        breakdown: SubmissionBreakdown[];
      }>(`/api/quizzes/${activeQuiz.id}/submit`, {
        method: 'POST',
        body: { answers, durationSeconds },
      });
      setResult(res);
      setSecondsLeft(null);
      loadQuizzes();
      showToast(`Quiz scored: ${res.attempt.score}/${res.attempt.total_questions} (${res.attempt.percentage}%)`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit quiz.', 'error');
    } finally {
      setSubmitting(false);
    }
  }, [activeQuiz, answers, loadQuizzes, showToast, startedAt, submitting]);

  // Countdown Timer Effect
  useEffect(() => {
    if (secondsLeft === null || result) return;
    if (secondsLeft <= 0) {
      submitQuiz();
      return;
    }
    const id = window.setTimeout(() => setSecondsLeft((s) => (s !== null ? s - 1 : null)), 1000);
    return () => window.clearTimeout(id);
  }, [secondsLeft, result, submitQuiz]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveSubject =
      subject.trim() ||
      documents.find((d) => d.id === documentId)?.file_name.replace(/\.pdf$/i, '') ||
      '';
    if (!effectiveSubject) {
      showToast('Enter a subject/topic or select an uploaded PDF.', 'error');
      return;
    }

    setGenerating(true);
    try {
      const res = await apiRequest<{ quiz: QuizRecord }>('/api/quizzes/generate', {
        method: 'POST',
        body: {
          subject: effectiveSubject,
          documentId: documentId || undefined,
          numQuestions,
          difficulty,
          questionType,
        },
      });
      setQuizzes((prev) => [res.quiz, ...prev]);
      startQuiz(res.quiz);
      showToast(`Generated ${res.quiz.questions.length} validated quiz questions.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate quiz.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    try {
      await apiRequest(`/api/quizzes/${quizId}`, { method: 'DELETE' });
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      setAttempts((prev) => prev.filter((a) => a.quiz_id !== quizId));
      showToast('Quiz deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete quiz.', 'error');
    }
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Active Quiz Taking or Results View
  if (activeQuiz) {
    if (result) {
      return (
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-1">
                Quiz Complete · {result.attempt.performance_level}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1226] dark:text-white">
                {result.attempt.score} / {result.attempt.total_questions} Correct ({result.attempt.percentage}%)
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {activeQuiz.title} · Completed in {result.attempt.duration_seconds}s
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => startQuiz(activeQuiz)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry Quiz</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveQuiz(null);
                  setResult(null);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
              >
                Back to Quizzes
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {activeQuiz.questions.map((q, idx) => {
              const b = result.breakdown.find((item) => item.questionId === q.id);
              const isCorrect = Boolean(b?.isCorrect);
              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-5 sm:p-6 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-base font-semibold text-[#0B1226] dark:text-white">
                      {idx + 1}. {q.question}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                        isCorrect
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <XCircle className="w-4 h-4" />
                      )}
                      <span>{isCorrect ? 'Correct' : 'Incorrect'}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const isCorrectOpt = optIdx === q.correctIndex;
                      const isSelected = b?.selectedIndex === optIdx;
                      const style = isCorrectOpt
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                        : isSelected
                          ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300';
                      return (
                        <div key={optIdx} className={`rounded-xl border px-3.5 py-2.5 text-sm ${style}`}>
                          <span className="font-mono text-xs mr-2">{String.fromCharCode(65 + optIdx)}.</span>
                          {opt}
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 bg-[#F7F8FC] dark:bg-[#090E1E] rounded-xl p-3.5">
                    <span className="font-semibold text-[#0B1226] dark:text-white">Explanation: </span>
                    {q.explanation}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    const q = activeQuiz.questions[currentIdx];
    const answeredCount = Object.keys(answers).length;
    const progressPct = Math.round(((currentIdx + 1) / activeQuiz.questions.length) * 100);

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                {activeQuiz.subject} · Question {currentIdx + 1} of {activeQuiz.questions.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {answeredCount} of {activeQuiz.questions.length} answered
              </p>
            </div>
            <div className="flex items-center gap-3">
              {secondsLeft !== null && (
                <div className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-[#0B1226] dark:text-white">
                  <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{formatClock(secondsLeft)}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setActiveQuiz(null)}
                className="text-xs text-slate-500 hover:text-[#0B1226] dark:hover:text-white cursor-pointer"
              >
                Exit
              </button>
            </div>
          </div>

          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#4F46E5] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Quick Question Navigator */}
          <div className="flex flex-wrap gap-1.5">
            {activeQuiz.questions.map((item, idx) => {
              const isAnswered = answers[item.id] !== undefined;
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`w-8 h-8 rounded-lg font-mono text-xs font-semibold transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#4F46E5] text-white'
                      : isAnswered
                        ? 'bg-[#EEF0FF] dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-700'
                        : 'bg-[#F7F8FC] dark:bg-[#090E1E] text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div>
            <h2 className="font-display text-xl font-bold text-[#0B1226] dark:text-white leading-snug mb-5">
              {q.question}
            </h2>
            <div className="space-y-2.5">
              {q.options.map((opt, optIdx) => {
                const selected = answers[q.id] === optIdx;
                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                    className={`w-full text-left rounded-xl border px-4 py-3.5 text-sm transition-colors flex items-center gap-3 cursor-pointer ${
                      selected
                        ? 'border-indigo-500 bg-[#EEF0FF] dark:bg-indigo-950/60 text-[#0B1226] dark:text-white font-medium'
                        : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-lg border border-current/25 font-mono text-xs flex items-center justify-center shrink-0">
                      {String.fromCharCode(65 + optIdx)}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>

            {currentIdx < activeQuiz.questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => i + 1)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0B1226] dark:bg-indigo-600 text-white text-sm font-semibold cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSubmit(true)}
                className="px-5 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-sm font-semibold cursor-pointer"
              >
                Submit Quiz
              </button>
            )}
          </div>
        </div>

        {confirmSubmit && (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setConfirmSubmit(false)}
          >
            <div
              className="max-w-sm w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-2">
                Submit your quiz?
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
                You have answered {answeredCount} out of {activeQuiz.questions.length} questions.
              </p>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
                >
                  Keep Reviewing
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={submitQuiz}
                  className="px-4 py-2 rounded-xl bg-[#4F46E5] text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Confirm Submit</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Left: Quiz Builder */}
      <form
        onSubmit={handleGenerate}
        className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 space-y-4 self-start"
      >
        <div>
          <h2 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
            Create an AI Practice Quiz
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Validated MCQs and True/False assessments from any topic or uploaded PDF
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Subject or Topic
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g., Operating Systems — Virtual Memory"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Source PDF (Optional)
          </label>
          <select
            value={documentId}
            onChange={(e) => setDocumentId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2.5 text-sm"
          >
            <option value="">General topic (no PDF)</option>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.file_name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Questions
            </label>
            <select
              value={numQuestions}
              onChange={(e) => setNumQuestions(Number(e.target.value) as 5 | 10 | 15 | 20)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-sm"
            >
              {[5, 10, 15, 20].map((n) => (
                <option key={n} value={n}>
                  {n} Questions
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-sm"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Question Type
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'mcq', label: 'MCQ' },
              { id: 'true_false', label: 'True / False' },
              { id: 'mixed', label: 'Mixed' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setQuestionType(t.id as 'mcq' | 'true_false' | 'mixed')}
                className={`py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                  questionType === t.id
                    ? 'bg-[#EEF0FF] dark:bg-indigo-950/70 border-indigo-500 text-indigo-800 dark:text-indigo-200 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={useTimer}
              onChange={(e) => setUseTimer(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Enable countdown timer</span>
          </label>
          {useTimer && (
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={2}
                max={60}
                value={timerMinutes}
                onChange={(e) => setTimerMinutes(Math.max(2, Math.min(60, Number(e.target.value) || 10)))}
                className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2 py-1 text-xs font-mono text-center"
              />
              <span className="text-xs text-slate-500">min</span>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={generating}
          className="w-full py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {generating && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{generating ? 'Generating Quiz...' : 'Generate & Start Quiz'}</span>
        </button>
      </form>

      {/* Right: Saved Quizzes & Past Attempts */}
      <div className="lg:col-span-7 space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6">
          <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-4">
            Your Quizzes ({quizzes.length})
          </h3>
          {loadingList ? (
            <div className="space-y-3 animate-pulse">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : quizzes.length === 0 ? (
            <div className="text-center py-8">
              <HelpCircle className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No quizzes generated yet. Configure a topic on the left to begin practicing.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {quizzes.map((qz) => (
                <div
                  key={qz.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B1226] dark:text-white truncate">
                      {qz.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {qz.attempt_count} attempt{qz.attempt_count === 1 ? '' : 's'}
                      {qz.best_score !== null ? ` · Best score ${Math.round(qz.best_score)}%` : ' · Not attempted'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startQuiz(qz)}
                      className="px-3.5 py-2 rounded-xl bg-[#EEF0FF] dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/70 transition-colors cursor-pointer"
                    >
                      {qz.attempt_count > 0 ? 'Retake' : 'Start'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuiz(qz.id)}
                      aria-label={`Delete ${qz.title}`}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6">
          <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-4">
            Recent Attempt History
          </h3>
          {attempts.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
              Completed quiz scores will be logged here.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Quiz</th>
                    <th className="py-2 px-3 font-medium text-right">Score</th>
                    <th className="py-2 pl-3 font-medium">Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attempts.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 font-medium text-[#0B1226] dark:text-white">
                        {a.title || a.subject}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {a.score}/{a.total_questions} ({Math.round(a.percentage)}%)
                      </td>
                      <td className="py-2.5 pl-3 text-xs text-slate-600 dark:text-slate-300">
                        {a.performance_level}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
