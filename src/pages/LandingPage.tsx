import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  Loader2,
  MessageSquare,
  Moon,
  Rocket,
  Sun,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTheme } from '../context/ThemeContext';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenAbout: () => void;
  onLaunchDemo: () => void;
  demoLoading?: boolean;
}

const PREVIEW_TABS = [
  {
    id: 'tutor',
    label: 'AI Tutor',
    heading: 'Step-by-step concept clarity in 4 learning modes',
    prompt: 'Explain Dijkstra’s shortest path algorithm like I am seeing it for the first time.',
    response:
      'Think of Dijkstra’s algorithm as finding the fastest driving route between cities when every road has a known travel time. You start at your origin with cost 0, always expand the closest unvisited city next, and update neighbors whenever you discover a shorter total path.',
    meta: 'Beginner Mode · Worked graph trace · Quick 3-point summary',
  },
  {
    id: 'pdf',
    label: 'PDF Study',
    heading: 'Grounded answers with page references from your own PDFs',
    prompt: 'What causes deadlock in operating systems according to Chapter 4?',
    response:
      'According to your uploaded lecture notes (Pages 12–13), deadlock occurs only when four Coffman conditions hold simultaneously: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait.',
    meta: 'Chunked retrieval · Page citations · Zero fabricated facts',
  },
  {
    id: 'quiz',
    label: 'Quizzes',
    heading: 'Timed practice quizzes with validated scoring and explanations',
    prompt: 'Operating Systems · 10 Questions · Medium Difficulty',
    response:
      'Q4: Which scheduling algorithm can suffer from indefinite blocking (starvation) without aging? Correct answer: Priority Scheduling — low-priority processes wait indefinitely when higher-priority jobs keep arriving.',
    meta: 'MCQ & True/False · Instant review · Saved attempt history',
  },
  {
    id: 'planner',
    label: 'Study Planner',
    heading: 'Non-overlapping daily and weekly revision schedules',
    prompt: 'Algorithms Final Exam · 14 days · 2.5 hrs/day · Evening window',
    response:
      'Mon 18:00–19:00 Graph Traversals & Complexity · 15 min break · 19:15–20:15 Practice Problem Set · Automated rescheduling for incomplete blocks.',
    meta: 'Conflict-free blocks · Manual edits · Deadline reminders',
  },
];

const FAQS = [
  {
    q: 'How does AI Study Buddy keep PDF answers accurate?',
    a: 'When you upload a PDF, the server extracts text per page, splits long readings into indexed chunks, and retrieves only the most relevant passages for your question. If an answer is missing from your uploaded material, the assistant tells you directly instead of guessing.',
  },
  {
    q: 'Can I use this for both school subjects and university engineering exams?',
    a: 'Yes. During setup you choose your academic level and preferred subjects. You can switch the AI Tutor between Beginner, Exam Preparation, Detailed Explanation, and Quick Revision modes, and generate 2-mark, 5-mark, and 10-mark exam guides.',
  },
  {
    q: 'Are dashboard charts and progress metrics based on real activity?',
    a: 'Every metric—study hours, completed sessions, quiz averages, learning streaks, and weak topics—is calculated strictly from your own logged sessions, quiz attempts, flashcard reviews, and completed study planner tasks.',
  },
  {
    q: 'Are my uploaded notes and account kept private?',
    a: 'Every record is tied to your authenticated account ID on the server. API keys remain strictly on the server and are never exposed in browser code.',
  },
];

type FooterModal = 'about' | 'contact' | 'privacy' | null;

