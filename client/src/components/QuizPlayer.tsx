"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, type Card, type Deck, type GameMode, type QuizStart } from "@/lib/api";
import { GameRound } from "./GameRound";
import { ModePicker } from "./ModePicker";
import { Loading, PageError } from "./PageStatus";

// /decks/[id]/quiz: choose a game and its length, then GameRound plays it.
export function QuizPlayer() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [cardCount, setCardCount] = useState(0);
  const [quiz, setQuiz] = useState<QuizStart | null>(null);
  const [mode, setMode] = useState<GameMode>("choice");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ deck: Deck; cards: Card[] }>(`/decks/${id}`)
      .then((data) => {
        setDeck(data.deck);
        setCardCount(data.cards.length);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the deck"));
  }, [id]);

  async function start(count: number) {
    setBusy(true);
    setError(null);
    try {
      setQuiz(await api<QuizStart>(`/decks/${id}/quizzes`, { method: "POST", body: { count, mode } }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start the quiz");
    } finally {
      setBusy(false);
    }
  }

  if (error && !deck) return <PageError message={error} />;
  if (!deck) return <Loading />;

  if (quiz) return <GameRound game={quiz} onFinished={(result) => router.push(`/quizzes/${result.attemptId}`)} />;

  const options = [5, 10, 20].filter((n) => n < cardCount);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Play</p>
        <h1 className="text-2xl font-bold">{deck.title}</h1>
      </header>
      {cardCount < 4 ? (
        <p className="text-zinc-700">
          A game needs at least 4 cards; this deck has {cardCount}.{" "}
          <Link href={`/decks/${id}`} className="underline">Back to the deck</Link>
        </p>
      ) : (
        <section className="flex flex-col gap-4 rounded-xl border-[2.5px] border-ink bg-paper p-6">
          <p className="text-zinc-800">
            Each correct answer earns 10 points; from the 3rd correct answer in a row you get 5 bonus points per
            answer. Wrong answers cost nothing.
          </p>
          {deck.bestScore !== null && <p className="text-sm text-zinc-700">Your best score on this deck: {deck.bestScore}%</p>}
          <ModePicker value={mode} onChange={setMode} />
          <p className="font-semibold">How many questions?</p>
          <div className="flex flex-wrap gap-3">
            {options.map((n) => (
              <button key={n} onClick={() => start(n)} disabled={busy} className="chunky bg-paper">
                {n} questions
              </button>
            ))}
            <button onClick={() => start(Math.min(cardCount, 30))} disabled={busy} className="chunky bg-cobalt text-white">
              All {Math.min(cardCount, 30)} cards
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        </section>
      )}
    </div>
  );
}
