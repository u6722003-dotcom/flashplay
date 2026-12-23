"use client";

import { useState, type FormEvent } from "react";
import { api, ApiError, type Card } from "@/lib/api";

const field = "w-full rounded-md border border-zinc-500 bg-white px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:ring-3 focus:ring-cobalt/30";

// One card on the deck page: shows it, or an edit form, with a delete button.
export function CardItem({
  card,
  number,
  onChange,
  onDelete,
  readOnly = false,
}: {
  card: Card;
  number: number;
  onChange: (card: Card) => void;
  onDelete: (id: string) => void;
  readOnly?: boolean; // a deck somebody shared with you
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idPrefix = `card-${card.id}`;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { card: updated } = await api<{ card: Card }>(`/cards/${card.id}`, {
        method: "PATCH",
        body: {
          question: form.get("question"),
          answer: form.get("answer"),
          distractors: [form.get("d0"), form.get("d1"), form.get("d2")],
          explanation: form.get("explanation"),
        },
      });
      onChange(updated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the card");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this card?")) return;
    setBusy(true);
    try {
      await api(`/cards/${card.id}`, { method: "DELETE" });
      onDelete(card.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete the card");
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <li className="rounded-md border border-zinc-300 p-4">
        <form onSubmit={save} className="flex flex-col gap-3" aria-label={`Edit card ${number}`}>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-question`} className="text-sm font-medium">Question</label>
            <textarea id={`${idPrefix}-question`} name="question" defaultValue={card.question} required maxLength={300} rows={2} className={field} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-answer`} className="text-sm font-medium">Answer</label>
            <input id={`${idPrefix}-answer`} name="answer" defaultValue={card.answer} required maxLength={200} className={field} />
          </div>
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-medium">Wrong options (for the quiz)</legend>
            {card.distractors.map((d, i) => (
              <input key={i} name={`d${i}`} defaultValue={d} required maxLength={200} aria-label={`Wrong option ${i + 1}`} className={field} />
            ))}
          </fieldset>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-explanation`} className="text-sm font-medium">Explanation</label>
            <textarea id={`${idPrefix}-explanation`} name="explanation" defaultValue={card.explanation} maxLength={500} rows={2} className={field} />
          </div>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-md border-2 border-ink bg-cobalt px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-md border border-zinc-500 px-3 py-1.5 text-sm">
              Cancel
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 rounded-md border border-zinc-200 p-4">
      <p className="font-medium">
        <span className="mr-2 text-zinc-500">{number}.</span>
        {card.question}
      </p>
      <p className="text-sm">
        <span className="font-medium text-green-800">Answer:</span> {card.answer}
      </p>
      <p className="text-sm text-zinc-600">
        <span className="font-medium">Wrong options:</span> {card.distractors.join(" · ")}
      </p>
      {card.explanation && <p className="text-sm text-zinc-600">{card.explanation}</p>}
      {(card.sourceLocation || card.edited) && (
        <p className="text-xs text-zinc-500">
          {[card.sourceLocation && `Source: ${card.sourceLocation}`, card.edited && (readOnly ? "Edited by the owner" : "Edited by you")].filter(Boolean).join(" · ")}
        </p>
      )}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {!readOnly && <div className="flex gap-2">
        <button onClick={() => setEditing(true)} disabled={busy} className="rounded-md border border-zinc-500 px-3 py-1 text-sm hover:bg-zinc-100">
          Edit
        </button>
        <button onClick={remove} disabled={busy} className="rounded-md border border-zinc-500 px-3 py-1 text-sm text-red-800 hover:bg-red-50">
          Delete
        </button>
      </div>}
    </li>
  );
}
