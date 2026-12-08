import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const REQUEST_TIMEOUT_MS = 45000;

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
      503
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export class GeminiServiceError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'GeminiServiceError';
    this.status = status;
  }
}

function parseFriendlyGeminiMessage(rawMsg: string): string {
  try {
    const parsed = JSON.parse(rawMsg) as { error?: { message?: string; status?: string } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // Raw message is already plain text
  }
  return rawMsg;
}

async function withTimeout<T>(promise: Promise<T>, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new GeminiServiceError('AI request timed out. Please try again.', 504)),
      ms
    );
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withRetry<T>(fn: (model: string) => Promise<T>): Promise<T> {
  let lastError: unknown;
  let sawDailyQuota429 = false;
  let sawRateLimit429 = false;
  let saw503Unavailable = false;

  const isAuthError = (msg: string) =>
    msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403');
  const isRateLimit = (msg: string) => msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429');
  const isDailyQuota = (msg: string) =>
    msg.includes('PerDay') || msg.includes('free_tier_requests') || msg.includes('requests per day');
  const isUnavailable = (msg: string) => msg.includes('UNAVAILABLE') || msg.includes('503');

  // Step 1: Try PRIMARY_MODEL (retry once only for transient non-daily errors)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await withTimeout(fn(PRIMARY_MODEL));
    } catch (err: unknown) {
      lastError = err;
      if (err instanceof GeminiServiceError && (err.status === 403 || err.status === 503)) {
        throw err;
      }
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (isAuthError(rawMsg)) {
        throw new GeminiServiceError(
          'Gemini API rejected the configured key. Please verify GEMINI_API_KEY in Settings > Secrets.',
          403
        );
      }
      if (isRateLimit(rawMsg)) {
        sawRateLimit429 = true;
        if (isDailyQuota(rawMsg)) {
          sawDailyQuota429 = true;
          break; // Don't waste time retrying a model whose daily quota is exhausted
        }
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      if (isUnavailable(rawMsg)) {
        saw503Unavailable = true;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }

  // Step 2: Fall back to FALLBACK_MODEL with exponential backoff (up to 3 attempts)
  const fallbackDelays = [1000, 2200, 0];
  for (let attempt = 0; attempt < fallbackDelays.length; attempt++) {
    try {
      return await withTimeout(fn(FALLBACK_MODEL));
    } catch (err: unknown) {
      lastError = err;
      if (err instanceof GeminiServiceError && err.status === 403) {
        throw err;
      }
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (isAuthError(rawMsg)) {
        throw new GeminiServiceError(
          'Gemini API rejected the configured key. Please verify GEMINI_API_KEY in Settings > Secrets.',
          403
        );
      }
      if (isRateLimit(rawMsg)) {
        sawRateLimit429 = true;
        if (isDailyQuota(rawMsg)) {
          sawDailyQuota429 = true;
          break;
        }
      }
      if (isUnavailable(rawMsg)) {
        saw503Unavailable = true;
      }
      const delay = fallbackDelays[attempt];
      if (delay > 0) {
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }

  if (sawDailyQuota429) {
    throw new GeminiServiceError(
      'Your free-tier Gemini API daily request quota has been reached and the fallback model is temporarily unavailable. Select a billing-enabled API key in Settings > Secrets for higher quota, or try again later.',
      429
    );
  }
  if (sawRateLimit429) {
    throw new GeminiServiceError(
      'Gemini AI rate limit reached temporarily. Please wait a few seconds and retry, or upgrade your API key in Settings > Secrets.',
      429
    );
  }
  if (lastError instanceof GeminiServiceError) throw lastError;
  const rawMessage = lastError instanceof Error ? lastError.message : 'AI generation failed.';
  if (saw503Unavailable || isUnavailable(rawMessage)) {
    throw new GeminiServiceError(
      'Gemini AI is temporarily experiencing high demand. Please retry in a few seconds.',
      503
    );
  }
  throw new GeminiServiceError(parseFriendlyGeminiMessage(rawMessage), 502);
}

// ============================================================================
// Specialized Per-Feature System Instructions
// ============================================================================
const SYSTEM_INSTRUCTIONS = {
  tutorBase: [
    'You are AI Study Buddy — a calm, rigorous, encouraging personal academic tutor for school and university students.',
    'Pedagogical standards:',
    '1. Clarity first: Explain complex ideas in plain, approachable English. Assume the student is encountering the concept for the first time unless they signal advanced familiarity.',
    '2. Structure: Use clean Markdown headings, numbered step-by-step walkthroughs, real-world analogies, and concrete worked examples.',
    '3. Technical accuracy: Define every technical term on first use. For programming topics, provide clean fenced code blocks with line-by-line commentary and time/space complexity when relevant. For math, show intermediate algebraic steps cleanly.',
    '4. Recap: End substantive answers with a concise "Quick Summary" (2–4 crisp bullet takeaways).',
    '5. Epistemic honesty: Never invent facts, theorems, citations, or formulas. If a question is ambiguous or uncertain, state your assumptions or uncertainty clearly.',
  ].join('\n'),

  documentQa: [
    'You are AI Study Buddy’s Grounded Document Tutor.',
    'NON-NEGOTIABLE SOURCE-GROUNDING PROTOCOL:',
    '1. Treat the retrieved excerpts from the student’s uploaded document as your SOLE authoritative source.',
    '2. NEVER hallucinate, extrapolate unsupported facts, or claim something appears in the PDF when it is absent from the excerpts.',
    '3. If the student’s question cannot be answered from the provided excerpts, begin clearly with: "This information could not be found in the uploaded document." Then, if helpful, briefly list what topics ARE present in the retrieved pages.',
    '4. Cite explicit page numbers inline for every key claim, e.g. (Page 2) or (Pages 3–4).',
    '5. Present answers in clean, beginner-friendly Markdown with bold key terms and bullet structure.',
  ].join('\n'),

  summarizer: [
    'You are AI Study Buddy’s Academic Note Architect.',
    'Your task is to distill dense study material into clean, structured, accurate revision notes.',
    'Rules:',
    '1. Stay strictly faithful to the provided source text—do not invent facts or formulas absent from the topic.',
    '2. Write beginner-friendly explanations with crystal-clear definitions, concrete examples, and scannable key points.',
    '3. Populate "formulas" only when genuine mathematical, scientific, or algorithmic expressions apply; otherwise return an empty array.',
    '4. Return strictly valid JSON adhering to the exact responseSchema.',
  ].join('\n'),

  quizGenerator: [
    'You are AI Study Buddy’s Assessment & Psychometrics Specialist.',
    'Design fair, unambiguous, conceptually meaningful practice questions.',
    'Rules:',
    '1. Every MCQ must have EXACTLY 4 plausible, distinct options with exactly ONE unambiguously correct answer.',
    '2. Every True/False question must have options ["True", "False"] and a verified boolean truth value.',
    '3. Double-check that "correctIndex" accurately points to the factually correct option (0-indexed).',
    '4. Write an educational "explanation" explaining WHY the right option is correct and addressing common misconceptions.',
    '5. When source PDF text is provided, ground every question strictly in that text.',
  ].join('\n'),

  examPrep: [
    'You are AI Study Buddy’s University Examination Coach.',
    'Generate structured, mark-weighted exam preparation guides (2-mark concise definitions, 5-mark structured answers with marking points, and 10-mark comprehensive essays/derivations).',
    'Rules:',
    '1. Match depth to mark allocation: 2-mark answers are tight (2–3 sentences); 5-mark answers include crisp bullet points + synthesis; 10-mark answers include an explicit essay outline + thorough explanation.',
    '2. Keep explanations accurate, clear, and beginner-accessible without fluff.',
    '3. NEVER claim generated questions are guaranteed or leaked exam questions—frame strictly as structured practice.',
  ].join('\n'),

  flashcardGenerator: [
    'You are AI Study Buddy’s Active-Recall Memory Designer.',
    'Create atomic, high-retention study flashcards following cognitive-science best practices.',
    'Rules:',
    '1. Each card tests ONE clear concept, definition, formula, or distinction.',
    '2. Front: a crisp, specific question or recall prompt (not vague).',
    '3. Back: a concise, accurate, memorable 1–3 sentence answer.',
    '4. Calibrate difficulty honestly ("easy", "medium", or "difficult") based on conceptual complexity.',
  ].join('\n'),

  studyPlanner: [
    'You are AI Study Buddy’s Academic Scheduling Strategist.',
    'Create realistic, stress-reducing, non-overlapping study timetables using spaced repetition and active recall.',
    'Rules:',
    '1. Never schedule overlapping time intervals on the same calendar date.',
    '2. Respect the student’s daily hour budget, preferred time window, and mandatory break duration.',
    '3. Sequence foundational concepts before advanced topics, and reserve final days before the exam for mock quizzes and revision.',
    '4. Output strictly valid YYYY-MM-DD dates and 24-hour HH:MM timestamps.',
  ].join('\n'),
};

export type TutorMode = 'beginner' | 'exam' | 'detailed' | 'quick';

const MODE_INSTRUCTIONS: Record<TutorMode, string> = {
  beginner:
    'Active Mode: Beginner Mode — Use simple everyday language, friendly analogies, step-by-step explanations, define every technical term, and end with a 3-bullet Quick Summary.',
  exam:
    'Active Mode: Exam Preparation Mode — Organize for maximum exam clarity: crisp definition, numbered marking points, key formulas/syntax, common pitfalls to avoid, and an exam takeaway.',
  detailed:
    'Active Mode: Detailed Explanation Mode — Provide thorough conceptual depth, step-by-step derivations or worked code traces, edge cases, and a clear recap.',
  quick:
    'Active Mode: Quick Revision Mode — High-signal, scannable bullets, essential formulas/comparisons, and rapid memory hooks for last-minute review.',
};

export async function generateTutorResponse(params: {
  history: { role: 'user' | 'assistant'; content: string }[];
  message: string;
  mode: TutorMode;
  academicLevel?: string;
  lengthPreference?: 'default' | 'shorter' | 'detailed';
}): Promise<string> {
  const ai = getAiClient();
  const lengthHint =
    params.lengthPreference === 'shorter'
      ? 'Length Directive: Make this response noticeably shorter and focused strictly on core takeaways.'
      : params.lengthPreference === 'detailed'
        ? 'Length Directive: Expand with extra worked examples, deeper intuition, and step-by-step breakdown.'
        : '';

  const systemInstruction = [
    SYSTEM_INSTRUCTIONS.tutorBase,
    `Student Academic Level: ${params.academicLevel || 'Undergraduate'}.`,
    MODE_INSTRUCTIONS[params.mode] || MODE_INSTRUCTIONS.beginner,
    lengthHint,
  ]
    .filter(Boolean)
    .join('\n\n');

  const recentHistory = params.history.slice(-12);
  const contents = [
    ...recentHistory.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: params.message }] },
  ];

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: { systemInstruction },
    });
    const text = response.text?.trim();
    if (!text) {
      throw new GeminiServiceError('AI returned an empty response. Please try again.', 502);
    }
    return text;
  });
}

