"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, ApiError, type DocumentSummary } from "@/lib/api";
import { FILE_TYPE_LABEL, unitsLabel } from "./fileLabels";
import { GenerateForm } from "./GenerateForm";

const MAX_MB = 10; // same limit as the server (MAX_UPLOAD_MB); the server has the final say
const ACCEPT = ".pdf,.docx,.pptx,.txt,.md";

export function UploadForm() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DocumentSummary | null>(null);

  function pick(selected: File | null) {
    setError(null);
    setResult(null);
    // Quick check in the browser, so the user does not wait for a big upload to fail.
    if (selected && selected.size > MAX_MB * 1024 * 1024) {
      setError(`The file is larger than ${MAX_MB} MB.`);
      setFile(null);
      return;
    }
    setFile(selected);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const { document } = await api<{ document: DocumentSummary }>("/documents", { method: "POST", form });
      setResult(document);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="file" className="font-medium">Study material</label>
          <input
            id="file"
            name="file"
            type="file"
            accept={ACCEPT}
            aria-describedby="file-hint"
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
            className="rounded-md border border-zinc-300 p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-zinc-100 file:px-3 file:py-1.5 file:text-sm file:font-medium"
          />
          <p id="file-hint" className="text-sm text-zinc-600">
            PDF, Word (.docx), PowerPoint (.pptx), .txt or .md, up to {MAX_MB} MB. Scanned PDFs are not supported.
          </p>
          <p className="text-sm text-zinc-600">
            To make cards, the text is sent to Google&apos;s Gemini AI (free tier), which Google may use to improve
            its products. Do not upload personal or confidential documents.
          </p>
        </div>
        <button
          type="submit"
          disabled={!file || uploading}
          className="self-start rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {uploading ? "Reading your file…" : "Upload"}
        </button>
      </form>

      {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      {result && (
        <section role="status" aria-labelledby="result-heading" className="flex flex-col gap-3 rounded-md border border-zinc-200 p-4">
          <h2 id="result-heading" className="font-semibold">Text extracted from {result.originalName}</h2>
          <p className="text-sm text-zinc-700">
            {[FILE_TYPE_LABEL[result.fileType], unitsLabel(result), `${result.chars.toLocaleString()} characters`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {result.truncated && (
            <p className="text-sm text-amber-800">
              This document is long, so only the first {result.chars.toLocaleString()} characters will be used.
            </p>
          )}
          <blockquote className="max-h-48 overflow-auto whitespace-pre-line rounded bg-zinc-50 p-3 text-sm text-zinc-700">
            {result.preview}
            {result.chars > result.preview.length && "…"}
          </blockquote>
        </section>
      )}

      {result && (
        <section aria-labelledby="generate-heading" className="flex flex-col gap-3">
          <h2 id="generate-heading" className="text-lg font-semibold">Make flashcards</h2>
          <GenerateForm documentId={result.id} />
          <Link href="/dashboard" className="text-sm text-zinc-600 underline">Back to dashboard</Link>
        </section>
      )}
    </div>
  );
}
