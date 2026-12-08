export type AppRoute =
  | 'dashboard'
  | 'tutor'
  | 'documents'
  | 'summarizer'
  | 'quizzes'
  | 'exam-prep'
  | 'flashcards'
  | 'planner'
  | 'progress'
  | 'about-project'
  | 'settings';

export interface FocusTarget {
  route: AppRoute;
  itemId?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  academicLevel: string;
  preferredSubjects: string[];
  avatarUrl: string;
  theme: 'light' | 'dark';
  notificationsEnabled: boolean;
  studyRemindersEnabled: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface StudyDocument {
  id: string;
  file_name: string;
  file_size: number;
  page_count: number;
  word_count: number;
  status: string;
  ocr_note: string;
  preview_excerpt?: string;
  extracted_text?: string;
  created_at: string;
}

export type TutorMode = 'beginner' | 'exam' | 'detailed' | 'quick';

export interface Conversation {
  id: string;
  title: string;
  mode: TutorMode;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: TutorMode;
  created_at: string;
}

export interface StructuredSummary {
  topicHeading: string;
  overview: string;
  mainConcepts: string[];
  definitions: { term: string; definition: string }[];
  keyPoints: string[];
  examples: string[];
  formulas: string[];
  quickRevision: string[];
}

export interface SavedSummary {
  id: string;
  document_id: string | null;
  title: string;
  source_type: string;
  summary_type: string;
  content: StructuredSummary | null;
  created_at: string;
}

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'true_false';
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicTag: string;
}

export interface QuizRecord {
  id: string;
  document_id: string | null;
  title: string;
  subject: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question_type: 'mcq' | 'true_false' | 'mixed';
  questions: QuizQuestion[];
  attempt_count: number;
  best_score: number | null;
  created_at: string;
}

export interface QuizAttempt {
  id: string;
  quiz_id: string;
  score: number;
  total_questions: number;
  percentage: number;
  performance_level: string;
  duration_seconds: number;
  created_at: string;
  title?: string;
  subject?: string;
  difficulty?: string;
}

export interface ExamPrepGuide {
  subject: string;
  unit: string;
  disclaimer: string;
  twoMarkQuestions: { question: string; answer: string }[];
  fiveMarkQuestions: { question: string; keyPoints: string[]; answer: string }[];
  tenMarkQuestions: { question: string; structure: string[]; detailedAnswer: string }[];
  importantDefinitions: { term: string; definition: string }[];
  frequentlyTestableConcepts: string[];
  shortNotes: { title: string; content: string }[];
  lastMinuteRevision: string[];
}

export interface SavedExamGuide {
  id: string;
  document_id: string | null;
  subject: string;
  unit: string;
  marks_category: string;
  content: ExamPrepGuide | null;
  created_at: string;
}

export interface FlashcardDeck {
  id: string;
  document_id?: string | null;
  title: string;
  subject: string;
  card_count: number;
  total_reviews: number;
  created_at: string;
}

export interface Flashcard {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  difficulty: 'easy' | 'medium' | 'difficult';
  times_reviewed: number;
  last_reviewed_at: string | null;
  created_at: string;
}

export interface StudyTask {
  id: string;
  subject: string;
  title: string;
  topic: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  priority: 'low' | 'medium' | 'high';
  difficulty: 'easy' | 'medium' | 'hard';
  status: 'pending' | 'in_progress' | 'completed';
  deadline: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface DailyActivityPoint {
  date: string;
  label: string;
  minutes: number;
  sessions: number;
  quizzes: number;
}

export interface DashboardData {
  stats: {
    totalStudyHours: number;
    totalStudyMinutes: number;
    completedSessions: number;
    quizzesCompleted: number;
    averageQuizScore: number;
    studyStreak: number;
  };
  weeklyActivity: DailyActivityPoint[];
  recentDocuments: StudyDocument[];
  recentTopics: Array<{
    subject: string;
    topic: string;
    duration_minutes: number;
    session_type: string;
    created_at: string;
  }>;
  pendingTasks: StudyTask[];
  upcomingDeadlines: Array<{
    id: string;
    title: string;
    subject: string;
    deadline: string;
    scheduled_date: string;
    priority: string;
    status: string;
  }>;
}

export interface AnalyticsData {
  summary: {
    totalStudyHours: number;
    totalStudyMinutes: number;
    totalSessions: number;
    completedTasks: number;
    totalTasks: number;
    quizAttempts: number;
    averageMarks: number;
    studyStreak: number;
  };
  daily14: DailyActivityPoint[];
  subjectProgress: Array<{ subject: string; minutes: number; sessions: number }>;
  quizHistory: Array<{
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
  frequentTopics: Array<{ topicName: string; subject: string; count: number; minutes: number }>;
  areasToImprove: Array<{ area: string; reason: string; metric: string }>;
}

export interface SearchResults {
  documents: Array<{ id: string; file_name: string; page_count: number; created_at: string }>;
  summaries: Array<{ id: string; title: string; summary_type: string; created_at: string }>;
  decks: Array<{ id: string; title: string; subject: string; created_at: string }>;
  tasks: Array<{ id: string; title: string; subject: string; scheduled_date: string; status: string }>;
  conversations: Array<{ id: string; title: string; mode: string; updated_at: string }>;
}
