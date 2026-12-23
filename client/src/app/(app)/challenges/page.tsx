import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { ChallengesView } from "@/components/ChallengesView";

export const metadata: Metadata = { title: "Challenges · FlashPlay" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ChallengesView />
    </Suspense>
  );
}
