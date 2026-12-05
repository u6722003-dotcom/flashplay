"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, type Deck, type DocumentSummary } from "@/lib/api";
import { FILE_TYPE_LABEL, unitsLabel } from "./fileLabels";
import { useUser } from "./UserProvider";

// Dashboard: decks and uploaded documents. Stats and quiz history come in M6.
export function Dashboard() {
  const user = useUser();
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<{ decks: Deck[] }>("/decks"), api<{ documents: DocumentSummary[] }>("/documents")])
      .then(([d, docs]) => {
        setDecks(d.decks);
        setDocuments(docs.documents);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your dashboard"));
  }, []);

  const loading = !error && decks === null;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{user ? `Welcome, ${user.name}` : "Welcome"}</h1>
          <p className="mt-1 text-zinc-600">Upload study material to turn it into flashcards.</p>
        </div>
        <Link href="/upload" className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700">
          Upload a document
        </Link>
      </section>

      {error && <p role="alert" className="text-red-800">{error}</p>}
      {loading && <p className="text-zinc-600">Loading…</p>}

      {decks && (
        <section aria-labelledby="decks-heading" className="flex flex-col gap-3">
          <h2 id="decks-heading" className="text-lg font-semibold">Your decks</h2>
          {decks.length === 0 ? (
            <p className="rounded-md border border-dashed border-zinc-300 p-6 text-center text-zinc-600">
              No decks yet. Upload a document and generate flashcards from it.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
              {decks.map((deck) => (
                <li key={deck.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                  {deck.status === "ready" ? (
                    <Link href={`/decks/${deck.id}`} className="font-medium underline-offset-2 hover:underline">{deck.title}</Link>
                  ) : (
                    <span className="font-medium">{deck.title}</span>
                  )}
                  <span className="text-sm text-zinc-600">
                    {deck.status === "ready" && `${deck.cardCount} cards`}
                    {deck.status === "ready" && deck.bestScore !== null && ` · best quiz ${deck.bestScore}%`}
                    {deck.status === "failed" && <span className="text-red-800">Generation failed</span>}
                    {deck.status === "generating" && "Generating…"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {documents && documents.length > 0 && (
        <section aria-labelledby="docs-heading" className="flex flex-col gap-3">
          <h2 id="docs-heading" className="text-lg font-semibold">Your documents</h2>
          <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
            {documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                <span className="flex flex-col">
                  <span className="font-medium break-all">{doc.originalName}</span>
                  <span className="text-sm text-zinc-600">
                    {[FILE_TYPE_LABEL[doc.fileType], unitsLabel(doc), `${doc.chars.toLocaleString()} characters`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <Link href={`/documents/${doc.id}`} className="text-sm font-medium underline">Make flashcards</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