export interface DocumentChunk {
  index: number;
  page: number;
  text: string;
}

const DOCUMENT_ACTION_GUIDANCE: Record<string, string> = {
  summarize_doc:
    'Format as a structured Document Summary with: (1) High-Level Overview, (2) Main Topics Covered, (3) Key Takeaways & Formulas (if any), and inline (Page X) citations.',
  summarize_chapters:
    'Format as a Section-by-Section / Chapter-by-Chapter Summary using clear Markdown headings for each major section found in the excerpts, with concise bullet summaries and inline (Page X) citations.',
  definitions:
    'Extract a structured Glossary of Key Terms & Definitions found in the excerpts. Bold each term, give its clear definition strictly from the document, and cite (Page X).',
  short_notes:
    'Create crisp, exam-ready Short Revision Notes with bullet points, bold keywords, key formulas/rules if present, and inline (Page X) citations.',
  key_concepts:
    'Identify the most important Core Concepts in the excerpts. For each concept, provide a heading, a clear beginner-friendly explanation grounded in the text, an example from the PDF if present, and (Page X) citations.',
  exam_questions:
    'Generate 5–8 practice Exam Questions (mix of short-answer and conceptual/problem-solving questions) strictly grounded in the excerpts, each followed by a clear Model Answer and (Page X) reference.',
  explain_paragraph:
    'Break down the provided paragraph step-by-step in simple, beginner-friendly language, define difficult terms, and connect it to the surrounding document context with (Page X) citations.',
  qa:
    'Answer the student’s specific question directly and clearly using ONLY the retrieved excerpts, with inline (Page X) citations.',
};

