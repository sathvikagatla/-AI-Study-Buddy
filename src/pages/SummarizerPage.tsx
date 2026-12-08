import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Check, Copy, Download, Loader2, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useToast } from '../context/ToastContext';
import { apiRequest, downloadTextFile } from '../lib/api';
import type { AppRoute, SavedSummary, StructuredSummary, StudyDocument } from '../types';

interface SummarizerPageProps {
  onNavigate?: (route: AppRoute) => void;
  initialSummaryId?: string;
}

const SUMMARY_STYLES = [
  { id: 'short', label: 'Short Summary' },
  { id: 'detailed', label: 'Detailed Summary' },
  { id: 'bullet', label: 'Bullet-Point' },
  { id: 'chapter', label: 'Chapter-Wise' },
  { id: 'exam', label: 'Exam-Oriented' },
  { id: 'revision', label: 'Last-Minute Revision' },
] as const;

function summaryToMarkdown(s: StructuredSummary): string {
  const lines: string[] = [`# ${s.topicHeading}`, '', s.overview, ''];
  if (s.mainConcepts.length) {
    lines.push('## Main Concepts', ...s.mainConcepts.map((c) => `- ${c}`), '');
  }
  if (s.definitions.length) {
    lines.push(
      '## Important Definitions',
      ...s.definitions.map((d) => `- **${d.term}**: ${d.definition}`),
      ''
    );
  }
  if (s.keyPoints.length) {
    lines.push('## Key Points', ...s.keyPoints.map((k) => `- ${k}`), '');
  }
  if (s.examples.length) {
    lines.push('## Examples', ...s.examples.map((e) => `- ${e}`), '');
  }
  if (s.formulas.length) {
    lines.push('## Formulas', ...s.formulas.map((f) => `- \`${f}\``), '');
  }
  if (s.quickRevision.length) {
    lines.push('## Quick Revision', ...s.quickRevision.map((r) => `- ${r}`), '');
  }
  return lines.join('\n');
}

