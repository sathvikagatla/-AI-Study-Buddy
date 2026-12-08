import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  Search,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { motion } from 'motion/react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { useToast } from '../context/ToastContext';
import { apiRequest, formatBytes } from '../lib/api';
import type { AppRoute, StudyDocument } from '../types';

interface DocumentsPageProps {
  onNavigate: (route: AppRoute, itemId?: string) => void;
  initialDocumentId?: string;
}

const QUICK_DOC_ACTIONS = [
  {
    id: 'summarize_doc',
    label: 'Summarize Document',
    prompt: 'Provide a clear, structured summary of the entire uploaded document with page citations.',
  },
  {
    id: 'summarize_chapters',
    label: 'Chapter Summaries',
    prompt: 'Break down and summarize each major section or chapter found in this document with page references.',
  },
  {
    id: 'definitions',
    label: 'Extract Definitions',
    prompt: 'Extract all important terms and their definitions directly from the uploaded document with page references.',
  },
  {
    id: 'short_notes',
    label: 'Short Notes',
    prompt: 'Create concise, revision-friendly short notes grounded strictly in this document.',
  },
  {
    id: 'key_concepts',
    label: 'Important Concepts',
    prompt: 'Identify and explain the most important core concepts covered in this document with page citations.',
  },
  {
    id: 'exam_questions',
    label: 'Exam Questions',
    prompt: 'Generate practice exam questions and model answers based strictly on the uploaded document.',
  },
] as const;

interface QaEntry {
  id: string;
  question: string;
  answer: string;
  citedPages: number[];
}