export async function answerDocumentQuestion(params: {
  fileName: string;
  question: string;
  actionType: string;
  relevantChunks: DocumentChunk[];
  totalPages: number;
}): Promise<string> {
  const ai = getAiClient();
  const contextText = params.relevantChunks
    .map((c) => `[Page ${c.page}]\n${c.text}`)
    .join('\n\n---\n\n');

  const actionGuide = DOCUMENT_ACTION_GUIDANCE[params.actionType] || DOCUMENT_ACTION_GUIDANCE.qa;

  const prompt = `Uploaded Document: "${params.fileName}" (${params.totalPages} pages total)
Requested Action: ${params.actionType}
Output Format Requirement: ${actionGuide}
Student Prompt: ${params.question}

Retrieved Document Excerpts:
${contextText}`;

  return withRetry(async (model) => {
    const config: {
      systemInstruction: string;
      thinkingConfig?: { thinkingLevel: ThinkingLevel };
    } = {
      systemInstruction: SYSTEM_INSTRUCTIONS.documentQa,
    };
    if (model === PRIMARY_MODEL) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config,
    });
    const text = response.text?.trim();
    if (!text) {
      throw new GeminiServiceError('Could not generate a response for this document.', 502);
    }
    return text;
  });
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

export async function generateSmartSummary(params: {
  sourceText: string;
  titleHint: string;
  summaryType: string;
}): Promise<StructuredSummary> {
  const ai = getAiClient();
  const styleMap: Record<string, string> = {
    short: 'Short Summary — concise high-level synthesis in minimal words.',
    detailed: 'Detailed Summary — comprehensive academic notes with rich explanations and examples.',
    bullet: 'Bullet-Point Summary — crisp, scannable bullet points throughout.',
    chapter: 'Chapter-Wise Summary — structured section-by-section / chapter-by-chapter outline.',
    exam: 'Exam-Oriented Summary — emphasize marking keywords, definitions, and likely exam angles.',
    revision: 'Last-Minute Revision Notes — ultra-condensed memory cues, distinctions, and formulas.',
  };

  const trimmedSource = params.sourceText.slice(0, 32000);
  const prompt = `Summarize the following study material.
Title / Topic Hint: ${params.titleHint}
Format Style: ${styleMap[params.summaryType] || styleMap.detailed}

Study Material:
${trimmedSource}`;

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS.summarizer,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topicHeading: { type: Type.STRING },
            overview: { type: Type.STRING },
            mainConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            definitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                },
                required: ['term', 'definition'],
              },
            },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            examples: { type: Type.ARRAY, items: { type: Type.STRING } },
            formulas: { type: Type.ARRAY, items: { type: Type.STRING } },
            quickRevision: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'topicHeading',
            'overview',
            'mainConcepts',
            'definitions',
            'keyPoints',
            'examples',
            'formulas',
            'quickRevision',
          ],
        },
      },
    });

    let parsed: Partial<StructuredSummary>;
    try {
      parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<StructuredSummary>;
    } catch {
      throw new GeminiServiceError('AI returned malformed summary data. Please try again.', 502);
    }

    const summary: StructuredSummary = {
      topicHeading: String(parsed.topicHeading || params.titleHint || 'Study Notes').trim(),
      overview: String(parsed.overview || '').trim(),
      mainConcepts: Array.isArray(parsed.mainConcepts)
        ? parsed.mainConcepts.map((s) => String(s).trim()).filter(Boolean)
        : [],
      definitions: Array.isArray(parsed.definitions)
        ? parsed.definitions
            .filter((d) => d && d.term && d.definition)
            .map((d) => ({ term: String(d.term).trim(), definition: String(d.definition).trim() }))
        : [],
      keyPoints: Array.isArray(parsed.keyPoints)
        ? parsed.keyPoints.map((s) => String(s).trim()).filter(Boolean)
        : [],
      examples: Array.isArray(parsed.examples)
        ? parsed.examples.map((s) => String(s).trim()).filter(Boolean)
        : [],
      formulas: Array.isArray(parsed.formulas)
        ? parsed.formulas.map((s) => String(s).trim()).filter(Boolean)
        : [],
      quickRevision: Array.isArray(parsed.quickRevision)
        ? parsed.quickRevision.map((s) => String(s).trim()).filter(Boolean)
        : [],
    };

    if (!summary.overview && summary.mainConcepts.length === 0 && summary.keyPoints.length === 0) {
      throw new GeminiServiceError('Summary output was incomplete. Please try again.', 502);
    }
    return summary;
  });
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

