import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { GroupsView } from "@/components/GroupsView";

export const metadata: Metadata = { title: "Class groups · FlashPlay" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <GroupsView />
    </Suspense>
  );
}
