import React, { useCallback, useEffect, useState } from 'react';
import { Check, ClipboardList, Copy, Download, Info, Loader2, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useToast } from '../context/ToastContext';
import { apiRequest, downloadTextFile } from '../lib/api';
import type { ExamPrepGuide, SavedExamGuide, StudyDocument } from '../types';

function guideToMarkdown(g: ExamPrepGuide): string {
  const lines: string[] = [
    `# Exam Preparation: ${g.subject} — ${g.unit}`,
    '',
    `> Note: ${g.disclaimer}`,
    '',
  ];
  if (g.twoMarkQuestions.length) {
    lines.push(
      '## 2-Mark Questions',
      ...g.twoMarkQuestions.flatMap((q, i) => [`**Q${i + 1}. ${q.question}**`, q.answer, ''])
    );
  }
  if (g.fiveMarkQuestions.length) {
    lines.push(
      '## 5-Mark Questions',
      ...g.fiveMarkQuestions.flatMap((q, i) => [
        `### Q${i + 1}. ${q.question}`,
        ...q.keyPoints.map((kp) => `- ${kp}`),
        '',
        q.answer,
        '',
      ])
    );
  }
  if (g.tenMarkQuestions.length) {
    lines.push(
      '## 10-Mark Long-Answer Questions',
      ...g.tenMarkQuestions.flatMap((q, i) => [
        `### Q${i + 1}. ${q.question}`,
        `Outline: ${q.structure.join(' -> ')}`,
        '',
        q.detailedAnswer,
        '',
      ])
    );
  }
  if (g.importantDefinitions.length) {
    lines.push(
      '## Important Definitions',
      ...g.importantDefinitions.map((d) => `- **${d.term}**: ${d.definition}`),
      ''
    );
  }
  if (g.frequentlyTestableConcepts.length) {
    lines.push(
      '## Frequently Testable Concepts',
      ...g.frequentlyTestableConcepts.map((c) => `- ${c}`),
      ''
    );
  }
  if (g.shortNotes.length) {
    lines.push(
      '## Short Notes',
      ...g.shortNotes.flatMap((s) => [`### ${s.title}`, s.content, ''])
    );
  }
  if (g.lastMinuteRevision.length) {
    lines.push(
      '## Last-Minute Revision Checklist',
      ...g.lastMinuteRevision.map((r) => `- ${r}`),
      ''
    );
  }
  return lines.join('\n');
}