export function SummarizerPage({ onNavigate, initialSummaryId }: SummarizerPageProps) {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [summaries, setSummaries] = useState<SavedSummary[]>([]);
  const [activeSummary, setActiveSummary] = useState<SavedSummary | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [sourceMode, setSourceMode] = useState<'text' | 'document'>('text');
  const [documentId, setDocumentId] = useState('');
  const [chapterHint, setChapterHint] = useState('');
  const [title, setTitle] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [summaryType, setSummaryType] = useState<string>('detailed');
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [docRes, sumRes] = await Promise.all([
        apiRequest<{ documents: StudyDocument[] }>('/api/documents'),
        apiRequest<{ summaries: SavedSummary[] }>('/api/summaries'),
      ]);
      setDocuments(docRes.documents);
      setSummaries(sumRes.summaries);
      setDocumentId((prev) => prev || docRes.documents[0]?.id || '');
      setActiveSummary((prev) => {
        if (initialSummaryId) {
          const match = sumRes.summaries.find((s) => s.id === initialSummaryId);
          if (match) return match;
        }
        if (prev && sumRes.summaries.some((s) => s.id === prev.id)) return prev;
        return sumRes.summaries[0] || null;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load summarizer data.', 'error');
    } finally {
      setLoadingInitial(false);
    }
  }, [initialSummaryId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await apiRequest<{ summary: SavedSummary }>('/api/summaries/generate', {
        method: 'POST',
        body: {
          documentId: sourceMode === 'document' ? documentId : undefined,
          pastedText: sourceMode === 'text' ? pastedText : undefined,
          chapterHint: chapterHint.trim() || undefined,
          title: title.trim() || undefined,
          summaryType,
        },
      });
      setSummaries((prev) => [res.summary, ...prev]);
      setActiveSummary(res.summary);
      showToast('Structured study notes generated and saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Summary generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/summaries/${id}`, { method: 'DELETE' });
      const rest = summaries.filter((s) => s.id !== id);
      setSummaries(rest);
      if (activeSummary?.id === id) setActiveSummary(rest[0] || null);
      showToast('Summary deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete summary.', 'error');
    }
  };

  const content = activeSummary?.content;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Left: Input Form & Saved Notes */}
      <div className="lg:col-span-5 space-y-6">
        <form
          onSubmit={handleGenerate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
              Generate Smart Study Notes
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Summarize an uploaded PDF, specific chapter, or pasted lecture text
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSourceMode('text')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                sourceMode === 'text'
                  ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Paste Text
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('document')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                sourceMode === 'document'
                  ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Uploaded PDF ({documents.length})
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Notes Title (Optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Unit 3 — Database Normalization"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2 text-sm"
            />
          </div>

          {sourceMode === 'document' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Select Uploaded PDF
                </label>
                {documents.length === 0 ? (
                  <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl p-3 flex items-center justify-between gap-2">
                    <span>No PDFs uploaded yet. Upload a PDF or switch to Paste Text.</span>
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('documents')}
                        className="font-semibold underline shrink-0 cursor-pointer"
                      >
                        Upload PDF
                      </button>
                    )}
                  </div>
                ) : (
                  <select
                    value={documentId}
                    onChange={(e) => setDocumentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2.5 text-sm"
                  >
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.file_name} ({d.page_count} pages)
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Chapter or Topic Focus (Optional)
                </label>
                <input
                  type="text"
                  value={chapterHint}
                  onChange={(e) => setChapterHint(e.target.value)}
                  placeholder="Leave blank for entire PDF, or enter e.g. Chapter 4"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2 text-sm"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Study Text or Lecture Notes
              </label>
              <textarea
                rows={6}
                required={sourceMode === 'text'}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste textbook paragraphs, lecture transcripts, or revision material here (minimum 40 characters)..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] p-3.5 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              Summary Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SUMMARY_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSummaryType(st.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border text-left transition-colors cursor-pointer ${
                    summaryType === st.id
                      ? 'bg-[#EEF0FF] dark:bg-indigo-950/70 border-indigo-500 text-[#3730A3] dark:text-indigo-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={generating || (sourceMode === 'document' && !documentId)}
            className="w-full py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {generating && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{generating ? 'Generating Notes...' : 'Generate Smart Notes'}</span>
          </button>
        </form>

        {/* Saved Summaries List */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-5">
          <h3 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-3">
            Saved Notes ({summaries.length})
          </h3>
          {summaries.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
              Generated summaries will be saved here automatically.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {summaries.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                    activeSummary?.id === item.id
                      ? 'border-indigo-400 bg-[#EEF0FF]/60 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveSummary(item)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-sm font-medium text-[#0B1226] dark:text-white truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                      {item.summary_type} · {new Date(item.created_at).toLocaleDateString()}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label="Delete summary"
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Structured Notes Output */}
      <div className="lg:col-span-7">
        {loadingInitial ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-8 space-y-4 animate-pulse">
            <div className="h-7 w-1/2 rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-36 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        ) : !content ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-12 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h2 className="font-display text-lg font-bold text-[#0B1226] dark:text-white mb-1.5">
              Your Structured Notes Will Appear Here
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Generate crisp topic headings, main concepts, definitions, worked examples, formulas, and a last-minute revision box.
            </p>
          </div>
        ) : (
          <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 capitalize mb-1">
                  {activeSummary?.summary_type} summary · {activeSummary?.source_type}
                </p>
                <h2 className="font-display text-2xl font-bold text-[#0B1226] dark:text-white">
                  {content.topicHeading}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(summaryToMarkdown(content)).catch(() => undefined);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${content.topicHeading.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                      summaryToMarkdown(content)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B1226] dark:bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            {content.overview && (
              <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-200 leading-relaxed">
                {content.overview}
              </p>
            )}

            {content.mainConcepts.length > 0 && (
              <section>
                <h3 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-2.5">
                  Main Concepts
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                  {content.mainConcepts.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </section>
            )}

            {content.definitions.length > 0 && (
              <section>
                <h3 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-2.5">
                  Important Definitions
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800">
                  {content.definitions.map((d, i) => (
                    <div key={i} className="py-3 text-sm">
                      <span className="font-semibold text-[#0B1226] dark:text-white">{d.term}: </span>
                      <span className="text-slate-600 dark:text-slate-300">{d.definition}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {content.keyPoints.length > 0 && (
              <section>
                <h3 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-2.5">
                  Key Points
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                  {content.keyPoints.map((k, i) => (
                    <li key={i}>{k}</li>
                  ))}
                </ul>
              </section>
            )}

            {content.examples.length > 0 && (
              <section>
                <h3 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-2.5">
                  Practical Examples
                </h3>
                <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                  {content.examples.map((ex, i) => (
                    <li
                      key={i}
                      className="rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800 px-4 py-3"
                    >
                      {ex}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {content.formulas.length > 0 && (
              <section>
                <h3 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-2.5">
                  Key Formulas &amp; Syntax
                </h3>
                <div className="space-y-2">
                  {content.formulas.map((f, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-[#0B1226] text-indigo-100 font-mono text-xs sm:text-sm px-4 py-3 overflow-x-auto"
                    >
                      {f}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {content.quickRevision.length > 0 && (
              <section className="rounded-xl bg-[#EEF0FF]/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-900/60 p-5">
                <h3 className="font-display text-sm font-bold text-indigo-900 dark:text-indigo-200 mb-2.5">
                  Quick Revision Checklist
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 dark:text-slate-200">
                  {content.quickRevision.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </section>
            )}
          </article>
        )}
      </div>
    </motion.div>
  );
}