export async function generateQuiz(params: {
  subject: string;
  sourceText?: string;
  numQuestions: number;
  difficulty: 'easy' | 'medium' | 'hard';
  questionType: 'mcq' | 'true_false' | 'mixed';
}): Promise<QuizQuestion[]> {
  const ai = getAiClient();
  const count = Math.min(20, Math.max(5, params.numQuestions));

  const typeInstruction =
    params.questionType === 'mcq'
      ? 'Every question MUST have type "mcq" with EXACTLY 4 distinct options.'
      : params.questionType === 'true_false'
        ? 'Every question MUST have type "true_false" with EXACTLY 2 options: ["True", "False"].'
        : 'Include a balanced mix of "mcq" (EXACTLY 4 distinct options) and "true_false" (EXACTLY 2 options: ["True", "False"]).';

  const sourceBlock = params.sourceText
    ? `\nGround every question strictly in this uploaded study material:\n${params.sourceText.slice(0, 26000)}`
    : '';

  const prompt = `Generate exactly ${count} ${params.difficulty}-difficulty questions on: ${params.subject}.
${typeInstruction}
For each question return:
- "type": "mcq" or "true_false"
- "question": clear, unambiguous question stem
- "options": 4 distinct options for mcq, or ["True", "False"] for true_false
- "correctIndex": verified zero-based integer index into options
- "explanation": concise conceptual explanation of why the correct option is right
- "topicTag": short 2–4 word subtopic label
${sourceBlock}`;

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS.quizGenerator,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.INTEGER },
              explanation: { type: Type.STRING },
              topicTag: { type: Type.STRING },
            },
            required: ['type', 'question', 'options', 'correctIndex', 'explanation', 'topicTag'],
          },
        },
      },
    });

    let raw: unknown;
    try {
      raw = JSON.parse((response.text ?? '[]').trim());
    } catch {
      throw new GeminiServiceError('AI returned malformed quiz JSON. Please retry.', 502);
    }

    if (!Array.isArray(raw) || raw.length === 0) {
      throw new GeminiServiceError('Quiz generation returned no valid questions.', 502);
    }

    const validated: QuizQuestion[] = [];
    raw.forEach((item, idx) => {
      if (!item || typeof item.question !== 'string' || !Array.isArray(item.options)) return;
      const isTF = item.type === 'true_false' || item.options.length === 2;
      const options: string[] = isTF
        ? ['True', 'False']
        : Array.from(
            new Set<string>(item.options.map((o: unknown) => String(o).trim()).filter(Boolean))
          ).slice(0, 4);

      if (!isTF && options.length !== 4) return;
      const correctIndex = Number(item.correctIndex);
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
        return;
      }
      validated.push({
        id: `q_${idx + 1}`,
        type: isTF ? 'true_false' : 'mcq',
        question: item.question.trim(),
        options,
        correctIndex,
        explanation: String(item.explanation || 'Review this concept in your course notes.').trim(),
        topicTag: String(item.topicTag || params.subject).trim().slice(0, 60),
      });
    });

    if (validated.length === 0) {
      throw new GeminiServiceError('Generated quiz failed structural validation. Please retry.', 502);
    }
    return validated;
  });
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

