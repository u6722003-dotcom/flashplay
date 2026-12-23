"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, GAME_LABEL, type Deck, type DocumentSummary, type UserStats } from "@/lib/api";
import { Loading } from "./PageStatus";
import { FILE_TYPE_LABEL, unitsLabel } from "./fileLabels";
import { useUser } from "./UserProvider";

const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Dashboard: stats, quiz history, decks and uploaded documents (one request each, in parallel).
export function Dashboard() {
  const user = useUser();
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<{ decks: Deck[] }>("/decks"), api<{ documents: DocumentSummary[] }>("/documents"), api<UserStats>("/stats/me")])
      .then(([d, docs, s]) => {
        setDecks(d.decks);
        setDocuments(docs.documents);
        setStats(s);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your dashboard"));
  }, []);

  const loading = !error && decks === null;
  const quizCount = (deckId: string) => stats?.perDeck.find((d) => d.deckId === deckId)?.quizzes ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{user ? `Welcome, ${user.name}` : "Welcome"}</h1>
          <p className="mt-1 text-zinc-600">Upload study material to turn it into flashcards.</p>
        </div>
        <Link href="/upload" className="chunky inline-flex items-center bg-cobalt text-white">
          Upload a document
        </Link>
      </section>

      {error && <p role="alert" className="text-red-800">{error}</p>}
      {loading && <Loading label="Loading your dashboard…" />}

      {stats && (
        <section aria-labelledby="stats-heading" className="flex flex-col gap-3">
          <h2 id="stats-heading" className="sr-only">Your progress</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border-[2.5px] border-ink bg-banana p-4">
              <dt className="text-xs font-bold uppercase tracking-[0.08em]">Points</dt>
              <dd className="text-3xl font-black">{stats.points}</dd>
            </div>
            <div className="rounded-xl border-2 border-zinc-300 p-4">
              <dt className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Quizzes played</dt>
              <dd className="text-3xl font-black">{stats.quizzes}</dd>
            </div>
            <div className="rounded-xl border-2 border-zinc-300 p-4">
              <dt className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">Accuracy</dt>
              <dd className="text-3xl font-black">{stats.accuracy === null ? "–" : `${stats.accuracy}%`}</dd>
            </div>
            <div className="flex flex-col rounded-xl border-2 border-zinc-300 p-4">
              <dt className="text-xs font-bold uppercase tracking-[0.08em] text-zinc-600">To review</dt>
              <dd className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-3xl font-black">{stats.toReview}</span>
                {stats.toReview > 0 && <Link href="/review" className="text-sm font-semibold underline underline-offset-4">Review now</Link>}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {stats && stats.history.length > 0 && (
        <section aria-labelledby="history-heading" className="flex flex-col gap-3">
          <h2 id="history-heading" className="text-lg font-semibold">Quiz history</h2>
          <div className="overflow-x-auto rounded-md border border-zinc-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Date</th>
                  <th scope="col" className="px-4 py-2 font-medium">Deck</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Score</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {stats.history.map((quiz) => (
                  <tr key={quiz.attemptId}>
                    <td className="whitespace-nowrap px-4 py-2 text-zinc-600">{dateFormat.format(new Date(quiz.finishedAt))}</td>
                    <td className="px-4 py-2">
                      <Link href={`/quizzes/${quiz.attemptId}`} className="underline-offset-2 hover:underline">{quiz.deckTitle}</Link>
                      <span className="block text-xs text-zinc-600">{GAME_LABEL[quiz.mode]}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">
                      {quiz.score}/{quiz.total} ({quiz.percentage}%)
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">+{quiz.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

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
                    {deck.status === "ready" && quizCount(deck.id) > 0 && ` · ${quizCount(deck.id)} ${quizCount(deck.id) === 1 ? "quiz" : "quizzes"}`}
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
