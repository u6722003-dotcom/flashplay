"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, GAME_LABEL, type QuizResult } from "@/lib/api";
import { Loading, PageError } from "./PageStatus";

// /quizzes/[id]: score, points and every question that was wrong or skipped, with the
// right answer, the explanation and the passage from the material.
export function QuizResultView() {
  const { id } = useParams<{ id: string }>();
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<QuizResult>(`/quizzes/${id}`)
      .then(setResult)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the results"));
  }, [id]);

  if (error) return <PageError message={error} />;
  if (!result) return <Loading />;

  const message =
    result.percentage === 100 ? "Perfect score." : result.percentage >= 70 ? "Well done." : result.canOpenDeck ? "Keep practising: the cards below are now marked for review." : "Keep practising. The right answers are below.";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">{GAME_LABEL[result.mode]} · Results</p>
        <h1 className="text-2xl font-bold">{result.deckTitle}</h1>
      </header>

      <section className="flex flex-col gap-3 rounded-xl border-[2.5px] border-ink bg-banana p-6 shadow-[6px_6px_0_var(--color-ink)]">
        <p className="text-4xl font-black leading-none sm:text-5xl">
          {result.score} / {result.total}
          <span className="ml-3 text-2xl font-bold">{result.percentage}%</span>
        </p>
        <p className="text-lg font-semibold">+{result.points} points</p>
        <p>{message}</p>
      </section>

      <div className="flex flex-wrap gap-3">
        {result.challengeId ? (
          <Link href={`/challenges/${result.challengeId}`} className="chunky inline-flex items-center bg-cobalt text-white">See the ranking</Link>
        ) : (
          result.canOpenDeck && <Link href={`/decks/${result.deckId}/quiz`} className="chunky inline-flex items-center bg-cobalt text-white">Play again</Link>
        )}
        {result.canOpenDeck && (
          <>
            <Link href={`/decks/${result.deckId}/study`} className="chunky inline-flex items-center bg-paper">Study the cards</Link>
            <Link href={`/decks/${result.deckId}`} className="self-center text-sm underline underline-offset-4">Back to deck</Link>
          </>
        )}
      </div>

      {result.wrong.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">To review ({result.wrong.length})</h2>
          <ol className="flex flex-col gap-3">
            {result.wrong.map((item, i) => (
              <li key={i} className="flex flex-col gap-2 rounded-lg border border-zinc-300 bg-white p-4">
                <p className="font-semibold">{item.question}</p>
                <p className="text-sm">
                  <span className="font-medium text-red-800">Your answer:</span> {item.yourAnswer ?? <em>not answered</em>}
                </p>
                <p className="text-sm">
                  <span className="font-medium text-green-800">Correct answer:</span> {item.answer}
                </p>
                {item.explanation && <p className="text-sm text-zinc-700">{item.explanation}</p>}
                {item.sourceExcerpt && (
                  <p className="text-sm text-zinc-600">
                    From your material{item.sourceLocation && ` (${item.sourceLocation})`}: “{item.sourceExcerpt}”
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