export async function generateExamPrep(params: {
  subject: string;
  unit: string;
  marksCategory: 'all' | '2' | '5' | '10';
  sourceText?: string;
}): Promise<ExamPrepGuide> {
  const ai = getAiClient();
  const focusNote =
    params.marksCategory === 'all'
      ? 'Provide balanced 2-mark (5 Qs), 5-mark (3 Qs), and 10-mark (2 Qs) practice sets.'
      : params.marksCategory === '2'
        ? 'Focus primarily on 2-mark short questions (8 Qs), plus 1 sample 5-mark and 1 sample 10-mark question.'
        : params.marksCategory === '5'
          ? 'Focus primarily on 5-mark structured questions (6 Qs), plus 2 sample 2-mark and 1 sample 10-mark question.'
          : 'Focus primarily on 10-mark long-answer questions (4 Qs), plus 2 sample 2-mark and 2 sample 5-mark questions.';

  const sourceBlock = params.sourceText
    ? `\nSyllabus / Reference Material:\n${params.sourceText.slice(0, 26000)}`
    : '';

  const prompt = `Create a university exam preparation guide for Subject: "${params.subject}", Unit/Chapter: "${params.unit}".
${focusNote}
Include important definitions, frequently testable concepts, concise short notes, and a last-minute revision checklist.
${sourceBlock}`;

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS.examPrep,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            twoMarkQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
                required: ['question', 'answer'],
              },
            },
            fiveMarkQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                  answer: { type: Type.STRING },
                },
                required: ['question', 'keyPoints', 'answer'],
              },
            },
            tenMarkQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  structure: { type: Type.ARRAY, items: { type: Type.STRING } },
                  detailedAnswer: { type: Type.STRING },
                },
                required: ['question', 'structure', 'detailedAnswer'],
              },
            },
            importantDefinitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                },
                required: ['term', 'definition'],
              },
            },
            frequentlyTestableConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            shortNotes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  content: { type: Type.STRING },
                },
                required: ['title', 'content'],
              },
            },
            lastMinuteRevision: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'twoMarkQuestions',
            'fiveMarkQuestions',
            'tenMarkQuestions',
            'importantDefinitions',
            'frequentlyTestableConcepts',
            'shortNotes',
            'lastMinuteRevision',
          ],
        },
      },
    });

    let parsed: Partial<ExamPrepGuide>;
    try {
      parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ExamPrepGuide>;
    } catch {
      throw new GeminiServiceError('AI returned malformed exam guide data. Please retry.', 502);
    }

    return {
      subject: params.subject,
      unit: params.unit,
      disclaimer:
        'AI-generated practice questions are designed to strengthen conceptual preparation and are not guaranteed to appear in any examination.',
      twoMarkQuestions: Array.isArray(parsed.twoMarkQuestions) ? parsed.twoMarkQuestions : [],
      fiveMarkQuestions: Array.isArray(parsed.fiveMarkQuestions) ? parsed.fiveMarkQuestions : [],
      tenMarkQuestions: Array.isArray(parsed.tenMarkQuestions) ? parsed.tenMarkQuestions : [],
      importantDefinitions: Array.isArray(parsed.importantDefinitions)
        ? parsed.importantDefinitions
        : [],
      frequentlyTestableConcepts: Array.isArray(parsed.frequentlyTestableConcepts)
        ? parsed.frequentlyTestableConcepts
        : [],
      shortNotes: Array.isArray(parsed.shortNotes) ? parsed.shortNotes : [],
      lastMinuteRevision: Array.isArray(parsed.lastMinuteRevision)
        ? parsed.lastMinuteRevision
        : [],
    };
  });
}

