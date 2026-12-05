import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { StudySession } from "@/components/StudySession";

export const metadata: Metadata = { title: "Study · FlashPlay" };

// StudySession reads the deck id from the URL, which needs a Suspense boundary (Next.js 16).
export default function StudyPage() {
  return (
    <Suspense fallback={<Loading />}>
      <StudySession />
    </Suspense>
  );
}
