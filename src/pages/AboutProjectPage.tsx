import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Cpu,
  Database,
  FileSearch,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  Lock,
  MessageSquare,
  Moon,
  Rocket,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTheme } from '../context/ThemeContext';
import type { AppRoute } from '../types';

interface AboutProjectPageProps {
  isPublic?: boolean;
  onBackHome?: () => void;
  onLaunchDemo?: () => void;
  onOpenAuth?: () => void;
  onNavigateModule?: (route: AppRoute) => void;
  demoLoading?: boolean;
}

const OBJECTIVES = [
  {
    title: 'Simplify Difficult Academic Concepts',
    desc: 'Deliver step-by-step, beginner-friendly explanations with practical analogies, worked examples, and runnable code snippets.',
  },
  {
    title: 'Grounded Study from Uploaded PDFs',
    desc: 'Extract multi-page lecture notes and answer questions strictly from retrieved document chunks with explicit page citations.',
  },
  {
    title: 'Automated Exam & Active Recall Tools',
    desc: 'Generate structured revision summaries, adaptive quizzes, 2/5/10-mark exam prep guides, and self-rated flashcards in seconds.',
  },
  {
    title: 'Organized Study Planning & Analytics',
    desc: 'Convert exam deadlines into non-overlapping daily timetables and compute real study hours, streaks, and mastery trends.',
  },
  {
    title: 'Production-Grade Security & Persistence',
    desc: 'Keep Gemini API keys exclusively on the server, protect sessions with HttpOnly cookies + CSRF checks, and persist all student data.',
  },
  {
    title: 'Accessible Modern Academic Experience',
    desc: 'Provide responsive desktop/mobile navigation, light & dark themes, global search, and a safe college demo workspace.',
  },
];

const TECH_STACK = [
  {
    layer: 'Frontend UI',
    technology: 'React 19 + TypeScript + Vite 8',
    role: 'Modular SPA with strict static typing, hash-synced navigation, and fast client rendering.',
  },
  {
    layer: 'Styling & Motion',
    technology: 'Tailwind CSS v4 + Motion + Lucide Icons',
    role: 'Consistent academic navy & soft-lavender design system with full dark-mode support.',
  },
  {
    layer: 'Data Visualization',
    technology: 'Recharts',
    role: 'Interactive weekly study-minute bar charts, 14-day trend graphs, and subject distributions.',
  },
  {
    layer: 'Backend & API',
    technology: 'Node.js + Express + Zod + Rate Limiter',
    role: 'REST API gateway with schema validation, per-route rate limiting, and CSRF verification.',
  },
  {
    layer: 'Generative AI Engine',
    technology: 'Google Gemini API (@google/genai)',
    role: 'Feature-specialized system instructions, structured JSON output schemas, and strict grounding.',
  },
  {
    layer: 'Document Pipeline',
    technology: 'Multer + pdf-parse v2 + Keyword Chunk Retriever',
    role: 'Secure 15 MB PDF upload, page-indexed text extraction, and top-K relevance retrieval.',
  },
  {
    layer: 'Database & Auth',
    technology: 'SQLite (WAL Mode) + scrypt + HttpOnly Sessions',
    role: 'Normalized relational schema across 13 tables with salted scrypt password hashing.',
  },
];

const MODULES: Array<{
  route: AppRoute;
  name: string;
  icon: typeof MessageSquare;
  summary: string;
}> = [
  {
    route: 'dashboard',
    name: 'Student Dashboard',
    icon: BarChart3,
    summary: 'Real-time study hours, streak counter, weekly activity chart, recent PDFs, and pending deadlines.',
  },
  {
    route: 'tutor',
    name: 'AI Chat Tutor',
    icon: MessageSquare,
    summary: 'Context-aware Gemini tutor with Beginner, Exam-Focused, Detailed, and Quick Summary modes.',
  },
  {
    route: 'documents',
    name: 'PDF Learning Hub',
    icon: FileText,
    summary: 'Upload textbook chapters or notes, run quick study actions, and ask citation-grounded questions.',
  },
  {
    route: 'summarizer',
    name: 'Smart Notes Summarizer',
    icon: FileSearch,
    summary: 'Transforms PDFs or pasted notes into structured overviews, definitions, formulas, and revision lists.',
  },
  {
    route: 'quizzes',
    name: 'AI Quiz Generator',
    icon: HelpCircle,
    summary: 'Creates timed MCQ & True/False tests with automated grading, explanations, and score history.',
  },
  {
    route: 'exam-prep',
    name: 'Exam Preparation',
    icon: BookOpenCheck,
    summary: 'Builds university-style 2-mark, 5-mark, and 10-mark Q&A guides plus last-minute checklists.',
  },
  {
    route: 'flashcards',
    name: 'Flashcards & Revision',
    icon: Layers,
    summary: 'Interactive flip decks with Easy/Medium/Difficult mastery ratings and review session logging.',
  },
  {
    route: 'planner',
    name: 'AI Study Planner',
    icon: CalendarDays,
    summary: 'Generates conflict-free daily schedules, tracks task completion, and reschedules missed tasks.',
  },
  {
    route: 'progress',
    name: 'Progress Analytics',
    icon: Target,
    summary: '14-day consistency graphs, subject breakdown, quiz history, and automatically detected weak areas.',
  },
  {
    route: 'settings',
    name: 'Profile & Preferences',
    icon: ShieldCheck,
    summary: 'Academic level, preferred subjects, custom avatar, theme sync, and secure account controls.',
  },
];

