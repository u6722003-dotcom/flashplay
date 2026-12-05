"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Card, type Deck } from "@/lib/api";
import { FlashcardRound } from "./FlashcardRound";

// /decks/[id]/study: the deck's cards as flip cards (the round itself is FlashcardRound).
export function StudySession() {
  const { id } = useParams<{ id: string }>();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ deck: Deck; cards: Card[] }>(`/decks/${id}`)
      .then((data) => {
        setDeck(data.deck);
        setCards(data.cards);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the deck"));
  }, [id]);

  const saveAnswer = useCallback(
    async (cardId: string, knew: boolean) => {
      await api(`/decks/${id}/study-results`, { method: "POST", body: { results: [{ cardId, knew }] } });
    },
    [id],
  );

  if (error) return <p role="alert" className="text-red-800">{error}</p>;
  if (!deck) return <p className="text-zinc-600">Loading…</p>;
  if (cards.length === 0) {
    return (
      <p className="text-zinc-700">
        This deck has no cards. <Link href={`/decks/${id}`} className="underline">Back to the deck</Link>
      </p>
    );
  }

  return (
    <FlashcardRound
      label="Study"
      title={deck.title}
      links={<Link href={`/decks/${id}`} className="underline underline-offset-4">Back to deck</Link>}
      initialCards={cards}
      onAnswer={saveAnswer}
      renderEnd={({ cards: round, missed, start }) => (
        <>
          <h2 className="text-xl font-bold">
            You knew {round.length - missed.length} of {round.length} cards
          </h2>
          <p className="text-zinc-700">
            {missed.length === 0
              ? "Every card in this round. Test yourself with the quiz next."
              : "Cards you did not know are marked for review. Go through them again while they are fresh."}
          </p>
          <div className="flex flex-wrap gap-3">
            {missed.length > 0 && (
              <button onClick={() => start(missed)} className="chunky bg-cobalt text-white">
                Study the {missed.length} I didn&apos;t know
              </button>
            )}
            {missed.length === 0 && cards.length >= 4 && (
              <Link href={`/decks/${id}/quiz`} className="chunky inline-flex items-center bg-cobalt text-white">Play quiz</Link>
            )}
            <button onClick={() => start(cards)} className="chunky bg-paper">
              Study all {cards.length} again
            </button>
          </div>
        </>
      )}
    />
  );
}
