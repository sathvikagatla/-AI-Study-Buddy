import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { ChatMessage, Conversation, TutorMode } from '../types';

interface TutorPageProps {
  initialConversationId?: string;
}

const MODES: Array<{ id: TutorMode; label: string; hint: string }> = [
  { id: 'beginner', label: 'Beginner', hint: 'Simple English, analogies & step-by-step basics' },
  { id: 'exam', label: 'Exam Prep', hint: 'Marking points, crisp definitions & derivations' },
  { id: 'detailed', label: 'Detailed', hint: 'Deep intuition, edge cases & worked examples' },
  { id: 'quick', label: 'Quick Revision', hint: 'High-signal bullet summary for rapid review' },
];

const SUGGESTED_QUESTIONS = [
  'Explain dynamic programming with a simple real-world analogy and a Python example.',
  'Walk me through Newton’s three laws of motion with everyday examples.',
  'How does TCP three-way handshake guarantee reliable data delivery?',
  'Explain normalization (1NF, 2NF, 3NF) in relational databases step by step.',
];

export function TutorPage({ initialConversationId }: TutorPageProps) {
  const { showToast } = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mode, setMode] = useState<TutorMode>('beginner');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClearId, setConfirmClearId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const openConversation = useCallback(
    async (id: string) => {
      setActiveConvId(id);
      setLoadingMessages(true);
      try {
        const res = await apiRequest<{ conversation: Conversation; messages: ChatMessage[] }>(
          `/api/tutor/conversations/${id}/messages`
        );
        setMessages(res.messages);
        if (res.conversation?.mode) setMode(res.conversation.mode);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not load messages.', 'error');
      } finally {
        setLoadingMessages(false);
      }
    },
    [showToast]
  );

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiRequest<{ conversations: Conversation[] }>('/api/tutor/conversations');
      setConversations(res.conversations);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load chat history.', 'error');
    } finally {
      setLoadingHistory(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (initialConversationId) {
      openConversation(initialConversationId);
    }
  }, [initialConversationId, openConversation]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setInput('');
  };

  const sendMessage = async (
    textToSend: string,
    opts?: { lengthPreference?: 'default' | 'shorter' | 'detailed'; regenerate?: boolean }
  ) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    if (!opts?.regenerate) {
      const optimisticUser: ChatMessage = {
        id: `temp_${Date.now()}`,
        role: 'user',
        content: trimmed,
        mode,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);
      setInput('');
    } else {
      setMessages((prev) =>
        prev.length > 0 && prev[prev.length - 1].role === 'assistant' ? prev.slice(0, -1) : prev
      );
    }

    try {
      const res = await apiRequest<{
        conversationId: string;
        assistantMessage: ChatMessage;
      }>('/api/tutor/message', {
        method: 'POST',
        body: {
          conversationId: activeConvId || undefined,
          message: trimmed,
          mode,
          lengthPreference: opts?.lengthPreference || 'default',
          regenerate: opts?.regenerate || false,
        },
      });

      setActiveConvId(res.conversationId);
      setMessages((prev) => [...prev, res.assistantMessage]);
      loadConversations();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI Tutor failed to respond.', 'error');
      if (!opts?.regenerate) {
        setMessages((prev) => prev.slice(0, -1));
        setInput(trimmed);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = (lengthPreference: 'default' | 'shorter' | 'detailed' = 'default') => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    sendMessage(lastUser.content, { regenerate: true, lengthPreference });
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await apiRequest(`/api/tutor/conversations/${id}`, { method: 'DELETE' });
      setConfirmClearId(null);
      if (activeConvId === id) {
        startNewChat();
      }
      setConversations((prev) => prev.filter((c) => c.id !== id));
      showToast('Conversation cleared.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete conversation.', 'error');
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const activeModeObj = MODES.find((m) => m.id === mode) || MODES[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[calc(100vh-9.5rem)]"
    >
      {/* Left Conversation History */}
      <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] flex flex-col max-h-[calc(100vh-9.5rem)]">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={startNewChat}
            className="w-full py-2.5 px-4 rounded-xl bg-[#0B1226] dark:bg-indigo-600 hover:bg-[#1A2547] dark:hover:bg-indigo-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>New Chat</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {loadingHistory ? (
            <div className="space-y-2 p-2 animate-pulse">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8 px-3">
              Your tutoring conversations will appear here.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                  activeConvId === conv.id
                    ? 'bg-[#EEF0FF] dark:bg-indigo-600/20 text-[#3730A3] dark:text-indigo-200 font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openConversation(conv.id)}
                  className="flex-1 text-left truncate cursor-pointer"
                >
                  {conv.title}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearId(conv.id)}
                  aria-label="Delete conversation"
                  className="opacity-70 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] flex flex-col max-h-[calc(100vh-9.5rem)]">
        {/* Mode Switcher Bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800 overflow-x-auto">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === m.id
                      ? 'bg-[#4F46E5] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1226] dark:hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{activeModeObj.hint}</p>
          </div>

          {activeConvId && (
            <button
              type="button"
              onClick={() => setConfirmClearId(activeConvId)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 self-start sm:self-center cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Chat</span>
            </button>
          )}
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {loadingMessages ? (
            <div className="space-y-4 animate-pulse py-4">
              <div className="h-14 w-2/3 ml-auto rounded-2xl bg-slate-200/70 dark:bg-slate-800" />
              <div className="h-32 w-4/5 rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ) : messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 text-center">
              <h2 className="font-display text-2xl font-bold text-[#0B1226] dark:text-white mb-2">
                What would you like to understand today?
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-7">
                Ask any concept, math derivation, or programming question. I explain step-by-step in plain English and wrap up with a concise summary.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F7F8FC] dark:bg-[#090E1E] p-4 text-sm text-slate-700 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant = !isUser && idx === messages.length - 1;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 ${
                      isUser
                        ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                        : 'bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800 text-[#0B1226] dark:text-slate-100'
                    }`}
                  >
                    {isUser ? (
                      <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <MarkdownRenderer content={msg.content} />
                    )}
                  </div>

                  {!isUser && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      {isLastAssistant && !loading && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRegenerate('default')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Regenerate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRegenerate('shorter')}
                            className="px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Shorter answer
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRegenerate('detailed')}
                            className="px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            More detailed
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600 dark:text-indigo-400" />
              <span>AI Study Buddy is crafting a clear explanation...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-[#F7F8FC]/60 dark:bg-[#090E1E]/60"
        >
          <div className="flex items-end gap-2.5">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              placeholder="Ask a topic, paste a coding problem, or request a step-by-step derivation..."
              className="flex-1 resize-none rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111B36] px-4 py-2.5 text-sm text-[#0B1226] dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="h-11 px-4 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </section>

      {/* Clear Confirmation Modal */}
      {confirmClearId && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmClearId(null)}
        >
          <div
            className="max-w-sm w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-base font-bold text-[#0B1226] dark:text-white mb-2">
              Clear this conversation?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
              All messages in this chat will be permanently removed.
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClearId(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteConversation(confirmClearId)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
