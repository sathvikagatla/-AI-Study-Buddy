# AI Study Buddy — Your Personal AI Learning Assistant

**Learn Smarter. Study Better. Achieve More.**

AI Study Buddy is a full-stack academic learning platform built with React, TypeScript, Tailwind CSS, Express, SQLite, Recharts, and Google's Gemini API (`@google/genai`). It helps school and college students understand complex concepts, study directly from uploaded PDFs with page-cited retrieval, generate structured notes, practice timed quizzes, prepare 2/5/10-mark exam answers, drill active-recall flashcards, and plan conflict-free study schedules.

---

## Core Modules

1. **Landing Page & Auth**: Responsive product showcase, interactive workspace preview, student registration, email/password sign-in, password reset flow, and protected workspace routes.
2. **Student Dashboard**: Real study metrics (hours, sessions, quizzes completed, average score, daily streak), 7-day Recharts activity chart, pending tasks, upcoming deadlines, recent documents, and quick-access cards.
3. **AI Chat Tutor**: Conversational Gemini tutor with 4 learning modes (*Beginner*, *Exam Prep*, *Detailed*, *Quick Revision*), conversation history, Markdown & syntax-formatted code blocks, copy, regenerate, and shorter/more-detailed answer controls.
4. **PDF Upload & Document Learning**: Drag-and-drop PDF upload (up to 15 MB, validated magic bytes), page-level text extraction (`pdf-parse`), chunked TF-IDF retrieval, grounded Q&A with page citations, chapter summaries, definition extraction, and one-click Flashcard/MCQ creation.
5. **Smart Notes Summarizer**: Summarize uploaded PDFs, chapters, or pasted text in 6 formats (*Short*, *Detailed*, *Bullet-Point*, *Chapter-Wise*, *Exam-Oriented*, *Last-Minute Revision*) with copy and `.md` download.
6. **AI Quiz Generator**: Configurable 5/10/15/20-question quizzes (*Easy*, *Medium*, *Hard*; *MCQ*, *True/False*, *Mixed*) with optional countdown timer, server-validated scoring, answer explanations, and attempt history.
7. **Exam Preparation Assistant**: Generates 2-mark, 5-mark, and 10-mark structured answers, important definitions, frequently testable concepts, short notes, and last-minute revision checklists with copy/download export.
8. **AI Flashcard Studio**: Generate decks from PDFs or topics, create custom cards, 3D flip animation, shuffle, revision focus filter, and Easy/Medium/Difficult review tracking.
9. **Personalized Study Planner**: AI-generated non-overlapping timetables, daily/weekly/pending views, manual CRUD with overlap detection, task completion tracking, and one-click rescheduling of overdue tasks.
10. **Progress Tracker & Profile Settings**: Recharts 14-day trend, subject-wise hours, quiz performance line chart, weak-area detection, light/dark themes, avatar upload, and confirmed account deletion.

---

## Architecture & Security

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + Lucide Icons + Recharts.
- **Backend**: Node.js + Express (`server.ts`) mounting Vite middleware in development and serving compiled static assets in production on port `3000`.
- **AI Engine**: `@google/genai` SDK (`gemini-4-hydrogen`) invoked strictly on the server via `/api/*` endpoints with structured JSON schemas (`responseSchema`), retry logic, and rate limiting.
- **Persistence & Auth**: Self-contained SQLite database (`better-sqlite3`, WAL mode, parameterized queries) with salted `crypto.scrypt` password hashing and server-verified Bearer sessions.
  - *Note on External Services*: Firebase Firestore/Auth and an external OCR/SMTP provider are not configured in this workspace. All database records and email/password authentication persist directly in local SQLite out of the box; Google Sign-In and scanned-image OCR require configuring Firebase/OAuth and an OCR provider respectively.

---

## Configuration & Setup

### 1. Environment Variables

Copy `.env.example` to `.env` and set your keys:

```env
GEMINI_API_KEY="your-gemini-api-key"
PORT=3000
DATABASE_PATH="./data/study_buddy.db"
```

In AI Studio, configure `GEMINI_API_KEY` in the **Settings > Secrets** panel. Never commit `.env` or expose `GEMINI_API_KEY` in client code.

### 2. Install Dependencies

```bash
npm install
```

### 3. Run in Development

```bash
npm run dev
```

The app and API server run together at `http://localhost:3000`.

### 4. Build & Run in Production

```bash
npm run build
NODE_ENV=production npm start
```

### 5. Type Check

```bash
npm run lint
```

---

## Optional: Connecting Firebase Later

If you later deploy with Firebase Firestore & Authentication:
1. Create a project in the [Firebase Console](https://console.firebase.google.com/), enable **Authentication** (Email/Password and Google provider) and **Cloud Firestore**.
2. Add your Firebase web config and Firestore security rules restricting each collection (`users`, `documents`, `conversations`, `summaries`, `quizzes`, `quizAttempts`, `flashcardDecks`, `flashcards`, `studyTasks`, `studySessions`) to `request.auth.uid == resource.data.userId`.
3. Replace the SQLite queries in `server.ts` / client data services with Firestore calls while keeping all `@google/genai` calls strictly on the server.
