import React, { useRef, useState } from 'react';
import { Camera, Loader2, LogOut, Moon, RotateCcw, Sun, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

interface SettingsPageProps {
  onDemoReset?: () => void;
}

const ACADEMIC_LEVELS = [
  'High School',
  'Undergraduate',
  'Postgraduate / Masters',
  'Competitive Exam Prep',
  'Self-Directed Learner',
];

export function SettingsPage({ onDemoReset }: SettingsPageProps) {
  const { user, updateProfile, logout, deleteAccount, resetDemo } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const [resettingDemo, setResettingDemo] = useState(false);

  const [name, setName] = useState(user?.name || '');
  const [academicLevel, setAcademicLevel] = useState(user?.academicLevel || 'Undergraduate');
  const [subjects, setSubjects] = useState<string[]>(user?.preferredSubjects || []);
  const [newSubject, setNewSubject] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    user?.notificationsEnabled ?? true
  );
  const [studyRemindersEnabled, setStudyRemindersEnabled] = useState(
    user?.studyRemindersEnabled ?? true
  );
  const [saving, setSaving] = useState(false);

  // Account Deletion Modal
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = (file: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Please select a PNG, JPEG, or WebP image.', 'error');
      return;
    }
    if (file.size > 250 * 1024) {
      showToast('Profile picture must be under 250 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const addSubject = () => {
    const trimmed = newSubject.trim();
    if (!trimmed) return;
    if (!subjects.includes(trimmed) && subjects.length < 15) {
      setSubjects((prev) => [...prev, trimmed]);
    }
    setNewSubject('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        academicLevel,
        preferredSubjects: subjects,
        avatarUrl,
        theme,
        notificationsEnabled,
        studyRemindersEnabled,
      });
      showToast('Profile and preferences saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteInput !== 'DELETE') return;
    setDeleting(true);
    try {
      await deleteAccount();
      showToast('Your account and saved data have been permanently deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete account.', 'error');
      setDeleting(false);
    }
  };

  const initials = (name || 'S')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleResetDemo = async () => {
    setResettingDemo(true);
    try {
      await resetDemo();
      onDemoReset?.();
      showToast('Demo workspace restored to its clean presentation state.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reset demo data.', 'error');
    } finally {
      setResettingDemo(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="max-w-3xl space-y-6"
    >
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 sm:p-8 space-y-6"
      >
        <div>
          <h2 className="font-display text-lg font-bold text-[#0B1226] dark:text-white">
            Student Profile
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Personalize your academic level, subjects, profile photo, and appearance
          </p>
        </div>

        {/* Avatar */}
        <div className="flex items-center gap-4">
          {avatarUrl && avatarUrl.startsWith('data:image/') ? (
            <img
              src={avatarUrl}
              alt={name}
              className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#0B1226] dark:bg-indigo-600 text-white font-display text-lg font-bold flex items-center justify-center">
              {initials}
            </div>
          )}
          <div className="space-y-1.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleAvatarUpload(file);
              }}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Change Picture</span>
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl('')}
                  className="text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              PNG, JPEG, or WebP up to 250 KB
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Preferred Learning Level
          </label>
          <select
            value={academicLevel}
            onChange={(e) => setAcademicLevel(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2.5 text-sm"
          >
            {ACADEMIC_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Preferred Subjects
          </label>
          <div className="flex flex-wrap gap-2 mb-2.5">
            {subjects.map((sub) => (
              <span
                key={sub}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-2.5 py-1 text-xs font-medium"
              >
                <span>{sub}</span>
                <button
                  type="button"
                  onClick={() => setSubjects((prev) => prev.filter((s) => s !== sub))}
                  aria-label={`Remove ${sub}`}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSubject();
                }
              }}
              placeholder="Add a subject..."
              className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2 text-sm"
            />
            <button
              type="button"
              onClick={addSubject}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Add
            </button>
          </div>
        </div>

        {/* Theme & Notifications */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-[#0B1226] dark:text-white">Theme Appearance</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose light or dark mode across the workspace
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[#0B1226] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#0B1226] dark:text-white">
                In-App Notifications
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Show alerts for completed tasks, quiz scores, and uploads
              </p>
            </div>
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-indigo-600"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#0B1226] dark:text-white">
                Daily Study Reminders
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Highlight upcoming deadlines and incomplete study blocks
              </p>
            </div>
            <input
              type="checkbox"
              checked={studyRemindersEnabled}
              onChange={(e) => setStudyRemindersEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-indigo-600"
            />
          </label>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>

      {/* Account Actions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
            Session &amp; Account Controls
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {user?.isDemo
              ? 'This shared College Demo account is protected from deletion. Reset sample data anytime.'
              : 'Sign out of this device or permanently delete your account and all study records'}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Log Out</span>
          </button>
          {user?.isDemo ? (
            <button
              type="button"
              onClick={handleResetDemo}
              disabled={resettingDemo}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer disabled:opacity-60"
            >
              {resettingDemo ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              <span>{resettingDemo ? 'Resetting...' : 'Reset Demo Data'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </button>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDeleteOpen(false)}
        >
          <div
            className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-bold text-rose-700 dark:text-rose-400">
              Permanently delete your account?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              This removes your profile, uploaded PDFs, tutor chats, summaries, quizzes, flashcards, and study schedule. Type <span className="font-mono font-bold">DELETE</span> to confirm.
            </p>
            <input
              type="text"
              value={deleteInput}
              onChange={(e) => setDeleteInput(e.target.value)}
              placeholder="Type DELETE"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2 text-sm font-mono"
            />
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteInput !== 'DELETE' || deleting}
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
