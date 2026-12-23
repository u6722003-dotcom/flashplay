import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { ChallengeView } from "@/components/ChallengeView";

export const metadata: Metadata = { title: "Challenge · FlashPlay" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ChallengeView />
    </Suspense>
  );
}
