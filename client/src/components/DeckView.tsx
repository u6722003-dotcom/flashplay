"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, type Card, type Deck, type DeckProgress, type OpenDeck } from "@/lib/api";
import { Loading, PageError } from "./PageStatus";
import { CardItem } from "./CardItem";

// /decks/[id]: the generated cards, with rename, edit and delete.
export function DeckView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [deck, setDeck] = useState<OpenDeck | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [progress, setProgress] = useState<DeckProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);

  useEffect(() => {
    api<{ deck: OpenDeck; cards: Card[]; progress: DeckProgress }>(`/decks/${id}`)
      .then((data) => {
        setDeck(data.deck);
        setCards(data.cards);
        setProgress(data.progress);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the deck"));
  }, [id]);

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title") ?? "");
    try {
      const { deck: updated } = await api<{ deck: Deck }>(`/decks/${id}`, { method: "PATCH", body: { title } });
      setDeck((old) => old && { ...old, ...updated });
      setRenaming(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not rename the deck");
    }
  }

  async function removeDeck() {
    if (!window.confirm("Delete this deck and all its cards? This cannot be undone.")) return;
    try {
      await api(`/decks/${id}`, { method: "DELETE" });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete the deck");
    }
  }

  if (error && !deck) return <PageError message={error} />;
  if (!deck) return <Loading />;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        {renaming ? (
          <form onSubmit={rename} className="flex flex-wrap gap-2">
            <label htmlFor="title" className="sr-only">Deck title</label>
            <input id="title" name="title" defaultValue={deck.title} required maxLength={120} autoFocus className="min-w-64 flex-1 rounded-md border border-zinc-500 bg-white px-3 py-1.5 text-lg" />
            <button type="submit" className="rounded-md border-2 border-ink bg-cobalt px-3 py-1.5 text-sm font-semibold text-white">Save</button>
            <button type="button" onClick={() => setRenaming(false)} className="rounded-md border border-zinc-500 px-3 py-1.5 text-sm">Cancel</button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold">{deck.title}</h1>
            {deck.isOwner && <button onClick={() => setRenaming(true)} className="text-sm text-zinc-600 underline">Rename</button>}
          </div>
        )}
        {!deck.isOwner && <p className="text-sm text-zinc-600">Shared by {deck.ownerName}. Your progress on it is your own.</p>}
        <p className="text-sm text-zinc-600">
          {cards.length} {cards.length === 1 ? "card" : "cards"} · {deck.settings.difficulty} difficulty
          {cards.length < deck.settings.count && ` · ${deck.settings.count} requested; only cards that passed the quality checks were kept`}
        </p>
        {deck.bestScore !== null && <p className="text-sm text-zinc-600">Best quiz score: {deck.bestScore}%</p>}
        {progress && progress.studied > 0 && (
          <p className="text-sm text-zinc-600">
            Studied {progress.studied} of {cards.length} · {progress.needsReview} marked for review
          </p>
        )}
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {cards.length > 0 && (
            <Link href={`/decks/${id}/study`} className="chunky inline-flex items-center bg-cobalt text-white">
              Study these cards
            </Link>
          )}
          {cards.length >= 4 && (
            <Link href={`/decks/${id}/quiz`} className="chunky inline-flex items-center bg-paper">
              Play a game
            </Link>
          )}
          {cards.length >= 4 && (
            <Link href={`/challenges/new?deck=${id}`} className="chunky inline-flex items-center bg-banana">
              Challenge friends
            </Link>
          )}
          {deck.isOwner && <button onClick={removeDeck} className="rounded-md border border-zinc-500 px-3 py-1.5 text-sm text-red-800 hover:bg-red-50">
            Delete deck
          </button>}
        </div>
      </section>

      {cards.length === 0 ? (
        <p className="rounded-md border border-dashed border-zinc-300 p-6 text-center text-zinc-600">This deck has no cards left.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {cards.map((card, i) => (
            <CardItem
              key={card.id}
              card={card}
              number={i + 1}
              readOnly={!deck.isOwner}
              onChange={(updated) => setCards((all) => all.map((c) => (c.id === updated.id ? updated : c)))}
              onDelete={(cardId) => setCards((all) => all.filter((c) => c.id !== cardId))}
            />
          ))}
        </ol>
      )}
    </div>
  );
}
