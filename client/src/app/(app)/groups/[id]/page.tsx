import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { GroupView } from "@/components/GroupView";

export const metadata: Metadata = { title: "Class group · FlashPlay" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <GroupView />
    </Suspense>
  );
}
