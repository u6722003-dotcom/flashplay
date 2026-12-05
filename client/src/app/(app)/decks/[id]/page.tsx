import type { Metadata } from "next";
import { Suspense } from "react";
import { DeckView } from "@/components/DeckView";

export const metadata: Metadata = { title: "Deck · FlashPlay" };

// DeckView reads the id from the URL, which needs a Suspense boundary (Next.js 16).
export default function DeckPage() {
  return (
    <Suspense fallback={<p className="text-zinc-600">Loading…</p>}>
      <DeckView />
    </Suspense>
  );
}