export function DocumentsPage({ onNavigate, initialDocumentId }: DocumentsPageProps) {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialDocumentId || null);
  const [selectedFullDoc, setSelectedFullDoc] = useState<StudyDocument | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeTab, setActiveTab] = useState<'study' | 'preview'>('study');
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [question, setQuestion] = useState('');
  const [paragraphInput, setParagraphInput] = useState('');
  const [showParagraphBox, setShowParagraphBox] = useState(false);
  const [asking, setAsking] = useState(false);
  const [generatingAsset, setGeneratingAsset] = useState<'flashcards' | 'mcqs' | null>(null);
  const [qaHistory, setQaHistory] = useState<QaEntry[]>([]);
  const [previewFilter, setPreviewFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async () => {
    try {
      const res = await apiRequest<{ documents?: StudyDocument[] }>('/api/documents');
      const docs = Array.isArray(res?.documents) ? res.documents : [];
      setDocuments(docs);
      setSelectedId((prev) => {
        if (initialDocumentId && docs.some((d) => d.id === initialDocumentId)) {
          return initialDocumentId;
        }
        if (prev && docs.some((d) => d.id === prev)) return prev;
        return docs[0]?.id || null;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load documents.', 'error');
    } finally {
      setLoadingDocs(false);
    }
  }, [initialDocumentId, showToast]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    if (initialDocumentId) {
      setSelectedId(initialDocumentId);
    }
  }, [initialDocumentId]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedFullDoc(null);
      setLoadingDetail(false);
      return;
    }
    let cancelled = false;
    setQaHistory([]);
    setLoadingDetail(true);
    apiRequest<{ document: StudyDocument }>(`/api/documents/${selectedId}`)
      .then((res) => {
        if (!cancelled) setSelectedFullDoc(res.document);
      })
      .catch(() => {
        if (!cancelled) setSelectedFullDoc(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const handleFileUpload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      showToast('Only PDF (.pdf) files are supported.', 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('File exceeds the 15 MB maximum limit.', 'error');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiRequest<{ document?: StudyDocument }>('/api/documents/upload', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      if (!res?.document?.id) {
        throw new Error('Upload succeeded but document details were missing.');
      }
      const uploadedDoc = res.document;
      setDocuments((prev) => [uploadedDoc, ...prev]);
      setSelectedId(uploadedDoc.id);
      showToast(`Uploaded "${uploadedDoc.file_name}" (${uploadedDoc.page_count ?? 1} pages).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/documents/${id}`, { method: 'DELETE' });
      const remaining = documents.filter((d) => d.id !== id);
      setDocuments(remaining);
      if (selectedId === id) {
        setSelectedId(remaining[0]?.id || null);
      }
      showToast('Document deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete document.', 'error');
    }
  };

  const runDocQuery = async (promptText: string, actionType: string) => {
    if (!selectedId || !promptText.trim() || asking) return;
    setAsking(true);
    setActiveTab('study');
    try {
      const res = await apiRequest<{ answer?: string; citedPages?: number[] }>(
        `/api/documents/${selectedId}/ask`,
        {
          method: 'POST',
          body: { question: promptText.trim(), actionType },
        }
      );
      if (typeof res?.answer !== 'string' || !res.answer.trim()) {
        throw new Error('AI Study Buddy returned an empty answer. Please try again.');
      }
      const safeCitedPages = Array.isArray(res.citedPages)
        ? res.citedPages.filter((p): p is number => typeof p === 'number' && Number.isFinite(p))
        : [];
      setQaHistory((prev) => [
        {
          id: `qa_${Date.now()}`,
          question: promptText.trim(),
          answer: res.answer as string,
          citedPages: safeCitedPages,
        },
        ...prev,
      ]);
      if (actionType === 'qa') setQuestion('');
      if (actionType === 'explain_paragraph') {
        setParagraphInput('');
        setShowParagraphBox(false);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not process document query.', 'error');
    } finally {
      setAsking(false);
    }
  };

  const handleGenerateFromDoc = async (kind: 'flashcards' | 'mcqs') => {
    if (!selectedFullDoc || generatingAsset) return;
    setGeneratingAsset(kind);
    const baseName = selectedFullDoc.file_name.replace(/\.pdf$/i, '');
    try {
      if (kind === 'flashcards') {
        await apiRequest('/api/flashcards/generate', {
          method: 'POST',
          body: {
            title: `${baseName} Flashcards`,
            subject: baseName.slice(0, 60),
            documentId: selectedFullDoc.id,
            count: 10,
          },
        });
        showToast('Flashcard deck created from this PDF! Opening Flashcards...', 'success');
        onNavigate('flashcards');
      } else {
        await apiRequest('/api/quizzes/generate', {
          method: 'POST',
          body: {
            subject: baseName.slice(0, 80),
            documentId: selectedFullDoc.id,
            numQuestions: 5,
            difficulty: 'medium',
            questionType: 'mcq',
          },
        });
        showToast('MCQ quiz generated from this PDF! Opening Quiz Generator...', 'success');
        onNavigate('quizzes');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Generation failed.', 'error');
    } finally {
      setGeneratingAsset(null);
    }
  };

  const filteredPreviewText = (() => {
    const raw = selectedFullDoc?.extracted_text || '';
    if (!previewFilter.trim()) return raw;
    const term = previewFilter.toLowerCase();
    return raw
      .split('\n\n')
      .filter((p) => p.toLowerCase().includes(term))
      .join('\n\n');
  })();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Left Column: Upload & Document List */}
      <div className="lg:col-span-4 space-y-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFileUpload(file);
          }}
          className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
            dragActive
              ? 'border-indigo-500 bg-[#EEF0FF]/70 dark:bg-indigo-950/40'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B36]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileUpload(file);
            }}
          />
          <div className="w-11 h-11 rounded-xl bg-[#EEF0FF] dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center mx-auto mb-3">
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
          </div>
          <p className="font-display text-sm font-bold text-[#0B1226] dark:text-white">
            {uploading ? 'Extracting PDF text & indexing...' : 'Drop a PDF here to study'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
            PDF format only · Up to 15 MB · Indexed with page references
          </p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Select PDF File
          </button>
        </div>

        {/* Uploaded Documents List */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-4">
          <h2 className="font-display text-sm font-bold text-[#0B1226] dark:text-white px-1 mb-3">
            Uploaded Documents ({documents.length})
          </h2>

          {loadingDocs ? (
            <div className="space-y-2 animate-pulse">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : documents.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              Upload your first lecture PDF or textbook chapter above.
            </p>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => {
                const active = doc.id === selectedId;
                return (
                  <div
                    key={doc.id}
                    className={`rounded-xl border p-3 transition-colors flex items-start gap-3 ${
                      active
                        ? 'border-indigo-400 dark:border-indigo-500 bg-[#EEF0FF]/60 dark:bg-indigo-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                    }`}
                  >
                    <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <button
                      type="button"
                      onClick={() => setSelectedId(doc.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="text-sm font-medium text-[#0B1226] dark:text-white truncate">
                        {doc.file_name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {doc.page_count ?? 0}p · {(doc.word_count ?? 0).toLocaleString()} words · {formatBytes(doc.file_size ?? 0)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(doc.id)}
                      aria-label={`Delete ${doc.file_name}`}
                      className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Interactive Document Learning Studio */}
      <div className="lg:col-span-8">
        {loadingDetail ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-8 space-y-4 animate-pulse">
            <div className="h-7 w-2/3 rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-1/3 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-32 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        ) : !selectedFullDoc ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-12 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h2 className="font-display text-lg font-bold text-[#0B1226] dark:text-white mb-1.5">
              Select or Upload a Study PDF
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Once uploaded, you can ask grounded questions with page citations, extract definitions, generate revision notes, create flashcards, or build MCQs directly from your document.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] overflow-hidden">
            {/* Document Header */}
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#0B1226] dark:text-white truncate">
                  {selectedFullDoc.file_name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {selectedFullDoc.page_count ?? 0} pages · {(selectedFullDoc.word_count ?? 0).toLocaleString()} words · {formatBytes(selectedFullDoc.file_size ?? 0)}
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800 shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => setActiveTab('study')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    activeTab === 'study'
                      ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  AI Document Study
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    activeTab === 'preview'
                      ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Extracted Text
                </button>
              </div>
            </div>

            {selectedFullDoc.ocr_note && (
              <div className="mx-6 mt-5 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{selectedFullDoc.ocr_note}</p>
              </div>
            )}

            {activeTab === 'study' ? (
              <div className="p-5 sm:p-6 space-y-6">
                {/* Action Toolbar */}
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                    One-Click Document Actions
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_DOC_ACTIONS.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        disabled={asking}
                        onClick={() => runDocQuery(act.prompt, act.id)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] hover:border-indigo-400 dark:hover:border-indigo-500 text-xs font-medium text-[#0B1226] dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {act.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setShowParagraphBox((v) => !v)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] hover:border-indigo-400 text-xs font-medium text-[#0B1226] dark:text-slate-200 cursor-pointer"
                    >
                      Explain Paragraph
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(generatingAsset)}
                      onClick={() => handleGenerateFromDoc('flashcards')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF0FF] dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {generatingAsset === 'flashcards' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Layers className="w-3.5 h-3.5" />
                      )}
                      <span>Create Flashcards</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(generatingAsset)}
                      onClick={() => handleGenerateFromDoc('mcqs')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF0FF] dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {generatingAsset === 'mcqs' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <HelpCircle className="w-3.5 h-3.5" />
                      )}
                      <span>Generate MCQs</span>
                    </button>
                  </div>
                </div>

                {/* Optional Explain Difficult Paragraph Box */}
                {showParagraphBox && (
                  <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-[#EEF0FF]/40 dark:bg-indigo-950/30 p-4 space-y-3">
                    <label className="block text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                      Paste a difficult paragraph from this PDF to simplify
                    </label>
                    <textarea
                      rows={3}
                      value={paragraphInput}
                      onChange={(e) => setParagraphInput(e.target.value)}
                      placeholder="Paste the confusing paragraph here..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] p-3 text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowParagraphBox(false)}
                        className="px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!paragraphInput.trim() || asking}
                        onClick={() =>
                          runDocQuery(
                            `Explain this paragraph from the document in simple step-by-step terms:\n\n"${paragraphInput}"`,
                            'explain_paragraph'
                          )
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-[#4F46E5] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Explain Simply
                      </button>
                    </div>
                  </div>
                )}

                {/* Grounded Q&A Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runDocQuery(question, 'qa');
                  }}
                  className="flex gap-2.5"
                >
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask a question grounded in this uploaded PDF..."
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-4 py-2.5 text-sm text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={!question.trim() || asking}
                    className="px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0"
                  >
                    {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Ask PDF</span>
                  </button>
                </form>

                {/* Results Feed */}
                {qaHistory.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#090E1E] p-6 text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      Grounded Document Assistant Ready
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Answers use retrieved passages from this PDF and cite page numbers. If a topic is missing from your file, AI Study Buddy will tell you directly.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {qaHistory.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#090E1E] p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-[#0B1226] dark:text-white">
                            {item.question}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(item.answer).catch(() => undefined);
                              setCopiedId(item.id);
                              window.setTimeout(() => setCopiedId(null), 1600);
                            }}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#0B1226] dark:hover:text-white shrink-0 cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>

                        <MarkdownRenderer content={item.answer} />

                        {Array.isArray(item.citedPages) && item.citedPages.length > 0 && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800 tabular-nums">
                            Retrieved context from page{item.citedPages.length > 1 ? 's' : ''}:{' '}
                            {item.citedPages.join(', ')}
                          </p>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-5 sm:p-6 space-y-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={previewFilter}
                    onChange={(e) => setPreviewFilter(e.target.value)}
                    placeholder="Filter extracted document text..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] pl-10 pr-4 py-2 text-sm"
                  />
                </div>
                <div className="max-h-[540px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#090E1E] p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                  {filteredPreviewText || 'No matching text found in this document.'}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