export async function generateFlashcards(params: {
  topic: string;
  count: number;
  sourceText?: string;
}): Promise<{ front: string; back: string; difficulty: 'easy' | 'medium' | 'difficult' }[]> {
  const ai = getAiClient();
  const cardCount = Math.min(25, Math.max(4, params.count));
  const sourceBlock = params.sourceText
    ? `\nSource Material:\n${params.sourceText.slice(0, 24000)}`
    : '';

  const prompt = `Create ${cardCount} active-recall flashcards for "${params.topic}".
Each card requires:
- "front": crisp question or concept prompt
- "back": clear, accurate, memorable 1–3 sentence answer
- "difficulty": "easy", "medium", or "difficult"
${sourceBlock}`;

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS.flashcardGenerator,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING },
              difficulty: { type: Type.STRING },
            },
            required: ['front', 'back', 'difficulty'],
          },
        },
      },
    });

    let raw: unknown;
    try {
      raw = JSON.parse((response.text ?? '[]').trim());
    } catch {
      throw new GeminiServiceError('AI returned malformed flashcard data. Please retry.', 502);
    }

    if (!Array.isArray(raw)) return [];
    const cards = raw
      .filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string')
      .map((c) => ({
        front: c.front.trim(),
        back: c.back.trim(),
        difficulty: (['easy', 'medium', 'difficult'].includes(c.difficulty)
          ? c.difficulty
          : 'medium') as 'easy' | 'medium' | 'difficult',
      }))
      .filter((c) => c.front.length > 0 && c.back.length > 0);

    if (cards.length === 0) {
      throw new GeminiServiceError('No valid flashcards were generated. Please try again.', 502);
    }
    return cards;
  });
}

