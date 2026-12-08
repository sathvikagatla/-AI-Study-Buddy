import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  Plus,
  RotateCw,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { Flashcard, FlashcardDeck, StudyDocument } from '../types';

interface FlashcardsPageProps {
  initialDeckId?: string;
}

export function FlashcardsPage({ initialDeckId }: FlashcardsPageProps) {
  const { showToast } = useToast();
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [allCards, setAllCards] = useState<Flashcard[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Study Session State
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [revisionFilter, setRevisionFilter] = useState<'all' | 'focus'>('all');
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);

  // AI Deck Generator Form
  const [genTitle, setGenTitle] = useState('');
  const [genSubject, setGenSubject] = useState('');
  const [genDocId, setGenDocId] = useState('');
  const [genCount, setGenCount] = useState(10);
  const [generating, setGenerating] = useState(false);

  // Custom Card Form
  const [showAddCard, setShowAddCard] = useState(false);
  const [customFront, setCustomFront] = useState('');
  const [customBack, setCustomBack] = useState('');
  const [customDiff, setCustomDiff] = useState<'easy' | 'medium' | 'difficult'>('medium');

  const loadData = useCallback(async () => {
    try {
      const [docRes, deckRes] = await Promise.all([
        apiRequest<{ documents: StudyDocument[] }>('/api/documents'),
        apiRequest<{ decks: FlashcardDeck[]; cards: Flashcard[] }>('/api/flashcards/decks'),
      ]);
      setDocuments(docRes.documents);
      setDecks(deckRes.decks);
      setAllCards(deckRes.cards);
      setSelectedDeckId((prev) => {
        if (initialDeckId && deckRes.decks.some((d) => d.id === initialDeckId)) {
          return initialDeckId;
        }
        if (prev && deckRes.decks.some((d) => d.id === prev)) return prev;
        return deckRes.decks[0]?.id || null;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load flashcards.', 'error');
    } finally {
      setLoading(false);
    }
  }, [initialDeckId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (initialDeckId) {
      setSelectedDeckId(initialDeckId);
      setCardIndex(0);
      setFlipped(false);
    }
  }, [initialDeckId]);

  const deckCards = useMemo(() => {
    let list = allCards.filter((c) => c.deck_id === selectedDeckId);
    if (revisionFilter === 'focus') {
      const hard = list.filter((c) => c.difficulty !== 'easy');
      if (hard.length > 0) list = hard;
    }
    if (shuffledOrder) {
      const map = new Map(list.map((c) => [c.id, c]));
      const ordered = shuffledOrder.map((id) => map.get(id)).filter(Boolean) as Flashcard[];
      const extras = list.filter((c) => !shuffledOrder.includes(c.id));
      return [...ordered, ...extras];
    }
    return list;
  }, [allCards, revisionFilter, selectedDeckId, shuffledOrder]);

  const currentCard = deckCards[cardIndex] || null;
  const activeDeck = decks.find((d) => d.id === selectedDeckId) || null;

  const selectDeck = (id: string) => {
    setSelectedDeckId(id);
    setCardIndex(0);
    setFlipped(false);
    setShuffledOrder(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || !currentCard) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === 'ArrowRight' && cardIndex < deckCards.length - 1) {
        setCardIndex((i) => i + 1);
        setFlipped(false);
      } else if (e.key === 'ArrowLeft' && cardIndex > 0) {
        setCardIndex((i) => i - 1);
        setFlipped(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cardIndex, currentCard, deckCards.length]);

  const handleShuffle = () => {
    const ids = deckCards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setShuffledOrder(ids);
    setCardIndex(0);
    setFlipped(false);
    showToast('Deck shuffled.', 'info');
  };

  const handleGenerateDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genTitle.trim() || !genSubject.trim()) return;
    setGenerating(true);
    try {
      const res = await apiRequest<{ deck: FlashcardDeck; cards: Flashcard[] }>(
        '/api/flashcards/generate',
        {
          method: 'POST',
          body: {
            title: genTitle.trim(),
            subject: genSubject.trim(),
            documentId: genDocId || undefined,
            count: genCount,
          },
        }
      );
      setDecks((prev) => [res.deck, ...prev]);
      setAllCards((prev) => [...prev, ...res.cards]);
      selectDeck(res.deck.id);
      setGenTitle('');
      setGenSubject('');
      showToast(`Created deck "${res.deck.title}" with ${res.cards.length} cards.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Flashcard generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateCustomDeck = async () => {
    const title = genTitle.trim() || 'Custom Study Deck';
    const subject = genSubject.trim() || 'General';
    try {
      const res = await apiRequest<{ deck: FlashcardDeck }>('/api/flashcards/decks', {
        method: 'POST',
        body: { title, subject },
      });
      setDecks((prev) => [res.deck, ...prev]);
      selectDeck(res.deck.id);
      setShowAddCard(true);
      setGenTitle('');
      setGenSubject('');
      showToast('Empty custom deck created. Add your first card!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create deck.', 'error');
    }
  };

  const handleAddCustomCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeckId || !customFront.trim() || !customBack.trim()) return;
    try {
      const res = await apiRequest<{ card: Flashcard }>(
        `/api/flashcards/decks/${selectedDeckId}/cards`,
        {
          method: 'POST',
          body: { front: customFront.trim(), back: customBack.trim(), difficulty: customDiff },
        }
      );
      setAllCards((prev) => [...prev, res.card]);
      setDecks((prev) =>
        prev.map((d) => (d.id === selectedDeckId ? { ...d, card_count: d.card_count + 1 } : d))
      );
      setCustomFront('');
      setCustomBack('');
      setShowAddCard(false);
      showToast('Custom flashcard added.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add card.', 'error');
    }
  };

  const handleRateCard = async (difficulty: 'easy' | 'medium' | 'difficult') => {
    if (!currentCard) return;
    try {
      const res = await apiRequest<{ card: Flashcard }>(
        `/api/flashcards/cards/${currentCard.id}/review`,
        { method: 'PATCH', body: { difficulty } }
      );
      setAllCards((prev) => prev.map((c) => (c.id === res.card.id ? res.card : c)));
      setDecks((prev) =>
        prev.map((d) =>
          d.id === currentCard.deck_id ? { ...d, total_reviews: d.total_reviews + 1 } : d
        )
      );
      setFlipped(false);
      if (cardIndex < deckCards.length - 1) {
        setCardIndex((i) => i + 1);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save review.', 'error');
    }
  };

  const handleDeleteDeck = async (id: string) => {
    try {
      await apiRequest(`/api/flashcards/decks/${id}`, { method: 'DELETE' });
      const remaining = decks.filter((d) => d.id !== id);
      setDecks(remaining);
      setAllCards((prev) => prev.filter((c) => c.deck_id !== id));
      if (selectedDeckId === id) {
        selectDeck(remaining[0]?.id || '');
      }
      showToast('Deck deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete deck.', 'error');
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    try {
      await apiRequest(`/api/flashcards/cards/${cardId}`, { method: 'DELETE' });
      setAllCards((prev) => prev.filter((c) => c.id !== cardId));
      setDecks((prev) =>
        prev.map((d) =>
          d.id === selectedDeckId ? { ...d, card_count: Math.max(0, d.card_count - 1) } : d
        )
      );
      setCardIndex((i) => Math.max(0, Math.min(i, deckCards.length - 2)));
      setFlipped(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete card.', 'error');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Left: Deck Generator & Deck List */}
      <div className="lg:col-span-4 space-y-6">
        <form
          onSubmit={handleGenerateDeck}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1226] dark:text-white">
              Build a Flashcard Deck
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generate active-recall cards with AI or start a custom deck
            </p>
          </div>

          <input
            type="text"
            required
            value={genTitle}
            onChange={(e) => setGenTitle(e.target.value)}
            placeholder="Deck title (e.g., Sorting Algorithms)"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={genSubject}
            onChange={(e) => setGenSubject(e.target.value)}
            placeholder="Subject (e.g., Data Structures)"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3.5 py-2 text-sm"
          />

          <div className="grid grid-cols-2 gap-3">
            <select
              value={genDocId}
              onChange={(e) => setGenDocId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-xs"
            >
              <option value="">Topic only</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.file_name}
                </option>
              ))}
            </select>
            <select
              value={genCount}
              onChange={(e) => setGenCount(Number(e.target.value))}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] px-3 py-2 text-xs"
            >
              {[6, 10, 15, 20].map((n) => (
                <option key={n} value={n}>
                  {n} Cards
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={generating}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {generating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{generating ? 'Generating...' : 'AI Generate'}</span>
            </button>
            <button
              type="button"
              onClick={handleCreateCustomDeck}
              className="py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Blank Deck
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-5">
          <h3 className="font-display text-sm font-bold text-[#0B1226] dark:text-white mb-3">
            Saved Decks ({decks.length})
          </h3>
          {loading ? (
            <div className="space-y-2 animate-pulse">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : decks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
              Generate or create your first flashcard deck above.
            </p>
          ) : (
            <div className="space-y-2">
              {decks.map((d) => (
                <div
                  key={d.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                    selectedDeckId === d.id
                      ? 'border-indigo-400 bg-[#EEF0FF]/60 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectDeck(d.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="text-sm font-medium text-[#0B1226] dark:text-white truncate">
                      {d.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {d.subject} · {d.card_count} cards · {d.total_reviews} reviews
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDeck(d.id)}
                    aria-label="Delete deck"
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

      {/* Right: Interactive 3D Flashcard Stage */}
      <div className="lg:col-span-8 space-y-5">
        {!activeDeck ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-12 text-center">
            <Layers className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h2 className="font-display text-lg font-bold text-[#0B1226] dark:text-white mb-1.5">
              Select or Generate a Flashcard Deck
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Drill active recall with smooth flip cards, shuffle sessions, and Easy/Medium/Difficult mastery ratings.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B36] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                  {activeDeck.subject} · {activeDeck.total_reviews} total reviews
                </p>
                <h2 className="font-display text-xl font-bold text-[#0B1226] dark:text-white">
                  {activeDeck.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F7F8FC] dark:bg-[#090E1E] border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setRevisionFilter('all');
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      revisionFilter === 'all'
                        ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    All Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRevisionFilter('focus');
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      revisionFilter === 'focus'
                        ? 'bg-[#0B1226] dark:bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Revision Focus
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleShuffle}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Shuffle</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddCard((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EEF0FF] dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Card</span>
                </button>
              </div>
            </div>

            {showAddCard && (
              <form
                onSubmit={handleAddCustomCard}
                className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-[#EEF0FF]/40 dark:bg-indigo-950/30 p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  Add Custom Flashcard
                </p>
                <input
                  type="text"
                  required
                  value={customFront}
                  onChange={(e) => setCustomFront(e.target.value)}
                  placeholder="Front (Question or term)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  required
                  value={customBack}
                  onChange={(e) => setCustomBack(e.target.value)}
                  placeholder="Back (Clear answer)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-3 py-2 text-sm"
                />
                <div className="flex items-center justify-between">
                  <select
                    value={customDiff}
                    onChange={(e) => setCustomDiff(e.target.value as 'easy' | 'medium' | 'difficult')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E1E] px-2.5 py-1.5 text-xs"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="difficult">Difficult</option>
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddCard(false)}
                      className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg bg-[#4F46E5] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save Card
                    </button>
                  </div>
                </div>
              </form>
            )}

            {!currentCard ? (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                No cards in this deck yet. Click "Add Card" above to create one.
              </div>
            ) : (
              <>
                {/* 3D Flip Card */}
                <div className="perspective-1200">
                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="w-full h-72 sm:h-80 relative preserve-3d transition-transform duration-500 cursor-pointer text-left"
                    style={{ transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)' }}
                  >
                    {/* Front */}
                    <div className="absolute inset-0 backface-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#090E1E] p-7 sm:p-10 flex flex-col justify-between">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          Card {cardIndex + 1} of {deckCards.length} · Front
                        </span>
                        <span className="capitalize">
                          {currentCard.difficulty} · Reviewed {currentCard.times_reviewed}x
                        </span>
                      </div>
                      <p className="font-display text-xl sm:text-2xl font-bold text-[#0B1226] dark:text-white text-center leading-snug">
                        {currentCard.front}
                      </p>
                      <p className="text-xs text-indigo-700 dark:text-indigo-300 text-center inline-flex items-center justify-center gap-1.5">
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Click card or press Space to reveal answer</span>
                      </p>
                    </div>

                    {/* Back */}
                    <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border border-indigo-300 dark:border-indigo-700 bg-[#EEF0FF]/70 dark:bg-indigo-950/60 p-7 sm:p-10 flex flex-col justify-between">
                      <div className="flex items-center justify-between text-xs text-indigo-800 dark:text-indigo-200 tabular-nums">
                        <span>
                          Card {cardIndex + 1} of {deckCards.length} · Answer
                        </span>
                        <span>Rate recall below</span>
                      </div>
                      <p className="text-base sm:text-lg text-[#0B1226] dark:text-white text-center leading-relaxed">
                        {currentCard.back}
                      </p>
                      <p className="text-xs text-indigo-700 dark:text-indigo-300 text-center">
                        Click to flip back to question
                      </p>
                    </div>
                  </button>
                </div>

                {/* Mastery Rating & Navigation */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                      Mark as:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRateCard('easy')}
                      className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                    >
                      Easy
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRateCard('medium')}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                    >
                      Medium
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRateCard('difficult')}
                      className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                    >
                      Difficult
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteCard(currentCard.id)}
                      aria-label="Delete this card"
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={cardIndex === 0}
                      onClick={() => {
                        setCardIndex((i) => Math.max(0, i - 1));
                        setFlipped(false);
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      disabled={cardIndex >= deckCards.length - 1}
                      onClick={() => {
                        setCardIndex((i) => Math.min(deckCards.length - 1, i + 1));
                        setFlipped(false);
                      }}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0B1226] dark:bg-indigo-600 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