const ADVANTAGES = [
  'Eliminates tool fragmentation by unifying PDF reading, tutoring, quizzes, flashcards, and scheduling.',
  'Prevents AI hallucination on study notes via page-indexed chunk retrieval and explicit refusal rules.',
  'Adapts explanations dynamically to beginner, exam-focused, detailed, or quick revision goals.',
  'Stores genuine per-student metrics so progress charts always reflect actual study effort.',
  'Protects API credentials and student accounts using server-side proxying, scrypt hashing, and HttpOnly cookies.',
  'Supports instant college demonstration via an isolated, resettable sample student workspace.',
];

const FUTURE_ENHANCEMENTS = [
  {
    title: 'OCR Support for Scanned PDFs & Handwritten Notes',
    detail: 'Integrate multimodal vision extraction to parse scanned textbooks, whiteboard photos, and handwritten class notes.',
  },
  {
    title: 'Spaced Repetition Algorithm (SM-2 / FSRS)',
    detail: 'Schedule flashcard review intervals mathematically using memory decay curves and recall ratings.',
  },
  {
    title: 'Collaborative Study Rooms & Shared Decks',
    detail: 'Enable classmates to share verified flashcard decks, group quiz challenges, and study streaks.',
  },
  {
    title: 'Voice Tutor & Audio Revision Summaries',
    detail: 'Add real-time spoken Q&A and audio revision briefings for hands-free studying while commuting.',
  },
  {
    title: 'Calendar Sync & LMS Integration',
    detail: 'Export AI study timetables to Google Calendar and import syllabus PDFs directly from Google Classroom or Moodle.',
  },
];

const ARCH_LAYERS = [
  {
    step: '01',
    title: 'Presentation Layer',
    subtitle: 'React 19 · TypeScript · Tailwind CSS · Recharts',
    detail: 'Responsive SaaS dashboard, Markdown/code renderer, interactive quiz & flashcard runners, and global search.',
    icon: Sparkles,
  },
  {
    step: '02',
    title: 'Security & API Gateway',
    subtitle: 'Express · Zod · Rate Limit · HttpOnly Cookies',
    detail: 'Validates every payload, enforces CSRF & session authentication, handles 15 MB PDF uploads, and isolates user data.',
    icon: Lock,
  },
  {
    step: '03',
    title: 'AI & Document Intelligence',
    subtitle: 'Google Gemini API · pdf-parse · Top-K Retriever',
    detail: 'Applies 7 specialized system instructions, retrieves relevant PDF page chunks, and validates structured JSON outputs.',
    icon: Cpu,
  },
  {
    step: '04',
    title: 'Relational Persistence',
    subtitle: 'SQLite (WAL Mode) · 13 Normalized Tables',
    detail: 'Stores users, sessions, documents, chats, summaries, quizzes, attempts, exam guides, flashcards, tasks, and analytics.',
    icon: Database,
  },
];

