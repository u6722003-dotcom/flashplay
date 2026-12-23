import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { NewChallenge } from "@/components/NewChallenge";

export const metadata: Metadata = { title: "New challenge · FlashPlay" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <NewChallenge />
    </Suspense>
  );
}