export function ExamPrepPage() {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [guides, setGuides] = useState<SavedExamGuide[]>([]);
  const [activeGuide, setActiveGuide] = useState<SavedExamGuide | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [subject, setSubject] = useState('');
  const [unit, setUnit] = useState('');
  const [marksCategory, setMarksCategory] = useState<'all' | '2' | '5' | '10'>('all');
  const [documentId, setDocumentId] = useState('');
  const [syllabusText, setSyllabusText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [sectionTab, setSectionTab] = useState<'questions' | 'concepts' | 'revision'>('questions');
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [docRes, guideRes] = await Promise.all([
        apiRequest<{ documents: StudyDocument[] }>('/api/documents'),
        apiRequest<{ guides: SavedExamGuide[] }>('/api/exam-prep'),
      ]);
      setDocuments(docRes.documents);
      setGuides(guideRes.guides);
      setActiveGuide((prev) => {
        if (prev && guideRes.guides.some((g) => g.id === prev.id)) return prev;
        return guideRes.guides[0] || null;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load exam guides.', 'error');
    } finally {
      setLoadingInitial(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !unit.trim()) return;
    setGenerating(true);
    try {
      const res = await apiRequest<{ guide: SavedExamGuide }>('/api/exam-prep/generate', {
        method: 'POST',
        body: {
          subject: subject.trim(),
          unit: unit.trim(),
          marksCategory,
          documentId: documentId || undefined,
          syllabusText: syllabusText.trim() || undefined,
        },
      });
      setGuides((prev) => [res.guide, ...prev]);
      setActiveGuide(res.guide);
      setSectionTab('questions');
      showToast('Exam preparation guide generated and saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Exam prep generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/exam-prep/${id}`, { method: 'DELETE' });
      const rest = guides.filter((g) => g.id !== id);
      setGuides(rest);
      if (activeGuide?.id === id) setActiveGuide(rest[0] || null);
      showToast('Exam guide removed.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete guide.', 'error');
    }
  };

  const content = activeGuide?.content;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Left: Generator & Saved Guides */}
      <div className="lg:col-span-4 space-y-6">
        <form
          onSubmit={handleGenerate}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
              Exam Preparation Assistant
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Build 2-mark, 5-mark, and 10-mark structured answers &amp; revision notes
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Subject
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Computer Networks"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Unit or Chapter
            </label>
            <input
              type="text"
              required
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="e.g., Unit 3 — Transport Layer & Congestion Control"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Marks Category Focus
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'all', label: 'All (2/5/10 Marks)' },
                { id: '2', label: '2-Mark Short' },
                { id: '5', label: '5-Mark Structured' },
                { id: '10', label: '10-Mark Long' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMarksCategory(m.id as 'all' | '2' | '5' | '10')}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                    marksCategory === m.id
                      ? 'bg-[#EEF0FF] dark:bg-indigo-950/70 border-indigo-500 text-indigo-800 dark:text-indigo-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Attach Uploaded PDF (Optional)
            </label>
            <select
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2 text-sm"
            >
              <option value="">None</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.file_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Syllabus / Topic Outline (Optional)
            </label>
            <textarea
              rows={3}
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder="Paste syllabus bullet points or exam blueprint..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={generating}
            className="w-full py-2.5 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {generating && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{generating ? 'Building Exam Guide...' : 'Generate Exam Guide'}</span>
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-5">
          <h3 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-3">
            Saved Exam Guides ({guides.length})
          </h3>
          {guides.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
              Your generated unit exam guides appear here.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {guides.map((g) => (
                <div
                  key={g.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                    activeGuide?.id === g.id
                      ? 'border-indigo-400 bg-[#EEF0FF]/60 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveGuide(g)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-sm font-medium text-[#0B1226] dark:text-white truncate">
                      {g.subject}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{g.unit}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(g.id)}
                    aria-label="Delete exam guide"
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

      {/* Right: Exam Guide Viewer */}
      <div className="lg:col-span-8">
        {loadingInitial ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-8 space-y-4 animate-pulse">
            <div className="h-7 w-1/2 rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-44 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        ) : !content ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-12 text-center">
            <ClipboardList className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h2 className="font-display text-lg font-bold text-[#0B1226] dark:text-white mb-1.5">
              Prepare Structured Exam Answers
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Enter a subject and unit to generate 2-mark concise definitions, 5-mark structured points, 10-mark essays, and a last-minute revision checklist.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 mb-1">
                  {content.subject}
                </p>
                <h2 className="font-display text-2xl font-bold text-[#0B1226] dark:text-white">
                  {content.unit}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(guideToMarkdown(content)).catch(() => undefined);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `exam-prep-${content.subject.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                      guideToMarkdown(content)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0B1226] dark:bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#090E1E] p-3.5 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <p>{content.disclaimer}</p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800 w-fit">
              {[
                { id: 'questions', label: '2 / 5 / 10-Mark Q&A' },
                { id: 'concepts', label: 'Definitions & Concepts' },
                { id: 'revision', label: 'Short Notes & Revision' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSectionTab(t.id as 'questions' | 'concepts' | 'revision')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    sectionTab === t.id
                      ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {sectionTab === 'questions' && (
              <div className="space-y-7">
                {content.twoMarkQuestions.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
                      2-Mark Questions (Concise Answers)
                    </h3>
                    <div className="space-y-3">
                      {content.twoMarkQuestions.map((q, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-[#F7F8FC] dark:bg-[#090E1E]"
                        >
                          <p className="text-sm font-semibold text-[#0B1226] dark:text-white mb-1.5">
                            Q{idx + 1}. {q.question}
                          </p>
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {q.answer}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {content.fiveMarkQuestions.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
                      5-Mark Questions (Structured Answers)
                    </h3>
                    <div className="space-y-4">
                      {content.fiveMarkQuestions.map((q, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
                        >
                          <p className="text-sm font-semibold text-[#0B1226] dark:text-white">
                            Q{idx + 1}. {q.question}
                          </p>
                          {q.keyPoints.length > 0 && (
                            <ul className="list-disc pl-5 text-xs text-indigo-800 dark:text-indigo-200 space-y-1">
                              {q.keyPoints.map((kp, i) => (
                                <li key={i}>{kp}</li>
                              ))}
                            </ul>
                          )}
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                            {q.answer}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {content.tenMarkQuestions.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
                      10-Mark Questions (Long-Answer Preparation)
                    </h3>
                    <div className="space-y-4">
                      {content.tenMarkQuestions.map((q, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                        >
                          <p className="text-sm font-semibold text-[#0B1226] dark:text-white">
                            Q{idx + 1}. {q.question}
                          </p>
                          {q.structure.length > 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Recommended essay outline: {q.structure.join(' · ')}
                            </p>
                          )}
                          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                            {q.detailedAnswer}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {sectionTab === 'concepts' && (
              <div className="space-y-6">
                <section>
                  <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-3">
                    Important Definitions
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800">
                    {content.importantDefinitions.map((d, i) => (
                      <div key={i} className="py-3 text-sm">
                        <span className="font-semibold text-[#0B1226] dark:text-white">{d.term}: </span>
                        <span className="text-slate-600 dark:text-slate-300">{d.definition}</span>
                      </div>
                    ))}
                  </div>
                </section>
                <section>
                  <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-3">
                    Frequently Testable Concepts
                  </h3>
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                    {content.frequentlyTestableConcepts.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </section>
              </div>
            )}

            {sectionTab === 'revision' && (
              <div className="space-y-6">
                <section className="space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
                    Short Notes
                  </h3>
                  {content.shortNotes.map((sn, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#090E1E] p-4"
                    >
                      <h4 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-1">
                        {sn.title}
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {sn.content}
                      </p>
                    </div>
                  ))}
                </section>
                <section className="rounded-xl bg-[#EEF0FF]/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-900/60 p-5">
                  <h3 className="font-display text-sm font-bold text-indigo-900 dark:text-indigo-200 mb-2.5">
                    Last-Minute Revision Checklist
                  </h3>
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 dark:text-slate-200">
                    {content.lastMinuteRevision.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
