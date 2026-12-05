import type { Metadata } from "next";
import { ReviewSession } from "@/components/ReviewSession";

export const metadata: Metadata = { title: "Review mistakes · FlashPlay" };

export default function ReviewPage() {
  return <ReviewSession />;
}
