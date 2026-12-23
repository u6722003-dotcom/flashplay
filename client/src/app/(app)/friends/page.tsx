import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { FriendsView } from "@/components/FriendsView";

export const metadata: Metadata = { title: "Friends · FlashPlay" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <FriendsView />
    </Suspense>
  );
}
