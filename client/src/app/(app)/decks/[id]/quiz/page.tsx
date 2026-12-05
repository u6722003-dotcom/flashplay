import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { QuizPlayer } from "@/components/QuizPlayer";

export const metadata: Metadata = { title: "Quiz · FlashPlay" };

// QuizPlayer reads the id from the URL, which needs a Suspense boundary (Next.js 16).
export default function QuizPage() {
  return (
    <Suspense fallback={<Loading />}>
      <QuizPlayer />
    </Suspense>
  );
}
