import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { DeckView } from "@/components/DeckView";

export const metadata: Metadata = { title: "Deck · FlashPlay" };

// DeckView reads the id from the URL, which needs a Suspense boundary (Next.js 16).
export default function DeckPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DeckView />
    </Suspense>
  );
}
