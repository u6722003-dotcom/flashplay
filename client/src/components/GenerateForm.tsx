"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiError, type Card, type Deck } from "@/lib/api";

const COUNTS = [10, 20, 30] as const;
const DIFFICULTIES = [
  { value: "easy", label: "Easy", hint: "definitions and key facts" },
  { value: "mixed", label: "Mixed", hint: "facts, explanations and comparisons" },
  { value: "hard", label: "Hard", hint: "application and reasoning" },
] as const;

// Asks the API to generate a deck from an uploaded document, then opens the deck.
export function GenerateForm({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [count, setCount] = useState<(typeof COUNTS)[number]>(10);
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]["value"]>("mixed");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const { deck } = await api<{ deck: Deck; cards: Card[] }>("/decks", {
        method: "POST",
        body: { documentId, count, difficulty },
      });
      router.push(`/decks/${deck.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Generation failed");
      setGenerating(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">Number of cards</legend>
        <div className="flex gap-2">
          {COUNTS.map((n) => (
            <label key={n} className="flex cursor-pointer items-center gap-2 rounded-md border border-zinc-500 px-3 py-1.5 has-checked:border-cobalt has-checked:bg-cobalt has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-cobalt">
              <input type="radio" name="count" value={n} checked={count === n} onChange={() => setCount(n)} className="sr-only" />
              {n}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-medium">Difficulty</legend>
        {DIFFICULTIES.map((d) => (
          <label key={d.value} className="flex cursor-pointer items-baseline gap-2">
            <input type="radio" className="accent-cobalt" name="difficulty" value={d.value} checked={difficulty === d.value} onChange={() => setDifficulty(d.value)} />
            <span className="font-medium">{d.label}</span>
            <span className="text-sm text-zinc-600">{d.hint}</span>
          </label>
        ))}
      </fieldset>

      {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={generating}
          className="chunky self-start bg-cobalt text-white"
        >
          {generating ? "Generating flashcards…" : "Generate flashcards"}
        </button>
        {generating && (
          <p role="status" className="text-sm text-zinc-600">This can take up to 30 seconds for long documents.</p>
        )}
      </div>
    </form>
  );
}