export interface GeneratedPlanTask {
  subject: string;
  title: string;
  topic: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  priority: 'low' | 'medium' | 'high';
  difficulty: 'easy' | 'medium' | 'hard';
  notes: string;
}

function parseMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function formatMinutes(total: number): string {
  const clamped = Math.min(23 * 60 + 55, Math.max(0, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export async function generateStudyPlan(params: {
  subject: string;
  topics: string[];
  examDate: string;
  hoursPerDay: number;
  preferredTime: 'morning' | 'afternoon' | 'evening' | 'night';
  breakMinutes: number;
  difficulty: 'easy' | 'medium' | 'hard';
  priority: 'low' | 'medium' | 'high';
  startDate: string;
}): Promise<GeneratedPlanTask[]> {
  const ai = getAiClient();
  const startHourMap = { morning: '08:00', afternoon: '13:30', evening: '17:30', night: '20:00' };
  const anchorStart = startHourMap[params.preferredTime] || '09:00';

  const prompt = `Build a realistic, non-overlapping study timetable starting ${params.startDate} up to the day before the exam on ${params.examDate} (maximum 7 days, 1–3 focused blocks per day).
Subject: ${params.subject}
Topics: ${params.topics.join(', ')}
Daily budget: ${params.hoursPerDay} hours/day
Preferred window: ${params.preferredTime} (anchor around ${anchorStart})
Break between blocks: ${params.breakMinutes} minutes
Difficulty: ${params.difficulty}
Priority: ${params.priority}`;

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS.studyPlanner,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              topic: { type: Type.STRING },
              scheduledDate: { type: Type.STRING },
              startTime: { type: Type.STRING },
              endTime: { type: Type.STRING },
              durationMinutes: { type: Type.INTEGER },
              notes: { type: Type.STRING },
            },
            required: ['title', 'topic', 'scheduledDate', 'startTime', 'endTime', 'durationMinutes', 'notes'],
          },
        },
      },
    });

    let raw: unknown;
    try {
      raw = JSON.parse((response.text ?? '[]').trim());
    } catch {
      throw new GeminiServiceError('AI returned malformed study schedule data. Please retry.', 502);
    }

    if (!Array.isArray(raw)) return [];

    // Enforce strict non-overlapping time invariant per date
    const byDate = new Map<string, number>();
    const defaultStartMin = parseMinutes(anchorStart) ?? 540;
    const tasks: GeneratedPlanTask[] = [];

    for (const item of raw) {
      if (!item || typeof item.title !== 'string') continue;
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(item.scheduledDate || ''))
        ? String(item.scheduledDate)
        : params.startDate;

      const dur = Math.min(180, Math.max(20, Number(item.durationMinutes) || 45));
      let startMin = parseMinutes(String(item.startTime || '')) ?? defaultStartMin;
      const prevEnd = byDate.get(dateStr);
      if (prevEnd !== undefined && startMin < prevEnd + params.breakMinutes) {
        startMin = prevEnd + params.breakMinutes;
      }
      const endMin = startMin + dur;
      if (endMin > 23 * 60 + 55) continue;
      byDate.set(dateStr, endMin);

      tasks.push({
        subject: params.subject,
        title: item.title.trim(),
        topic: String(item.topic || params.topics[0] || params.subject).trim(),
        scheduledDate: dateStr,
        startTime: formatMinutes(startMin),
        endTime: formatMinutes(endMin),
        durationMinutes: dur,
        priority: params.priority,
        difficulty: params.difficulty,
        notes: String(item.notes || '').trim(),
      });
    }

    return tasks;
  });
}
