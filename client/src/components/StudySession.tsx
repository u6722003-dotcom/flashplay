"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type Card, type Deck } from "@/lib/api";

// Fisher-Yates shuffle: every order is equally likely.
function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// /decks/[id]/study: one card at a time. Flip with a click, Space or Enter; answer with
// the buttons or the arrow keys (left = didn't know, right = knew it). Each answer is
// saved right away, so leaving halfway loses nothing.
export function StudySession() {
  const { id } = useParams<{ id: string }>();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [allCards, setAllCards] = useState<Card[]>([]);
  const [round, setRound] = useState<Card[]>([]); // the cards of this round, in study order
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [knew, setKnew] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const cardRef = useRef<HTMLButtonElement>(null);
  const saving = useRef(Promise.resolve()); // answers are sent one after another, in order

  useEffect(() => {
    api<{ deck: Deck; cards: Card[] }>(`/decks/${id}`)
      .then((data) => {
        setDeck(data.deck);
        setAllCards(data.cards);
        setRound(data.cards);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the deck"));
  }, [id]);

  const current = round[position];
  const finished = round.length > 0 && position >= round.length;

  function start(cards: Card[]) {
    setRound([...cards]); // a new array, so the focus effect below always runs
    setPosition(0);
    setFlipped(false);
    setKnew({});
  }

  // When a round starts, put keyboard focus on the card (it may only appear after the
  // end screen is gone, so this runs after rendering).
  useEffect(() => {
    if (round.length > 0) cardRef.current?.focus();
  }, [round]);

  const answer = useCallback(
    (didKnow: boolean) => {
      if (!current || !flipped) return;
      const cardId = current.id;
      setKnew((all) => ({ ...all, [cardId]: didKnow }));
      setPosition((p) => p + 1);
      setFlipped(false);
      cardRef.current?.focus();
      saving.current = saving.current
        .then(() => api(`/decks/${id}/study-results`, { method: "POST", body: { results: [{ cardId, knew: didKnow }] } }))
        .then(() => setSaveError(null))
        .catch(() => setSaveError("Your last answer could not be saved. Check your connection."));
    },
    [current, flipped, id],
  );

  // Keyboard shortcuts. Space/Enter on the card button flip it natively; Space on the
  // page background flips too. Arrow keys answer once the answer is showing.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select")) return;
      if (event.key === "ArrowLeft") answer(false);
      else if (event.key === "ArrowRight") answer(true);
      else if (event.key === " " && target === document.body && current) {
        event.preventDefault();
        setFlipped((f) => !f);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer, current]);

  if (error) return <p role="alert" className="text-red-800">{error}</p>;
  if (!deck) return <p className="text-zinc-600">Loading…</p>;
  if (allCards.length === 0) {
    return (
      <p className="text-zinc-700">
        This deck has no cards. <Link href={`/decks/${id}`} className="underline">Back to the deck</Link>
      </p>
    );
  }

  const done = Math.min(position, round.length);
  const missed = round.filter((c) => knew[c.id] === false);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Study</p>
          <h1 className="text-2xl font-bold">{deck.title}</h1>
        </div>
        <div className="flex gap-3 text-sm">
          <button onClick={() => start(shuffled(round))} className="underline underline-offset-4">
            Shuffle and restart
          </button>
          <Link href={`/decks/${id}`} className="underline underline-offset-4">Back to deck</Link>
        </div>
      </header>

      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-sm font-medium" aria-hidden="true">
          <span>{finished ? "Round complete" : `Card ${position + 1} of ${round.length}`}</span>
          <span>{Object.values(knew).filter(Boolean).length} known</span>
        </div>
        <div
          role="progressbar"
          aria-label="Cards answered"
          aria-valuemin={0}
          aria-valuemax={round.length}
          aria-valuenow={done}
          aria-valuetext={`${done} of ${round.length} cards answered`}
          className="h-3 overflow-hidden rounded-full border-2 border-ink bg-paper"
        >
          <div className="h-full bg-cobalt transition-[width] duration-300" style={{ width: `${(done / round.length) * 100}%` }} />
        </div>
      </div>

      {saveError && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{saveError}</p>}

      {finished ? (
        <section className="flex flex-col items-start gap-4 rounded-xl border-[2.5px] border-ink bg-paper p-6" aria-live="polite">
          <h2 className="text-xl font-bold">
            You knew {round.length - missed.length} of {round.length} cards
          </h2>
          <p className="text-zinc-700">
            {missed.length === 0
              ? "Every card in this round. Try the quiz once it is available, or study again later."
              : "Cards you did not know are marked for review. Go through them again while they are fresh."}
          </p>
          <div className="flex flex-wrap gap-3">
            {missed.length > 0 && (
              <button onClick={() => start(missed)} className="chunky bg-cobalt text-white">
                Study the {missed.length} I didn&apos;t know
              </button>
            )}
            <button onClick={() => start(allCards)} className="chunky bg-paper">
              Study all {allCards.length} again
            </button>
          </div>
        </section>
      ) : (
        current && (
          <>
            {/* The card: two faces stacked in one grid cell, rotated in 3D when flipped. */}
            <div className="[perspective:1200px]">
              <button
                ref={cardRef}
                onClick={() => setFlipped((f) => !f)}
                aria-label={flipped ? "Answer showing. Press to see the question again" : "Question showing. Press to reveal the answer"}
                className="grid w-full text-left transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
                style={{ transform: flipped ? "rotateY(180deg)" : "none" }}
              >
                <div
                  aria-hidden={flipped}
                  className="flex min-h-64 flex-col justify-between gap-6 rounded-xl border-[2.5px] border-ink bg-paper p-6 shadow-[6px_6px_0_var(--color-ink)] [backface-visibility:hidden] [grid-area:1/1]"
                >
                  <span className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Question</span>
                  <span className="text-xl font-semibold leading-snug sm:text-2xl">{current.question}</span>
                  <span className="text-sm text-zinc-600">Click or press Space to flip</span>
                </div>
                <div
                  aria-hidden={!flipped}
                  className="flex min-h-64 flex-col justify-between gap-4 rounded-xl border-[2.5px] border-ink bg-banana p-6 shadow-[6px_6px_0_var(--color-ink)] [backface-visibility:hidden] [grid-area:1/1] [transform:rotateY(180deg)]"
                >
                  <span className="text-xs font-bold uppercase tracking-[0.08em]">Answer</span>
                  <span className="text-xl font-semibold leading-snug sm:text-2xl">{current.answer}</span>
                  {current.explanation && <span className="text-base">{current.explanation}</span>}
                  {current.sourceLocation && <span className="text-sm">Source: {current.sourceLocation}</span>}
                </div>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => answer(false)} disabled={!flipped} className="chunky bg-paper">
                <span aria-hidden="true">←</span> I didn&apos;t know
              </button>
              <button onClick={() => answer(true)} disabled={!flipped} className="chunky bg-cobalt text-white">
                I knew it <span aria-hidden="true">→</span>
              </button>
            </div>
            <p className="hidden text-center text-sm text-zinc-600 sm:block">
              Keyboard: Space flips the card, ← didn&apos;t know, → knew it.
            </p>
          </>
        )
      )}
    </div>
  );
}