export function AboutProjectPage({
  isPublic = false,
  onBackHome,
  onLaunchDemo,
  onOpenAuth,
  onNavigateModule,
  demoLoading = false,
}: AboutProjectPageProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div
      className={
        isPublic
          ? 'min-h-screen bg-[#F8F9FC] text-[#111827] dark:bg-[#090F22] dark:text-[#F1F5F9]'
          : 'space-y-8'
      }
    >
      {isPublic && (
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#F8F9FC]/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#090F22]/90">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              {onBackHome && (
                <button
                  onClick={onBackHome}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
              )}
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F1B3D] text-white dark:bg-[#6D5CE7]">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <span className="font-heading text-base font-bold text-[#0F1B3D] dark:text-white">
                  AI Study Buddy
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              {onLaunchDemo && (
                <button
                  onClick={onLaunchDemo}
                  disabled={demoLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#6D5CE7] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-[#5B4AD4] disabled:opacity-60"
                >
                  <Rocket className="h-4 w-4" />
                  {demoLoading ? 'Opening Demo...' : 'Try Live Demo'}
                </button>
              )}
              {onOpenAuth && (
                <button
                  onClick={onOpenAuth}
                  className="hidden rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-[#0F1B3D] transition hover:bg-slate-50 sm:inline-flex dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      <div className={isPublic ? 'mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6' : 'space-y-8'}>
        {/* Hero Overview Banner */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="relative overflow-hidden rounded-2xl border border-[#1E2E5E]/20 bg-gradient-to-br from-[#0F1B3D] via-[#192859] to-[#2E266D] p-7 text-white shadow-sm sm:p-9"
        >
          <div className="relative z-10 max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C4B5FD]">
              Academic Project Documentation · Full-Stack AI Learning Platform
            </p>
            <h1 className="mt-2.5 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              AI Study Buddy — Personal AI Learning Assistant
            </h1>
            <p className="mt-3 text-base leading-relaxed text-slate-200">
              An intelligent, full-stack educational SaaS platform powered by Google Gemini AI that
              helps school and college students understand complex topics, study directly from
              uploaded PDF notes without hallucinations, prepare for university exams, practice
              active recall, and manage structured daily timetables.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-300">
              <span>10 Integrated Modules</span>
              <span aria-hidden="true">·</span>
              <span>7 Specialized Gemini Prompts</span>
              <span aria-hidden="true">·</span>
              <span>Citation-Grounded PDF RAG</span>
              <span aria-hidden="true">·</span>
              <span>13-Table Relational DB</span>
            </div>
          </div>
        </motion.section>

        {/* Problem Statement & Proposed Solution */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111932]">
            <p className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              01 · Problem Statement
            </p>
            <h2 className="mt-2 font-heading text-xl font-bold text-[#0F1B3D] dark:text-white">
              Why Traditional Digital Studying Falls Short
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              College and high school students routinely juggle hundreds of pages of dense lecture
              PDFs, scattered notes, unverified online answers, and tight examination timetables.
              Generic AI chat tools lack syllabus grounding, frequently hallucinate facts not
              present in a student&apos;s notes, and do not track study hours, quiz performance, or
              missed revision goals.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                <span>Students spend hours searching lengthy PDFs for definitions and exam topics.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                <span>Separate apps are required for tutoring, quizzes, flashcards, and scheduling.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                <span>Lack of measurable feedback makes it hard to identify weak subjects before exams.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111932]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6D5CE7] dark:text-[#A78BFA]">
              02 · Proposed Solution
            </p>
            <h2 className="mt-2 font-heading text-xl font-bold text-[#0F1B3D] dark:text-white">
              Unified, Citation-Grounded AI Study Workspace
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              AI Study Buddy brings every phase of academic preparation into one secure web
              platform. A backend Express server parses uploaded PDFs into page-indexed chunks,
              retrieves the most relevant excerpts for each question, and invokes Google Gemini with
              specialized pedagogical system instructions tailored to tutoring, summarizing, testing,
              and exam preparation.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Zero-hallucination PDF Q&amp;A with explicit [Page N] citations and refusal rules.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Structured JSON generation for summaries, quizzes, flashcards, and timetables.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Persistent SQLite analytics tracking real study minutes, streaks, and quiz scores.</span>
              </li>
            </ul>
          </div>
        </section>

        {/* Project Objectives */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-[#111932]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6D5CE7] dark:text-[#A78BFA]">
            03 · Core Objectives
          </p>
          <h2 className="mt-1.5 font-heading text-xl font-bold text-[#0F1B3D] dark:text-white">
            Key Engineering &amp; Educational Goals
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {OBJECTIVES.map((obj, idx) => (
              <div
                key={obj.title}
                className="rounded-xl border border-slate-200/80 bg-[#F8F9FC] p-4 dark:border-slate-800 dark:bg-[#0B1228]"
              >
                <span className="font-mono text-xs font-semibold text-[#6D5CE7] dark:text-[#A78BFA]">
                  OBJ-{String(idx + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-1.5 font-heading text-sm font-bold text-[#0F1B3D] dark:text-white">
                  {obj.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {obj.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* System Architecture */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-[#111932]">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6D5CE7] dark:text-[#A78BFA]">
                04 · System Architecture
              </p>
              <h2 className="mt-1.5 font-heading text-xl font-bold text-[#0F1B3D] dark:text-white">
                4-Tier Secure Client-Server &amp; AI Pipeline
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Server className="h-3.5 w-3.5 text-[#6D5CE7]" />
              <span>Zero API keys exposed to the browser</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {ARCH_LAYERS.map((layer, index) => {
              const Icon = layer.icon;
              return (
                <div
                  key={layer.step}
                  className="relative flex flex-col justify-between rounded-xl border border-slate-200/90 bg-[#F8F9FC] p-5 dark:border-slate-800 dark:bg-[#0B1228]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EDE9FE] text-[#6D5CE7] dark:bg-[#6D5CE7]/20 dark:text-[#C4B5FD]">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        LAYER {layer.step}
                      </span>
                    </div>
                    <h3 className="mt-4 font-heading text-base font-bold text-[#0F1B3D] dark:text-white">
                      {layer.title}
                    </h3>
                    <p className="mt-1 font-mono text-[11px] font-medium text-[#6D5CE7] dark:text-[#A78BFA]">
                      {layer.subtitle}
                    </p>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {layer.detail}
                    </p>
                  </div>
                  {index < ARCH_LAYERS.length - 1 && (
                    <div className="mt-4 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                      <span>Flows to Layer {ARCH_LAYERS[index + 1].step}</span>
                      <ArrowRight className="h-3 w-3" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Technology Stack */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-[#111932]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6D5CE7] dark:text-[#A78BFA]">
            05 · Technology Stack
          </p>
          <h2 className="mt-1.5 font-heading text-xl font-bold text-[#0F1B3D] dark:text-white">
            Frameworks, Libraries &amp; Infrastructure
          </h2>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-4">Layer</th>
                  <th className="py-3 pr-4">Technologies</th>
                  <th className="py-3">Responsibility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {TECH_STACK.map((row) => (
                  <tr key={row.layer} className="align-top">
                    <td className="py-3.5 pr-4 font-semibold text-[#0F1B3D] dark:text-white">
                      {row.layer}
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-xs text-[#6D5CE7] dark:text-[#C4B5FD]">
                      {row.technology}
                    </td>
                    <td className="py-3.5 text-slate-600 dark:text-slate-300">{row.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Main Modules */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-7 dark:border-slate-800 dark:bg-[#111932]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6D5CE7] dark:text-[#A78BFA]">
            06 · Main Functional Modules
          </p>
          <h2 className="mt-1.5 font-heading text-xl font-bold text-[#0F1B3D] dark:text-white">
            Ten End-to-End Student Workflows
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.route}
                  className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-[#F8F9FC] p-4 transition hover:border-[#6D5CE7]/40 dark:border-slate-800 dark:bg-[#0B1228] dark:hover:border-[#6D5CE7]/50"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#6D5CE7] shadow-2xs dark:bg-[#151F3E] dark:text-[#C4B5FD]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h3 className="font-heading text-sm font-bold text-[#0F1B3D] dark:text-white">
                        {mod.name}
                      </h3>
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {mod.summary}
                    </p>
                  </div>
                  {onNavigateModule && (
                    <button
                      onClick={() => onNavigateModule(mod.route)}
                      className="mt-3.5 inline-flex items-center gap-1 text-xs font-semibold text-[#6D5CE7] transition hover:text-[#5B4AD4] dark:text-[#C4B5FD] dark:hover:text-white"
                    >
                      Open module
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Advantages & Future Enhancements */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111932]">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              07 · Key Advantages
            </p>
            <h2 className="mt-1.5 font-heading text-xl font-bold text-[#0F1B3D] dark:text-white">
              Impact for Students &amp; Institutions
            </h2>
            <ul className="mt-4 space-y-3">
              {ADVANTAGES.map((adv) => (
                <li
                  key={adv}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{adv}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111932]">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6D5CE7] dark:text-[#A78BFA]">
              08 · Future Enhancements
            </p>
            <h2 className="mt-1.5 font-heading text-xl font-bold text-[#0F1B3D] dark:text-white">
              Planned Research &amp; Product Roadmap
            </h2>
            <div className="mt-4 space-y-3">
              {FUTURE_ENHANCEMENTS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-200/70 bg-[#F8F9FC] p-3.5 dark:border-slate-800 dark:bg-[#0B1228]"
                >
                  <h3 className="font-heading text-sm font-semibold text-[#0F1B3D] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom CTA when viewed publicly */}
        {isPublic && (onLaunchDemo || onOpenAuth) && (
          <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-6 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#111932]">
            <div>
              <h3 className="font-heading text-lg font-bold text-[#0F1B3D] dark:text-white">
                Experience the Live College Project Demonstration
              </h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Explore pre-loaded Computer Science PDFs, saved quizzes, flashcards, and weekly
                analytics in an isolated demo student account.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              {onLaunchDemo && (
                <button
                  onClick={onLaunchDemo}
                  disabled={demoLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#6D5CE7] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5B4AD4] disabled:opacity-60"
                >
                  <Rocket className="h-4 w-4" />
                  {demoLoading ? 'Launching Demo...' : 'Launch Live Demo'}
                </button>
              )}
              {onOpenAuth && (
                <button
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#0F1B3D] transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                >
                  Create Own Account
                </button>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
