import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { QuizResultView } from "@/components/QuizResultView";

export const metadata: Metadata = { title: "Quiz results · FlashPlay" };

// QuizResultView reads the id from the URL, which needs a Suspense boundary (Next.js 16).
export default function QuizResultPage() {
  return (
    <Suspense fallback={<Loading />}>
      <QuizResultView />
    </Suspense>
  );
}
