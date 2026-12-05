import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/PageStatus";
import { DocumentView } from "@/components/DocumentView";

export const metadata: Metadata = { title: "Document · FlashPlay" };

// DocumentView reads the id from the URL, which needs a Suspense boundary (Next.js 16).
export default function DocumentPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DocumentView />
    </Suspense>
  );
}
