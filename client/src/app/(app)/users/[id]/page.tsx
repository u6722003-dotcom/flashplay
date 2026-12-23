import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { UserPageView } from "@/components/UserPageView";

export const metadata: Metadata = { title: "Profile · FlashPlay" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <UserPageView />
    </Suspense>
  );
}
