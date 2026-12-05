"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type ReviewCard } from "@/lib/api";
import { FlashcardRound } from "./FlashcardRound";

// /review: "Review mistakes" (F7). Every card answered wrong (or "I didn't know"), from all
// decks. A card leaves the list once it is known twice in a row (rule on the server).
export function ReviewSession() {
  const [cards, setCards] = useState<ReviewCard[] | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ cards: ReviewCard[] }>("/review")
      .then((data) => setCards(data.cards))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your review cards"));
  }, []);

  const saveAnswer = useCallback(async (cardId: string, knew: boolean) => {
    const res = await api<{ remaining: number }>("/review/results", { method: "POST", body: { results: [{ cardId, correct: knew }] } });
    setRemaining(res.remaining);
  }, []);

  if (error) return <p role="alert" className="text-red-800">{error}</p>;
  if (!cards) return <p className="text-zinc-600">Loading…</p>;
  if (cards.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <h1 className="text-2xl font-bold">Review mistakes</h1>
        <p className="text-zinc-700">
          Nothing to review. Cards you answer wrong in a quiz, or mark &ldquo;I didn&apos;t know&rdquo; while studying, show up here
          until you know them twice in a row.
        </p>
        <Link href="/dashboard" className="self-start underline underline-offset-4">Back to dashboard</Link>
      </div>
    );
  }

  return (
    <FlashcardRound
      label="Review mistakes"
      title={`${cards.length} ${cards.length === 1 ? "card" : "cards"} to review`}
      links={<Link href="/dashboard" className="underline underline-offset-4">Dashboard</Link>}
      initialCards={cards}
      onAnswer={saveAnswer}
      renderEnd={({ start }) => (
        <>
          <h2 className="text-xl font-bold">
            {remaining === 0 ? "All clear: no cards left to review." : `${remaining ?? "Some"} ${remaining === 1 ? "card still needs" : "cards still need"} review`}
          </h2>
          <p className="text-zinc-700">A card leaves this list once you know it twice in a row.</p>
          <div className="flex flex-wrap gap-3">
            {remaining !== 0 && (
              <button
                onClick={async () => {
                  try {
                    start((await api<{ cards: ReviewCard[] }>("/review")).cards);
                  } catch {
                    setError("Could not load your review cards");
                  }
                }}
                className="chunky bg-cobalt text-white"
              >
                Review again
              </button>
            )}
            <Link href="/dashboard" className="chunky inline-flex items-center bg-paper">Back to dashboard</Link>
          </div>
        </>
      )}
    />
  );
}