export function LandingPage({
  onOpenAuth,
  onOpenAbout,
  onLaunchDemo,
  demoLoading = false,
}: LandingPageProps) {
  const { theme, toggleTheme } = useTheme();
  const [activePreview, setActivePreview] = useState(PREVIEW_TABS[0].id);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [footerModal, setFooterModal] = useState<FooterModal>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [pdfImgFailed, setPdfImgFailed] = useState(false);
  const [examImgFailed, setExamImgFailed] = useState(false);

  const currentTab = PREVIEW_TABS.find((t) => t.id === activePreview) || PREVIEW_TABS[0];

  return (
    <div className="min-h-screen bg-[#F7F8FC] dark:bg-[#090E1E] text-[#0B1226] dark:text-[#F1F4FA] transition-colors">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F7F8FC]/90 dark:bg-[#090E1E]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#0B1226] dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B1226] text-white dark:bg-[#5B4CE6]">
              <GraduationCap className="w-4 h-4" />
            </span>
            <span>AI Study Buddy</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-[#0B1226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#0B1226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#faq" className="hover:text-[#0B1226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
            <button
              type="button"
              onClick={onOpenAbout}
              className="hover:text-[#0B1226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              About Project
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-[#0B1226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Log in
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#0B1226] dark:bg-indigo-600 text-white hover:bg-[#1A2547] dark:hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main id="top">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-6 flex flex-col justify-center"
            >
              <p className="text-sm font-semibold tracking-wide text-indigo-700 dark:text-indigo-300 mb-3">
                Learn Smarter. Study Better. Achieve More.
              </p>
              <h1
                className="font-display font-bold tracking-tight text-[#0B1226] dark:text-white leading-[1.08] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.65rem)', textWrap: 'balance' }}
              >
                Your Personal AI Study Partner
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
                Master difficult concepts, study directly from uploaded lecture PDFs, generate structured notes and timed quizzes, and keep your exam schedule on track in one calm academic workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-7">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold text-sm shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Get Started Free</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  disabled={demoLoading}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0B1226] dark:bg-indigo-950/80 border border-transparent dark:border-indigo-700/60 text-white hover:bg-[#1B254A] dark:hover:bg-indigo-900 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {demoLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Rocket className="w-4 h-4 text-indigo-300" />
                  )}
                  <span>{demoLoading ? 'Opening Demo...' : 'Try Live Demo'}</span>
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B36] text-[#0B1226] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80 font-medium text-sm transition-colors whitespace-nowrap"
                >
                  Explore Features
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>AI Chat Tutor</span>
                <span aria-hidden="true">·</span>
                <span>Grounded PDF Q&amp;A</span>
                <span aria-hidden="true">·</span>
                <span>2/5/10-Mark Exam Prep</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className="font-medium text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                >
                  Project Architecture &amp; Docs
                </button>
              </div>
            </motion.div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0B1226] relative">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_study_workspace_1796645845764.jpg"
                    alt="Modern university study desk with textbooks, structured notes, and laptop"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-[#0B1226] via-[#1B2554] to-[#312E81] text-white">
                    <GraduationCap className="w-12 h-12 mb-3 text-indigo-200" />
                    <p className="font-display text-lg font-semibold">AI Study Buddy Workspace</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Dashboard Preview */}
          <div className="mt-14 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] overflow-hidden shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-[#EEF0FF]/55 dark:bg-[#0D152C]">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#0B1226] dark:text-white">
                  Interactive Workspace Preview
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Switch modules to inspect how AI Study Buddy structures your daily study flow
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-white/80 dark:bg-[#090E1E] border border-slate-200/80 dark:border-slate-800 overflow-x-auto">
                {PREVIEW_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivePreview(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activePreview === tab.id
                        ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1226] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-3">
                <h3 className="font-display text-xl font-bold text-[#0B1226] dark:text-white">
                  {currentTab.heading}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {currentTab.meta}
                </p>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  disabled={demoLoading}
                  className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer disabled:opacity-60"
                >
                  <span>{demoLoading ? 'Launching Demo...' : 'Try this live in the College Demo workspace'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    Student Input
                  </p>
                  <p className="text-sm font-medium text-[#0B1226] dark:text-slate-100">
                    {currentTab.prompt}
                  </p>
                </div>
                <div className="rounded-xl bg-[#EEF0FF]/60 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-900/60 p-4">
                  <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 mb-1.5">
                    AI Study Buddy Output
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {currentTab.response}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Feature Section */}
        <section id="features" className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0C1328] py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1226] dark:text-white mb-3">
                Everything You Need From Lecture Notes to Exam Day
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Purpose-built academic tools connected to your own documents, quiz history, and daily revision plan.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Large Feature 1: PDF Learning */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#111B36] overflow-hidden flex flex-col">
                <div className="p-6 sm:p-8 flex-1">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 mb-3">
                    <FileText className="w-5 h-5" />
                    <span className="text-sm font-semibold">PDF Document Learning</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#0B1226] dark:text-white mb-2.5">
                    Upload textbooks and slides, ask grounded questions
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                    Large PDFs are parsed page-by-page and searched with chunk retrieval so answers stay anchored to your course material with explicit page references.
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>Chapter summaries</span>
                    <span aria-hidden="true">·</span>
                    <span>Key definitions</span>
                    <span aria-hidden="true">·</span>
                    <span>One-click flashcards &amp; MCQs</span>
                  </div>
                </div>
                <div className="h-56 border-t border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-900">
                  {!pdfImgFailed ? (
                    <img
                      src="/src/assets/images/feature_pdf_learning_1796645846990.jpg"
                      alt="Stacked university textbooks and annotated lecture notes"
                      referrerPolicy="no-referrer"
                      onError={() => setPdfImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <BookOpen className="w-10 h-10" />
                    </div>
                  )}
                </div>
              </div>

              {/* Stacked Right Features: AI Tutor & Smart Summarizer */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                <div className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#111B36] p-6 sm:p-7">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 mb-3">
                    <MessageSquare className="w-5 h-5" />
                    <span className="text-sm font-semibold">Conversational AI Tutor</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0B1226] dark:text-white mb-2">
                    Plain-English explanations at your pace
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Switch between Beginner, Exam Preparation, Detailed, and Quick Revision modes. Get step-by-step math derivations, annotated code blocks, and instant shorter or deeper follow-ups.
                  </p>
                </div>

                <div className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#111B36] p-6 sm:p-7">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 mb-3">
                    <BookOpen className="w-5 h-5" />
                    <span className="text-sm font-semibold">Smart Notes Summarizer</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0B1226] dark:text-white mb-2">
                    Turn dense chapters into revision-ready briefs
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Generate structured topic headings, definitions, examples, formulas, and last-minute revision notes from any PDF or pasted text—ready to copy or download.
                  </p>
                </div>
              </div>

              {/* Bottom Row: Quizzes + Flashcards + Study Planner */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                <div className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#111B36] p-6 sm:p-7">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 mb-3">
                    <HelpCircle className="w-5 h-5" />
                    <span className="text-sm font-semibold">Interactive Quiz Generator</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0B1226] dark:text-white mb-2">
                    Practice with timed MCQs &amp; validated scoring
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Pick 5 to 20 questions, difficulty, and format. Review every answer with clear explanations and monitor score progression over time.
                  </p>
                </div>

                <div className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#111B36] p-6 sm:p-7">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 mb-3">
                    <Layers className="w-5 h-5" />
                    <span className="text-sm font-semibold">Active-Recall Flashcards</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0B1226] dark:text-white mb-2">
                    Flip, shuffle, and rate mastery by difficulty
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Build decks from PDFs or custom cards, track reviews, and focus revision sessions on the cards marked Difficult.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#111B36] overflow-hidden flex flex-col">
                <div className="p-6 sm:p-8 flex-1">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 mb-3">
                    <CalendarClock className="w-5 h-5" />
                    <span className="text-sm font-semibold">Exam Prep &amp; Study Planner</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#0B1226] dark:text-white mb-2.5">
                    Structured 2/5/10-mark prep and realistic timetables
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                    Prepare structured university-style answers and generate conflict-free daily and weekly study plans with one-click rescheduling for missed tasks.
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>Zero overlapping slots</span>
                    <span aria-hidden="true">·</span>
                    <span>Deadline reminders</span>
                    <span aria-hidden="true">·</span>
                    <span>Real analytics tracker</span>
                  </div>
                </div>
                <div className="h-56 border-t border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-900">
                  {!examImgFailed ? (
                    <img
                      src="/src/assets/images/feature_exam_focus_1796645846578.jpg"
                      alt="Organized academic weekly timetable and active recall flashcards"
                      referrerPolicy="no-referrer"
                      onError={() => setExamImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <CalendarClock className="w-10 h-10" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works (3 Steps) */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0B1226] dark:text-white mb-3">
              How It Works
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300">
              Move from raw lecture handouts to exam confidence in three straightforward steps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                num: '01.',
                title: 'Upload Your PDF or Ask a Question',
                desc: 'Drop in a textbook chapter, syllabus, or class slides—or open the AI Chat Tutor to break down a tough concept from scratch.',
              },
              {
                num: '02.',
                title: 'Summarize, Quiz, and Drill Active Recall',
                desc: 'Turn the material into structured revision notes, timed MCQ/True-False quizzes, 2/5/10-mark exam answers, and flip flashcards.',
              },
              {
                num: '03.',
                title: 'Follow Your Study Plan & Track Mastery',
                desc: 'Generate a realistic timetable before your exam date and monitor actual study hours, streaks, and weaker topics from your dashboard.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-7"
              >
                <p className="font-mono text-sm font-semibold text-indigo-700 dark:text-indigo-300 mb-3">
                  {step.num}
                </p>
                <h3 className="font-display text-lg font-bold text-[#0B1226] dark:text-white mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Benefits Section */}
        <section id="benefits" className="border-t border-slate-200 dark:border-slate-800/80 bg-[#0B1226] text-white py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mb-4">
                Designed for Genuine Understanding, Not Shortcuts
              </h2>
              <p className="text-slate-300 text-base leading-relaxed mb-7">
                AI Study Buddy focuses on clear academic pedagogy: honest grounding in your uploaded documents, step-by-step derivations, and verifiable self-testing.
              </p>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                <span>Create Your Free Account</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                {
                  title: 'Zero Fabricated Citations',
                  text: 'PDF question answering uses retrieved excerpts and reports clearly when a topic is absent from your document.',
                },
                {
                  title: 'Validated Quiz Scoring',
                  text: 'Every quiz question structure and correct answer index is validated on the server before your score is calculated.',
                },
                {
                  title: 'Conflict-Free Timetables',
                  text: 'AI-generated study schedules respect your daily hours, break lengths, and never create overlapping sessions.',
                },
                {
                  title: '100% Real Progress Data',
                  text: 'Analytics reflect your actual recorded study time, quiz scores, and flashcard difficulty ratings—never dummy numbers.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-slate-800 bg-[#111B36] p-5"
                >
                  <div className="flex items-start gap-2.5 mb-2">
                    <Check className="w-4 h-4 text-indigo-400 shrink-0 mt-1" />
                    <h3 className="font-display text-base font-semibold text-white">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="mb-10">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0B1226] dark:text-white mb-2">
              Frequently Asked Questions
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Clear answers about how the platform processes your study material and tracks progress.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="font-display text-base font-semibold text-[#0B1226] dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed pr-8">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C1328]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="font-display text-sm font-bold text-[#0B1226] dark:text-white">
              AI Study Buddy
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Learn Smarter. Study Better. Achieve More.
            </p>
          </div>

          <div className="flex items-center gap-6 text-sm text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={onOpenAbout}
              className="hover:text-[#0B1226] dark:hover:text-white cursor-pointer"
            >
              About Project
            </button>
            <button
              type="button"
              onClick={() => setFooterModal('contact')}
              className="hover:text-[#0B1226] dark:hover:text-white cursor-pointer"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => setFooterModal('privacy')}
              className="hover:text-[#0B1226] dark:hover:text-white cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </footer>

      {/* Footer Info Modal */}
      {footerModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setFooterModal(null)}
        >
          <div
            className="max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-[#0B1226] dark:text-white">
                {footerModal === 'about'
                  ? 'About AI Study Buddy'
                  : footerModal === 'contact'
                    ? 'Contact & Support'
                    : 'Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setFooterModal(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {footerModal === 'about' && (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                AI Study Buddy is a full-stack academic learning platform built to help school and college students understand difficult concepts, extract value from uploaded PDFs, prepare structured exam answers, practice with active recall, and maintain realistic study schedules.
              </p>
            )}
            {footerModal === 'contact' && (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>
                  Have feedback, curriculum suggestions, or need technical help with your deployment?
                </p>
                <p className="font-mono text-xs bg-slate-100 dark:bg-slate-900 rounded-lg p-3 text-[#0B1226] dark:text-slate-200">
                  support@aistudybuddy.edu
                </p>
              </div>
            )}
            {footerModal === 'privacy' && (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Your uploaded PDFs, notes, quizzes, flashcards, and study schedules are stored strictly under your authenticated user account. Passwords are salted and hashed on the server, and Gemini API keys remain exclusively on the backend server. You can permanently delete your account and all associated records at any time from Profile &amp; Settings.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
