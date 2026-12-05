"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, type DocumentSummary } from "@/lib/api";
import { FILE_TYPE_LABEL, unitsLabel } from "./fileLabels";
import { GenerateForm } from "./GenerateForm";

// /documents/[id]: an uploaded document and the form to make (more) flashcards from it.
export function DocumentView() {
  const { id } = useParams<{ id: string }>();
  const [doc, setDoc] = useState<DocumentSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ document: DocumentSummary }>(`/documents/${id}`)
      .then(({ document }) => setDoc(document))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load the document"));
  }, [id]);

  if (error) return <p role="alert" className="text-red-800">{error}</p>;
  if (!doc) return <p className="text-zinc-600">Loading…</p>;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold break-all">{doc.originalName}</h1>
        <p className="text-sm text-zinc-700">
          {[FILE_TYPE_LABEL[doc.fileType], unitsLabel(doc), `${doc.chars.toLocaleString()} characters`].filter(Boolean).join(" · ")}
        </p>
        <blockquote className="max-h-40 overflow-auto whitespace-pre-line rounded bg-zinc-50 p-3 text-sm text-zinc-700">
          {doc.preview}
          {doc.chars > doc.preview.length && "…"}
        </blockquote>
      </section>
      <section aria-labelledby="generate-heading" className="flex flex-col gap-3">
        <h2 id="generate-heading" className="text-lg font-semibold">Make flashcards</h2>
        <GenerateForm documentId={doc.id} />
      </section>
    </div>
  );
}
