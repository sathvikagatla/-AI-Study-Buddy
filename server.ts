import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  type AuthedRequest,
  clearSessionCookie,
  createSession,
  DEMO_EMAIL,
  hashPassword,
  requireAuth,
  revokeSession,
  setSessionCookie,
  toSafeUser,
  verifyPassword,
} from './server/auth.ts';
import { db, safeJsonParse } from './server/db.ts';
import { ensureDemoUser, resetDemoData } from './server/demoSeed.ts';
import {
  answerDocumentQuestion,
  type DocumentChunk,
  type ExamPrepGuide,
  GeminiServiceError,
  generateExamPrep,
  generateFlashcards,
  generateQuiz,
  generateSmartSummary,
  generateStudyPlan,
  generateTutorResponse,
  type QuizQuestion,
  type StructuredSummary,
  type TutorMode,
} from './server/gemini.ts';
import { extractPdfContent, retrieveRelevantChunks } from './server/pdf.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'You are making AI requests too quickly. Please pause briefly.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype === 'application/pdf' || ext === '.pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files (.pdf) are supported.'));
    }
  },
});

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
}

function handleRouteError(res: express.Response, err: unknown): void {
  if (err instanceof GeminiServiceError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof z.ZodError) {
    const first = err.issues[0];
    res.status(400).json({ error: first?.message || 'Invalid input provided.' });
    return;
  }
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'PDF exceeds the 15 MB upload limit.' });
      return;
    }
    res.status(400).json({ error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'An unexpected server error occurred.';
  console.error('[API Error]', message);
  res.status(500).json({ error: message });
}

function logStudySession(
  userId: string,
  subject: string,
  topic: string,
  durationMinutes: number,
  sessionType: string
): void {
  db.prepare(
    `INSERT INTO study_sessions (id, user_id, subject, topic, duration_minutes, session_type, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uid('sess'),
    userId,
    subject.slice(0, 120) || 'General Study',
    topic.slice(0, 160) || '',
    Math.max(1, Math.min(480, Math.round(durationMinutes))),
    sessionType,
    new Date().toISOString()
  );
}

// ============================================================================
// Health & Configuration Status
// ============================================================================
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ),
    storageEngine: 'sqlite',
    firebaseConfigured: false,
  });
});

// ============================================================================
// Authentication & Profile Routes
// ============================================================================
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
  academicLevel: z.string().trim().min(2).max(60).optional().default('Undergraduate'),
  preferredSubjects: z.array(z.string().trim().min(1).max(60)).max(12).optional().default([]),
});

app.post('/api/auth/register', authLimiter, (req, res) => {
  try {
    const data = registerSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(data.password);
    const userId = uid('usr');
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO users (
        id, name, email, password_hash, password_salt, academic_level, preferred_subjects,
        avatar_url, theme, notifications_enabled, study_reminders_enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'light', 1, 1, ?, ?)`
    ).run(
      userId,
      data.name,
      normalizedEmail,
      hash,
      salt,
      data.academicLevel,
      JSON.stringify(data.preferredSubjects),
      now,
      now
    );

    const token = createSession(userId);
    setSessionCookie(req, res, token);
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Parameters<
      typeof toSafeUser
    >[0];
    res.status(201).json({ token, user: toSafeUser(userRow) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

app.post('/api/auth/login', authLimiter, (req, res) => {
  try {
    const data = loginSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase();
    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail) as
      | (Parameters<typeof toSafeUser>[0] & { password_hash: string; password_salt: string })
      | undefined;

    if (!userRow || !verifyPassword(data.password, userRow.password_hash, userRow.password_salt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(userRow.id);
    setSessionCookie(req, res, token);
    res.json({ token, user: toSafeUser(userRow) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/auth/demo', authLimiter, (req, res) => {
  try {
    const demoUser = ensureDemoUser();
    const token = createSession(demoUser.id);
    setSessionCookie(req, res, token);
    res.json({ token, user: toSafeUser(demoUser) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/demo/reset', requireAuth, (req: AuthedRequest, res) => {
  try {
    if (!req.user?.isDemo) {
      res.status(403).json({ error: 'Reset is only available for the College Demo account.' });
      return;
    }
    resetDemoData(req.user.id);
    res.json({ ok: true, message: 'Demo workspace restored to its clean presentation state.' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/auth/forgot-password', authLimiter, (req, res) => {
  try {
    const schema = z.object({ email: z.string().trim().email() });
    const { email } = schema.parse(req.body);
    const normalizedEmail = email.toLowerCase();
    if (normalizedEmail === DEMO_EMAIL) {
      res.status(403).json({
        error: 'The shared College Demo account does not use password reset. Use Launch Live Demo instead.',
      });
      return;
    }
    const userRow = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(normalizedEmail) as { id: string } | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'No account found with that email address.' });
      return;
    }

    const resetCode = String(crypto.randomInt(100000, 999999));
    const expires = Date.now() + 15 * 60 * 1000;
    db.prepare('UPDATE users SET reset_code = ?, reset_code_expires = ? WHERE id = ?').run(
      resetCode,
      expires,
      userRow.id
    );

    res.json({
      message:
        'A 6-digit password reset code has been generated. Because an external SMTP email service is not configured, your temporary reset code is shown below.',
      resetCode,
      expiresInMinutes: 15,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/auth/reset-password', authLimiter, (req, res) => {
  try {
    const schema = z.object({
      email: z.string().trim().email(),
      resetCode: z.string().trim().length(6, 'Reset code must be 6 digits.'),
      newPassword: z.string().min(6, 'New password must be at least 6 characters.').max(128),
    });
    const data = schema.parse(req.body);
    const userRow = db
      .prepare('SELECT id, reset_code, reset_code_expires FROM users WHERE email = ?')
      .get(data.email.toLowerCase()) as
      | { id: string; reset_code: string | null; reset_code_expires: number | null }
      | undefined;

    if (
      !userRow ||
      !userRow.reset_code ||
      userRow.reset_code !== data.resetCode ||
      !userRow.reset_code_expires ||
      userRow.reset_code_expires < Date.now()
    ) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }

    const { hash, salt } = hashPassword(data.newPassword);
    db.prepare(
      `UPDATE users SET password_hash = ?, password_salt = ?, reset_code = NULL, reset_code_expires = NULL, updated_at = ? WHERE id = ?`
    ).run(hash, salt, new Date().toISOString(), userRow.id);

    // Revoke existing sessions on password change
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userRow.id);
    res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authToken) revokeSession(req.authToken);
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  academicLevel: z.string().trim().min(2).max(60).optional(),
  preferredSubjects: z.array(z.string().trim().min(1).max(60)).max(15).optional(),
  avatarUrl: z
    .string()
    .max(350000)
    .refine(
      (val) =>
        val === '' ||
        val.startsWith('data:image/png;base64,') ||
        val.startsWith('data:image/jpeg;base64,') ||
        val.startsWith('data:image/webp;base64,') ||
        val.startsWith('preset:'),
      'Avatar must be a preset or PNG/JPEG/WebP image.'
    )
    .optional(),
  theme: z.enum(['light', 'dark']).optional(),
  notificationsEnabled: z.boolean().optional(),
  studyRemindersEnabled: z.boolean().optional(),
});

app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  try {
    const data = updateProfileSchema.parse(req.body);
    const userId = req.user!.id;
    const current = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Parameters<
      typeof toSafeUser
    >[0];

    db.prepare(
      `UPDATE users SET
        name = ?,
        academic_level = ?,
        preferred_subjects = ?,
        avatar_url = ?,
        theme = ?,
        notifications_enabled = ?,
        study_reminders_enabled = ?,
        updated_at = ?
      WHERE id = ?`
    ).run(
      data.name ?? current.name,
      data.academicLevel ?? current.academic_level,
      data.preferredSubjects !== undefined
        ? JSON.stringify(data.preferredSubjects)
        : current.preferred_subjects,
      data.avatarUrl !== undefined ? data.avatarUrl : current.avatar_url,
      data.theme ?? current.theme,
      data.notificationsEnabled !== undefined
        ? data.notificationsEnabled
          ? 1
          : 0
        : current.notifications_enabled,
      data.studyRemindersEnabled !== undefined
        ? data.studyRemindersEnabled
          ? 1
          : 0
        : current.study_reminders_enabled,
      new Date().toISOString(),
      userId
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Parameters<
      typeof toSafeUser
    >[0];
    res.json({ user: toSafeUser(updated) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.delete('/api/auth/account', requireAuth, (req: AuthedRequest, res) => {
  try {
    if (req.user?.isDemo) {
      res.status(403).json({
        error:
          'The College Demo account cannot be deleted. Use "Reset Demo Data" to restore sample study records.',
      });
      return;
    }
    const schema = z.object({ confirmation: z.literal('DELETE') });
    schema.parse(req.body);
    const userId = req.user!.id;
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// Dashboard & Analytics Helpers
// ============================================================================
function computeStreak(userId: string): number {
  const rows = db
    .prepare(
      `SELECT DISTINCT substr(created_at, 1, 10) AS day FROM (
         SELECT created_at FROM study_sessions WHERE user_id = ?
         UNION ALL
         SELECT created_at FROM quiz_attempts WHERE user_id = ?
         UNION ALL
         SELECT created_at FROM messages WHERE user_id = ? AND role = 'user'
       ) ORDER BY day DESC`
    )
    .all(userId, userId, userId) as { day: string }[];

  if (rows.length === 0) return 0;
  const daySet = new Set(rows.map((r) => r.day));
  let streak = 0;
  const cursor = new Date();
  const todayStr = cursor.toISOString().slice(0, 10);

  // If no activity today yet, allow streak starting from yesterday
  if (!daySet.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  while (daySet.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

function buildDailyActivity(userId: string, days = 7) {
  const result: { date: string; label: string; minutes: number; sessions: number; quizzes: number }[] = [];
  const today = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const dateKey = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

    const sessRow = db
      .prepare(
        `SELECT COALESCE(SUM(duration_minutes), 0) AS mins, COUNT(*) AS cnt
         FROM study_sessions WHERE user_id = ? AND substr(created_at, 1, 10) = ?`
      )
      .get(userId, dateKey) as { mins: number; cnt: number };

    const quizRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM quiz_attempts WHERE user_id = ? AND substr(created_at, 1, 10) = ?`
      )
      .get(userId, dateKey) as { cnt: number };

    result.push({
      date: dateKey,
      label,
      minutes: sessRow.mins,
      sessions: sessRow.cnt,
      quizzes: quizRow.cnt,
    });
  }
  return result;
}

app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  try {
    const userId = req.user!.id;

    const sessionTotals = db
      .prepare(
        `SELECT COALESCE(SUM(duration_minutes), 0) AS totalMinutes, COUNT(*) AS totalSessions
         FROM study_sessions WHERE user_id = ?`
      )
      .get(userId) as { totalMinutes: number; totalSessions: number };

    const quizTotals = db
      .prepare(
        `SELECT COUNT(*) AS completedQuizzes, COALESCE(AVG(percentage), 0) AS avgScore
         FROM quiz_attempts WHERE user_id = ?`
      )
      .get(userId) as { completedQuizzes: number; avgScore: number };

    const recentDocuments = db
      .prepare(
        `SELECT id, file_name, file_size, page_count, word_count, status, created_at
         FROM documents WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`
      )
      .all(userId);

    const recentTopics = db
      .prepare(
        `SELECT subject, topic, duration_minutes, session_type, created_at
         FROM study_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 6`
      )
      .all(userId);

    const pendingTasks = db
      .prepare(
        `SELECT * FROM study_tasks WHERE user_id = ? AND status != 'completed'
         ORDER BY scheduled_date ASC, start_time ASC LIMIT 6`
      )
      .all(userId);

    const upcomingDeadlines = db
      .prepare(
        `SELECT id, title, subject, deadline, scheduled_date, priority, status
         FROM study_tasks WHERE user_id = ? AND status != 'completed' AND (deadline != '' OR scheduled_date >= ?)
         ORDER BY CASE WHEN deadline != '' THEN deadline ELSE scheduled_date END ASC LIMIT 5`
      )
      .all(userId, new Date().toISOString().slice(0, 10));

    const weeklyActivity = buildDailyActivity(userId, 7);
    const studyStreak = computeStreak(userId);

    res.json({
      stats: {
        totalStudyHours: Number((sessionTotals.totalMinutes / 60).toFixed(1)),
        totalStudyMinutes: sessionTotals.totalMinutes,
        completedSessions: sessionTotals.totalSessions,
        quizzesCompleted: quizTotals.completedQuizzes,
        averageQuizScore: Math.round(quizTotals.avgScore),
        studyStreak,
      },
      weeklyActivity,
      recentDocuments,
      recentTopics,
      pendingTasks,
      upcomingDeadlines,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.get('/api/analytics', requireAuth, (req: AuthedRequest, res) => {
  try {
    const userId = req.user!.id;

    const sessionTotals = db
      .prepare(
        `SELECT COALESCE(SUM(duration_minutes), 0) AS totalMinutes, COUNT(*) AS totalSessions
         FROM study_sessions WHERE user_id = ?`
      )
      .get(userId) as { totalMinutes: number; totalSessions: number };

    const taskTotals = db
      .prepare(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed
         FROM study_tasks WHERE user_id = ?`
      )
      .get(userId) as { total: number; completed: number | null };

    const quizStats = db
      .prepare(
        `SELECT COUNT(*) AS attempts, COALESCE(AVG(percentage), 0) AS avgScore
         FROM quiz_attempts WHERE user_id = ?`
      )
      .get(userId) as { attempts: number; avgScore: number };

    const daily14 = buildDailyActivity(userId, 14);

    const subjectProgress = db
      .prepare(
        `SELECT subject,
                COALESCE(SUM(duration_minutes), 0) AS minutes,
                COUNT(*) AS sessions
         FROM study_sessions WHERE user_id = ?
         GROUP BY subject ORDER BY minutes DESC LIMIT 8`
      )
      .all(userId) as { subject: string; minutes: number; sessions: number }[];

    const quizHistory = db
      .prepare(
        `SELECT qa.id, qa.score, qa.total_questions, qa.percentage, qa.performance_level, qa.created_at,
                q.title, q.subject, q.difficulty
         FROM quiz_attempts qa
         JOIN quizzes q ON q.id = qa.quiz_id
         WHERE qa.user_id = ?
         ORDER BY qa.created_at ASC LIMIT 20`
      )
      .all(userId) as Array<{
      id: string;
      score: number;
      total_questions: number;
      percentage: number;
      performance_level: string;
      created_at: string;
      title: string;
      subject: string;
      difficulty: string;
    }>;

    const frequentTopics = db
      .prepare(
        `SELECT CASE WHEN topic != '' THEN topic ELSE subject END AS topicName,
                subject, COUNT(*) AS count, SUM(duration_minutes) AS minutes
         FROM study_sessions WHERE user_id = ?
         GROUP BY topicName, subject ORDER BY count DESC, minutes DESC LIMIT 8`
      )
      .all(userId);

    // Derive weak areas from actual quiz attempts (< 75%) and difficult flashcards
    const weakSubjects = db
      .prepare(
        `SELECT q.subject AS area, ROUND(AVG(qa.percentage)) AS avgScore, COUNT(*) AS attempts
         FROM quiz_attempts qa
         JOIN quizzes q ON q.id = qa.quiz_id
         WHERE qa.user_id = ?
         GROUP BY q.subject
         HAVING AVG(qa.percentage) < 75
         ORDER BY avgScore ASC LIMIT 5`
      )
      .all(userId) as { area: string; avgScore: number; attempts: number }[];

    const difficultCards = db
      .prepare(
        `SELECT fd.subject AS area, COUNT(f.id) AS difficultCount
         FROM flashcards f
         JOIN flashcard_decks fd ON fd.id = f.deck_id
         WHERE f.user_id = ? AND f.difficulty = 'difficult'
         GROUP BY fd.subject ORDER BY difficultCount DESC LIMIT 5`
      )
      .all(userId) as { area: string; difficultCount: number }[];

    res.json({
      summary: {
        totalStudyHours: Number((sessionTotals.totalMinutes / 60).toFixed(1)),
        totalStudyMinutes: sessionTotals.totalMinutes,
        totalSessions: sessionTotals.totalSessions,
        completedTasks: taskTotals.completed || 0,
        totalTasks: taskTotals.total || 0,
        quizAttempts: quizStats.attempts,
        averageMarks: Math.round(quizStats.avgScore),
        studyStreak: computeStreak(userId),
      },
      daily14,
      subjectProgress,
      quizHistory,
      frequentTopics,
      areasToImprove: [
        ...weakSubjects.map((w) => ({
          area: w.area,
          reason: `Average quiz score ${w.avgScore}% across ${w.attempts} attempt(s)`,
          metric: `${w.avgScore}%`,
        })),
        ...difficultCards.map((d) => ({
          area: d.area,
          reason: `${d.difficultCount} flashcard(s) marked Difficult`,
          metric: `${d.difficultCount} cards`,
        })),
      ],
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// Global Search
// ============================================================================
app.get('/api/search', requireAuth, (req: AuthedRequest, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      res.json({ documents: [], summaries: [], decks: [], tasks: [], conversations: [] });
      return;
    }
    const userId = req.user!.id;
    const like = `%${q}%`;

    const documents = db
      .prepare(
        `SELECT id, file_name, page_count, created_at FROM documents
         WHERE user_id = ? AND (file_name LIKE ? OR extracted_text LIKE ?)
         ORDER BY created_at DESC LIMIT 8`
      )
      .all(userId, like, like);

    const summaries = db
      .prepare(
        `SELECT id, title, summary_type, created_at FROM summaries
         WHERE user_id = ? AND (title LIKE ? OR content_json LIKE ?)
         ORDER BY created_at DESC LIMIT 8`
      )
      .all(userId, like, like);

    const decks = db
      .prepare(
        `SELECT id, title, subject, created_at FROM flashcard_decks
         WHERE user_id = ? AND (title LIKE ? OR subject LIKE ?)
         ORDER BY created_at DESC LIMIT 8`
      )
      .all(userId, like, like);

    const tasks = db
      .prepare(
        `SELECT id, title, subject, scheduled_date, status FROM study_tasks
         WHERE user_id = ? AND (title LIKE ? OR subject LIKE ? OR topic LIKE ?)
         ORDER BY scheduled_date DESC LIMIT 8`
      )
      .all(userId, like, like, like);

    const conversations = db
      .prepare(
        `SELECT id, title, mode, updated_at FROM conversations
         WHERE user_id = ? AND title LIKE ?
         ORDER BY updated_at DESC LIMIT 6`
      )
      .all(userId, like);

    res.json({ documents, summaries, decks, tasks, conversations });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// AI Chat Tutor Routes
// ============================================================================
app.get('/api/tutor/conversations', requireAuth, (req: AuthedRequest, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT id, title, mode, created_at, updated_at FROM conversations
         WHERE user_id = ? ORDER BY updated_at DESC LIMIT 40`
      )
      .all(req.user!.id);
    res.json({ conversations: rows });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.get('/api/tutor/conversations/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  try {
    const conv = db
      .prepare('SELECT id, title, mode FROM conversations WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const messages = db
      .prepare(
        `SELECT id, role, content, mode, created_at FROM messages
         WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC`
      )
      .all(req.params.id, req.user!.id);
    res.json({ conversation: conv, messages });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.delete('/api/tutor/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    db.prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const tutorMessageSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().trim().min(1, 'Message cannot be empty.').max(6000),
  mode: z.enum(['beginner', 'exam', 'detailed', 'quick']).default('beginner'),
  lengthPreference: z.enum(['default', 'shorter', 'detailed']).optional().default('default'),
  regenerate: z.boolean().optional().default(false),
});

app.post('/api/tutor/message', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const data = tutorMessageSchema.parse(req.body);
    const userId = req.user!.id;
    let conversationId = data.conversationId;
    const now = new Date().toISOString();

    if (conversationId) {
      const owned = db
        .prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?')
        .get(conversationId, userId);
      if (!owned) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
    } else {
      conversationId = uid('conv');
      const title = data.message.slice(0, 64) + (data.message.length > 64 ? '...' : '');
      db.prepare(
        `INSERT INTO conversations (id, user_id, title, mode, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(conversationId, userId, title, data.mode, now, now);
    }

    const existingMessages = db
      .prepare(
        `SELECT id, role, content FROM messages
         WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC`
      )
      .all(conversationId, userId) as { id: string; role: 'user' | 'assistant'; content: string }[];

    let historyForModel = existingMessages.map((m) => ({ role: m.role, content: m.content }));
    let userMessageId: string | null = null;

    if (data.regenerate && existingMessages.length > 0) {
      const last = existingMessages[existingMessages.length - 1];
      if (last.role === 'assistant') {
        db.prepare('DELETE FROM messages WHERE id = ? AND user_id = ?').run(last.id, userId);
        historyForModel = historyForModel.slice(0, -1);
      }
      // Remove the trailing user message from historyForModel because we pass it as `message`
      if (historyForModel.length > 0 && historyForModel[historyForModel.length - 1].role === 'user') {
        historyForModel = historyForModel.slice(0, -1);
      }
    } else {
      userMessageId = uid('msg');
      db.prepare(
        `INSERT INTO messages (id, conversation_id, user_id, role, content, mode, created_at)
         VALUES (?, ?, ?, 'user', ?, ?, ?)`
      ).run(userMessageId, conversationId, userId, data.message, data.mode, now);
    }

    const replyText = await generateTutorResponse({
      history: historyForModel,
      message: data.message,
      mode: data.mode as TutorMode,
      academicLevel: req.user!.academicLevel,
      lengthPreference: data.lengthPreference,
    });

    const assistantTime = new Date(Date.now() + 1).toISOString();
    const assistantMsgId = uid('msg');
    db.prepare(
      `INSERT INTO messages (id, conversation_id, user_id, role, content, mode, created_at)
       VALUES (?, ?, ?, 'assistant', ?, ?, ?)`
    ).run(assistantMsgId, conversationId, userId, replyText, data.mode, assistantTime);

    db.prepare('UPDATE conversations SET mode = ?, updated_at = ? WHERE id = ?').run(
      data.mode,
      assistantTime,
      conversationId
    );

    logStudySession(userId, 'AI Tutor', data.message.slice(0, 80), 5, 'tutor');

    res.json({
      conversationId,
      userMessageId,
      assistantMessage: {
        id: assistantMsgId,
        role: 'assistant',
        content: replyText,
        mode: data.mode,
        created_at: assistantTime,
      },
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// PDF Upload & Document Learning Routes
// ============================================================================
app.get('/api/documents', requireAuth, (req: AuthedRequest, res) => {
  try {
    const docs = db
      .prepare(
        `SELECT id, file_name, file_size, page_count, word_count, status, ocr_note, created_at,
                substr(extracted_text, 1, 500) AS preview_excerpt
         FROM documents WHERE user_id = ? ORDER BY created_at DESC`
      )
      .all(req.user!.id);
    res.json({ documents: docs });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.get('/api/documents/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    const doc = db
      .prepare(
        `SELECT id, file_name, file_size, page_count, word_count, extracted_text, status, ocr_note, created_at
         FROM documents WHERE id = ? AND user_id = ?`
      )
      .get(req.params.id, req.user!.id);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ document: doc });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post(
  '/api/documents/upload',
  requireAuth,
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        handleRouteError(res, err);
        return;
      }
      next();
    });
  },
  async (req: AuthedRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please select a PDF file to upload.' });
        return;
      }

      const extracted = await extractPdfContent(req.file.buffer);
      const id = uid('doc');
      const now = new Date().toISOString();
      const safeName = path.basename(req.file.originalname || 'document.pdf').slice(0, 160);

      db.prepare(
        `INSERT INTO documents (
          id, user_id, file_name, file_size, page_count, word_count, extracted_text, chunks_json, status, ocr_note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?)`
      ).run(
        id,
        req.user!.id,
        safeName,
        req.file.size,
        extracted.pageCount,
        extracted.wordCount,
        extracted.text,
        JSON.stringify(extracted.chunks),
        extracted.ocrNote,
        now
      );

      res.status(201).json({
        document: {
          id,
          file_name: safeName,
          file_size: req.file.size,
          page_count: extracted.pageCount,
          word_count: extracted.wordCount,
          status: 'ready',
          ocr_note: extracted.ocrNote,
          preview_excerpt: extracted.text.slice(0, 500),
          created_at: now,
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

app.delete('/api/documents/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const docAskSchema = z.object({
  question: z.string().trim().min(2).max(4000),
  actionType: z
    .enum([
      'qa',
      'summarize_doc',
      'summarize_chapters',
      'definitions',
      'short_notes',
      'key_concepts',
      'exam_questions',
      'explain_paragraph',
    ])
    .default('qa'),
});

app.post('/api/documents/:id/ask', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const data = docAskSchema.parse(req.body);
    const doc = db
      .prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as
      | {
          id: string;
          file_name: string;
          page_count: number;
          extracted_text: string;
          chunks_json: string;
        }
      | undefined;

    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const chunks = safeJsonParse<DocumentChunk[]>(doc.chunks_json, []);
    if (chunks.length === 0) {
      res.status(422).json({
        error:
          'This PDF contains no extractable text (it may be an image-only scan without OCR).',
      });
      return;
    }

    const topK = data.actionType === 'qa' || data.actionType === 'explain_paragraph' ? 6 : 10;
    const queryForRetrieval =
      data.actionType === 'summarize_doc' || data.actionType === 'summarize_chapters'
        ? ''
        : data.question;
    const relevant = retrieveRelevantChunks(chunks, queryForRetrieval, topK);

    const answer = await answerDocumentQuestion({
      fileName: doc.file_name,
      question: data.question,
      actionType: data.actionType,
      relevantChunks: relevant,
      totalPages: doc.page_count,
    });

    const citedPages = Array.from(new Set(relevant.map((c) => c.page))).sort((a, b) => a - b);
    logStudySession(req.user!.id, 'PDF Study', doc.file_name, 8, 'document');

    res.json({ answer, citedPages });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// Smart Notes Summarizer Routes
// ============================================================================
app.get('/api/summaries', requireAuth, (req: AuthedRequest, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT id, document_id, title, source_type, summary_type, content_json, created_at
         FROM summaries WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`
      )
      .all(req.user!.id) as Array<{
      id: string;
      document_id: string | null;
      title: string;
      source_type: string;
      summary_type: string;
      content_json: string;
      created_at: string;
    }>;

    res.json({
      summaries: rows.map((r) => ({
        ...r,
        content: safeJsonParse<StructuredSummary | null>(r.content_json, null),
      })),
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const summaryCreateSchema = z.object({
  documentId: z.string().optional(),
  pastedText: z.string().max(60000).optional(),
  chapterHint: z.string().max(200).optional(),
  title: z.string().trim().max(160).optional(),
  summaryType: z.enum(['short', 'detailed', 'bullet', 'chapter', 'exam', 'revision']).default('detailed'),
});

app.post('/api/summaries/generate', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const data = summaryCreateSchema.parse(req.body);
    let sourceText = (data.pastedText || '').trim();
    let sourceType = 'text';
    let titleHint = data.title || data.chapterHint || 'Study Notes';

    if (data.documentId) {
      const doc = db
        .prepare('SELECT file_name, extracted_text, chunks_json FROM documents WHERE id = ? AND user_id = ?')
        .get(data.documentId, req.user!.id) as
        | { file_name: string; extracted_text: string; chunks_json: string }
        | undefined;
      if (!doc) {
        res.status(404).json({ error: 'Selected document not found.' });
        return;
      }
      sourceType = 'document';
      titleHint = data.title || (data.chapterHint ? `${doc.file_name} — ${data.chapterHint}` : doc.file_name);

      if (data.chapterHint?.trim()) {
        const chunks = safeJsonParse<DocumentChunk[]>(doc.chunks_json, []);
        const selected = retrieveRelevantChunks(chunks, data.chapterHint, 10);
        sourceText = selected.map((c) => `[Page ${c.page}]\n${c.text}`).join('\n\n');
      } else {
        sourceText = doc.extracted_text;
      }
    }

    if (sourceText.trim().length < 40) {
      res.status(400).json({ error: 'Please provide at least 40 characters of study material or select a PDF.' });
      return;
    }

    const summary = await generateSmartSummary({
      sourceText,
      titleHint,
      summaryType: data.summaryType,
    });

    const id = uid('sum');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO summaries (id, user_id, document_id, title, source_type, summary_type, content_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      data.documentId || null,
      summary.topicHeading,
      sourceType,
      data.summaryType,
      JSON.stringify(summary),
      now
    );

    logStudySession(req.user!.id, 'Smart Notes', summary.topicHeading, 10, 'summary');

    res.status(201).json({
      summary: {
        id,
        document_id: data.documentId || null,
        title: summary.topicHeading,
        source_type: sourceType,
        summary_type: data.summaryType,
        content: summary,
        created_at: now,
      },
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.delete('/api/summaries/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    db.prepare('DELETE FROM summaries WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// AI Quiz Generator Routes
// ============================================================================
app.get('/api/quizzes', requireAuth, (req: AuthedRequest, res) => {
  try {
    const quizzes = db
      .prepare(
        `SELECT q.id, q.document_id, q.title, q.subject, q.difficulty, q.question_type, q.questions_json, q.created_at,
                (SELECT COUNT(*) FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count,
                (SELECT MAX(percentage) FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS best_score
         FROM quizzes q WHERE q.user_id = ? ORDER BY q.created_at DESC LIMIT 30`
      )
      .all(req.user!.id) as Array<{
      id: string;
      document_id: string | null;
      title: string;
      subject: string;
      difficulty: string;
      question_type: string;
      questions_json: string;
      created_at: string;
      attempt_count: number;
      best_score: number | null;
    }>;

    const attempts = db
      .prepare(
        `SELECT qa.id, qa.quiz_id, qa.score, qa.total_questions, qa.percentage, qa.performance_level, qa.duration_seconds, qa.created_at,
                q.title, q.subject, q.difficulty
         FROM quiz_attempts qa
         JOIN quizzes q ON q.id = qa.quiz_id
         WHERE qa.user_id = ? ORDER BY qa.created_at DESC LIMIT 20`
      )
      .all(req.user!.id);

    res.json({
      quizzes: quizzes.map((q) => ({
        id: q.id,
        document_id: q.document_id,
        title: q.title,
        subject: q.subject,
        difficulty: q.difficulty,
        question_type: q.question_type,
        questions: safeJsonParse<QuizQuestion[]>(q.questions_json, []),
        attempt_count: q.attempt_count,
        best_score: q.best_score,
        created_at: q.created_at,
      })),
      attempts,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const quizGenerateSchema = z.object({
  documentId: z.string().optional(),
  subject: z.string().trim().min(2, 'Enter a subject or topic.').max(160),
  numQuestions: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]).default(5),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  questionType: z.enum(['mcq', 'true_false', 'mixed']).default('mcq'),
});

app.post('/api/quizzes/generate', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const data = quizGenerateSchema.parse(req.body);
    let sourceText: string | undefined;

    if (data.documentId) {
      const doc = db
        .prepare('SELECT file_name, extracted_text FROM documents WHERE id = ? AND user_id = ?')
        .get(data.documentId, req.user!.id) as { file_name: string; extracted_text: string } | undefined;
      if (!doc) {
        res.status(404).json({ error: 'Selected document not found.' });
        return;
      }
      sourceText = doc.extracted_text;
    }

    const questions = await generateQuiz({
      subject: data.subject,
      sourceText,
      numQuestions: data.numQuestions,
      difficulty: data.difficulty,
      questionType: data.questionType,
    });

    const id = uid('quiz');
    const now = new Date().toISOString();
    const title = `${data.subject} (${data.difficulty.charAt(0).toUpperCase() + data.difficulty.slice(1)} · ${questions.length} Qs)`;

    db.prepare(
      `INSERT INTO quizzes (id, user_id, document_id, title, subject, difficulty, question_type, questions_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      data.documentId || null,
      title,
      data.subject,
      data.difficulty,
      data.questionType,
      JSON.stringify(questions),
      now
    );

    res.status(201).json({
      quiz: {
        id,
        document_id: data.documentId || null,
        title,
        subject: data.subject,
        difficulty: data.difficulty,
        question_type: data.questionType,
        questions,
        attempt_count: 0,
        best_score: null,
        created_at: now,
      },
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const quizSubmitSchema = z.object({
  answers: z.record(z.string(), z.number().int().min(0).max(3)),
  durationSeconds: z.number().int().min(0).max(14400).optional().default(0),
});

app.post('/api/quizzes/:id/submit', requireAuth, (req: AuthedRequest, res) => {
  try {
    const data = quizSubmitSchema.parse(req.body);
    const quiz = db
      .prepare('SELECT * FROM quizzes WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as
      | { id: string; subject: string; title: string; questions_json: string }
      | undefined;

    if (!quiz) {
      res.status(404).json({ error: 'Quiz not found.' });
      return;
    }

    const questions = safeJsonParse<QuizQuestion[]>(quiz.questions_json, []);
    if (questions.length === 0) {
      res.status(400).json({ error: 'Quiz contains no valid questions.' });
      return;
    }

    let score = 0;
    const breakdown = questions.map((q) => {
      const selected = typeof data.answers[q.id] === 'number' ? data.answers[q.id] : -1;
      const validCorrect =
        Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length;
      const isCorrect = validCorrect && selected === q.correctIndex;
      if (isCorrect) score++;
      return {
        questionId: q.id,
        selectedIndex: selected,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
      };
    });

    const percentage = Math.round((score / questions.length) * 100);
    const performanceLevel =
      percentage >= 90
        ? 'Excellent Mastery'
        : percentage >= 75
          ? 'Strong Understanding'
          : percentage >= 55
            ? 'Developing Progress'
            : 'Needs Focused Review';

    const attemptId = uid('att');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO quiz_attempts (id, quiz_id, user_id, answers_json, score, total_questions, percentage, performance_level, duration_seconds, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      attemptId,
      quiz.id,
      req.user!.id,
      JSON.stringify(data.answers),
      score,
      questions.length,
      percentage,
      performanceLevel,
      data.durationSeconds,
      now
    );

    const mins = Math.max(2, Math.ceil((data.durationSeconds || questions.length * 45) / 60));
    logStudySession(req.user!.id, quiz.subject, quiz.title, mins, 'quiz');

    res.status(201).json({
      attempt: {
        id: attemptId,
        quiz_id: quiz.id,
        score,
        total_questions: questions.length,
        percentage,
        performance_level: performanceLevel,
        duration_seconds: data.durationSeconds,
        created_at: now,
      },
      breakdown,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.delete('/api/quizzes/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    db.prepare('DELETE FROM quizzes WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// Exam Preparation Routes
// ============================================================================
app.get('/api/exam-prep', requireAuth, (req: AuthedRequest, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT id, document_id, subject, unit, marks_category, content_json, created_at
         FROM exam_guides WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
      )
      .all(req.user!.id) as Array<{
      id: string;
      document_id: string | null;
      subject: string;
      unit: string;
      marks_category: string;
      content_json: string;
      created_at: string;
    }>;

    res.json({
      guides: rows.map((r) => ({
        ...r,
        content: safeJsonParse<ExamPrepGuide | null>(r.content_json, null),
      })),
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const examPrepSchema = z.object({
  subject: z.string().trim().min(2).max(120),
  unit: z.string().trim().min(2).max(160),
  marksCategory: z.enum(['all', '2', '5', '10']).default('all'),
  documentId: z.string().optional(),
  syllabusText: z.string().max(30000).optional(),
});

app.post('/api/exam-prep/generate', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const data = examPrepSchema.parse(req.body);
    let sourceText = (data.syllabusText || '').trim();

    if (data.documentId) {
      const doc = db
        .prepare('SELECT extracted_text FROM documents WHERE id = ? AND user_id = ?')
        .get(data.documentId, req.user!.id) as { extracted_text: string } | undefined;
      if (!doc) {
        res.status(404).json({ error: 'Selected document not found.' });
        return;
      }
      sourceText = `${doc.extracted_text}\n${sourceText}`.trim();
    }

    const guide = await generateExamPrep({
      subject: data.subject,
      unit: data.unit,
      marksCategory: data.marksCategory,
      sourceText: sourceText || undefined,
    });

    const id = uid('exm');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO exam_guides (id, user_id, document_id, subject, unit, marks_category, content_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      data.documentId || null,
      data.subject,
      data.unit,
      data.marksCategory,
      JSON.stringify(guide),
      now
    );

    logStudySession(req.user!.id, data.subject, `Exam Prep: ${data.unit}`, 15, 'exam_prep');

    res.status(201).json({
      guide: {
        id,
        document_id: data.documentId || null,
        subject: data.subject,
        unit: data.unit,
        marks_category: data.marksCategory,
        content: guide,
        created_at: now,
      },
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.delete('/api/exam-prep/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    db.prepare('DELETE FROM exam_guides WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// Flashcards Routes
// ============================================================================
app.get('/api/flashcards/decks', requireAuth, (req: AuthedRequest, res) => {
  try {
    const decks = db
      .prepare(
        `SELECT d.id, d.document_id, d.title, d.subject, d.created_at,
                COUNT(f.id) AS card_count,
                COALESCE(SUM(f.times_reviewed), 0) AS total_reviews
         FROM flashcard_decks d
         LEFT JOIN flashcards f ON f.deck_id = d.id
         WHERE d.user_id = ?
         GROUP BY d.id
         ORDER BY d.created_at DESC`
      )
      .all(req.user!.id);

    const cards = db
      .prepare(
        `SELECT id, deck_id, front, back, difficulty, times_reviewed, last_reviewed_at, created_at
         FROM flashcards WHERE user_id = ? ORDER BY created_at ASC`
      )
      .all(req.user!.id);

    res.json({ decks, cards });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const generateDeckSchema = z.object({
  title: z.string().trim().min(2).max(140),
  subject: z.string().trim().min(2).max(120),
  documentId: z.string().optional(),
  count: z.number().int().min(4).max(25).default(10),
});

app.post('/api/flashcards/generate', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const data = generateDeckSchema.parse(req.body);
    let sourceText: string | undefined;

    if (data.documentId) {
      const doc = db
        .prepare('SELECT extracted_text FROM documents WHERE id = ? AND user_id = ?')
        .get(data.documentId, req.user!.id) as { extracted_text: string } | undefined;
      if (!doc) {
        res.status(404).json({ error: 'Selected document not found.' });
        return;
      }
      sourceText = doc.extracted_text;
    }

    const generated = await generateFlashcards({
      topic: `${data.subject} — ${data.title}`,
      count: data.count,
      sourceText,
    });

    const deckId = uid('deck');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO flashcard_decks (id, user_id, document_id, title, subject, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(deckId, req.user!.id, data.documentId || null, data.title, data.subject, now);

    const insertCard = db.prepare(
      `INSERT INTO flashcards (id, deck_id, user_id, front, back, difficulty, times_reviewed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    );

    const createdCards = generated.map((c) => {
      const cardId = uid('card');
      insertCard.run(cardId, deckId, req.user!.id, c.front, c.back, c.difficulty, now);
      return {
        id: cardId,
        deck_id: deckId,
        front: c.front,
        back: c.back,
        difficulty: c.difficulty,
        times_reviewed: 0,
        last_reviewed_at: null,
        created_at: now,
      };
    });

    res.status(201).json({
      deck: {
        id: deckId,
        document_id: data.documentId || null,
        title: data.title,
        subject: data.subject,
        card_count: createdCards.length,
        total_reviews: 0,
        created_at: now,
      },
      cards: createdCards,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/flashcards/decks', requireAuth, (req: AuthedRequest, res) => {
  try {
    const schema = z.object({
      title: z.string().trim().min(2).max(140),
      subject: z.string().trim().min(2).max(120),
    });
    const data = schema.parse(req.body);
    const deckId = uid('deck');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO flashcard_decks (id, user_id, document_id, title, subject, created_at)
       VALUES (?, ?, NULL, ?, ?, ?)`
    ).run(deckId, req.user!.id, data.title, data.subject, now);
    res.status(201).json({
      deck: { id: deckId, title: data.title, subject: data.subject, card_count: 0, total_reviews: 0, created_at: now },
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/flashcards/decks/:deckId/cards', requireAuth, (req: AuthedRequest, res) => {
  try {
    const owned = db
      .prepare('SELECT id FROM flashcard_decks WHERE id = ? AND user_id = ?')
      .get(req.params.deckId, req.user!.id);
    if (!owned) {
      res.status(404).json({ error: 'Deck not found.' });
      return;
    }
    const schema = z.object({
      front: z.string().trim().min(1).max(1000),
      back: z.string().trim().min(1).max(2000),
      difficulty: z.enum(['easy', 'medium', 'difficult']).default('medium'),
    });
    const data = schema.parse(req.body);
    const id = uid('card');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO flashcards (id, deck_id, user_id, front, back, difficulty, times_reviewed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, req.params.deckId, req.user!.id, data.front, data.back, data.difficulty, now);
    res.status(201).json({
      card: {
        id,
        deck_id: req.params.deckId,
        front: data.front,
        back: data.back,
        difficulty: data.difficulty,
        times_reviewed: 0,
        last_reviewed_at: null,
        created_at: now,
      },
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.patch('/api/flashcards/cards/:cardId/review', requireAuth, (req: AuthedRequest, res) => {
  try {
    const schema = z.object({ difficulty: z.enum(['easy', 'medium', 'difficult']) });
    const data = schema.parse(req.body);
    const card = db
      .prepare(
        `SELECT f.id, d.subject, d.title FROM flashcards f
         JOIN flashcard_decks d ON d.id = f.deck_id
         WHERE f.id = ? AND f.user_id = ?`
      )
      .get(req.params.cardId, req.user!.id) as { id: string; subject: string; title: string } | undefined;

    if (!card) {
      res.status(404).json({ error: 'Flashcard not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE flashcards SET difficulty = ?, times_reviewed = times_reviewed + 1, last_reviewed_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(data.difficulty, now, req.params.cardId, req.user!.id);

    logStudySession(req.user!.id, card.subject, `Flashcards: ${card.title}`, 2, 'flashcards');

    const updated = db.prepare('SELECT * FROM flashcards WHERE id = ?').get(req.params.cardId);
    res.json({ card: updated });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.delete('/api/flashcards/decks/:deckId', requireAuth, (req: AuthedRequest, res) => {
  try {
    db.prepare('DELETE FROM flashcard_decks WHERE id = ? AND user_id = ?').run(
      req.params.deckId,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.delete('/api/flashcards/cards/:cardId', requireAuth, (req: AuthedRequest, res) => {
  try {
    db.prepare('DELETE FROM flashcards WHERE id = ? AND user_id = ?').run(
      req.params.cardId,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// ============================================================================
// Study Planner & Study Sessions Routes
// ============================================================================
app.get('/api/planner/tasks', requireAuth, (req: AuthedRequest, res) => {
  try {
    const tasks = db
      .prepare(
        `SELECT * FROM study_tasks WHERE user_id = ?
         ORDER BY scheduled_date ASC, start_time ASC`
      )
      .all(req.user!.id);
    res.json({ tasks });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const taskCreateSchema = z.object({
  subject: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(180),
  topic: z.string().trim().max(160).optional().default(''),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format.'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format.'),
  durationMinutes: z.number().int().min(10).max(480).optional().default(45),
  priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
  deadline: z.string().max(20).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
});

app.post('/api/planner/tasks', requireAuth, (req: AuthedRequest, res) => {
  try {
    const data = taskCreateSchema.parse(req.body);
    if (data.endTime <= data.startTime) {
      res.status(400).json({ error: 'End time must be after start time.' });
      return;
    }

    // Overlap check on same date
    const overlap = db
      .prepare(
        `SELECT id, title, start_time, end_time FROM study_tasks
         WHERE user_id = ? AND scheduled_date = ? AND status != 'completed'
         AND NOT (end_time <= ? OR start_time >= ?)`
      )
      .get(req.user!.id, data.scheduledDate, data.startTime, data.endTime) as
      | { id: string; title: string; start_time: string; end_time: string }
      | undefined;

    if (overlap) {
      res.status(409).json({
        error: `This time slot overlaps with "${overlap.title}" (${overlap.start_time}–${overlap.end_time}).`,
      });
      return;
    }

    const id = uid('tsk');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO study_tasks (
        id, user_id, subject, title, topic, scheduled_date, start_time, end_time,
        duration_minutes, priority, difficulty, status, deadline, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      data.subject,
      data.title,
      data.topic,
      data.scheduledDate,
      data.startTime,
      data.endTime,
      data.durationMinutes,
      data.priority,
      data.difficulty,
      data.deadline,
      data.notes,
      now,
      now
    );

    const task = db.prepare('SELECT * FROM study_tasks WHERE id = ?').get(id);
    res.status(201).json({ task });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const taskUpdateSchema = taskCreateSchema.partial().extend({
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
});

app.patch('/api/planner/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    const data = taskUpdateSchema.parse(req.body);
    const existing = db
      .prepare('SELECT * FROM study_tasks WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const nextDate = data.scheduledDate ?? String(existing.scheduled_date);
    const nextStart = data.startTime ?? String(existing.start_time);
    const nextEnd = data.endTime ?? String(existing.end_time);
    const nextStatus = data.status ?? String(existing.status);

    if (nextEnd <= nextStart) {
      res.status(400).json({ error: 'End time must be after start time.' });
      return;
    }

    if (nextStatus !== 'completed') {
      const overlap = db
        .prepare(
          `SELECT id, title, start_time, end_time FROM study_tasks
           WHERE user_id = ? AND id != ? AND scheduled_date = ? AND status != 'completed'
           AND NOT (end_time <= ? OR start_time >= ?)`
        )
        .get(req.user!.id, req.params.id, nextDate, nextStart, nextEnd) as
        | { title: string; start_time: string; end_time: string }
        | undefined;
      if (overlap) {
        res.status(409).json({
          error: `Time slot overlaps with "${overlap.title}" (${overlap.start_time}–${overlap.end_time}).`,
        });
        return;
      }
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE study_tasks SET
        subject = ?, title = ?, topic = ?, scheduled_date = ?, start_time = ?, end_time = ?,
        duration_minutes = ?, priority = ?, difficulty = ?, status = ?, deadline = ?, notes = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      data.subject ?? existing.subject,
      data.title ?? existing.title,
      data.topic ?? existing.topic,
      nextDate,
      nextStart,
      nextEnd,
      data.durationMinutes ?? existing.duration_minutes,
      data.priority ?? existing.priority,
      data.difficulty ?? existing.difficulty,
      nextStatus,
      data.deadline ?? existing.deadline,
      data.notes ?? existing.notes,
      now,
      req.params.id,
      req.user!.id
    );

    // Log study session when task transitions to completed
    if (existing.status !== 'completed' && nextStatus === 'completed') {
      logStudySession(
        req.user!.id,
        String(data.subject ?? existing.subject),
        String(data.title ?? existing.title),
        Number(data.durationMinutes ?? existing.duration_minutes) || 45,
        'planned_task'
      );
    }

    const updated = db.prepare('SELECT * FROM study_tasks WHERE id = ?').get(req.params.id);
    res.json({ task: updated });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.delete('/api/planner/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
  try {
    db.prepare('DELETE FROM study_tasks WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/planner/reschedule-incomplete', requireAuth, (req: AuthedRequest, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const overdue = db
      .prepare(
        `SELECT * FROM study_tasks WHERE user_id = ? AND status != 'completed' AND scheduled_date < ?
         ORDER BY scheduled_date ASC, start_time ASC`
      )
      .all(req.user!.id, today) as Array<{ id: string; duration_minutes: number }>;

    let cursorMin = 9 * 60;
    const now = new Date().toISOString();
    const updateStmt = db.prepare(
      `UPDATE study_tasks SET scheduled_date = ?, start_time = ?, end_time = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    );

    const existingTomorrow = db
      .prepare(
        `SELECT end_time FROM study_tasks WHERE user_id = ? AND scheduled_date = ? ORDER BY end_time DESC LIMIT 1`
      )
      .get(req.user!.id, tomorrow) as { end_time: string } | undefined;

    if (existingTomorrow) {
      const [h, m] = existingTomorrow.end_time.split(':').map(Number);
      if (!Number.isNaN(h) && !Number.isNaN(m)) {
        cursorMin = Math.max(cursorMin, h * 60 + m + 15);
      }
    }

    for (const task of overdue) {
      const dur = Math.min(120, Math.max(25, task.duration_minutes || 45));
      const startH = Math.floor(cursorMin / 60);
      const startM = cursorMin % 60;
      const endTotal = Math.min(23 * 60 + 45, cursorMin + dur);
      const endH = Math.floor(endTotal / 60);
      const endM = endTotal % 60;
      const startStr = `${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}`;
      const endStr = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;

      updateStmt.run(tomorrow, startStr, endStr, now, task.id, req.user!.id);
      cursorMin = endTotal + 15;
    }

    const tasks = db
      .prepare(
        `SELECT * FROM study_tasks WHERE user_id = ? ORDER BY scheduled_date ASC, start_time ASC`
      )
      .all(req.user!.id);
    res.json({ rescheduledCount: overdue.length, tasks });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const generatePlanSchema = z.object({
  subject: z.string().trim().min(2).max(120),
  topics: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hoursPerDay: z.number().min(0.5).max(12),
  preferredTime: z.enum(['morning', 'afternoon', 'evening', 'night']).default('evening'),
  breakMinutes: z.number().int().min(5).max(60).default(15),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  priority: z.enum(['low', 'medium', 'high']).default('high'),
});

app.post('/api/planner/generate', requireAuth, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const data = generatePlanSchema.parse(req.body);
    const startDate = new Date().toISOString().slice(0, 10);
    const generated = await generateStudyPlan({
      ...data,
      startDate,
    });

    const now = new Date().toISOString();
    const insertStmt = db.prepare(
      `INSERT INTO study_tasks (
        id, user_id, subject, title, topic, scheduled_date, start_time, end_time,
        duration_minutes, priority, difficulty, status, deadline, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
    );

    const created: unknown[] = [];
    for (const item of generated) {
      // Skip if overlapping with an existing task for this user
      const overlap = db
        .prepare(
          `SELECT id FROM study_tasks
           WHERE user_id = ? AND scheduled_date = ? AND status != 'completed'
           AND NOT (end_time <= ? OR start_time >= ?)`
        )
        .get(req.user!.id, item.scheduledDate, item.startTime, item.endTime);

      if (overlap) continue;

      const id = uid('tsk');
      insertStmt.run(
        id,
        req.user!.id,
        item.subject,
        item.title,
        item.topic,
        item.scheduledDate,
        item.startTime,
        item.endTime,
        item.durationMinutes,
        item.priority,
        item.difficulty,
        data.examDate,
        item.notes,
        now,
        now
      );
      created.push(db.prepare('SELECT * FROM study_tasks WHERE id = ?').get(id));
    }

    res.status(201).json({ tasks: created });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.post('/api/study-sessions', requireAuth, (req: AuthedRequest, res) => {
  try {
    const schema = z.object({
      subject: z.string().trim().min(1).max(120),
      topic: z.string().trim().max(160).optional().default(''),
      durationMinutes: z.number().int().min(1).max(480),
    });
    const data = schema.parse(req.body);
    logStudySession(req.user!.id, data.subject, data.topic, data.durationMinutes, 'focus_timer');
    res.status(201).json({ ok: true });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Ensure unmatched /api/* requests always return JSON 404 instead of SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// ============================================================================
// Vite Dev Middleware / Production Static Serving
// ============================================================================
async function startServer() {
  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Study Buddy server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
