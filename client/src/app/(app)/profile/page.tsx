import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { ProfileView } from "@/components/ProfileView";

export const metadata: Metadata = { title: "Your profile · FlashPlay" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ProfileView />
    </Suspense>
  );
}
