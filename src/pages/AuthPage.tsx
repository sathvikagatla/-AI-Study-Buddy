import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, GraduationCap, Info, Loader2, Rocket } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';

interface AuthPageProps {
  initialMode: 'login' | 'register';
  onBack: () => void;
  onLaunchDemo: () => void;
  demoLoading?: boolean;
}

const ACADEMIC_LEVELS = [
  'High School',
  'Undergraduate',
  'Postgraduate / Masters',
  'Competitive Exam Prep',
  'Self-Directed Learner',
];

const SUGGESTED_SUBJECTS = [
  'Computer Science',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Data Structures',
  'Operating Systems',
  'History',
  'Literature',
];

export function AuthPage({
  initialMode,
  onBack,
  onLaunchDemo,
  demoLoading = false,
}: AuthPageProps) {
  const { login, register } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [academicLevel, setAcademicLevel] = useState('Undergraduate');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['Computer Science', 'Mathematics']);
  const [customSubject, setCustomSubject] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Forgot/Reset Password state
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [issuedCode, setIssuedCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const toggleSubject = (sub: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(sub) ? prev.filter((s) => s !== sub) : prev.length < 10 ? [...prev, sub] : prev
    );
  };

  const addCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!selectedSubjects.includes(trimmed) && selectedSubjects.length < 10) {
      setSelectedSubjects((prev) => [...prev, trimmed]);
    }
    setCustomSubject('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        showToast('Welcome back to AI Study Buddy.', 'success');
      } else if (mode === 'register') {
        await register({
          name,
          email,
          password,
          academicLevel,
          preferredSubjects: selectedSubjects,
        });
        showToast('Account created! Welcome to AI Study Buddy.', 'success');
      } else if (mode === 'forgot') {
        if (resetStep === 'request') {
          const res = await apiRequest<{ message: string; resetCode: string }>(
            '/api/auth/forgot-password',
            { method: 'POST', body: { email } }
          );
          setIssuedCode(res.resetCode);
          setResetCode(res.resetCode);
          setResetStep('confirm');
          showToast('Temporary 6-digit reset code generated.', 'info');
        } else {
          await apiRequest('/api/auth/reset-password', {
            method: 'POST',
            body: { email, resetCode, newPassword },
          });
          showToast('Password updated. Sign in with your new password.', 'success');
          setMode('login');
          setResetStep('request');
          setIssuedCode('');
          setResetCode('');
          setNewPassword('');
          setPassword('');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FC] dark:bg-[#090E1E] flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-[#0B1226] dark:hover:text-white mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-7 sm:p-8 shadow-sm"
        >
          <div className="flex items-center gap-2.5 mb-2">
            <div className="w-9 h-9 rounded-xl bg-[#0B1226] dark:bg-indigo-600 text-white flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="font-display text-lg font-bold text-[#0B1226] dark:text-white">
              AI Study Buddy
            </span>
          </div>

          <h1 className="font-display text-2xl font-bold text-[#0B1226] dark:text-white mt-4">
            {mode === 'login'
              ? 'Sign in to your workspace'
              : mode === 'register'
                ? 'Create your student account'
                : 'Reset your password'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 mb-6">
            {mode === 'login'
              ? 'Continue where you left off with your notes, quizzes, and study plan.'
              : mode === 'register'
                ? 'Personalize your tutor level and preferred subjects in seconds.'
                : 'Enter your account email to generate a 6-digit password reset code.'}
          </p>

          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3.5 py-2.5 text-sm text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@university.edu"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3.5 py-2.5 text-sm text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setMode('forgot');
                        setResetStep('request');
                      }}
                      className="text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3.5 py-2.5 pr-10 text-sm text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Academic Level
                  </label>
                  <select
                    value={academicLevel}
                    onChange={(e) => setAcademicLevel(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3.5 py-2.5 text-sm text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {ACADEMIC_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Preferred Subjects
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {SUGGESTED_SUBJECTS.map((sub) => {
                      const active = selectedSubjects.includes(sub);
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => toggleSubject(sub)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0B1226] dark:bg-indigo-600 text-white border-transparent'
                              : 'bg-[#F7F8FC] dark:bg-[#090E1E] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomSubject();
                        }
                      }}
                      placeholder="Add another subject..."
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3 py-1.5 text-xs text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={addCustomSubject}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </>
            )}

            {mode === 'forgot' && resetStep === 'confirm' && (
              <>
                {issuedCode && (
                  <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-[#EEF0FF] dark:bg-indigo-950/50 p-3.5 text-xs text-indigo-900 dark:text-indigo-200">
                    Temporary reset code (valid 15 min):{' '}
                    <span className="font-mono font-bold text-sm">{issuedCode}</span>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    6-Digit Reset Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3.5 py-2.5 text-sm font-mono text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3.5 py-2.5 text-sm text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : resetStep === 'request'
                      ? 'Generate Reset Code'
                      : 'Update Password'}
              </span>
            </button>
          </form>

          {mode !== 'forgot' && (
            <div className="mt-5 space-y-3">
              <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/70 bg-[#EEF0FF]/70 dark:bg-indigo-950/35 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      College Project Demonstration
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Explore sample PDFs, quizzes, flashcards, and weekly timetable in an isolated demo student account.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  disabled={demoLoading}
                  className="mt-3 w-full py-2 px-3.5 rounded-lg bg-[#0B1226] dark:bg-indigo-600 hover:bg-[#1B254A] dark:hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {demoLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Rocket className="w-3.5 h-3.5 text-indigo-300 dark:text-white" />
                  )}
                  <span>{demoLoading ? 'Launching Demo Workspace...' : 'Launch Live Demo Account'}</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#090E1E] p-3.5 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <p>
                  Sessions persist across refreshes via secure HttpOnly cookies and salted scrypt password hashing.
                </p>
              </div>
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-center text-sm text-slate-600 dark:text-slate-300">
            {mode === 'login' ? (
              <>
                New to AI Study Buddy?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('register');
                  }}
                  className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('login');
                  }}
                  className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
