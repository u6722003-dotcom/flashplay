"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, type DocumentSummary } from "@/lib/api";
import { FILE_TYPE_LABEL, unitsLabel } from "./fileLabels";
import { useUser } from "./UserProvider";

// Dashboard for now: greeting and uploaded documents. Decks and stats come in M3-M6.
export function Dashboard() {
  const user = useUser();
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ documents: DocumentSummary[] }>("/documents")
      .then(({ documents }) => setDocuments(documents))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your documents"));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{user ? `Welcome, ${user.name}` : "Welcome"}</h1>
          <p className="mt-1 text-zinc-600">Upload study material to turn it into flashcards.</p>
        </div>
        <Link href="/upload" className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700">
          Upload a document
        </Link>
      </section>

      <section aria-labelledby="docs-heading" className="flex flex-col gap-3">
        <h2 id="docs-heading" className="text-lg font-semibold">Your documents</h2>
        {error && <p role="alert" className="text-red-800">{error}</p>}
        {!error && documents === null && <p className="text-zinc-600">Loading…</p>}
        {documents?.length === 0 && (
          <p className="rounded-md border border-dashed border-zinc-300 p-6 text-center text-zinc-600">
            No documents yet. <Link href="/upload" className="font-medium text-zinc-900 underline">Upload your first document</Link>.
          </p>
        )}
        {documents && documents.length > 0 && (
          <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200">
            {documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                <span className="font-medium break-all">{doc.originalName}</span>
                <span className="text-sm text-zinc-600">
                  {[FILE_TYPE_LABEL[doc.fileType], unitsLabel(doc), `${doc.chars.toLocaleString()} characters`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
